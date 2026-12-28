// One part of a sculpture, from description to vertex data. Shared by the
// worker and by the fallback that runs on the main thread in slices.

import { boundsOf, compile, compileForShading, SURFACE_SIZE } from './field';
import { meshField } from './mesher';
import { computeMorph, type MorphDeltas, type PackedMorph } from './morph';
import type { SdfNode } from './sdf';
import { simplify, type ShadowForm, type Trim } from './simplify';
import { computeWeights, type Binding } from './skin';

export interface SculptJob {
  node: SdfNode;
  cell: number;
  occlusionReach: number;
  occluder: SdfNode | null;
  binding: Binding | null;
  morphs: PackedMorph[];
  /** With fewer triangles than the cells make. */
  trim: Trim | null;
}

export interface SculptResult {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  /** Linear r, g, b and occlusion, 0..65535. */
  colors: Uint16Array;
  /** roughness, fuzz, felt, weave / fleck, metal, scatter, glow: 0..255. */
  surfaceA: Uint8Array;
  surfaceB: Uint8Array;
  skinIndex: Uint8Array | null;
  skinWeight: Float32Array | null;
  morphs: MorphDeltas[];
  /** A coarser form for the shadow; null: the part casts it itself. */
  shadow: ShadowForm | null;
}

const byte = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);
const word = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 65535);

export function* runJob(job: SculptJob): Generator<void, SculptResult> {
  const mesh = yield* meshField(compile(job.node), boundsOf(job.node), {
    cell: job.cell,
    occlusionReach: job.occlusionReach,
    occluder: compileForShading(job.occluder ?? job.node),
  });
  const count = mesh.positions.length / 3;
  const colors = new Uint16Array(count * 4);
  const surfaceA = new Uint8Array(count * 4);
  const surfaceB = new Uint8Array(count * 4);
  for (let n = 0; n < count; n++) {
    const s = n * SURFACE_SIZE;
    for (let c = 0; c < 3; c++) colors[n * 4 + c] = word(mesh.surfaces[s + c]);
    colors[n * 4 + 3] = word(mesh.occlusion[n]);
    for (let c = 0; c < 4; c++) surfaceA[n * 4 + c] = byte(mesh.surfaces[s + 3 + c]);
    for (let c = 0; c < 4; c++) surfaceB[n * 4 + c] = byte(mesh.surfaces[s + 7 + c]);
  }
  yield;
  const weights = job.binding && computeWeights(mesh.positions, job.binding);
  yield;
  const morphs: MorphDeltas[] = [];
  for (const morph of job.morphs) {
    morphs.push(computeMorph(mesh.positions, mesh.normals, morph));
    yield;
  }
  const result: SculptResult = {
    positions: mesh.positions,
    normals: mesh.normals,
    indices: mesh.indices,
    colors,
    surfaceA,
    surfaceB,
    skinIndex: weights && weights.index,
    skinWeight: weights && weights.weight,
    morphs,
    shadow: null,
  };
  return job.trim ? yield* simplify(result, job.trim) : result;
}

/** The buffers of a result, to hand over instead of copying. */
export function transferables(r: SculptResult): ArrayBuffer[] {
  const arrays = [
    r.positions, r.normals, r.indices, r.colors, r.surfaceA, r.surfaceB, r.skinIndex, r.skinWeight,
    ...r.morphs.flatMap((m) => [m.positions, m.normals]),
    ...(r.shadow ? [r.shadow.positions, r.shadow.indices, r.shadow.skinIndex, r.shadow.skinWeight] : []),
  ];
  return arrays.flatMap((a) => (a ? [a.buffer as ArrayBuffer] : []));
}
