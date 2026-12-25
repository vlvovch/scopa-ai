// Helpers to set things onto a sculpted surface while describing it:
// buttons, studs, the dots of a scarf, a chain that follows the belly.

import { compile, type Field } from './field';
import type { Shape, Vec3 } from './sdf';

const normalize = (v: Vec3): Vec3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Matrix rows that turn +y into `direction` (for limbs, cuffs, rings). */
export function alongY(direction: Vec3): number[] {
  const y = normalize(direction);
  const x = normalize(cross(y, Math.abs(y[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  const z = cross(x, y);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}

/** Matrix rows that turn +z into `normal`, keeping +y as upright as possible. */
export function facing(normal: Vec3): number[] {
  const z = normalize(normal);
  const x = normalize(cross(Math.abs(z[1]) < 0.95 ? [0, 1, 0] : [0, 0, 1], z));
  const y = cross(z, x);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}

/** Finds spots on a finished shape. */
export class SurfaceProbe {
  private readonly field: Field;
  constructor(shape: Shape) {
    this.field = compile(shape.node);
  }

  /** Where a ray first meets the surface, and which way the surface faces there. */
  hit(from: Vec3, direction: Vec3): { at: Vec3; normal: Vec3 } {
    const d = normalize(direction);
    let t = 0;
    for (let i = 0; i < 96; i++) {
      const gap = this.field.at(from[0] + d[0] * t, from[1] + d[1] * t, from[2] + d[2] * t);
      if (gap < 1e-3) break;
      t += gap * 0.9;
    }
    const at: Vec3 = [from[0] + d[0] * t, from[1] + d[1] * t, from[2] + d[2] * t];
    const e = 0.01;
    const f = (x: number, y: number, z: number) => this.field.at(at[0] + x, at[1] + y, at[2] + z);
    return { at, normal: normalize([f(e, 0, 0) - f(-e, 0, 0), f(0, e, 0) - f(0, -e, 0), f(0, 0, e) - f(0, 0, -e)]) };
  }

  /** Set `piece` (modelled lying in the xy plane, facing +z) onto the surface a ray meets. */
  attach(piece: Shape, from: Vec3, direction: Vec3, lift = 0): Shape {
    const { at, normal } = this.hit(from, direction);
    return piece.place(facing(normal), [at[0] + normal[0] * lift, at[1] + normal[1] * lift, at[2] + normal[2] * lift]);
  }
}
