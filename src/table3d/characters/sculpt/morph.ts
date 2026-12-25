// Facial expressions as deformations of the finished sculpture: a morph is a
// list of brush strokes ("pull this spot up and back", "turn the chin about
// the jaw hinge"), measured on the resting face. The result is a morph
// target; a character blends them with weights 0..1 (a little beyond works).

import { compile, type Field } from './field';
import type { SdfNode, Shape, Vec3 } from './sdf';

interface Region {
  /** Centre of the brush, or the pivot of a turn. */
  at: Vec3;
  /** Reach of the brush (fades out to its rim); left out = everywhere the mask allows. */
  size?: Vec3 | number;
  /** Only where this shape is, fading over `soft`. */
  within?: Shape;
  soft?: number;
  /** The same stroke on the other side. */
  mirrored?: boolean;
}

export type Brush = Region & (
  | { move: Vec3 }
  /** Degrees about an axis through `at`. */
  | { turn: number; axis: Vec3 }
  /** Along the surface normal. */
  | { puff: number }
  /** Towards `at`, 1 = all the way. */
  | { pinch: number }
);

export interface Morph {
  name: string;
  brushes: Brush[];
}

/** A brush as it travels to the worker. */
export interface PackedBrush {
  at: Vec3;
  size: Vec3 | null;
  mask: SdfNode | null;
  soft: number;
  mirrored: boolean;
  kind: 'move' | 'turn' | 'puff' | 'pinch';
  amount: number;
  vector: Vec3;
}

export interface PackedMorph {
  name: string;
  brushes: PackedBrush[];
}

export function packMorph(morph: Morph): PackedMorph {
  return {
    name: morph.name,
    brushes: morph.brushes.map((b) => {
      const base = {
        at: b.at,
        size: typeof b.size === 'number' ? ([b.size, b.size, b.size] as const) : b.size ?? null,
        mask: b.within?.node ?? null,
        soft: b.soft ?? 0.1,
        mirrored: b.mirrored ?? false,
      };
      if ('move' in b) return { ...base, kind: 'move', amount: 1, vector: b.move };
      if ('turn' in b) {
        const l = Math.hypot(...b.axis);
        const axis: Vec3 = [b.axis[0] / l, b.axis[1] / l, b.axis[2] / l];
        return { ...base, kind: 'turn', amount: (b.turn * Math.PI) / 180, vector: axis };
      }
      if ('puff' in b) return { ...base, kind: 'puff', amount: b.puff, vector: [0, 0, 0] };
      return { ...base, kind: 'pinch', amount: b.pinch, vector: [0, 0, 0] };
    }),
  };
}

export interface MorphDeltas {
  name: string;
  positions: Float32Array;
  normals: Float32Array;
}

class Stroke {
  private readonly mask: Field | null;
  constructor(private readonly b: PackedBrush) {
    this.mask = b.mask && compile(b.mask);
  }

  /** Adds this stroke's displacement of point p (normal n) to out. */
  add(x: number, y: number, z: number, n: Float64Array, out: Float64Array): void {
    this.side(x, y, z, n[0], n, 1, out);
    if (this.b.mirrored) this.side(-x, y, z, -n[0], n, -1, out);
  }

  private side(x: number, y: number, z: number, nx: number, n: Float64Array, sign: number, out: Float64Array): void {
    const { at, size, soft, kind, amount, vector } = this.b;
    const dx = x - at[0], dy = y - at[1], dz = z - at[2];
    let w = 1;
    if (size) {
      const q = (dx / size[0]) ** 2 + (dy / size[1]) ** 2 + (dz / size[2]) ** 2;
      if (q >= 1) return;
      w = (1 - q) * (1 - q);
    }
    if (this.mask) {
      const t = Math.min(1, Math.max(0, 0.5 - this.mask.at(x, y, z) / (2 * soft)));
      w *= t * t * (3 - 2 * t);
    }
    if (w === 0) return;
    w *= amount;
    let ox: number, oy: number, oz: number;
    if (kind === 'move') {
      ox = vector[0] * w;
      oy = vector[1] * w;
      oz = vector[2] * w;
    } else if (kind === 'puff') {
      ox = nx * w;
      oy = n[1] * w;
      oz = n[2] * w;
    } else if (kind === 'pinch') {
      ox = -dx * w;
      oy = -dy * w;
      oz = -dz * w;
    } else {
      // Rodrigues' rotation by the faded angle
      const s = Math.sin(w), c = 1 - Math.cos(w);
      const [ax, ay, az] = vector;
      const cx = ay * dz - az * dy, cy = az * dx - ax * dz, cz = ax * dy - ay * dx;
      ox = cx * s + (ay * cz - az * cy) * c;
      oy = cy * s + (az * cx - ax * cz) * c;
      oz = cz * s + (ax * cy - ay * cx) * c;
    }
    out[0] += ox * sign;
    out[1] += oy;
    out[2] += oz;
  }
}

/** Displacements of positions and normals for one morph. */
export function computeMorph(positions: Float32Array, normals: Float32Array, morph: PackedMorph): MorphDeltas {
  const strokes = morph.brushes.map((b) => new Stroke(b));
  const outP = new Float32Array(positions.length);
  const outN = new Float32Array(positions.length);
  const n = new Float64Array(3);
  const u = new Float64Array(3), u1 = new Float64Array(3), u2 = new Float64Array(3);
  const e = 0.01;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    n[0] = normals[i];
    n[1] = normals[i + 1];
    n[2] = normals[i + 2];
    u.fill(0);
    for (const s of strokes) s.add(x, y, z, n, u);
    if (u[0] === 0 && u[1] === 0 && u[2] === 0) continue;
    outP.set(u, i);
    // Follow two directions in the surface to see how it turns
    let tx: number, ty: number, tz: number;
    if (Math.abs(n[0]) < 0.6) {
      tx = 0; ty = n[2]; tz = -n[1];
    } else {
      tx = -n[2]; ty = 0; tz = n[0];
    }
    const l = Math.hypot(tx, ty, tz);
    tx /= l; ty /= l; tz /= l;
    const bx = n[1] * tz - n[2] * ty, by = n[2] * tx - n[0] * tz, bz = n[0] * ty - n[1] * tx;
    u1.fill(0);
    u2.fill(0);
    for (const s of strokes) {
      s.add(x + tx * e, y + ty * e, z + tz * e, n, u1);
      s.add(x + bx * e, y + by * e, z + bz * e, n, u2);
    }
    const t1x = tx + (u1[0] - u[0]) / e, t1y = ty + (u1[1] - u[1]) / e, t1z = tz + (u1[2] - u[2]) / e;
    const t2x = bx + (u2[0] - u[0]) / e, t2y = by + (u2[1] - u[1]) / e, t2z = bz + (u2[2] - u[2]) / e;
    const mx = t1y * t2z - t1z * t2y, my = t1z * t2x - t1x * t2z, mz = t1x * t2y - t1y * t2x;
    const m = Math.hypot(mx, my, mz) || 1;
    outN[i] = mx / m - n[0];
    outN[i + 1] = my / m - n[1];
    outN[i + 2] = mz / m - n[2];
  }
  return { name: morph.name, positions: outP, normals: outN };
}
