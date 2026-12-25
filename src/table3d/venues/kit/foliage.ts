// Leaves, lemons and blossom: shapes shared by the sets and by the props on
// the table. Each is built around its own origin, where it is fixed to the twig.

import { BufferAttribute, BufferGeometry, CatmullRomCurve3, LatheGeometry, Vector2, Vector3 } from 'three';

export interface LeafOptions {
  /** Half the width, as a fraction of the length. */
  half: number;
  /** How far the tip hangs below the stalk. */
  droop: number;
  /** How far the edges rise above the midrib. */
  fold: number;
  steps: number;
  /** Rows between the midrib and the edge. */
  rows?: number;
  /** Ripples along the edge. */
  wave?: number;
}

/** A pointed leaf, 1 long: grows along +x from the origin, its upper side faces +y. The midrib is paler. */
export function leafGeometry({ half, droop, fold, steps, rows = 1, wave = 0 }: LeafOptions): BufferGeometry {
  const across = rows * 2 + 1;
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    // widest a little before the middle, drawn out to a point
    const width = half * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.82)), 0.8);
    for (let j = 0; j < across; j++) {
      const side = j / rows - 1;
      const w = side * width;
      const ripple = wave * Math.sin(t * 19 + (side > 0 ? 0 : 1.7)) * Math.abs(side) * width;
      position.push(t, fold * Math.abs(w) - droop * t * t + ripple, w);
      const shade = j === rows ? 1.35 : 0.92 + 0.08 * Math.abs(side);
      color.push(shade, shade, shade * 0.95);
      if (i > 0 && j > 0) {
        const p = i * across + j;
        const below = p - across;
        index.push(below - 1, below, p - 1, p - 1, below, p);
      }
    }
  }
  return assemble(position, color, index);
}

/** The papery flower of a bougainvillea: three bracts around a cream dot, about 1 across, facing +y. */
export function bractGeometry(): BufferGeometry {
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const base = position.length / 3;
    for (const [x, y, z, shade] of [[0.04, 0, 0, 0.7], [0.26, 0.2, 0.24, 1], [0.3, 0.12, 0, 0.85], [0.26, 0.2, -0.24, 1], [0.56, 0.24, 0, 1.15]] as const) {
      position.push(x * c - z * s, y, x * s + z * c);
      color.push(shade, shade, shade);
    }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3, base + 1, base + 4, base + 2, base + 2, base + 4, base + 3);
  }
  return assemble(position, color, index);
}

/** Outline of an Amalfi lemon (radius, height): long, with a broad nipple; it hangs from the origin, about 1.3 long and 0.9 thick. */
const LEMON: readonly (readonly [number, number])[] = [
  [0.03, 0], [0.1, -0.012], [0.17, -0.06], [0.33, -0.22], [0.43, -0.42], [0.455, -0.62], [0.4, -0.84], [0.26, -1.03], [0.15, -1.14], [0.12, -1.21], [0.075, -1.28], [0, -1.3],
];

export function lemonGeometry(segments: number, smooth: number): BufferGeometry {
  const curve = new CatmullRomCurve3(LEMON.map(([r, y]) => new Vector3(r, y, 0)), false, 'centripetal');
  const outline = curve.getPoints((LEMON.length - 1) * smooth).map((p) => new Vector2(Math.max(0, p.x), p.y));
  // a lathe's faces look outwards when its outline runs upwards
  return new LatheGeometry(outline.reverse(), segments);
}

function assemble(position: number[], color: number[], index: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(color), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
