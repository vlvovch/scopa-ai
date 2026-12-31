import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeClip } from '../sound/adpcm';
import { Music } from './Music';
import { type Page, writeMusic } from './pack';

const world = vi.hoisted(() => ({ ctx: null as unknown }));
vi.mock('../../hooks/useSound', () => ({ getTableAudioContext: () => world.ctx }));
vi.mock('./packUrls', () => ({ musicUrl: (persona: string) => (persona === 'maschera' ? null : `/assets/${persona}.music`) }));

/** Just enough of Web Audio to know what is started, stopped and still connected. */
function fakeContext() {
  interface Node { inputs: Set<Node>; connect: (next: unknown) => unknown; disconnect: () => void }
  interface Source extends Node { startAt: number; stopAt: number; onended: (() => void) | null; ended: boolean }
  const nodes = new Set<Node>();
  const node = (): Node => {
    const made: Node = {
      inputs: new Set(),
      // A parameter has no inputs that are looked at
      connect: (next) => {
        (next as Partial<Node>).inputs?.add(made);
        return next;
      },
      disconnect: () => nodes.forEach(({ inputs }) => inputs.delete(made)),
    };
    nodes.add(made);
    return made;
  };
  const param = () => ({
    value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), cancelScheduledValues: vi.fn(),
    setTargetAtTime: vi.fn<(value: number, at: number, by: number) => void>(),
  });
  const gains: Array<Node & { gain: ReturnType<typeof param> }> = [];
  const sources: Source[] = [];
  const motors: Array<{ stop: ReturnType<typeof vi.fn> }> = [];
  const watchers = new Set<() => void>();
  const ctx = {
    state: 'running', currentTime: 10, sampleRate: 8000, destination: node(),
    addEventListener: (_: 'statechange', fn: () => void) => void watchers.add(fn),
    removeEventListener: (_: 'statechange', fn: () => void) => void watchers.delete(fn),
    turn: (state: string) => {
      ctx.state = state;
      [...watchers].forEach((fn) => fn());
    },
    createBuffer: (_: number, length: number, rate: number) => ({
      duration: length / rate, sampleRate: rate, copyToChannel: vi.fn(), getChannelData: () => new Float32Array(length),
    }),
    createGain: () => {
      const made = Object.assign(node(), { gain: param() });
      gains.push(made);
      return made;
    },
    createStereoPanner: () => Object.assign(node(), { pan: param() }),
    createBiquadFilter: () => Object.assign(node(), { type: '', frequency: param(), Q: param() }),
    createConvolver: () => Object.assign(node(), { normalize: true, buffer: null }),
    createOscillator: () => {
      const made = Object.assign(node(), { frequency: param(), start: vi.fn(), stop: vi.fn() });
      motors.push(made);
      return made;
    },
    createBufferSource: () => {
      const made: Source = Object.assign(node(), {
        buffer: null, loop: false, loopStart: 0, loopEnd: 0, playbackRate: param(), onended: null, startAt: Infinity, stopAt: Infinity, ended: false,
        start: (at: number) => void (made.startAt = at),
        stop: (at: number) => void (made.stopAt = at),
      });
      sources.push(made);
      return made;
    },
    gains, sources, motors, watchers,
  };
  return ctx;
}

const wave = encodeClip(Float32Array.from({ length: 400 }, (_, i) => 0.7 * Math.sin((2 * Math.PI * i) / 40)));
/** A note every half second, for so many seconds. */
const page = (name: string, form = 0, more: Partial<Page> = {}): Page => ({
  name, form, opens: name === 'A', weight: 1, needs: 0, rest: [2, 4], seconds: 6,
  notes: Array.from({ length: 12 }, (_, i) => ({ at: i / 2, held: 0.4, tone: 0, manner: i % 2, cents: 100 * i, loud: 0.5, cutoff: 2000 })),
  ...more,
});
const packOf = (persona: string, pages: readonly Page[]) => writeMusic({
  persona, made: 'test', echo: 2, pages,
  parts: [{ name: 'guitar', gain: 1, wet: 1, motor: null }, { name: 'organ', gain: 1, wet: 1.2, motor: [5, 0.1] }],
  manners: [{ part: 0, pan: -0.2, attack: 0, release: 0.07 }, { part: 1, pan: 0.2, attack: 0.02, release: 0.05 }],
  tones: [{ length: 400, half: false, loop: [80, 200], tau: 1, gain: 0.4, code: wave }],
});
const BOOK = ['A', 'B', 'C'].flatMap((name) => [page(name, 0), page(name, 1)]);

const furbo = { on: true, persona: 'furbo', venue: 'osteria' } as const;
const esperto = { on: true, persona: 'esperto', venue: 'studio' } as const;

describe('Music', () => {
  let ctx: ReturnType<typeof fakeContext>;
  let music: Music;
  let pages: Array<{ name: string; form: number; at: number }>;
  let warn: ReturnType<typeof vi.spyOn>;
  let book: readonly Page[];
  const fetched = vi.fn<(url: string) => Promise<Response>>();

  /** Time goes on, for the page and for the context (if its clock does). */
  const pass = async (sec: number, clock = 1) => {
    for (let i = 0; i < Math.round(sec * 20); i++) {
      if (ctx.state === 'running') ctx.currentTime += 0.05 * clock;
      for (const source of ctx.sources) {
        if (source.ended || source.stopAt > ctx.currentTime) continue;
        source.ended = true;
        source.onended?.();
      }
      await vi.advanceTimersByTimeAsync(50);
    }
  };
  const loaded = async () => {
    await vi.advanceTimersByTimeAsync(0);
    await music.ready;
  };
  /** At the table, with the music there. */
  const sitDown = async (setting: Parameters<Music['configure']>[0] = furbo) => {
    music.configure(setting);
    music.show('seen');
    await loaded();
  };
  const struck = () => ctx.sources.length;
  /** What reaches the loudspeaker. */
  const connected = () => ctx.destination.inputs.size;

  beforeEach(() => {
    vi.useFakeTimers();
    world.ctx = ctx = fakeContext();
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('fetch', fetched);
    book = BOOK;
    fetched.mockImplementation((url) => Promise.resolve(new Response(packOf(/(\w+)\.music$/.exec(url)![1], book).slice())));
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    pages = [];
    globalThis.__tableMusic = ({ name, form }, at) => pages.push({ name, form, at });
    music = new Music();
  });

  afterEach(() => {
    music.dispose();
    globalThis.__tableMusic = undefined;
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    fetched.mockReset();
  });

  it('is fetched when it can be heard: at the table, turned on, after the voice', async () => {
    let voice!: () => void;
    music = new Music(() => new Promise((resolve) => (voice = resolve)));
    music.show('seen');
    music.configure({ ...furbo, on: false });
    await pass(1);
    music.show('away');
    music.configure(furbo);
    await pass(1);
    expect(fetched).not.toHaveBeenCalled();
    music.show('seen');
    await pass(1);
    expect(fetched).not.toHaveBeenCalled();
    voice();
    await loaded();
    expect(fetched.mock.calls.map(([url]) => url)).toEqual(['/assets/furbo.music']);
  });

  it('begins some seconds after the table has come up, out of silence', async () => {
    await sitDown();
    await pass(4);
    expect(struck()).toBe(0);
    await pass(4);
    expect(pages).toHaveLength(1);
    expect(pages[0].at).toBeCloseTo(16, 0);
    expect(pages[0].name).toBe('A');
    // From nothing to its level, over seconds
    const ramps = ctx.gains.flatMap(({ gain }) => gain.linearRampToValueAtTime.mock.calls.map(([to, end]) => [to as number, (end as number) - pages[0].at]));
    expect(ramps).toContainEqual([expect.closeTo(0.355, 2), expect.closeTo(3)]);
  });

  it('does not begin while the opponent is speaking', async () => {
    await sitDown();
    await pass(3);
    music.giveWay(true);
    await pass(9);
    expect(struck()).toBe(0);
    music.giveWay(false);
    await pass(2);
    expect(struck()).toBeGreaterThan(0);
    expect(pages[0].at).toBeGreaterThan(22);
  });

  it('waits for a word that is said when its first notes are handed over, but not heard yet', async () => {
    await sitDown();
    await pass(5);
    // They are to be heard a second from now
    expect(struck()).toBeGreaterThan(0);
    expect(pages[0].at).toBeGreaterThan(ctx.currentTime + 0.5);
    const early = [...ctx.sources];
    music.giveWay(true);
    await pass(6);
    const { currentTime: now } = ctx;
    for (const { startAt, stopAt } of early) expect(stopAt).toBeLessThan(startAt);
    expect(struck()).toBe(early.length);
    music.giveWay(false);
    await pass(3);
    // Nothing is lost: the page it wanted to begin with, from its first note
    expect(pages).toHaveLength(2);
    expect(pages[1]).toMatchObject({ name: pages[0].name, form: pages[0].form });
    expect(pages[1].at).toBeGreaterThan(now + 1);
    expect(connected()).toBe(1);
  });

  it('hands over what is due soon and no more, and lets go what has ended', async () => {
    await sitDown();
    let ahead = 0, alive = 0;
    for (let i = 0; i < 100; i++) {
      await pass(0.5);
      ahead = Math.max(ahead, ...ctx.sources.map(({ startAt }) => startAt - ctx.currentTime));
      alive = Math.max(alive, ctx.sources.filter(({ ended }) => !ended).length);
    }
    expect(struck()).toBeGreaterThan(50);
    expect(ahead).toBeLessThanOrEqual(1.5);
    expect(alive).toBeLessThan(8);
    // A place for each manner, not one more for every note
    expect(ctx.sources.every(({ ended, inputs }) => !ended || inputs.size === 0)).toBe(true);
  });

  it('plays one page after the other with a rest between them, never a name twice running', async () => {
    await sitDown();
    await pass(200);
    expect(pages.length).toBeGreaterThan(18);
    pages.slice(1).forEach(({ name, at }, i) => {
      expect(name).not.toBe(pages[i].name);
      const rest = at - pages[i].at - 6;
      expect(rest).toBeGreaterThanOrEqual(2 - 1e-6);
      expect(rest).toBeLessThanOrEqual(4 + 1e-6);
    });
    expect(new Set(pages.map(({ name, form }) => name + form)).size).toBe(BOOK.length);
  });

  it('gives a page the silence it needs before it', async () => {
    book = [page('A'), page('B', 0, { needs: 9 })];
    await sitDown();
    await pass(60);
    const rests = pages.slice(1).map(({ name, at }, i) => ({ name, rest: at - pages[i].at - 6 }));
    expect(rests.length).toBeGreaterThan(2);
    for (const { name, rest } of rests) (name === 'B' ? expect(rest) : expect(rest).not).toBeCloseTo(9);
  });

  it('gets softer while the opponent speaks, and comes back a moment after the last word', async () => {
    await sitDown();
    await pass(8);
    const told = () => ctx.gains.flatMap(({ gain }) => gain.setTargetAtTime.mock.calls).filter(([to]) => to !== 0);
    expect(told()).toEqual([]);
    const { currentTime: now } = ctx;
    music.giveWay(true);
    music.giveWay(true);
    expect(told()).toEqual([[expect.closeTo(0.562, 3), now, 0.12]]);
    music.giveWay(false);
    expect(told()).toHaveLength(2);
    expect(told()[1]).toEqual([1, now + 0.35, 0.9]);
  });

  it.each([
    ['nobody looks', () => music.show('hidden'), 0.3],
    ['it is turned off', () => music.configure({ ...furbo, on: false }), 0.3],
    ['the player goes', () => music.show('away'), 1.05],
    ['another opponent comes', () => music.configure({ ...esperto, persona: 'maschera' }), 1.05],
    ['the table is put away', () => music.dispose(), 1.05],
  ])('is silent soon when %s, and leaves nothing behind', async (_, happens, within) => {
    await sitDown();
    await pass(9);
    expect(connected()).toBe(1);
    const { currentTime: now } = ctx, before = [...ctx.sources];
    happens();
    for (const { ended, stopAt } of before) if (!ended) expect(stopAt).toBeLessThanOrEqual(now + within);
    for (const { stop } of ctx.motors) expect(stop).toHaveBeenCalled();
    await pass(within);
    expect(connected()).toBe(0);
    expect(ctx.sources.every(({ ended }) => ended)).toBe(true);
    expect(ctx.watchers.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    await pass(5);
    expect(struck()).toBe(before.length);
  });

  it('comes back after a short rest, with a new page and not in the middle of one', async () => {
    await sitDown();
    await pass(9);
    music.show('hidden');
    await pass(30);
    expect(pages).toHaveLength(1);
    const { currentTime: now } = ctx;
    music.show('seen');
    await pass(4);
    expect(pages).toHaveLength(2);
    expect(pages[1].at - now).toBeCloseTo(2, 0);
    expect(pages[1].name).not.toBe(pages[0].name);
    expect(fetched).toHaveBeenCalledOnce();
  });

  it('is heard soon when it is turned on in the middle of a match', async () => {
    music.configure({ ...furbo, on: false });
    music.show('seen');
    await pass(60);
    const { currentTime: now } = ctx;
    music.configure(furbo);
    await loaded();
    await pass(3);
    expect(pages[0].at - now).toBeLessThan(3);
  });

  it('keeps nothing for later when the browser holds the sound up', async () => {
    await sitDown();
    await pass(9);
    ctx.turn('interrupted');
    // At once: its clock stands still, nothing could fade
    expect(connected()).toBe(0);
    const before = struck();
    await pass(20);
    expect(struck()).toBe(before);
    ctx.turn('running');
    await pass(4);
    expect(pages).toHaveLength(2);
    expect(connected()).toBe(1);
  });

  it('nor when it only says that it runs', async () => {
    await sitDown();
    await pass(9);
    await pass(1, 0);
    expect(connected()).toBe(0);
    await pass(4);
    expect(pages).toHaveLength(2);
  });

  it('but plays on when it is looked after twice before the clock moves', async () => {
    const every = vi.spyOn(globalThis, 'setInterval');
    await sitDown();
    await pass(9);
    const look = every.mock.lastCall![0] as () => void;
    look();
    look();
    expect(connected()).toBe(1);
    await pass(3);
    expect(pages).toHaveLength(1);
  });

  it('waits when the page itself was busy, and strikes nothing late', async () => {
    await sitDown();
    await pass(8);
    const before = struck();
    ctx.currentTime += 5;
    const { currentTime: now } = ctx;
    await pass(3);
    const later = ctx.sources.slice(before);
    expect(later.length).toBeGreaterThan(3);
    expect(Math.min(...later.map(({ startAt }) => startAt))).toBeGreaterThan(now);
    // Still the same page, all of it
    expect(pages).toHaveLength(1);
  });

  it('is never more than twelve notes at once, also where a page rings into the next', async () => {
    const thick = (name: string) => page(name, 0, {
      rest: [0, 0], seconds: 1, notes: Array.from({ length: 8 }, (_, i) => ({ at: i / 100, held: 5, tone: 0, manner: 0, cents: i, loud: 1, cutoff: 2000 })),
    });
    book = [thick('A'), thick('B')];
    await sitDown();
    await pass(20);
    for (let at = 17; at < 25; at += 0.37) expect(ctx.sources.filter(({ startAt, stopAt }) => startAt <= at && stopAt > at + 0.06).length).toBeLessThanOrEqual(12);
  });

  it('is not there for somebody without a pack, and says nothing about it', async () => {
    await sitDown({ on: true, persona: 'maschera', venue: 'piazza' });
    await pass(10);
    expect(fetched).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    ['cannot be fetched', () => Promise.reject(new TypeError('offline'))],
    ['is not on the server', () => Promise.resolve(new Response('', { status: 404 }))],
    ['is a page of the game', () => Promise.resolve(new Response('<!doctype html><html></html>'))],
    ['is another opponent’s', () => Promise.resolve(new Response(packOf('gpt', BOOK).slice()))],
  ])('stays away when the pack %s; the next change asks for it again', async (_, reply) => {
    fetched.mockImplementationOnce(reply);
    await sitDown();
    await pass(10);
    expect(warn).toHaveBeenCalledOnce();
    expect(fetched).toHaveBeenCalledOnce();
    expect(struck()).toBe(0);
    music.configure(furbo);
    await loaded();
    await pass(4);
    expect(struck()).toBeGreaterThan(0);
  });

  it('is the music of whoever sits there last', async () => {
    let late!: (response: Response) => void;
    fetched.mockImplementationOnce(() => new Promise((resolve) => (late = resolve)));
    music.configure(furbo);
    music.show('seen');
    await pass(1);
    music.configure(esperto);
    await loaded();
    late(new Response(packOf('furbo', [page('Z', 0, { opens: true })]).slice()));
    await pass(10);
    expect(pages.map(({ name }) => name)).toEqual(['A']);
    expect(warn).not.toHaveBeenCalled();
  });
});
