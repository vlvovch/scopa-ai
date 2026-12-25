// Table-shaped solids: a profile swept around a rounded rectangle.

import { BufferGeometry, Float32BufferAttribute } from 'three';

export interface ContourPoint {
  x: number;
  z: number;
  /** Outward normal in the xz plane. */
  nx: number;
  nz: number;
  /** Distance along the contour from its start. */
  s: number;
  /** 0 in the middle of a side, 1 in the middle of a rounded corner. */
  turn: number;
}

export interface RoundedRect {
  halfW: number;
  halfD: number;
  corner: number;
  centerZ?: number;
}

/** Points around the rectangle, closed (the last one repeats the first with its own `s`). */
export function roundedContour(rect: RoundedRect, cornerSteps: number, sideStep: number): ContourPoint[] {
  const { halfW, halfD, corner, centerZ = 0 } = rect;
  const points: ContourPoint[] = [];
  let s = 0;
  const push = (x: number, z: number, nx: number, nz: number, turn: number) => {
    const last = points[points.length - 1];
    if (last) s += Math.hypot(x - last.x, z + centerZ - last.z);
    points.push({ x, z: z + centerZ, nx, nz, s, turn });
  };
  const innerW = halfW - corner;
  const innerD = halfD - corner;
  // Starts at the near edge (+z), left end, and runs counter-clockwise seen from above.
  const sides = [
    { cx: innerW, cz: innerD, a: Math.PI / 2, length: 2 * innerW },
    { cx: innerW, cz: -innerD, a: 0, length: 2 * innerD },
    { cx: -innerW, cz: -innerD, a: -Math.PI / 2, length: 2 * innerW },
    { cx: -innerW, cz: innerD, a: -Math.PI, length: 2 * innerD },
  ];
  for (const { cx, cz, a, length } of sides) {
    const nx = Math.cos(a);
    const nz = Math.sin(a);
    const steps = Math.max(1, Math.round(length / sideStep));
    const endX = cx + nx * corner;
    const endZ = cz + nz * corner;
    // direction of travel along this side
    const dx = nz;
    const dz = -nx;
    for (let i = 0; i < steps; i++) {
      const back = length * (1 - i / steps);
      push(endX - dx * back, endZ - dz * back, nx, nz, 0);
    }
    for (let i = 0; i < cornerSteps; i++) {
      const t = i / cornerSteps;
      const angle = a - (t * Math.PI) / 2;
      push(cx + Math.cos(angle) * corner, cz + Math.sin(angle) * corner, Math.cos(angle), Math.sin(angle), Math.sin(t * Math.PI));
    }
  }
  const first = points[0];
  push(first.x, first.z - centerZ, first.nx, first.nz, first.turn);
  return points;
}

/** A stretch of profile with smooth shading: [distance outwards from the contour, height]. */
export type ProfileCurve = readonly (readonly [number, number])[];

/**
 * Sweep the curves around the contour. uv = (distance along the contour,
 * distance along the profile), both in world units times `uvScale`.
 */
export function loft(contour: ContourPoint[], curves: ProfileCurve[], uvScale = 1): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  let v = 0;
  for (const curve of curves) {
    const base = position.length / 3;
    curve.forEach(([r, y], j) => {
      const a = curve[Math.max(0, j - 1)];
      const b = curve[Math.min(curve.length - 1, j + 1)];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const outward = -(b[1] - a[1]) / length;
      const up = (b[0] - a[0]) / length;
      if (j > 0) v += Math.hypot(r - curve[j - 1][0], y - curve[j - 1][1]);
      for (const p of contour) {
        position.push(p.x + p.nx * r, y, p.z + p.nz * r);
        normal.push(p.nx * outward, up, p.nz * outward);
        uv.push(p.s * uvScale, v * uvScale);
      }
    });
    const n = contour.length;
    for (let j = 0; j < curve.length - 1; j++) {
      for (let i = 0; i < n - 1; i++) {
        const p = base + j * n + i;
        index.push(p, p + n, p + 1, p + 1, p + n, p + n + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

/** The flat area inside the contour, at height `y`; uv = world (x, -z) times `uvScale`. */
export function contourFill(contour: ContourPoint[], inset: number, y: number, uvScale = 1): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const add = (x: number, z: number) => {
    position.push(x, y, z);
    normal.push(0, 1, 0);
    uv.push(x * uvScale, -z * uvScale);
  };
  let cx = 0;
  let cz = 0;
  const n = contour.length - 1;
  for (let i = 0; i < n; i++) {
    cx += contour[i].x / n;
    cz += contour[i].z / n;
  }
  add(cx, cz);
  for (const p of contour) add(p.x - p.nx * inset, p.z - p.nz * inset);
  for (let i = 1; i <= n; i++) index.push(0, i, i + 1);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

/** Points of an arc for profiles, angles in degrees (0 = outwards, 90 = up). */
export function arc(cx: number, cy: number, radius: number, from: number, to: number, steps: number): [number, number][] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    return [cx + Math.cos(a) * radius, cy + Math.sin(a) * radius] as [number, number];
  });
}
