// Turns the plain description of a shape (sdf.ts) into something that can be
// evaluated fast: distance and surface at a point. Runs in the worker.
//
// prune() is what makes meshing quick: for a small region it returns an
// equivalent field without the parts that are too far away to matter there.

import { noise3 } from './noise';
import { SURFACE_DEFAULT, type Displacement, type PackedStroke, type SdfNode, type Surface, type Vec3 } from './sdf';

/** r, g, b (linear), then the amounts of Surface in this order. */
export const SURFACE_FIELDS = ['roughness', 'fuzz', 'felt', 'weave', 'fleck', 'metal', 'scatter', 'glow'] as const;
export const SURFACE_SIZE = 3 + SURFACE_FIELDS.length;
export type SurfaceVector = Float64Array;

/** One sRGB channel (0..255) as linear light. */
const linear = (byte: number): number => {
  const c = byte / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** NaN marks what a partial surface leaves alone. */
function surfaceVector(surface: Partial<Surface>): SurfaceVector {
  const out = new Float64Array(SURFACE_SIZE).fill(NaN);
  if (surface.color !== undefined) {
    out[0] = linear((surface.color >> 16) & 255);
    out[1] = linear((surface.color >> 8) & 255);
    out[2] = linear(surface.color & 255);
  }
  SURFACE_FIELDS.forEach((key, i) => {
    const value = surface[key];
    if (value !== undefined) out[3 + i] = value;
  });
  return out;
}

const PLAIN = surfaceVector(SURFACE_DEFAULT);

export abstract class Field {
  /** Signed distance (or a little less), negative inside. */
  abstract at(x: number, y: number, z: number): number;
  /** Distance, with the surface there written to `out`. */
  abstract surface(x: number, y: number, z: number, out: SurfaceVector): number;
  /** The same field within `r` of a point, without what cannot matter there. */
  abstract prune(x: number, y: number, z: number, r: number): Field;
}

abstract class Primitive extends Field {
  constructor(private readonly skin: SurfaceVector) {
    super();
  }
  surface(x: number, y: number, z: number, out: SurfaceVector): number {
    out.set(this.skin);
    return this.at(x, y, z);
  }
  prune(): Field {
    return this;
  }
}

class Ellipsoid extends Primitive {
  private readonly ix: number;
  private readonly iy: number;
  private readonly iz: number;
  private readonly least: number;
  private readonly round: boolean;
  constructor(skin: SurfaceVector, r: Vec3) {
    super(skin);
    this.ix = 1 / r[0];
    this.iy = 1 / r[1];
    this.iz = 1 / r[2];
    this.least = Math.min(...r);
    this.round = r[0] === r[1] && r[1] === r[2];
  }
  at(x: number, y: number, z: number): number {
    if (this.round) return Math.sqrt(x * x + y * y + z * z) - this.least;
    const ax = x * this.ix, ay = y * this.iy, az = z * this.iz;
    const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
    const bx = ax * this.ix, by = ay * this.iy, bz = az * this.iz;
    const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
    if (k1 < 1e-9) return -this.least;
    const d = (k0 * (k0 - 1)) / k1;
    // Inside, the estimate can claim more depth than there is
    return d < 0 ? Math.max(d, (k0 - 1) * this.least) : d;
  }
}

class Limb extends Primitive {
  private readonly dx: number;
  private readonly dy: number;
  private readonly dz: number;
  private readonly inv: number;
  constructor(skin: SurfaceVector, private readonly a: Vec3, b: Vec3, private readonly ra: number, private readonly rb: number) {
    super(skin);
    this.dx = b[0] - a[0];
    this.dy = b[1] - a[1];
    this.dz = b[2] - a[2];
    this.inv = 1 / Math.max(1e-9, this.dx * this.dx + this.dy * this.dy + this.dz * this.dz);
  }
  at(x: number, y: number, z: number): number {
    const px = x - this.a[0], py = y - this.a[1], pz = z - this.a[2];
    let t = (px * this.dx + py * this.dy + pz * this.dz) * this.inv;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = px - this.dx * t, qy = py - this.dy * t, qz = pz - this.dz * t;
    return Math.sqrt(qx * qx + qy * qy + qz * qz) - (this.ra + (this.rb - this.ra) * t);
  }
}

class Tube extends Primitive {
  constructor(skin: SurfaceVector, private readonly s: Float64Array) {
    super(skin);
  }
  at(x: number, y: number, z: number): number {
    const s = this.s;
    let best = Infinity;
    for (let i = 0; i + 7 < s.length; i += 4) {
      const px = x - s[i], py = y - s[i + 1], pz = z - s[i + 2];
      const dx = s[i + 4] - s[i], dy = s[i + 5] - s[i + 1], dz = s[i + 6] - s[i + 2];
      let t = (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz + 1e-12);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = px - dx * t, qy = py - dy * t, qz = pz - dz * t;
      const d = Math.sqrt(qx * qx + qy * qy + qz * qz) - (s[i + 3] + (s[i + 7] - s[i + 3]) * t);
      if (d < best) best = d;
    }
    return best;
  }
}

class Box extends Primitive {
  constructor(skin: SurfaceVector, private readonly half: Vec3, private readonly round: number) {
    super(skin);
  }
  at(x: number, y: number, z: number): number {
    const r = this.round;
    const qx = Math.abs(x) - this.half[0] + r, qy = Math.abs(y) - this.half[1] + r, qz = Math.abs(z) - this.half[2] + r;
    const ox = qx > 0 ? qx : 0, oy = qy > 0 ? qy : 0, oz = qz > 0 ? qz : 0;
    return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0) - r;
  }
}

class Torus extends Primitive {
  constructor(skin: SurfaceVector, private readonly ring: number, private readonly tube: number) {
    super(skin);
  }
  at(x: number, y: number, z: number): number {
    const q = Math.sqrt(x * x + z * z) - this.ring;
    return Math.sqrt(q * q + y * y) - this.tube;
  }
}

class Plane extends Primitive {
  constructor(skin: SurfaceVector, private readonly n: Vec3, private readonly offset: number) {
    super(skin);
  }
  at(x: number, y: number, z: number): number {
    return x * this.n[0] + y * this.n[1] + z * this.n[2] - this.offset;
  }
}

/** Distance to a closed outline of x, y pairs; edges lying on the axis can be left out. */
function outlineDistance(v: Float64Array, x: number, y: number, skipAxis: boolean): number {
  let best = Infinity;
  let inside = false;
  const n = v.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const xi = v[i], yi = v[i + 1], xj = v[j], yj = v[j + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    if (skipAxis && xi < 1e-6 && xj < 1e-6) continue;
    const ex = xj - xi, ey = yj - yi, wx = x - xi, wy = y - yi;
    let t = (wx * ex + wy * ey) / (ex * ex + ey * ey + 1e-12);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const bx = wx - ex * t, by = wy - ey * t;
    const d = bx * bx + by * by;
    if (d < best) best = d;
  }
  return inside ? -Math.sqrt(best) : Math.sqrt(best);
}

class Slab extends Primitive {
  constructor(
    skin: SurfaceVector, private readonly outline: Float64Array, private readonly half: number, private readonly round: number,
  ) {
    super(skin);
  }
  at(x: number, y: number, z: number): number {
    const a = outlineDistance(this.outline, x, y, false) + this.round;
    const b = Math.abs(z) - this.half + this.round;
    const ox = a > 0 ? a : 0, oy = b > 0 ? b : 0;
    return Math.min(Math.max(a, b), 0) + Math.sqrt(ox * ox + oy * oy) - this.round;
  }
}

class Lathe extends Primitive {
  constructor(skin: SurfaceVector, private readonly outline: Float64Array, private readonly round: number) {
    super(skin);
  }
  at(x: number, y: number, z: number): number {
    return outlineDistance(this.outline, Math.sqrt(x * x + z * z), y, true) - this.round;
  }
}

/** See loft() in sdf.ts: a superellipsoid whose axes change with the height. */
class Loft extends Primitive {
  private readonly last: number;
  constructor(skin: SurfaceVector, private readonly half: number, private readonly power: number, private readonly rows: Float64Array) {
    super(skin);
    this.last = rows.length / 4 - 1;
  }
  at(x: number, y: number, z: number): number {
    const { half, power, rows, last } = this;
    // Catmull-Rom between the rows: value and slope of width, front, back and centre
    const s = Math.min(1, Math.max(0, (y / half + 1) / 2)) * last;
    const i = Math.min(last - 1, Math.floor(s));
    const t = s - i;
    const r0 = Math.max(0, i - 1) * 4, r1 = i * 4, r2 = r1 + 4, r3 = Math.min(last, i + 2) * 4;
    const perY = y > -half && y < half ? last / (2 * half) : 0;
    const w0 = ((2 - t) * t - 1) * t * 0.5, w1 = ((3 * t - 5) * t * t + 2) * 0.5, w2 = ((4 - 3 * t) * t + 1) * t * 0.5, w3 = (t - 1) * t * t * 0.5;
    const s0 = ((4 - 3 * t) * t - 1) * 0.5 * perY, s1 = (9 * t - 10) * t * 0.5 * perY, s2 = ((8 - 9 * t) * t + 1) * 0.5 * perY, s3 = (3 * t - 2) * t * 0.5 * perY;
    const width = rows[r0] * w0 + rows[r1] * w1 + rows[r2] * w2 + rows[r3] * w3;
    const widthY = rows[r0] * s0 + rows[r1] * s1 + rows[r2] * s2 + rows[r3] * s3;
    const centre = rows[r0 + 3] * w0 + rows[r1 + 3] * w1 + rows[r2 + 3] * w2 + rows[r3 + 3] * w3;
    const centreY = rows[r0 + 3] * s0 + rows[r1 + 3] * s1 + rows[r2 + 3] * s2 + rows[r3 + 3] * s3;
    const side = z >= centre ? 1 : 2;
    const depth = rows[r0 + side] * w0 + rows[r1 + side] * w1 + rows[r2 + side] * w2 + rows[r3 + side] * w3;
    const depthY = rows[r0 + side] * s0 + rows[r1 + side] * s1 + rows[r2 + side] * s2 + rows[r3 + side] * s3;

    const a = Math.abs(x) / width, b = Math.abs(y) / half, c = Math.abs(z - centre) / depth;
    const a1 = a ** (power - 1), b1 = b ** (power - 1), c1 = c ** (power - 1);
    const sum = a1 * a + b1 * b + c1 * c;
    if (sum < 1e-9) return -Math.min(width, half, depth);
    const q = sum ** (1 / power);
    const k = q / sum;
    const gx = (k * a1) / width;
    const gz = (k * c1) / depth;
    const gy = k * ((b1 / half) * Math.sign(y) - (a1 * a * widthY) / width - (c1 * (c * depthY + (z >= centre ? centreY : -centreY))) / depth);
    return (q - 1) / Math.sqrt(gx * gx + gy * gy + gz * gz);
  }
}

/** See Shape.swell(). */
class Swell extends Field {
  private readonly slope = new Float64Array(3);
  /** The furthest the strokes move the surface, and how soon their flanks may be nearer than their tops. */
  private readonly most: number;
  private readonly flank: number;
  constructor(private readonly kid: Field, private readonly strokes: PackedStroke[], private readonly careful: boolean) {
    super();
    let most = 1e-6, steepest = 0;
    const note = (push: number, reach: number) => {
      most = Math.max(most, Math.abs(push));
      steepest = Math.max(steepest, (1.72 * Math.abs(push)) / reach);
    };
    for (const stroke of strokes) {
      if (stroke.kind === 'dab') note(stroke.push, Math.min(...stroke.reach));
      else for (let i = 0; i < stroke.samples.length; i += 5) note(stroke.samples[i + 4], stroke.samples[i + 3]);
    }
    this.most = most;
    this.flank = (2 * steepest) / most;
  }
  private swollen(d: number, x: number, y: number, z: number): number {
    const { slope } = this;
    slope.fill(0);
    let height = 0;
    for (const stroke of this.strokes) {
      if (stroke.kind === 'dab') {
        const { at, reach, push } = stroke;
        const dx = (x - at[0]) / reach[0], dy = (y - at[1]) / reach[1], dz = (z - at[2]) / reach[2];
        const q = dx * dx + dy * dy + dz * dz;
        if (q >= 1) continue;
        const w = (1 - q) * (1 - q) * push;
        height += w * (1 - q);
        slope[0] -= (6 * w * dx) / reach[0];
        slope[1] -= (6 * w * dy) / reach[1];
        slope[2] -= (6 * w * dz) / reach[2];
      } else {
        height += this.roll(stroke.samples, stroke.flat, x, y, z);
      }
    }
    // Measured along the push, steep flanks would look further away than they are: exact near
    // the surface, on the safe side further off
    const gap = d - height, f = this.careful ? Math.min(Math.abs(gap), this.most / 2) * this.flank : 0;
    const safe = gap / Math.sqrt(1 + slope[0] * slope[0] + slope[1] * slope[1] + slope[2] * slope[2] + f * f);
    const far = Math.abs(gap) - 2 * this.most;
    return far > Math.abs(safe) ? Math.sign(gap) * far : safe;
  }
  private roll(s: number[], flat: boolean, x: number, y: number, z: number): number {
    let best = Infinity, bx = 0, by = 0, bz = 0, reach = 1, push = 0;
    for (let i = 0; i + 9 < s.length; i += 5) {
      const px = x - s[i], py = y - s[i + 1], pz = flat ? 0 : z - s[i + 2];
      const dx = s[i + 5] - s[i], dy = s[i + 6] - s[i + 1], dz = flat ? 0 : s[i + 7] - s[i + 2];
      let t = (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz + 1e-12);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = px - dx * t, qy = py - dy * t, qz = pz - dz * t;
      const d = qx * qx + qy * qy + qz * qz;
      if (d >= best) continue;
      best = d;
      bx = qx;
      by = qy;
      bz = qz;
      reach = s[i + 3] + (s[i + 8] - s[i + 3]) * t;
      push = s[i + 4] + (s[i + 9] - s[i + 4]) * t;
    }
    const q = best / (reach * reach);
    if (q >= 1) return 0;
    const w = (1 - q) * (1 - q) * push;
    const k = (-6 * w) / (reach * reach);
    this.slope[0] += k * bx;
    this.slope[1] += k * by;
    this.slope[2] += k * bz;
    return w * (1 - q);
  }
  at(x: number, y: number, z: number): number {
    return this.swollen(this.kid.at(x, y, z), x, y, z);
  }
  surface(x: number, y: number, z: number, out: SurfaceVector): number {
    return this.swollen(this.kid.surface(x, y, z, out), x, y, z);
  }
  prune(x: number, y: number, z: number, r: number): Field {
    const near = this.strokes.filter((stroke) => {
      if (stroke.kind === 'dab') {
        const { at, reach } = stroke;
        return Math.abs(x - at[0]) < reach[0] + r && Math.abs(y - at[1]) < reach[1] + r && Math.abs(z - at[2]) < reach[2] + r;
      }
      const s = stroke.samples;
      for (let i = 0; i + 9 < s.length; i += 5) {
        // Around the middle of each piece
        const mx = x - (s[i] + s[i + 5]) / 2, my = y - (s[i + 1] + s[i + 6]) / 2, mz = stroke.flat ? 0 : z - (s[i + 2] + s[i + 7]) / 2;
        const half = Math.hypot(s[i + 5] - s[i], s[i + 6] - s[i + 1], s[i + 7] - s[i + 2]) / 2;
        if (Math.hypot(mx, my, mz) < Math.max(s[i + 3], s[i + 8]) + half + r) return true;
      }
      return false;
    });
    const kid = this.kid.prune(x, y, z, r);
    return near.length ? new Swell(kid, near, this.careful) : kid;
  }
}

class Blend extends Field {
  private readonly scratch = new Float64Array(SURFACE_SIZE);
  constructor(private readonly kids: Field[], private readonly k: number) {
    super();
  }
  at(x: number, y: number, z: number): number {
    const { kids, k } = this;
    let d = kids[0].at(x, y, z);
    for (let i = 1; i < kids.length; i++) {
      const b = kids[i].at(x, y, z);
      const gap = Math.abs(d - b);
      d = Math.min(d, b);
      if (gap < k) d -= ((k - gap) * (k - gap)) / (4 * k);
    }
    return d;
  }
  surface(x: number, y: number, z: number, out: SurfaceVector): number {
    const { kids, k, scratch } = this;
    let d = kids[0].surface(x, y, z, out);
    for (let i = 1; i < kids.length; i++) {
      const b = kids[i].surface(x, y, z, scratch);
      const gap = Math.abs(d - b);
      const h = gap < k ? (k - gap) / k : 0;
      const minor = 0.5 * h * h;
      const share = b < d ? 1 - minor : minor;
      d = Math.min(d, b) - (h * h * k) / 4;
      if (share > 0) for (let s = 0; s < SURFACE_SIZE; s++) out[s] += (scratch[s] - out[s]) * share;
    }
    return d;
  }
  prune(x: number, y: number, z: number, r: number): Field {
    const { kids, k } = this;
    let nearest = Infinity;
    const distances = kids.map((kid) => {
      const d = kid.at(x, y, z);
      if (d < nearest) nearest = d;
      return d;
    });
    const near = kids.filter((_, i) => distances[i] <= nearest + 2 * r + k).map((kid) => kid.prune(x, y, z, r));
    return near.length === 1 ? near[0] : new Blend(near, k);
  }
}

/** Smooth intersection of `kid` with the tools, or with everything outside them (`sign` -1). */
class Carve extends Field {
  private readonly scratch = new Float64Array(SURFACE_SIZE);
  constructor(
    private readonly kid: Field, private readonly tools: Field[], private readonly k: number,
    private readonly sign: 1 | -1, private readonly dyed: boolean[],
  ) {
    super();
  }
  at(x: number, y: number, z: number): number {
    const { tools, k, sign } = this;
    let d = this.kid.at(x, y, z);
    for (let i = 0; i < tools.length; i++) {
      const b = sign * tools[i].at(x, y, z);
      const gap = Math.abs(d - b);
      d = Math.max(d, b);
      if (gap < k) d += ((k - gap) * (k - gap)) / (4 * k);
    }
    return d;
  }
  surface(x: number, y: number, z: number, out: SurfaceVector): number {
    const { tools, k, sign, scratch, dyed } = this;
    let d = this.kid.surface(x, y, z, out);
    for (let i = 0; i < tools.length; i++) {
      const b = sign * (dyed[i] ? tools[i].surface(x, y, z, scratch) : tools[i].at(x, y, z));
      const gap = Math.abs(d - b);
      const h = gap < k ? (k - gap) / k : 0;
      const minor = 0.5 * h * h;
      const share = b > d ? 1 - minor : minor;
      d = Math.max(d, b) + (h * h * k) / 4;
      if (dyed[i] && share > 0) for (let s = 0; s < SURFACE_SIZE; s++) out[s] += (scratch[s] - out[s]) * share;
    }
    return d;
  }
  prune(x: number, y: number, z: number, r: number): Field {
    const { k, sign } = this;
    const own = this.kid.at(x, y, z);
    const keep = this.tools.map((tool) => sign * tool.at(x, y, z) >= own - 2 * r - k);
    const kid = this.kid.prune(x, y, z, r);
    if (!keep.includes(true)) return kid;
    return new Carve(
      kid, this.tools.filter((_, i) => keep[i]).map((t) => t.prune(x, y, z, r)), k, sign, this.dyed.filter((_, i) => keep[i]),
    );
  }
}

class Place extends Field {
  constructor(
    private readonly kid: Field, private readonly m: readonly number[], private readonly p: Vec3, private readonly s: number,
  ) {
    super();
  }
  at(x: number, y: number, z: number): number {
    const { m, p, s } = this;
    const a = (x - p[0]) / s, b = (y - p[1]) / s, c = (z - p[2]) / s;
    return this.kid.at(m[0] * a + m[3] * b + m[6] * c, m[1] * a + m[4] * b + m[7] * c, m[2] * a + m[5] * b + m[8] * c) * s;
  }
  surface(x: number, y: number, z: number, out: SurfaceVector): number {
    const { m, p, s } = this;
    const a = (x - p[0]) / s, b = (y - p[1]) / s, c = (z - p[2]) / s;
    return this.kid.surface(m[0] * a + m[3] * b + m[6] * c, m[1] * a + m[4] * b + m[7] * c, m[2] * a + m[5] * b + m[8] * c, out) * s;
  }
  prune(x: number, y: number, z: number, r: number): Field {
    const { m, p, s } = this;
    const a = (x - p[0]) / s, b = (y - p[1]) / s, c = (z - p[2]) / s;
    const kid = this.kid.prune(m[0] * a + m[3] * b + m[6] * c, m[1] * a + m[4] * b + m[7] * c, m[2] * a + m[5] * b + m[8] * c, r / s);
    return kid === this.kid ? this : new Place(kid, m, p, s);
  }
}

class Stretch extends Field {
  private readonly least: number;
  constructor(private readonly kid: Field, private readonly by: Vec3) {
    super();
    this.least = Math.min(...by);
  }
  at(x: number, y: number, z: number): number {
    return this.kid.at(x / this.by[0], y / this.by[1], z / this.by[2]) * this.least;
  }
  surface(x: number, y: number, z: number, out: SurfaceVector): number {
    return this.kid.surface(x / this.by[0], y / this.by[1], z / this.by[2], out) * this.least;
  }
  prune(x: number, y: number, z: number, r: number): Field {
    const kid = this.kid.prune(x / this.by[0], y / this.by[1], z / this.by[2], r / this.least);
    return kid === this.kid ? this : new Stretch(kid, this.by);
  }
}

class Mirror extends Field {
  constructor(private readonly kid: Field, private readonly soft: number) {
    super();
  }
  at(x: number, y: number, z: number): number {
    return this.kid.at(Math.sqrt(x * x + this.soft), y, z);
  }
  surface(x: number, y: number, z: number, out: SurfaceVector): number {
    return this.kid.surface(Math.sqrt(x * x + this.soft), y, z, out);
  }
  prune(x: number, y: number, z: number, r: number): Field {
    // Both halves of a region across the middle fold onto x >= 0
    const kid = this.kid.prune(Math.sqrt(x * x + this.soft), y, z, r);
    return kid === this.kid ? this : new Mirror(kid, this.soft);
  }
}

class Grow extends Field {
  constructor(private readonly kid: Field, private readonly by: number) {
    super();
  }
  at(x: number, y: number, z: number): number {
    return this.kid.at(x, y, z) - this.by;
  }
  surface(x: number, y: number, z: number, out: SurfaceVector): number {
    return this.kid.surface(x, y, z, out) - this.by;
  }
  prune(x: number, y: number, z: number, r: number): Field {
    const kid = this.kid.prune(x, y, z, r);
    return kid === this.kid ? this : new Grow(kid, this.by);
  }
}

class Shell extends Field {
  constructor(private readonly kid: Field, private readonly half: number) {
    super();
  }
  at(x: number, y: number, z: number): number {
    return Math.abs(this.kid.at(x, y, z)) - this.half;
  }
  surface(x: number, y: number, z: number, out: SurfaceVector): number {
    return Math.abs(this.kid.surface(x, y, z, out)) - this.half;
  }
  prune(x: number, y: number, z: number, r: number): Field {
    const kid = this.kid.prune(x, y, z, r);
    return kid === this.kid ? this : new Shell(kid, this.half);
  }
}

const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Rounded locks with narrow partings between them (`strand` changes sign at
 * a parting), each lifting towards its tip before the next one begins.
 */
function furHeight(strand: number, phase: number): number {
  const t = phase - Math.floor(phase);
  const lift = t < 0.75 ? t / 0.75 : 1 - smoothstep(0.75, 1, t);
  const flat = 1 - Math.min(1, Math.abs(strand) * 1.6);
  return (1 - flat * flat * flat) * (0.62 + 0.38 * lift);
}

/** Height of a displacement at a point, 0..1 (noise: -1..1). */
function displacementHeight(how: Displacement, x: number, y: number, z: number): number {
  switch (how.kind) {
    case 'noise':
      return noise3(x / how.size, y / how.size, z / how.size, how.seed);
    case 'fur': {
      const f = 1 / how.width;
      let along: number, ax: number, ay: number, az: number;
      if ('from' in how.flow) {
        const s = how.flow.from;
        const vx = x - s[0], vy = y - s[1], vz = z - s[2];
        along = Math.sqrt(vx * vx + vy * vy + vz * vz);
        const g = f / Math.max(0.05, along);
        ax = vx * g;
        ay = vy * g;
        az = vz * g;
      } else {
        const a = how.flow.along;
        along = x * a[0] + y * a[1] + z * a[2];
        ax = (x - a[0] * along) * f;
        ay = (y - a[1] * along) * f;
        az = (z - a[2] * along) * f;
      }
      const strand = noise3(ax, ay, az, how.seed);
      const offset = noise3(ax * 0.9 + 17, ay * 0.9, az * 0.9, how.seed + 7);
      return furHeight(strand, along / how.length + 1.2 * offset);
    }
    case 'ribs': {
      const a = how.along;
      return 0.5 + 0.5 * Math.cos((2 * Math.PI * (x * a[0] + y * a[1] + z * a[2])) / how.size);
    }
    case 'cells':
      return cellHeight(x / how.size, y / how.size, z / how.size, how.seed);
  }
}

/** Dome over the nearest of a set of jittered points. */
function cellHeight(x: number, y: number, z: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let best = 9;
  for (let k = -1; k <= 1; k++) {
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const cx = xi + i, cy = yi + j, cz = zi + k;
        // Noise at half-integer points is as good as a random jitter
        const dx = cx + 0.5 + 0.45 * noise3(cx + 0.5, cy + 0.5, cz + 0.5, seed) - x;
        const dy = cy + 0.5 + 0.45 * noise3(cx + 0.5, cy + 0.5, cz + 0.5, seed + 1) - y;
        const dz = cz + 0.5 + 0.45 * noise3(cx + 0.5, cy + 0.5, cz + 0.5, seed + 2) - z;
        best = Math.min(best, dx * dx + dy * dy + dz * dz);
      }
    }
  }
  return Math.max(0, 1 - best * 1.6);
}

class Displace extends Field {
  constructor(
    private readonly kid: Field, private readonly how: Displacement, private readonly where: Field | null, private readonly soft: number,
  ) {
    super();
  }
  private displaced(d: number, x: number, y: number, z: number): number {
    const reach = Math.abs(this.how.amount) * 4;
    // Only near the surface: away from it nobody sees the hairs
    if (d > reach || d < -reach) return d;
    let amount = this.how.amount * (1 - smoothstep(reach / 2, reach, Math.abs(d)));
    if (this.where) amount *= 1 - smoothstep(-this.soft, this.soft, this.where.at(x, y, z));
    return amount === 0 ? d : d - amount * displacementHeight(this.how, x, y, z);
  }
  at(x: number, y: number, z: number): number {
    return this.displaced(this.kid.at(x, y, z), x, y, z);
  }
  surface(x: number, y: number, z: number, out: SurfaceVector): number {
    return this.displaced(this.kid.surface(x, y, z, out), x, y, z);
  }
  prune(x: number, y: number, z: number, r: number): Field {
    const kid = this.kid.prune(x, y, z, r);
    if (this.where && this.where.at(x, y, z) > r + this.soft) return kid;
    if (Math.abs(this.kid.at(x, y, z)) > r + Math.abs(this.how.amount) * 4) return kid;
    return new Displace(kid, this.how, this.where && this.where.prune(x, y, z, r), this.soft);
  }
}

class Paint extends Field {
  constructor(
    private readonly kid: Field, private readonly mask: Field, private readonly soft: number,
    private readonly paint: SurfaceVector, private readonly amount: number,
  ) {
    super();
  }
  at(x: number, y: number, z: number): number {
    return this.kid.at(x, y, z);
  }
  surface(x: number, y: number, z: number, out: SurfaceVector): number {
    const d = this.kid.surface(x, y, z, out);
    const w = this.amount * (1 - smoothstep(-this.soft, this.soft, this.mask.at(x, y, z)));
    if (w > 0) {
      for (let s = 0; s < SURFACE_SIZE; s++) {
        const v = this.paint[s];
        if (v === v) out[s] += (v - out[s]) * w;
      }
    }
    return d;
  }
  prune(x: number, y: number, z: number, r: number): Field {
    const kid = this.kid.prune(x, y, z, r);
    if (this.mask.at(x, y, z) > r + this.soft) return kid;
    return new Paint(kid, this.mask.prune(x, y, z, r), this.soft, this.paint, this.amount);
  }
}

/** Whether a tool brings a surface of its own. */
const isDyed = (node: SdfNode): boolean =>
  node.op === 'skin' || ('kid' in node ? isDyed(node.kid) : 'kids' in node ? node.kids.some(isDyed) : false);

let careful = true;

/** For measuring how open a place is: distances are the best guess, where compile() rather stays below them. */
export function compileForShading(node: SdfNode): Field {
  careful = false;
  const field = compile(node);
  careful = true;
  return field;
}

export function compile(node: SdfNode, skin: SurfaceVector = PLAIN): Field {
  switch (node.op) {
    case 'ellipsoid': return new Ellipsoid(skin, node.r);
    case 'limb': return new Limb(skin, node.a, node.b, node.ra, node.rb);
    case 'box': return new Box(skin, node.half, node.round);
    case 'torus': return new Torus(skin, node.ring, node.tube);
    case 'cylinder': {
      const { radius: r, half: h, round } = node;
      const outline = [0, -h + round, r - round, -h + round, r - round, h - round, 0, h - round];
      return new Lathe(skin, Float64Array.from(outline), round);
    }
    case 'plane': return new Plane(skin, node.normal, node.offset);
    case 'tube': return new Tube(skin, Float64Array.from(node.samples));
    case 'slab': return new Slab(skin, Float64Array.from(node.outline), node.half, node.round);
    case 'lathe': return new Lathe(skin, Float64Array.from(node.outline), node.round);
    case 'blend': return new Blend(node.kids.map((kid) => compile(kid, skin)), Math.max(1e-6, node.k));
    case 'cut':
    case 'keep':
      return new Carve(
        compile(node.kid, skin), node.tools.map((tool) => compile(tool, skin)), Math.max(1e-6, node.k),
        node.op === 'keep' ? 1 : -1, node.tools.map(isDyed),
      );
    case 'place': return new Place(compile(node.kid, skin), node.rot, node.pos, node.scale);
    case 'stretch': return new Stretch(compile(node.kid, skin), node.by);
    case 'mirror': return new Mirror(compile(node.kid, skin), node.soft * node.soft);
    case 'grow': return new Grow(compile(node.kid, skin), node.by);
    case 'shell': return new Shell(compile(node.kid, skin), node.half);
    case 'loft': return new Loft(skin, node.half, node.power, Float64Array.from(node.rows));
    case 'swell': return new Swell(compile(node.kid, skin), node.strokes, careful);
    case 'displace':
      return new Displace(compile(node.kid, skin), node.how, node.where && compile(node.where), node.soft);
    case 'skin': return compile(node.kid, surfaceVector(node.surface));
    case 'paint':
      return new Paint(compile(node.kid, skin), compile(node.mask), node.soft, surfaceVector(node.surface), node.amount);
  }
}

// -- bounds -------------------------------------------------------------------

/** min x, y, z, max x, y, z */
export type Bounds = [number, number, number, number, number, number];

const EVERYWHERE: Bounds = [-Infinity, -Infinity, -Infinity, Infinity, Infinity, Infinity];

function around(points: Iterable<readonly [number, number, number, number]>): Bounds {
  const b: Bounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const p of points) {
    for (let i = 0; i < 3; i++) {
      b[i] = Math.min(b[i], p[i] - p[3]);
      b[i + 3] = Math.max(b[i + 3], p[i] + p[3]);
    }
  }
  return b;
}

const grown = (b: Bounds, by: number): Bounds => b.map((v, i) => (i < 3 ? v - by : v + by)) as Bounds;

function merged(all: Bounds[]): Bounds {
  return all.reduce((a, b) => a.map((v, i) => (i < 3 ? Math.min(v, b[i]) : Math.max(v, b[i]))) as Bounds);
}

const pairs = (list: number[]): [number, number][] =>
  Array.from({ length: list.length / 2 }, (_, i) => [list[i * 2], list[i * 2 + 1]]);

/** A box that surely contains the shape. */
export function boundsOf(node: SdfNode): Bounds {
  switch (node.op) {
    case 'ellipsoid': return [-node.r[0], -node.r[1], -node.r[2], ...node.r];
    case 'limb': return around([[...node.a, node.ra], [...node.b, node.rb]]);
    case 'box': return [-node.half[0], -node.half[1], -node.half[2], ...node.half];
    case 'torus': {
      const r = node.ring + node.tube;
      return [-r, -node.tube, -r, r, node.tube, r];
    }
    case 'cylinder': return [-node.radius, -node.half, -node.radius, node.radius, node.half, node.radius];
    case 'plane': return EVERYWHERE;
    case 'tube':
      return around(Array.from({ length: node.samples.length / 4 }, (_, i) =>
        node.samples.slice(i * 4, i * 4 + 4) as [number, number, number, number]));
    case 'slab': {
      const b = around(pairs(node.outline).map(([x, y]) => [x, y, 0, 0] as const));
      return [b[0], b[1], -node.half, b[3], b[4], node.half];
    }
    case 'lathe':
      return grown(around(pairs(node.outline).flatMap(([r, y]) => [[r, y, r, 0], [-r, y, -r, 0]] as const)), node.round);
    case 'blend': return grown(merged(node.kids.map(boundsOf)), node.k / 4);
    case 'cut': return boundsOf(node.kid);
    case 'keep': {
      const all = [node.kid, ...node.tools].map(boundsOf);
      return all.reduce((a, b) => a.map((v, i) => (i < 3 ? Math.max(v, b[i]) : Math.min(v, b[i]))) as Bounds);
    }
    case 'place': {
      const b = boundsOf(node.kid);
      const m = node.rot;
      const corners = Array.from({ length: 8 }, (_, i) => {
        const x = b[i & 1 ? 3 : 0], y = b[i & 2 ? 4 : 1], z = b[i & 4 ? 5 : 2];
        return [
          (m[0] * x + m[1] * y + m[2] * z) * node.scale + node.pos[0],
          (m[3] * x + m[4] * y + m[5] * z) * node.scale + node.pos[1],
          (m[6] * x + m[7] * y + m[8] * z) * node.scale + node.pos[2],
          0,
        ] as const;
      });
      return around(corners);
    }
    case 'stretch': return boundsOf(node.kid).map((v, i) => v * node.by[i % 3]) as Bounds;
    case 'mirror': {
      const b = boundsOf(node.kid);
      return [-b[3], b[1], b[2], b[3], b[4], b[5]];
    }
    case 'grow': return grown(boundsOf(node.kid), node.by);
    case 'shell': return grown(boundsOf(node.kid), node.half);
    case 'loft': {
      const b: Bounds = [0, -node.half, Infinity, 0, node.half, -Infinity];
      for (let i = 0; i < node.rows.length; i += 4) {
        const [w, front, back, centre] = node.rows.slice(i, i + 4);
        b[0] = Math.min(b[0], -w);
        b[3] = Math.max(b[3], w);
        b[2] = Math.min(b[2], centre - back);
        b[5] = Math.max(b[5], centre + front);
      }
      return b;
    }
    case 'swell': {
      const pushes = node.strokes.map((s) => (s.kind === 'dab' ? s.push : Math.max(...s.samples.filter((_, i) => i % 5 === 4))));
      // Strokes lie over each other here and there
      return grown(boundsOf(node.kid), 1.5 * Math.max(0, ...pushes));
    }
    case 'displace': return grown(boundsOf(node.kid), Math.abs(node.how.amount));
    case 'skin':
    case 'paint': return boundsOf(node.kid);
  }
}
