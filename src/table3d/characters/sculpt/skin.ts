// Which bones move a vertex. Weights come from the distance to each bone's
// segment, so limbs bend over a smooth stretch around the joint without any
// painting; `paint` hands a region (a jaw, an ear) to one bone on top.

import { compile, type Field } from './field';
import type { SdfNode, Vec3 } from './sdf';

export interface BoneSegment {
  /** Index in the skeleton. */
  bone: number;
  a: Vec3;
  b: Vec3;
  /** Relative pull: a thicker limb reaches further (its radius, roughly). */
  r: number;
}

export interface BonePaint {
  bone: number;
  mask: SdfNode;
  soft: number;
}

export interface Binding {
  segments: BoneSegment[];
  /** How quickly influence falls off; higher = shorter bends. */
  sharpness: number;
  paint: BonePaint[];
}

export interface SkinWeights {
  /** Four bones per vertex. */
  index: Uint8Array;
  /** Their shares, adding up to 1. */
  weight: Float32Array;
}

function segmentDistance(s: BoneSegment, x: number, y: number, z: number): number {
  const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], dz = s.b[2] - s.a[2];
  const px = x - s.a[0], py = y - s.a[1], pz = z - s.a[2];
  const t = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz + 1e-12)));
  return Math.hypot(px - dx * t, py - dy * t, pz - dz * t);
}

export function computeWeights(positions: Float32Array, binding: Binding): SkinWeights {
  const count = positions.length / 3;
  const index = new Uint8Array(count * 4);
  const weight = new Float32Array(count * 4);
  const { segments, sharpness } = binding;
  const masks: { bone: number; field: Field; soft: number }[] =
    binding.paint.map((p) => ({ bone: p.bone, field: compile(p.mask), soft: p.soft }));
  const bones = Math.max(0, ...segments.map((s) => s.bone), ...masks.map((m) => m.bone)) + 1;
  const pull = new Float64Array(bones);
  for (let n = 0; n < count; n++) {
    const x = positions[n * 3], y = positions[n * 3 + 1], z = positions[n * 3 + 2];
    pull.fill(0);
    let total = 0;
    for (const s of segments) {
      const w = (s.r / Math.max(1e-3, segmentDistance(s, x, y, z))) ** sharpness;
      pull[s.bone] += w;
      total += w;
    }
    for (let b = 0; b < bones; b++) pull[b] /= total;
    for (const m of masks) {
      const t = Math.min(1, Math.max(0, 0.5 - m.field.at(x, y, z) / (2 * m.soft)));
      const w = t * t * (3 - 2 * t);
      if (w === 0) continue;
      for (let b = 0; b < bones; b++) pull[b] *= 1 - w;
      pull[m.bone] += w;
    }
    // The four strongest, shares made to add up again
    let kept = 0;
    for (let slot = 0; slot < 4; slot++) {
      let best = 0;
      for (let b = 1; b < bones; b++) if (pull[b] > pull[best]) best = b;
      if (pull[best] <= 0.004 && slot > 0) break;
      index[n * 4 + slot] = best;
      weight[n * 4 + slot] = pull[best];
      kept += pull[best];
      pull[best] = 0;
    }
    for (let slot = 0; slot < 4; slot++) weight[n * 4 + slot] /= kept;
  }
  return { index, weight };
}
