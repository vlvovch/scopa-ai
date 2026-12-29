// Sculptures: named parts (Shape + mesh size + bones) -> three.js geometry.
//
//   const { body, head } = await sculpt([
//     { name: 'torso', mesh: 'body', shape: torso, cell: 0.05, bones: ['spine', 'chest'] },
//     { name: 'cap', mesh: 'head', shape: cap, cell: 0.04, bones: 'head' },
//     ...
//   ], { skeleton, detail });
//
// - Parts of the same `mesh` become one geometry, i.e. one draw call. Two or
//   three meshes per character are plenty: material differences live in the
//   vertices (materials.ts).
// - `cell` is the size of the smallest visible detail divided by ~1.5, at
//   full detail. A head at 0.035 has about 25 000 vertices; the same head at
//   0.07 a quarter of that.
// - Parts cast soft shade on each other through `shadedBy`.
//
// The work runs in a few short-lived workers; without workers it runs here
// in slices, so the page stays responsive either way. What they made on an
// earlier visit is not made again (keep.ts).

import { BufferAttribute, BufferGeometry, Uint16BufferAttribute } from 'three';
import { boundsOf } from './field';
import { runJob, type SculptJob, type SculptResult } from './job';
import { codeOf, forgetWaiting, recallSculpture, rememberSculpture, sculptureKey } from './keep';
import { packMorph, type Morph } from './morph';
import { join, type Shape, type Vec3 } from './sdf';
import type { ShadowForm, TrimSpec } from './simplify';
import type { Binding } from './skin';
import { nextTask, runSliced } from './slices';
import type { SculptRequest, SculptResponse } from './sculpt.worker';
import workerUrl from './sculpt.worker.ts?worker&url';

/** Where the bones are while the character is modelled. */
export interface BindSkeleton {
  /** Index of a bone in the skeleton. */
  indexOf(bone: string): number;
  /** The bone as a line, for automatic weights. */
  segment(bone: string): { a: Vec3; b: Vec3; r: number };
}

export interface BoneMask {
  bone: string;
  mask: Shape;
  soft: number;
}

export interface SculptPart {
  name: string;
  shape: Shape;
  /** Where the shape's own origin sits in the figure (a head is easier to model around its centre). */
  origin?: Vec3;
  cell: number;
  mesh?: string;
  /** One bone: moves stiffly with it. Several: bends smoothly between them. */
  bones?: string | string[];
  /** How short the bends are; 4 suits limbs, 8 is crisper. */
  sharpness?: number;
  /** Regions handed to a bone on top of the automatic weights (jaw, ears). */
  boneMasks?: BoneMask[];
  morphs?: Morph[];
  /** Names of other parts (or extra shapes) that shade this one where they are close. */
  shadedBy?: (string | Shape)[];
  /** Reach of the soft shade in creases. */
  occlusionReach?: number;
  /** Something is written on its points when it is finished (android/headLines.ts): it keeps all of them, only its shadow is made simpler. */
  drawn?: boolean;
  /** It has thin dark seams, which show every step in them: fewer of its triangles are left out where the tier says so (TrimSpec). */
  seams?: boolean;
}

export interface SculptOptions {
  skeleton?: BindSkeleton;
  /** 0..1, from the quality tier: coarser meshes below 1. */
  detail?: number;
  /** Fewer triangles where they say nothing, and a coarser form for the shadow (simplify.ts). */
  trim?: TrimSpec | null;
  /** Called with each mesh as soon as its last part has come, when the workers may still be busy with the others. */
  finished?: (name: string, geometry: BufferGeometry) => void;
}

export type Sculpture = Record<string, BufferGeometry>;

const WORKERS = 3;
/**
 * A part that is trimmed afterwards can be meshed finely at first, or its edges
 * would be ragged: up to about so many points, which takes no time worth
 * mentioning. Larger ones are left as coarse as `detail` says.
 */
const FINE_POINTS = 5000;
const CENTRE: Vec3 = [0, 0, 0];
const CODE = codeOf(workerUrl);

/** For what is being made at the moment. */
let wanted = new AbortController();
const stopped = () => new Error('sculpting stopped');

/**
 * Nobody is going to see what is being made: the workers stop, and sculpt()
 * fails. It does so until startSculpting(), because the figure may still be on
 * its way from the server and ask for its sculpture only then.
 */
export function stopSculpting(): void {
  wanted.abort();
  forgetWaiting();
}

/** Someone is wanted again. */
export function startSculpting(): void {
  if (wanted.signal.aborted) wanted = new AbortController();
}

/** How finely a part is meshed, 0..1. */
function finenessOf({ shape, cell, drawn }: SculptPart, { detail = 1, trim }: SculptOptions): number {
  if (!trim || drawn) return Math.max(0.2, detail);
  const [x0, y0, z0, x1, y1, z1] = boundsOf(shape.node);
  const w = x1 - x0, h = y1 - y0, d = z1 - z0;
  const points = (2 * (w * h + h * d + d * w)) / (cell * cell);
  return Math.min(1, Math.max(0.2, detail, FINE_POINTS / points));
}

/** For the workers. */
export function toJob(part: SculptPart, parts: SculptPart[], options: SculptOptions): SculptJob {
  const { skeleton, trim } = options;
  const origin = part.origin ?? CENTRE;
  const local = (p: Vec3): Vec3 => [p[0] - origin[0], p[1] - origin[1], p[2] - origin[2]];
  let binding: Binding | null = null;
  if (skeleton && part.bones) {
    const names = typeof part.bones === 'string' ? [part.bones] : part.bones;
    binding = {
      segments: names.map((name) => {
        const { a, b, r } = skeleton.segment(name);
        return { bone: skeleton.indexOf(name), a: local(a), b: local(b), r };
      }),
      sharpness: part.sharpness ?? 4,
      paint: (part.boneMasks ?? []).map((m) => ({ bone: skeleton.indexOf(m.bone), mask: m.mask.node, soft: m.soft })),
    };
  }
  const shading = (part.shadedBy ?? []).flatMap((other) => {
    if (typeof other !== 'string') return [other];
    const found = parts.find((p) => p.name === other);
    return found ? [found.shape.at(...local(found.origin ?? CENTRE))] : [];
  });
  return {
    node: part.shape.node,
    cell: part.cell / Math.sqrt(finenessOf(part, options)),
    occlusionReach: part.occlusionReach ?? 0.5,
    occluder: shading.length ? join(part.shape, ...shading).node : null,
    binding,
    morphs: (part.morphs ?? []).map(packMorph),
    trim: trim ? { error: part.drawn ? 0 : (part.seams ? trim.seams : undefined) ?? trim.error, shadow: trim.shadow } : null,
  };
}

type Arrive = (id: number, result: SculptResult) => void;

function runInWorkers(jobs: SculptJob[], signal: AbortSignal, arrive: Arrive): Promise<void> {
  const workers: Worker[] = [];
  const count = Math.min(WORKERS, jobs.length, Math.max(1, (globalThis.navigator?.hardwareConcurrency ?? 4) - 1));
  let next = 0;
  let done = 0;
  let stop = () => {};
  return new Promise<void>((resolve, reject) => {
    stop = () => reject(stopped());
    signal.addEventListener('abort', stop);
    const feed = (worker: Worker) => {
      if (next >= jobs.length) return;
      const id = next++;
      worker.postMessage({ id, job: jobs[id] } satisfies SculptRequest);
    };
    for (let i = 0; i < count; i++) {
      const worker = new Worker(workerUrl, { type: 'module' });
      workers.push(worker);
      worker.onmessage = (event: MessageEvent<SculptResponse>) => {
        const message = event.data;
        if ('error' in message) return reject(new Error(message.error));
        // The worker goes on meanwhile
        feed(worker);
        try {
          arrive(message.id, message.result);
        } catch (error) {
          return reject(error as Error);
        }
        if (++done === jobs.length) resolve();
      };
      worker.onerror = (event) => reject(new Error(event.message || 'sculpting worker failed'));
      feed(worker);
    }
  }).finally(() => {
    workers.forEach((worker) => worker.terminate());
    // The signal outlives this figure, and would keep all its arrays
    signal.removeEventListener('abort', stop);
  });
}

async function make(jobs: SculptJob[], signal: AbortSignal, arrive: Arrive): Promise<void> {
  try {
    if (typeof Worker === 'undefined') throw new Error('no workers');
    await runInWorkers(jobs, signal, arrive);
  } catch {
    for (const [id, job] of jobs.entries()) {
      if (signal.aborted) throw stopped();
      arrive(id, await runSliced(runJob(job)));
    }
  }
}

export async function sculpt(parts: SculptPart[], options: SculptOptions = {}): Promise<Sculpture> {
  const { signal } = wanted;
  if (signal.aborted) throw stopped();
  const jobs = parts.map((part) => toJob(part, parts, options));
  const key = CODE && sculptureKey(jobs, parts.map((part) => part.origin ?? CENTRE), CODE);
  const kept = key ? await recallSculpture(key) : null;
  if (signal.aborted) throw stopped();
  const meshOf = parts.map((part) => part.mesh ?? 'body'), names = [...new Set(meshOf)];
  const made = new Map<string, BufferGeometry>();
  const finish = (name: string, results: SculptResult[]) => {
    const geometry = merge(results.filter((_, i) => meshOf[i] === name));
    made.set(name, geometry);
    options.finished?.(name, geometry);
  };
  if (kept) {
    for (const name of names) {
      finish(name, kept);
      await nextTask();
    }
  } else {
    const results = new Array<SculptResult>(jobs.length);
    await make(jobs, signal, (id, result) => {
      // Each in its place
      translate(result.positions, parts[id].origin ?? CENTRE);
      if (result.shadow) translate(result.shadow.positions, parts[id].origin ?? CENTRE);
      results[id] = result;
      const name = meshOf[id];
      if (!made.has(name) && meshOf.every((other, i) => other !== name || results[i])) finish(name, results);
    });
    if (key) rememberSculpture(key, results);
  }
  // In the order of the parts, whichever came first
  return Object.fromEntries(names.map((name) => [name, made.get(name)!]));
}

function translate(positions: Float32Array, by: Vec3): void {
  for (let i = 0; i < positions.length; i++) positions[i] += by[i % 3];
}

/** One geometry out of several results; morphs missing in a part are zero there. */
function merge(parts: SculptResult[]): BufferGeometry {
  const vertices = parts.reduce((sum, p) => sum + p.positions.length / 3, 0);
  const collect = <T extends Float32Array | Uint16Array | Uint8Array>(target: T, pick: (p: SculptResult) => T | null, size: number): T => {
    let offset = 0;
    for (const p of parts) {
      const source = pick(p);
      if (source) target.set(source as never, offset);
      offset += (p.positions.length / 3) * size;
    }
    return target;
  };
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(collect(new Float32Array(vertices * 3), (p) => p.positions, 3), 3));
  geometry.setAttribute('normal', new BufferAttribute(collect(new Float32Array(vertices * 3), (p) => p.normals, 3), 3));
  geometry.setAttribute('color', new Uint16BufferAttribute(collect(new Uint16Array(vertices * 4), (p) => p.colors, 4), 4, true));
  geometry.setAttribute('surfaceA', new BufferAttribute(collect(new Uint8Array(vertices * 4), (p) => p.surfaceA, 4), 4, true));
  geometry.setAttribute('surfaceB', new BufferAttribute(collect(new Uint8Array(vertices * 4), (p) => p.surfaceB, 4), 4, true));
  if (parts.some((p) => p.skinIndex)) {
    geometry.setAttribute('skinIndex', new BufferAttribute(collect(new Uint8Array(vertices * 4), (p) => p.skinIndex, 4), 4));
    geometry.setAttribute('skinWeight', weights(collect(new Float32Array(vertices * 4), (p) => p.skinWeight, 4), parts.some((p) => p.shadow)));
  }
  geometry.setIndex(joined(parts));

  const names = [...new Set(parts.flatMap((p) => p.morphs.map((m) => m.name)))];
  if (names.length) {
    const target = (name: string, key: 'positions' | 'normals') => {
      const attribute = new BufferAttribute(collect(
        new Float32Array(vertices * 3), (p) => p.morphs.find((m) => m.name === name)?.[key] ?? null, 3,
      ), 3);
      attribute.name = name;
      return attribute;
    };
    geometry.morphAttributes.position = names.map((name) => target(name, 'positions'));
    geometry.morphAttributes.normal = names.map((name) => target(name, 'normals'));
    geometry.morphTargetsRelative = true;
  }
  geometry.computeBoundingSphere();
  if (parts.some((p) => p.shadow)) geometry.userData.shadowForm = shadowForm(parts.map((p) => p.shadow ?? p));
  return geometry;
}

/** The bones' shares of each point, four numbers that make 1; `packed` in a byte each. */
function weights(shares: Float32Array, packed: boolean): BufferAttribute {
  if (!packed) return new BufferAttribute(shares, 4);
  const bytes = new Uint8Array(shares.length);
  for (let i = 0; i < shares.length; i += 4) {
    let most = i, left = 255;
    for (let k = i; k < i + 4; k++) {
      bytes[k] = Math.round(shares[k] * 255);
      left -= bytes[k];
      if (shares[k] > shares[most]) most = k;
    }
    // Not 1 to a hair, and the figure would shrink or swell there
    if (left !== 255) bytes[most] += left;
  }
  return new BufferAttribute(bytes, 4, true);
}

/** The triangles of several parts whose points follow each other. */
function joined(parts: readonly ShadowForm[]): BufferAttribute {
  const vertices = parts.reduce((sum, p) => sum + p.positions.length / 3, 0);
  const length = parts.reduce((sum, p) => sum + p.indices.length, 0);
  const indices = vertices < 65536 ? new Uint16Array(length) : new Uint32Array(length);
  let at = 0;
  let base = 0;
  for (const p of parts) {
    for (let i = 0; i < p.indices.length; i++) indices[at++] = p.indices[i] + base;
    base += p.positions.length / 3;
  }
  return new BufferAttribute(indices, 1);
}

/** What casts the shadow in place of the mesh (rig/FigureMesh.ts). */
function shadowForm(parts: ShadowForm[]): BufferGeometry {
  const vertices = parts.reduce((sum, p) => sum + p.positions.length / 3, 0);
  const position = new Float32Array(vertices * 3), skinIndex = new Uint8Array(vertices * 4), skinWeight = new Float32Array(vertices * 4);
  let base = 0;
  for (const p of parts) {
    position.set(p.positions, base * 3);
    if (p.skinIndex) skinIndex.set(p.skinIndex, base * 4);
    if (p.skinWeight) skinWeight.set(p.skinWeight, base * 4);
    base += p.positions.length / 3;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('skinIndex', new BufferAttribute(skinIndex, 4));
  geometry.setAttribute('skinWeight', weights(skinWeight, true));
  geometry.setIndex(joined(parts));
  return geometry;
}
