// Fewer triangles for the same form. The mesher (mesher.ts) makes them all of
// one size, as small as the finest detail wants them; on a cheek or a sleeve
// most of them say nothing. Here one point after the other moves onto a
// neighbour, as long as the surface, its colours and its shading stay within
// a fraction of a pixel of what they were (quadric error metrics, with the
// colours and normals as in Hoppe's "New quadric metric").
//
// No point is made or moved for good: those that stay are points of the
// original, with their colours, bones and morphs.

import type { SculptResult } from './job';

/** Both in world units. The figure's pixels are about 0.012 wide at the lowest quality on a phone, and 0.0105 at medium. */
export interface Trim {
  /** How far the surface may be off. 0: it stays as it is. */
  error: number;
  /** The same for a second, coarser form that only casts the shadow. */
  shadow: number;
}

/** What a tier leaves out. */
export interface TrimSpec extends Trim {
  /** How far a surface with thin dark seams may be off (`seams` in sculptor.ts), if that is less: a seam shows every step. */
  seams?: number;
}

/** What only casts a shadow: no colours, no morphs. */
export interface ShadowForm {
  positions: Float32Array;
  indices: Uint32Array;
  skinIndex: Uint8Array | null;
  skinWeight: Float32Array | null;
}

/** What a full step of a colour (0..1, as the eye sees it), of a unit normal, or of a bone's share is worth in world units. */
const WORTH = { color: 0.05, open: 0.022, normal: 0.022, matter: 0.02, bone: 0.02, morph: 0.2 } as const;
/** Colour (3), how open it lies (1), normal (3). */
const LOOKS = 7;
/** Numbers of a vertex: the squared distance to its planes; the same for its looks. */
const PLANES = 11;
const PLAIN = 10 + LOOKS * 4;
/** The best steps come first: the limit rises over so many rounds. */
const ROUNDS = 7;
const MOST_ROUNDS = 24;
/** A triangle may turn by no more than this (cosine). */
const TURN = 0.3;

/** How a point looks, in world units (WORTH). */
function looksOf(mesh: SculptResult): Float32Array {
  const count = mesh.positions.length / 3;
  const looks = new Float32Array(count * LOOKS);
  for (let v = 0; v < count; v++) {
    for (let c = 0; c < 3; c++) looks[v * LOOKS + c] = Math.sqrt(mesh.colors[v * 4 + c] / 65535) * WORTH.color;
    looks[v * LOOKS + 3] = (mesh.colors[v * 4 + 3] / 65535) * WORTH.open;
    for (let c = 0; c < 3; c++) looks[v * LOOKS + 4 + c] = mesh.normals[v * 3 + c] * WORTH.normal;
  }
  return looks;
}

/** What a step from one point to another costs besides: matter, bones and morphs jump there. */
function jump(mesh: SculptResult, looks: boolean): (v: number, u: number) => number {
  const { surfaceA, surfaceB, skinIndex, skinWeight } = mesh;
  const count = mesh.positions.length / 3;
  const morphs = looks ? mesh.morphs.map((m) => m.positions) : [];
  // Most morphs move only a few of the points: which ones, a bit for each morph
  const moved = new Int32Array(morphs.length ? count : 0);
  morphs.forEach((p, m) => {
    for (let v = 0, i = 0; v < count; v++, i += 3) if (p[i] !== 0 || p[i + 1] !== 0 || p[i + 2] !== 0) moved[v] |= 1 << m % 32;
  });
  return (v, u) => {
    let cost = 0;
    if (skinIndex && skinWeight) {
      let same = 0;
      for (let a = v * 4; a < v * 4 + 4; a++) {
        if (skinWeight[a] === 0) continue;
        for (let b = u * 4; b < u * 4 + 4; b++) if (skinIndex[a] === skinIndex[b]) same += Math.min(skinWeight[a], skinWeight[b]);
      }
      cost += ((1 - same) * WORTH.bone) ** 2;
    }
    if (!looks) return cost;
    let matter = 0;
    for (let c = 0; c < 4; c++) {
      matter += (surfaceA[v * 4 + c] - surfaceA[u * 4 + c]) ** 2 + (surfaceB[v * 4 + c] - surfaceB[u * 4 + c]) ** 2;
    }
    cost += (matter / 65025) * WORTH.matter ** 2;
    const either = morphs.length ? moved[v] | moved[u] : 0;
    if (either === 0) return cost;
    for (let m = 0; m < morphs.length; m++) {
      if (!(either & (1 << m % 32))) continue;
      const p = morphs[m];
      const x = p[v * 3] - p[u * 3], y = p[v * 3 + 1] - p[u * 3 + 1], z = p[v * 3 + 2] - p[u * 3 + 2];
      cost += (x * x + y * y + z * z) * WORTH.morph ** 2;
    }
    return cost;
  };
}

/** The triangles that are left, between points of the same numbers. */
function* collapse(mesh: SculptResult, error: number, seen: boolean): Generator<void, Uint32Array> {
  const p = mesh.positions;
  const count = p.length / 3;
  let indices = mesh.indices.slice();
  const planes = new Float64Array(count * PLANES);
  const looks = seen ? looksOf(mesh) : null;
  const plain = looks && new Float64Array(count * PLAIN);
  measure(p, looks, indices, planes, plain);
  yield;

  const jumps = jump(mesh, seen);
  const target = new Int32Array(count);
  const price = new Float64Array(count);
  const remap = new Uint32Array(count);
  const locked = new Uint8Array(count);
  const mark = new Int32Array(count).fill(-1);
  const first = new Uint32Array(count + 1);
  let around = new Uint32Array(indices.length);

  for (let round = 0; round < MOST_ROUNDS; round++) {
    const share = Math.min(1, (round + 1) / ROUNDS);
    const limit = (error * share) ** 2;
    // The triangles around each point
    first.fill(0);
    for (let i = 0; i < indices.length; i++) first[indices[i] + 1]++;
    for (let v = 0; v < count; v++) first[v + 1] += first[v];
    if (around.length > indices.length) around = around.subarray(0, indices.length);
    const fill = first.slice(0, count);
    for (let i = 0; i < indices.length; i++) around[fill[indices[i]]++] = (i / 3) | 0;

    // The cheapest step of each point
    price.fill(Infinity);
    for (let i = 0; i < indices.length; i += 3) {
      for (let e = 0; e < 3; e++) {
        const v = indices[i + e], u = indices[i + ((e + 1) % 3)];
        let cost = distance(planes, v, p, u);
        if (cost >= limit || cost >= price[v]) continue;
        if (plain && looks) cost += difference(plain, planes, v, p, looks, u);
        if (cost >= limit || cost >= price[v]) continue;
        cost += jumps(v, u);
        if (cost >= limit || cost >= price[v]) continue;
        price[v] = cost;
        target[v] = u;
      }
    }
    yield;
    const steps: number[] = [];
    for (let v = 0; v < count; v++) if (price[v] < limit) steps.push(v);
    steps.sort((a, b) => price[a] - price[b]);

    for (let v = 0; v < count; v++) remap[v] = v;
    locked.fill(0);
    let taken = 0;
    for (const v of steps) {
      const u = target[v];
      if (locked[v] || locked[u] || !fits(v, u)) continue;
      remap[v] = u;
      locked[v] = locked[u] = 1;
      add(planes, PLANES, u, v);
      if (plain) add(plain, PLAIN, u, v);
      taken++;
    }
    let kept = 0;
    for (let i = 0; i < indices.length; i += 3) {
      const a = remap[indices[i]], b = remap[indices[i + 1]], c = remap[indices[i + 2]];
      if (a === b || b === c || c === a) continue;
      indices[kept++] = a;
      indices[kept++] = b;
      indices[kept++] = c;
    }
    indices = indices.subarray(0, kept);
    yield;
    if (share === 1 && taken < steps.length * 0.02 + 1) break;
  }
  return indices.slice();

  /** Whether the mesh stays whole, and no triangle turns over, if v goes to u. */
  function fits(v: number, u: number): boolean {
    for (let t = first[u]; t < first[u + 1]; t++) {
      for (let c = 0; c < 3; c++) mark[remap[indices[around[t] * 3 + c]]] = u;
    }
    let shared = 0;
    for (let t = first[v]; t < first[v + 1]; t++) {
      const i = around[t] * 3;
      // The two other corners, in order
      const e = indices[i] === v ? 0 : indices[i + 1] === v ? 1 : 2;
      const x = remap[indices[i + ((e + 1) % 3)]], y = remap[indices[i + ((e + 2) % 3)]];
      if (x === y || x === v || y === v) continue;
      // Every neighbour is the first of the two once, in a closed fan
      if (x !== u && mark[x] === u) shared++;
      if (x === u || y === u) continue;
      if (turns(v, u, x, y)) {
        unmark(u);
        return false;
      }
    }
    unmark(u);
    return shared === 2;
  }

  function unmark(u: number): void {
    for (let t = first[u]; t < first[u + 1]; t++) {
      for (let c = 0; c < 3; c++) mark[remap[indices[around[t] * 3 + c]]] = -1;
    }
  }

  function turns(v: number, u: number, x: number, y: number): boolean {
    const ax = p[x * 3], ay = p[x * 3 + 1], az = p[x * 3 + 2];
    const ex = p[y * 3] - ax, ey = p[y * 3 + 1] - ay, ez = p[y * 3 + 2] - az;
    const vx = p[v * 3] - ax, vy = p[v * 3 + 1] - ay, vz = p[v * 3 + 2] - az;
    const ux = p[u * 3] - ax, uy = p[u * 3 + 1] - ay, uz = p[u * 3 + 2] - az;
    const nx = ey * vz - ez * vy, ny = ez * vx - ex * vz, nz = ex * vy - ey * vx;
    const mx = ey * uz - ez * uy, my = ez * ux - ex * uz, mz = ex * uy - ey * ux;
    return nx * mx + ny * my + nz * mz <= TURN * Math.sqrt((nx * nx + ny * ny + nz * nz) * (mx * mx + my * my + mz * mz));
  }
}

function add(rows: Float64Array, size: number, to: number, from: number): void {
  for (let i = 0; i < size; i++) rows[to * size + i] += rows[from * size + i];
}

/** Fills in the planes of every point, and how its looks change along them. */
function measure(p: Float32Array, looks: Float32Array | null, indices: Uint32Array, planes: Float64Array, plain: Float64Array | null): void {
  const plane = new Float64Array(PLANES), row = new Float64Array(PLAIN);
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    const px = p[a * 3], py = p[a * 3 + 1], pz = p[a * 3 + 2];
    const ex = p[b * 3] - px, ey = p[b * 3 + 1] - py, ez = p[b * 3 + 2] - pz;
    const fx = p[c * 3] - px, fy = p[c * 3 + 1] - py, fz = p[c * 3 + 2] - pz;
    let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
    const twice = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (twice < 1e-12) continue;
    nx /= twice;
    ny /= twice;
    nz /= twice;
    const w = twice / 2;
    const d = -(nx * px + ny * py + nz * pz);
    plane.set([w * nx * nx, w * ny * ny, w * nz * nz, w * nx * ny, w * nx * nz, w * ny * nz, w * nx * d, w * ny * d, w * nz * d, w * d * d, w]);
    for (const v of [a, b, c]) for (let k = 0; k < PLANES; k++) planes[v * PLANES + k] += plane[k];
    if (!looks || !plain) continue;
    // Each look as a linear function on the triangle: g . p + h
    const ee = ex * ex + ey * ey + ez * ez, ef = ex * fx + ey * fy + ez * fz, ff = fx * fx + fy * fy + fz * fz;
    const det = ee * ff - ef * ef;
    if (det < 1e-18) continue;
    row.fill(0);
    for (let k = 0; k < LOOKS; k++) {
      const s = looks[a * LOOKS + k], s1 = looks[b * LOOKS + k] - s, s2 = looks[c * LOOKS + k] - s;
      const along = (s1 * ff - s2 * ef) / det, across = (s2 * ee - s1 * ef) / det;
      const gx = along * ex + across * fx, gy = along * ey + across * fy, gz = along * ez + across * fz;
      const h = s - (gx * px + gy * py + gz * pz);
      row[0] += w * gx * gx;
      row[1] += w * gy * gy;
      row[2] += w * gz * gz;
      row[3] += w * gx * gy;
      row[4] += w * gx * gz;
      row[5] += w * gy * gz;
      row[6] += w * gx * h;
      row[7] += w * gy * h;
      row[8] += w * gz * h;
      row[9] += w * h * h;
      const at = 10 + k * 4;
      row[at] = w * gx;
      row[at + 1] = w * gy;
      row[at + 2] = w * gz;
      row[at + 3] = w * h;
    }
    for (const v of [a, b, c]) for (let k = 0; k < PLAIN; k++) plain[v * PLAIN + k] += row[k];
  }
}

const quadratic = (q: Float64Array, at: number, x: number, y: number, z: number): number =>
  x * x * q[at] + y * y * q[at + 1] + z * z * q[at + 2] + 2 * (x * y * q[at + 3] + x * z * q[at + 4] + y * z * q[at + 5])
  + 2 * (x * q[at + 6] + y * q[at + 7] + z * q[at + 8]) + q[at + 9];

/** Mean square of the distance from u to the planes that v stands for. */
function distance(planes: Float64Array, v: number, p: Float32Array, u: number): number {
  const at = v * PLANES;
  return Math.max(0, quadratic(planes, at, p[u * 3], p[u * 3 + 1], p[u * 3 + 2])) / (planes[at + 10] || 1e-12);
}

/** Mean square by which u looks different from what v stands for. */
function difference(plain: Float64Array, planes: Float64Array, v: number, p: Float32Array, looks: Float32Array, u: number): number {
  const x = p[u * 3], y = p[u * 3 + 1], z = p[u * 3 + 2];
  const at = v * PLAIN, w = planes[v * PLANES + 10] || 1e-12;
  let sum = quadratic(plain, at, x, y, z);
  for (let k = 0; k < LOOKS; k++) {
    const s = looks[u * LOOKS + k], g = at + 10 + k * 4;
    sum += s * (s * w - 2 * (plain[g] * x + plain[g + 1] * y + plain[g + 2] * z + plain[g + 3]));
  }
  return Math.max(0, sum) / w;
}

type Numbers = Float32Array | Uint16Array | Uint8Array;

/** The points that the triangles still use, in the order in which they come up, which is how a chip likes them. */
function order(count: number, indices: Uint32Array): { kept: Uint32Array; indices: Uint32Array } {
  const place = new Int32Array(count).fill(-1);
  const kept = new Uint32Array(count);
  let next = 0;
  const renamed = indices.map((v) => {
    if (place[v] < 0) {
      place[v] = next;
      kept[next++] = v;
    }
    return place[v];
  });
  return { kept: kept.slice(0, next), indices: renamed };
}

function pick<T extends Numbers>(from: T, size: number, kept: Uint32Array): T {
  const out = new (from.constructor as new (length: number) => T)(kept.length * size);
  for (let i = 0; i < kept.length; i++) for (let c = 0; c < size; c++) out[i * size + c] = from[kept[i] * size + c];
  return out;
}

/** The same part with fewer triangles, and the form that casts its shadow. */
export function* simplify(mesh: SculptResult, trim: Trim): Generator<void, SculptResult> {
  const count = mesh.positions.length / 3;
  const { kept, indices } = order(count, trim.error > 0 ? yield* collapse(mesh, trim.error, true) : mesh.indices);
  const some = <T extends Numbers>(from: T, size: number): T => pick(from, size, kept);
  const result: SculptResult = {
    positions: some(mesh.positions, 3),
    normals: some(mesh.normals, 3),
    indices,
    colors: some(mesh.colors, 4),
    surfaceA: some(mesh.surfaceA, 4),
    surfaceB: some(mesh.surfaceB, 4),
    skinIndex: mesh.skinIndex && some(mesh.skinIndex, 4),
    skinWeight: mesh.skinWeight && some(mesh.skinWeight, 4),
    morphs: mesh.morphs.map((m) => ({ name: m.name, positions: some(m.positions, 3), normals: some(m.normals, 3) })),
    shadow: null,
  };
  yield;
  const coarse = order(kept.length, yield* collapse(result, trim.shadow, false));
  result.shadow = {
    positions: pick(result.positions, 3, coarse.kept),
    indices: coarse.indices,
    skinIndex: result.skinIndex && pick(result.skinIndex, 4, coarse.kept),
    skinWeight: result.skinWeight && pick(result.skinWeight, 4, coarse.kept),
  };
  return result;
}
