// Field -> triangles, with surface nets: one vertex per cell the surface
// passes through, moved onto the surface, so forms come out smooth and
// evenly meshed. Empty space is skipped by halving regions down to small
// blocks; each block is evaluated with a field pruned to what is near it.

import { SURFACE_SIZE, type Bounds, type Field } from './field';

export interface SurfaceMesh {
  positions: Float32Array;
  normals: Float32Array;
  /** SURFACE_SIZE numbers per vertex. */
  surfaces: Float32Array;
  /** How open the surroundings are, 0 (deep crease) .. 1. */
  occlusion: Float32Array;
  indices: Uint32Array;
}

export interface MeshOptions {
  /** Edge length of a cell. */
  cell: number;
  /** Reach of the ambient occlusion, world units. */
  occlusionReach: number;
  /** Other forms that shade this one. */
  occluder?: Field;
}

const BLOCK = 4;
/** Distances are only estimates in places: allow for that before skipping. */
const SAFETY = 1.35;

class Grid {
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
  constructor(readonly bounds: Bounds, readonly cell: number) {
    const count = (i: number) => {
      const cells = Math.ceil((bounds[i + 3] - bounds[i]) / cell) + 3;
      return Math.ceil(cells / BLOCK) * BLOCK;
    };
    this.nx = count(0);
    this.ny = count(1);
    this.nz = count(2);
  }
  /** Positions of grid lines; the grid starts one cell outside the bounds. */
  x(i: number): number {
    return this.bounds[0] + (i - 1.5) * this.cell;
  }
  y(j: number): number {
    return this.bounds[1] + (j - 1.5) * this.cell;
  }
  z(k: number): number {
    return this.bounds[2] + (k - 1.5) * this.cell;
  }
}

interface Block {
  i: number;
  j: number;
  k: number;
  field: Field;
}

/** Blocks the surface may pass through, each with its own pruned field. */
function findBlocks(field: Field, grid: Grid): Block[] {
  const blocks: Block[] = [];
  let size = BLOCK;
  while (size < Math.max(grid.nx, grid.ny, grid.nz)) size *= 2;
  const visit = (f: Field, i: number, j: number, k: number, n: number) => {
    if (i >= grid.nx || j >= grid.ny || k >= grid.nz) return;
    const half = (n * grid.cell) / 2;
    const x = grid.x(i) + half, y = grid.y(j) + half, z = grid.z(k) + half;
    const reach = half * Math.sqrt(3) + grid.cell;
    if (Math.abs(f.at(x, y, z)) > reach * SAFETY) return;
    const local = f.prune(x, y, z, reach * SAFETY);
    if (n === BLOCK) {
      blocks.push({ i, j, k, field: local });
      return;
    }
    const m = n / 2;
    for (let c = 0; c < 8; c++) visit(local, i + (c & 1 ? m : 0), j + (c & 2 ? m : 0), k + (c & 4 ? m : 0), m);
  };
  visit(field, 0, 0, 0, size);
  return blocks;
}

class GrowingArray {
  data = new Float32Array(3 * 8192);
  length = 0;
  push3(x: number, y: number, z: number): void {
    if (this.length + 3 > this.data.length) {
      const bigger = new Float32Array(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    this.data[this.length++] = x;
    this.data[this.length++] = y;
    this.data[this.length++] = z;
  }
}

/** Unit gradient of the field, from four samples. */
function gradient(f: Field, x: number, y: number, z: number, e: number, out: Float64Array): void {
  const a = f.at(x + e, y - e, z - e), b = f.at(x - e, y - e, z + e);
  const c = f.at(x - e, y + e, z - e), d = f.at(x + e, y + e, z + e);
  const gx = a - b - c + d, gy = -a - b + c + d, gz = -a + b - c + d;
  const l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
  out[0] = gx / l;
  out[1] = gy / l;
  out[2] = gz / l;
}

/**
 * A generator so that the main thread can take breaks (it yields every few
 * thousand evaluations); the worker simply runs it to the end.
 */
export function* meshField(field: Field, bounds: Bounds, options: MeshOptions): Generator<void, SurfaceMesh> {
  const { cell } = options;
  const grid = new Grid(bounds, cell);
  const blocks = findBlocks(field, grid);
  yield;

  const sx = grid.nx + 1, sxy = sx * (grid.ny + 1);
  const values = new Float32Array(sxy * (grid.nz + 1)).fill(NaN);
  for (let b = 0; b < blocks.length; b++) {
    const { i, j, k, field: f } = blocks[b];
    for (let dk = 0; dk <= BLOCK; dk++) {
      const z = grid.z(k + dk);
      for (let dj = 0; dj <= BLOCK; dj++) {
        const y = grid.y(j + dj);
        let at = i + (j + dj) * sx + (k + dk) * sxy;
        for (let di = 0; di <= BLOCK; di++, at++) {
          if (values[at] !== values[at]) values[at] = f.at(grid.x(i + di), y, z);
        }
      }
    }
    if ((b & 63) === 63) yield;
  }

  // One vertex per crossed cell, at the mean of its edge crossings
  const vertexOf = new Int32Array(values.length).fill(-1);
  const points = new GrowingArray();
  const owner: number[] = [];
  const corner = [0, 1, sx, sx + 1, sxy, sxy + 1, sxy + sx, sxy + sx + 1];
  const edges = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
  const v = new Float64Array(8);
  const g = new Float64Array(3);
  for (let b = 0; b < blocks.length; b++) {
    const { i, j, k, field: f } = blocks[b];
    for (let dk = 0; dk < BLOCK; dk++) {
      for (let dj = 0; dj < BLOCK; dj++) {
        for (let di = 0; di < BLOCK; di++) {
          const at = i + di + (j + dj) * sx + (k + dk) * sxy;
          let inside = 0;
          for (let c = 0; c < 8; c++) {
            v[c] = values[at + corner[c]];
            if (v[c] < 0) inside++;
          }
          if (inside === 0 || inside === 8) continue;
          let x = 0, y = 0, z = 0, n = 0;
          for (let e = 0; e < 24; e += 2) {
            const p = edges[e], q = edges[e + 1];
            if (v[p] < 0 === v[q] < 0) continue;
            const t = v[p] / (v[p] - v[q]);
            x += (p & 1) + ((q & 1) - (p & 1)) * t;
            y += ((p >> 1) & 1) + (((q >> 1) & 1) - ((p >> 1) & 1)) * t;
            z += (p >> 2) + ((q >> 2) - (p >> 2)) * t;
            n++;
          }
          let px = grid.x(i + di) + (x / n) * cell;
          let py = grid.y(j + dj) + (y / n) * cell;
          let pz = grid.z(k + dk) + (z / n) * cell;
          // The mean lies slightly under curved surfaces: step onto it
          for (let s = 0; s < 2; s++) {
            const d = Math.max(-0.5 * cell, Math.min(0.5 * cell, f.at(px, py, pz)));
            if (Math.abs(d) < 1e-4) break;
            gradient(f, px, py, pz, cell * 0.3, g);
            px -= g[0] * d;
            py -= g[1] * d;
            pz -= g[2] * d;
          }
          vertexOf[at] = points.length / 3;
          points.push3(px, py, pz);
          owner.push(b);
        }
      }
    }
    if ((b & 63) === 63) yield;
  }

  const count = points.length / 3;
  const positions = points.data.slice(0, points.length);
  const indices: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    // Split along the shorter diagonal: rounder forms
    const ac = squared(positions, a, c), bd = squared(positions, b, d);
    const t = ac < bd ? [a, b, c, a, c, d] : [b, c, d, b, d, a];
    if (flip) indices.push(t[0], t[2], t[1], t[3], t[5], t[4]);
    else indices.push(...t);
  };
  for (const { i, j, k } of blocks) {
    for (let dk = 0; dk < BLOCK; dk++) {
      for (let dj = 0; dj < BLOCK; dj++) {
        for (let di = 0; di < BLOCK; di++) {
          const at = i + di + (j + dj) * sx + (k + dk) * sxy;
          if (vertexOf[at] < 0 && !(values[at] === values[at])) continue;
          const s = values[at] < 0;
          // The three grid edges that start at this corner, each shared by four cells
          if (j + dj > 0 && k + dk > 0 && s !== values[at + 1] < 0) {
            quad(vertexOf[at], vertexOf[at - sx], vertexOf[at - sx - sxy], vertexOf[at - sxy], !s);
          }
          if (i + di > 0 && k + dk > 0 && s !== values[at + sx] < 0) {
            quad(vertexOf[at], vertexOf[at - sxy], vertexOf[at - sxy - 1], vertexOf[at - 1], !s);
          }
          if (i + di > 0 && j + dj > 0 && s !== values[at + sxy] < 0) {
            quad(vertexOf[at], vertexOf[at - 1], vertexOf[at - 1 - sx], vertexOf[at - sx], !s);
          }
        }
      }
    }
  }
  yield;

  const normals = new Float32Array(count * 3);
  const surfaces = new Float32Array(count * SURFACE_SIZE);
  const open = new Float32Array(count);
  const surface = new Float64Array(SURFACE_SIZE);
  const around = options.occluder ?? field;
  const reach = options.occlusionReach;
  const half = (BLOCK * cell) / 2;
  let shade = around;
  let shadeOf = -1;
  for (let n = 0; n < count; n++) {
    const block = blocks[owner[n]];
    const f = block.field;
    if (owner[n] !== shadeOf) {
      // Vertices come block by block: keep only what can shade this one
      shadeOf = owner[n];
      shade = around.prune(grid.x(block.i) + half, grid.y(block.j) + half, grid.z(block.k) + half, half * 1.8 + reach);
    }
    const x = positions[n * 3], y = positions[n * 3 + 1], z = positions[n * 3 + 2];
    gradient(f, x, y, z, cell * 0.45, g);
    normals.set(g, n * 3);
    f.surface(x, y, z, surface);
    surfaces.set(surface, n * SURFACE_SIZE);
    open[n] = openness(shade, x, y, z, g, reach);
    if ((n & 511) === 511) yield;
  }
  smoothOverEdges(open, indices);
  return { positions, normals, surfaces, occlusion: open, indices: Uint32Array.from(indices) };
}

function squared(p: Float32Array, a: number, b: number): number {
  const x = p[a * 3] - p[b * 3], y = p[a * 3 + 1] - p[b * 3 + 1], z = p[a * 3 + 2] - p[b * 3 + 2];
  return x * x + y * y + z * z;
}

/** Walks away from the surface; where the field grows slower than the walk, something is near. */
function openness(f: Field, x: number, y: number, z: number, n: Float64Array, reach: number): number {
  // Stretched forms grow slower than a true distance even in the open
  const e = reach * 0.02;
  const slope = Math.min(1, Math.max(0.25, (f.at(x + n[0] * e, y + n[1] * e, z + n[2] * e) - f.at(x, y, z)) / e));
  let blocked = 0;
  let weight = 1;
  let total = 0;
  for (let s = 1; s <= 5; s++) {
    const t = reach * (s / 5) ** 1.6;
    const d = f.at(x + n[0] * t, y + n[1] * t, z + n[2] * t);
    blocked += weight * Math.min(1, Math.max(0, 1 - d / (t * slope)));
    total += weight;
    weight *= 0.8;
  }
  return 1 - blocked / total;
}

/** Takes the grain out of a per-vertex value by averaging with the neighbours. */
function smoothOverEdges(values: Float32Array, indices: number[]): void {
  const sum = new Float32Array(values.length);
  const count = new Float32Array(values.length);
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    sum[a] += values[b] + values[c];
    sum[b] += values[a] + values[c];
    sum[c] += values[a] + values[b];
    count[a] += 2;
    count[b] += 2;
    count[c] += 2;
  }
  for (let n = 0; n < values.length; n++) if (count[n]) values[n] = values[n] * 0.4 + (sum[n] / count[n]) * 0.6;
}
