// Sculptures from earlier visits: the same to the last bit as one that has
// just been computed, and never one that was made from something else.
import { getEventListeners } from 'node:events';
import type { BufferGeometry } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readComputed, touchComputed, writeComputed } from '../../../platform/computedCache';
import { runJob, type SculptResult } from './job';
import { codeOf, forgetWaiting, keepSculptures, rememberSculpture, sculptureKey } from './keep';
import { QUALITY } from '../../stage/quality';
import { packResults, unpackResults } from './pack';
import { ellipsoid, limb, sphere, type Vec3 } from './sdf';
import { toJob, type SculptPart } from './sculptor';
import { runAtOnce } from './slices';

const world = vi.hoisted(() => ({
  kept: new Map<string, ArrayBuffer>(),
  /** Parts that were computed. */
  made: 0,
  /** Called before each. */
  before: () => {},
}));

vi.mock('../../../platform/computedCache', () => ({
  readComputed: vi.fn((key: string) => Promise.resolve(world.kept.get(key) ?? null)),
  writeComputed: vi.fn((key: string, data: ArrayBuffer) => Promise.resolve(void world.kept.set(key, data))),
  touchComputed: vi.fn(() => Promise.resolve()),
}));
vi.mock('./job', async (original) => {
  const real = await original<typeof import('./job')>();
  return {
    ...real,
    runJob: (job: Parameters<typeof runJob>[0]) => {
      world.before();
      world.made++;
      return real.runJob(job);
    },
  };
});
vi.mock('./sculpt.worker.ts?worker&url', () => ({ default: '/3d/assets/table3d-sculpt.worker-Ab_9-xYz.js' }));

const skeleton = {
  indexOf: (bone: string) => ['spine', 'head'].indexOf(bone),
  segment: (bone: string) => ({ a: [0, bone === 'head' ? 1 : 0, 0] as Vec3, b: [0, bone === 'head' ? 2 : 1, 0] as Vec3, r: 0.4 }),
};
const figure = (): SculptPart[] => [
  { name: 'torso', shape: limb([0, 0, 0], [0, 1, 0], 0.4, 0.3), cell: 0.12, bones: ['spine', 'head'] },
  {
    name: 'head', mesh: 'head', shape: ellipsoid(0.5, 0.6, 0.5), origin: [0, 1.6, 0], cell: 0.12, bones: 'head', shadedBy: ['torso'],
    morphs: [{ name: 'smile', brushes: [{ at: [0.2, -0.2, 0.45], size: 0.3, move: [0.05, 0.05, 0], mirrored: true }] }],
  },
];

/** Every array of a sculpture, as bytes, with what three.js has to know about it. */
function anatomy(sculpture: Record<string, BufferGeometry>) {
  const bytes = (a: { array: ArrayBufferView & { constructor: { name: string } }; itemSize: number; normalized: boolean; name: string }) => ({
    type: a.array.constructor.name, itemSize: a.itemSize, normalized: a.normalized, name: a.name,
    bytes: Buffer.from(a.array.buffer, a.array.byteOffset, a.array.byteLength).toString('base64'),
  });
  return Object.fromEntries(Object.entries(sculpture).map(([mesh, g]) => [mesh, {
    index: bytes(g.index as never),
    attributes: Object.fromEntries(Object.entries(g.attributes).map(([name, a]) => [name, bytes(a as never)])),
    morphs: Object.fromEntries(Object.entries(g.morphAttributes).map(([name, list]) => [name, list!.map((a) => bytes(a as never))])),
    relative: g.morphTargetsRelative,
    sphere: g.boundingSphere,
  }]));
}

/** A visit: the modules as they are after loading the page. */
async function visit(built = true) {
  vi.resetModules();
  vi.stubEnv('PROD', built);
  const sculptor = await import('./sculptor');
  const keep = await import('./keep');
  return {
    ...sculptor,
    /** The table is up, and then nothing happens for a while. */
    tableIsUp: async () => {
      keep.keepSculptures();
      await vi.advanceTimersByTimeAsync(30_000);
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true, advanceTimeDelta: 1 });
  world.kept.clear();
  world.made = 0;
  world.before = () => {};
});

afterEach(() => {
  forgetWaiting();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('sculpt()', () => {
  it('gives the same geometry on the next visit, bit for bit, without computing it', async () => {
    const first = await visit();
    const made = anatomy(await first.sculpt(figure(), { skeleton }));
    expect(world.made).toBe(2);
    // In its place in the figure, not around its own centre
    expect(made.head.sphere!.center.y).toBeCloseTo(1.6, 1);
    await first.tableIsUp();
    expect(world.kept.size).toBe(1);

    const second = await visit();
    const recalled = anatomy(await second.sculpt(figure(), { skeleton }));
    expect(world.made).toBe(2);
    expect(recalled).toEqual(made);
    expect(made.head.morphs.position[0].bytes).not.toMatch(/^A*=*$/);
    // Of use again: noted, not written once more
    await second.tableIsUp();
    expect(writeComputed).toHaveBeenCalledOnce();
    expect(touchComputed).toHaveBeenCalledOnce();
  }, 20_000);

  it('computes anew what is damaged, and writes over it', async () => {
    const { sculpt, tableIsUp } = await visit();
    const made = anatomy(await sculpt(figure(), { skeleton }));
    await tableIsUp();
    const [[key, whole]] = world.kept;
    const other = whole.slice(0);
    new Uint32Array(other)[0]++;
    const words = whole.byteLength / 4;
    const pieces = [words / 2 | 0, words - 1, words - 0.5, 0].map((n) => whole.slice(0, n * 4));
    for (const damaged of [...pieces, other]) {
      world.kept.set(key, damaged);
      world.made = 0;
      const next = await visit();
      expect(anatomy(await next.sculpt(figure(), { skeleton }))).toEqual(made);
      expect(world.made).toBe(2);
      await next.tableIsUp();
      expect(world.kept.get(key)!.byteLength).toBe(whole.byteLength);
    }
  }, 20_000);

  it('hands over each mesh as soon as its last part has come, and kept ones too', async () => {
    const parts = () => [...figure(), { ...figure()[0], name: 'tail' }];
    const come: string[] = [];
    const finished = (name: string, geometry: BufferGeometry) => void come.push(`${name} after ${world.made}, ${geometry.getAttribute('position').count}`);
    const first = await visit();
    const { head, body } = await first.sculpt(parts(), { skeleton, finished });
    const [ofHead, ofBody] = [head, body].map((geometry) => geometry.getAttribute('position').count);
    expect(come).toEqual([`head after 2, ${ofHead}`, `body after 3, ${ofBody}`]);
    await first.tableIsUp();
    come.length = 0;
    await (await visit()).sculpt(parts(), { skeleton, finished });
    expect(come.sort()).toEqual([`body after 3, ${ofBody}`, `head after 3, ${ofHead}`]);
  }, 20_000);

  it('is the same whichever worker is done first', async () => {
    const plain = anatomy(await (await visit()).sculpt(figure(), { skeleton }));
    const asked: Array<() => void> = [];
    vi.stubGlobal('Worker', class {
      onmessage!: (event: unknown) => void;
      terminate() {}
      postMessage({ id, job }: { id: number; job: Parameters<typeof runJob>[0] }) {
        asked.push(() => this.onmessage({ data: { id, result: runAtOnce(runJob(job)) } }));
        // The last one first
        if (asked.length === figure().length) asked.reverse().forEach((answer) => answer());
      }
    });
    const come: string[] = [];
    const made = await (await visit()).sculpt(figure(), { skeleton, finished: (name) => void come.push(name) });
    vi.unstubAllGlobals();
    expect(come).toEqual(['head', 'body']);
    expect(Object.keys(made)).toEqual(['body', 'head']);
    expect(anatomy(made)).toEqual(plain);
  }, 20_000);

  it('neither keeps nor looks for anything in development', async () => {
    const { sculpt, tableIsUp } = await visit(false);
    await sculpt(figure(), { skeleton });
    await tableIsUp();
    expect(readComputed).not.toHaveBeenCalled();
    expect(writeComputed).not.toHaveBeenCalled();
  }, 20_000);

  it('writes nothing before the table is up, nor at once', async () => {
    const { sculpt } = await visit();
    const { keepSculptures: keep } = await import('./keep');
    await sculpt(figure(), { skeleton });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(writeComputed).not.toHaveBeenCalled();
    keep();
    await vi.advanceTimersByTimeAsync(1000);
    expect(writeComputed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(writeComputed).toHaveBeenCalledOnce();
  }, 20_000);

  it('stops when nobody wants the figure any more, and keeps nothing of it', async () => {
    const { sculpt, startSculpting, stopSculpting, tableIsUp } = await visit();
    world.before = stopSculpting;
    await expect(sculpt(figure(), { skeleton })).rejects.toThrow('stopped');
    expect(world.made).toBe(1);
    world.before = () => {};
    // Nor does one begin whose own file has only arrived now
    await expect(sculpt(figure(), { skeleton })).rejects.toThrow('stopped');
    expect(readComputed).toHaveBeenCalledOnce();
    // Also while the database is being asked
    startSculpting();
    const asked = sculpt(figure(), { skeleton });
    stopSculpting();
    await expect(asked).rejects.toThrow('stopped');
    expect(world.made).toBe(1);
    await tableIsUp();
    expect(world.kept.size).toBe(0);
    // The next one is made as ever
    startSculpting();
    await expect(sculpt(figure(), { skeleton })).resolves.toHaveProperty('head');
    // Nor does it lie in memory once the table is put away
    stopSculpting();
    await tableIsUp();
    expect(world.kept.size).toBe(0);
  }, 20_000);

  it('sends the workers home when it stops, and calls none after that', async () => {
    const hired = vi.fn();
    const home = vi.fn();
    vi.stubGlobal('Worker', class { constructor() { hired(); } postMessage() {} terminate = home; });
    const { sculpt, startSculpting, stopSculpting } = await visit();
    const asked = sculpt(figure(), { skeleton });
    asked.catch(() => {});
    await vi.advanceTimersByTimeAsync(5);
    expect(hired).toHaveBeenCalledTimes(2);
    stopSculpting();
    await expect(asked).rejects.toThrow('stopped');
    expect(home).toHaveBeenCalledTimes(2);
    startSculpting();
    const early = sculpt(figure(), { skeleton });
    early.catch(() => {});
    // The database has not answered yet
    stopSculpting();
    await vi.advanceTimersByTimeAsync(5);
    expect(hired).toHaveBeenCalledTimes(2);
    await expect(early).rejects.toThrow('stopped');
    expect(world.made).toBe(0);
    vi.unstubAllGlobals();
  }, 20_000);
});

it('leaves nothing of a finished figure hanging on what outlives it', async () => {
  const listen = vi.spyOn(EventTarget.prototype, 'addEventListener');
  const part = { positions: new Float32Array(3), normals: new Float32Array(3), indices: new Uint32Array(0), colors: new Uint16Array(4), surfaceA: new Uint8Array(4), surfaceB: new Uint8Array(4), skinIndex: null, skinWeight: null, morphs: [] };
  vi.stubGlobal('Worker', class {
    onmessage: (event: { data: object }) => void = () => {};
    postMessage({ id }: { id: number }) { queueMicrotask(() => this.onmessage({ data: { id, result: part } })); }
    terminate() {}
  });
  const { sculpt } = await visit();
  await sculpt(figure(), { skeleton });
  const signals = listen.mock.contexts.filter((target) => target instanceof AbortSignal);
  expect(signals).toHaveLength(1);
  // It would keep the arrays of the whole figure
  expect(getEventListeners(signals[0], 'abort')).toHaveLength(0);
  expect(world.made).toBe(0);
  listen.mockRestore();
  vi.unstubAllGlobals();
}, 20_000);

describe('the name of a sculpture', () => {
  const job = (over: object = {}) => [{
    node: { op: 'ellipsoid', r: [1, 2, 3] }, cell: 0.1, occlusionReach: 0.5, occluder: null, binding: null, morphs: [], ...over,
  }] as never;
  const origin: Vec3 = [0, 1, 0];
  const name = (over: object = {}, at: Vec3 = origin, code = 'abc') => sculptureKey(job(over), [at], code);

  it('stays the same for the same figure', () => {
    expect(name()).toBe(name());
    expect(name()).toMatch(/^sculpture\.abc\.[0-9a-f]{16}$/);
  });

  it('changes with everything the figure is made from, and with the code', () => {
    const smile = { name: 'smile', brushes: [{ at: [0, 0, 1], size: null, mask: null, soft: 0.1, mirrored: false, kind: 'move', amount: 1, vector: [0, 1, 0] }] };
    const spine = { segments: [{ bone: 0, a: [0, 0, 0], b: [0, 1, 0], r: 0.3 }], sharpness: 4, paint: [] };
    const all = [
      name(),
      name({}, origin, 'abd'),
      name({}, [0, 1.0000001, 0]),
      name({ cell: 0.1 / Math.sqrt(0.8) }),
      name({ occlusionReach: 0.6 }),
      name({ node: { op: 'ellipsoid', r: [1, 2, 3.0000000001] } }),
      name({ node: { op: 'ellipsoid', r: [1, 3, 2] } }),
      name({ node: { op: 'box', r: [1, 2, 3] } }),
      // Two signs at once: a poor hash lets them cancel out
      name({ node: { op: 'ellipsoid', r: [-1, -2, 3] } }),
      name({ node: { op: 'ellipsoid', r: [-1, 2, -3] } }),
      name({ node: { op: 'ellipsoid', r: [1, 2, Infinity] } }),
      name({ node: { op: 'ellipsoid', r: [1, 2, null] } }),
      name({ occluder: { op: 'ellipsoid', r: [1, 2, 3] } }),
      name({ morphs: [smile] }),
      name({ morphs: [{ ...smile, name: 'frown' }] }),
      name({ binding: spine }),
      name({ binding: { ...spine, segments: [{ ...spine.segments[0], bone: 1 }] } }),
    ];
    expect(new Set(all).size).toBe(all.length);
  });

  it('is another one for every way to leave triangles out: nobody gets the figure of another tier, or one from before', () => {
    const { low, medium, high } = QUALITY, cell = (detail: number) => 0.1 / Math.sqrt(detail);
    const tiers = [low, medium, high, { ...medium, trim: null }, { ...medium, trim: low.trim }, { ...medium, trim: { ...medium.trim!, shadow: 0.02 } }];
    expect(new Set(tiers.map(({ detail, trim }) => name({ cell: cell(detail), trim }))).size).toBe(tiers.length);
  });

  it('is another one for a part with seams only where its tier takes more care of them', () => {
    const [part] = figure(), names = (['low', 'medium', 'high'] as const).map((level) => {
      const { detail, trim } = QUALITY[level];
      return [false, true].map((seams) => sculptureKey([toJob({ ...part, seams }, [], { detail, trim })], [origin], 'abc'));
    });
    expect(names.map(([plain, seams]) => plain === seams)).toEqual([true, false, true]);
    expect(new Set(names.flat()).size).toBe(4);
  });

  it('takes the code from the name of the built worker, and is not to be had without', () => {
    vi.stubEnv('PROD', true);
    expect(codeOf('/3d/assets/table3d-sculpt.worker-CPEjZpFA.js')).toBe('CPEjZpFA');
    expect(codeOf('capacitor://localhost/assets/table3d-sculpt.worker-a-_4zZ09.js')).toBe('a-_4zZ09');
    expect(codeOf('/assets/sculpt.worker.js')).toBeNull();
    vi.stubEnv('PROD', false);
    expect(codeOf('/3d/assets/table3d-sculpt.worker-CPEjZpFA.js')).toBeNull();
  });
});

describe('packResults', () => {
  const part = (): SculptResult => {
    const steps = runJob({ node: sphere(1).node, cell: 0.4, occlusionReach: 0.3, occluder: null, binding: null, morphs: [], trim: null });
    for (;;) {
      const step = steps.next();
      if (step.done) return step.value;
    }
  };

  it('leaves out the zeros and nothing else', () => {
    const result = part();
    const count = result.positions.length / 3;
    const positions = new Float32Array(count * 3);
    // Not zero, although it is equal to it
    positions.set([-0, 1e-40, 0, NaN]);
    positions[positions.length - 1] = 5;
    const full = { ...result, morphs: [{ name: 'è', positions, normals: new Float32Array(count * 3) }] };
    const packed = runAtOnce(packResults([full, result]));
    const [back, second] = unpackResults(packed);
    const bits = (a: Float32Array) => new Uint32Array(a.buffer, a.byteOffset, a.length);
    expect(bits(back.morphs[0].positions)).toEqual(bits(positions));
    expect(back.morphs[0]).toMatchObject({ name: 'è', normals: new Float32Array(count * 3) });
    expect(second).toEqual(result);
    expect(second.skinWeight).toBeNull();
    // A morph costs next to nothing
    expect(packed.byteLength).toBeLessThan(2.1 * runAtOnce(packResults([result])).byteLength);
  });
});

it('asks for quiet only when there is something to keep', () => {
  const timer = vi.spyOn(globalThis, 'setTimeout');
  keepSculptures();
  expect(timer).not.toHaveBeenCalled();
  rememberSculpture('x', []);
  keepSculptures();
  expect(timer).toHaveBeenCalledOnce();
  timer.mockRestore();
});
