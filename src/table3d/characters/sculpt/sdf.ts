// Sculpting with signed distance fields.
//
// A Shape is a description of a form as plain data: nothing is computed
// here, so shapes can be sent to the sculpting worker (sculptor.ts), which
// turns them into meshes. Build a form from primitives, let them flow into
// each other with blend(), colour it, and give it fur or seams:
//
//   const head = blend(0.3,
//     ellipsoid(1.1, 1, 1),
//     limb([0, -0.2, 0.6], [0, -0.3, 1.3], 0.5, 0.3),      // muzzle
//     ellipsoid(0.5, 0.5, 0.6).at(0.7, -0.3, 0.2).mirrored(), // cheeks
//   )
//     .skin(FUR)                                            // default surface
//     .cut(0.05, sphere(0.36).at(0.5, 0.2, 0.9).mirrored()) // eye sockets
//     .paint(ellipsoid(0.7, 0.6, 1).at(0, -0.6, 0.9), { color: 0xf6e9d2 }, 0.1)
//     .fur({ amount: 0.03, width: 0.12, length: 0.3, from: [0, -0.1, 1.6] });
//
// Notes for sculptors
// - Units are table units (space.ts). Angles are degrees.
// - The first number of blend()/cut()/keep() is the radius over which the
//   forms melt together: 0 = hard edge, 0.3 = clay pressed on with a thumb.
// - skin() dresses everything inside it that has no skin yet, so inner
//   parts can keep their own. paint() recolours where a mask shape is; the
//   mask can itself carry .fur(), which gives tufted colour borders.
// - Details smaller than about 1.5 mesh cells vanish: put them in a part of
//   their own with a finer cell (see sculptor.ts).

export type Vec3 = readonly [number, number, number];

/** What a spot is made of. All amounts 0..1. */
export interface Surface {
  /** sRGB hex. */
  color: number;
  roughness: number;
  /** Short soft fibres: matte, with a light rim. Fur, felt, wool. */
  fuzz: number;
  /** Strength of the wool fibre texture. */
  felt: number;
  /** Strength of the woven cloth texture. */
  weave: number;
  /** Coloured flecks in the weave: tweed. */
  fleck: number;
  metal: number;
  /** Light bleeding through: ears, noses, wax. */
  scatter: number;
  /** Share of the light a figure has inside; only seen with an inner light (android/light.ts). */
  glow: number;
}

export const SURFACE_DEFAULT: Surface = {
  color: 0xcccccc, roughness: 0.75, fuzz: 0, felt: 0, weave: 0, fleck: 0, metal: 0, scatter: 0, glow: 0,
};

/** Which way hairs or grooves run: away from a point, or along a direction. */
export type Flow = { from: Vec3 } | { along: Vec3 };

export type Displacement =
  | { kind: 'noise'; amount: number; size: number; seed: number }
  | { kind: 'fur'; amount: number; width: number; length: number; flow: Flow; seed: number }
  | { kind: 'ribs'; amount: number; size: number; along: Vec3 }
  | { kind: 'cells'; amount: number; size: number; seed: number };

/**
 * Smooth modelling, as with a thumb in clay: pushes a surface out (+) or in
 * (-). `reach` is where the effect has faded to nothing; at half of it a bit
 * less than half is left. Infinity in an axis = depth does not matter there.
 */
export type Stroke = { push: number; mirrored?: boolean } & (
  | { at: Vec3; reach: Vec3 | number }
  /** Along a smooth line: x, y, z, reach, and a factor on `push`. `flat`: as seen from the front, whatever the depth. */
  | { path: readonly (readonly [number, number, number, number, number])[]; flat?: boolean }
);

export type PackedStroke =
  | { kind: 'dab'; at: Vec3; reach: Vec3; push: number }
  /** x, y, z, reach, push of each sample. */
  | { kind: 'roll'; samples: number[]; flat: boolean };

export type SdfNode =
  | { op: 'ellipsoid'; r: Vec3 }
  | { op: 'limb'; a: Vec3; b: Vec3; ra: number; rb: number }
  | { op: 'box'; half: Vec3; round: number }
  | { op: 'torus'; ring: number; tube: number }
  | { op: 'cylinder'; radius: number; half: number; round: number }
  | { op: 'plane'; normal: Vec3; offset: number }
  /** x, y, z, radius of each sample along the path. */
  | { op: 'tube'; samples: number[] }
  /** Outline in the xy plane (x, y pairs), `half` thick each way in z. */
  | { op: 'slab'; outline: number[]; half: number; round: number }
  /** Outline (radius, y pairs) turned around the y axis. */
  | { op: 'lathe'; outline: number[]; round: number }
  | { op: 'blend'; k: number; kids: SdfNode[] }
  | { op: 'cut'; k: number; kid: SdfNode; tools: SdfNode[] }
  | { op: 'keep'; k: number; kid: SdfNode; tools: SdfNode[] }
  /** p' = rot * p * scale + pos; `rot` holds the matrix rows. */
  | { op: 'place'; rot: number[]; pos: Vec3; scale: number; kid: SdfNode }
  | { op: 'stretch'; by: Vec3; kid: SdfNode }
  | { op: 'mirror'; soft: number; kid: SdfNode }
  | { op: 'grow'; by: number; kid: SdfNode }
  /** Rows of half width, front, back (from the centre) and centre in z, at even heights from -half to half. */
  | { op: 'loft'; half: number; power: number; rows: number[] }
  | { op: 'swell'; strokes: PackedStroke[]; kid: SdfNode }
  | { op: 'shell'; half: number; kid: SdfNode }
  | { op: 'displace'; how: Displacement; where: SdfNode | null; soft: number; kid: SdfNode }
  | { op: 'skin'; surface: Surface; kid: SdfNode }
  | { op: 'paint'; mask: SdfNode; soft: number; surface: Partial<Surface>; amount: number; kid: SdfNode };

const DEG = Math.PI / 180;
const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];

function multiply(a: number[], b: number[]): number[] {
  const out = new Array<number>(9);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) out[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
  }
  return out;
}

const apply = (m: number[], v: Vec3): Vec3 => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
];

/** Rotation about z, then y, then x (three.js 'XYZ' order), as matrix rows. */
export function rotationXYZ(x: number, y: number, z: number): number[] {
  const cx = Math.cos(x * DEG), sx = Math.sin(x * DEG);
  const cy = Math.cos(y * DEG), sy = Math.sin(y * DEG);
  const cz = Math.cos(z * DEG), sz = Math.sin(z * DEG);
  return multiply([1, 0, 0, 0, cx, -sx, 0, sx, cx], multiply([cy, 0, sy, 0, 1, 0, -sy, 0, cy], [cz, -sz, 0, sz, cz, 0, 0, 0, 1]));
}

export class Shape {
  constructor(readonly node: SdfNode) {}

  private placed(rot: number[], pos: Vec3, scale: number): Shape {
    const n = this.node;
    // Chains of moves collapse into one, so they cost nothing
    if (n.op === 'place') {
      const p = apply(rot, n.pos);
      return new Shape({
        ...n,
        rot: multiply(rot, n.rot),
        pos: [p[0] * scale + pos[0], p[1] * scale + pos[1], p[2] * scale + pos[2]],
        scale: n.scale * scale,
      });
    }
    return new Shape({ op: 'place', rot, pos, scale, kid: n });
  }

  at(x: number, y: number, z: number): Shape {
    return this.placed(IDENTITY, [x, y, z], 1);
  }
  /** Turn around the origin: about z first, then y, then x. */
  rotate(x: number, y: number, z: number): Shape {
    return this.placed(rotationXYZ(x, y, z), [0, 0, 0], 1);
  }
  /** Rotate by a matrix given as rows, then move: attaches a part modelled in its own frame. */
  place(rows: number[], pos: Vec3): Shape {
    return this.placed(rows, pos, 1);
  }
  scale(s: number): Shape {
    return this.placed(IDENTITY, [0, 0, 0], s);
  }
  /** Uneven scale. Blends and offsets around it are only approximate. */
  stretch(x: number, y: number, z: number): Shape {
    return new Shape({ op: 'stretch', by: [x, y, z], kid: this.node });
  }
  /** Mirror image: the left hand of a right one. */
  flipped(): Shape {
    return this.placed([-1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0], 1);
  }
  /** Both sides: whatever is at +x also appears at -x. `soft` rounds the crease where they meet. */
  mirrored(soft = 0): Shape {
    return new Shape({ op: 'mirror', soft, kid: this.node });
  }
  grow(by: number): Shape {
    return new Shape({ op: 'grow', by, kid: this.node });
  }
  /** Hollow: only a skin of this thickness remains. */
  shell(thickness: number): Shape {
    return new Shape({ op: 'shell', half: thickness / 2, kid: this.node });
  }

  /** Take shapes away. A tool with its own skin() leaves that colour on the cut. */
  cut(k: number, ...tools: Shape[]): Shape {
    return new Shape({ op: 'cut', k, kid: this.node, tools: tools.map((t) => t.node) });
  }
  /** Keep only what is inside all of the given shapes. */
  keep(k: number, ...tools: Shape[]): Shape {
    return new Shape({ op: 'keep', k, kid: this.node, tools: tools.map((t) => t.node) });
  }

  /** The surface of everything in here that has none yet. */
  skin(surface: Partial<Surface>): Shape {
    return new Shape({ op: 'skin', surface: { ...SURFACE_DEFAULT, ...surface }, kid: this.node });
  }
  /** Change the surface where `mask` is, fading over `soft` on either side of its border. */
  paint(mask: Shape, surface: Partial<Surface>, soft = 0.05, amount = 1): Shape {
    return new Shape({ op: 'paint', mask: mask.node, soft, surface, amount, kid: this.node });
  }

  /** Soft bumps, ridges and hollows without any edge: for forms whose highlights must run clean. */
  swell(...strokes: Stroke[]): Shape {
    return new Shape({ op: 'swell', strokes: strokes.flatMap(packStroke), kid: this.node });
  }

  private displaced(how: Displacement, where?: Shape, soft = 0.1): Shape {
    return new Shape({ op: 'displace', how, where: where?.node ?? null, soft, kid: this.node });
  }
  /** Lumps, as left by fingers. `size` is the width of one lump. */
  noise(o: { amount: number; size: number; seed?: number; where?: Shape; soft?: number }): Shape {
    return this.displaced({ kind: 'noise', amount: o.amount, size: o.size, seed: o.seed ?? 1 }, o.where, o.soft);
  }
  /** Overlapping tufts that lift towards their tips, combed along the flow. */
  fur(o: { amount: number; width: number; length: number; seed?: number; where?: Shape; soft?: number } & Flow): Shape {
    const flow: Flow = 'from' in o ? { from: o.from } : { along: o.along };
    return this.displaced(
      { kind: 'fur', amount: o.amount, width: o.width, length: o.length, flow, seed: o.seed ?? 1 }, o.where, o.soft,
    );
  }
  /** Even ridges across a direction: ribbed knit, cord, bellows. */
  ribs(o: { amount: number; size: number; along: Vec3; where?: Shape; soft?: number }): Shape {
    return this.displaced({ kind: 'ribs', amount: o.amount, size: o.size, along: o.along }, o.where, o.soft);
  }
  /** Rounded cells with grooves between them: pebbled leather, scales. */
  cells(o: { amount: number; size: number; seed?: number; where?: Shape; soft?: number }): Shape {
    return this.displaced({ kind: 'cells', amount: o.amount, size: o.size, seed: o.seed ?? 1 }, o.where, o.soft);
  }
}

// -- primitives ---------------------------------------------------------------

export const sphere = (r: number): Shape => new Shape({ op: 'ellipsoid', r: [r, r, r] });
export const ellipsoid = (x: number, y: number, z: number): Shape => new Shape({ op: 'ellipsoid', r: [x, y, z] });
/** A stick with round ends whose thickness runs from ra to rb. */
export const limb = (a: Vec3, b: Vec3, ra: number, rb = ra): Shape => new Shape({ op: 'limb', a, b, ra, rb });
/** Half sizes, with rounded edges. */
export const box = (x: number, y: number, z: number, round = 0.02): Shape =>
  new Shape({ op: 'box', half: [x, y, z], round });
/** Lies in the xz plane. */
export const torus = (ring: number, tube: number): Shape => new Shape({ op: 'torus', ring, tube });
/** Stands on the y axis. */
export const cylinder = (radius: number, half: number, round = 0.02): Shape =>
  new Shape({ op: 'cylinder', radius, half, round });
/** Everything behind the plane through `point` whose outside is where `normal` points. */
export function halfSpace(normal: Vec3, point: Vec3 = [0, 0, 0]): Shape {
  const l = Math.hypot(...normal);
  const n: Vec3 = [normal[0] / l, normal[1] / l, normal[2] / l];
  return new Shape({ op: 'plane', normal: n, offset: n[0] * point[0] + n[1] * point[1] + n[2] * point[2] });
}

/** Catmull-Rom through points of any dimension. */
function spline(points: readonly (readonly number[])[], steps: number): number[][] {
  const out: number[][] = [];
  const last = points.length - 1;
  for (let i = 0; i < last; i++) {
    const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(last, i + 2)];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      out.push(p1.map((_, d) => 0.5 * (2 * p1[d] + (p2[d] - p0[d]) * t
        + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t * t
        + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t * t * t)));
    }
  }
  out.push([...points[last]]);
  return out;
}

/** A tube along a smooth path through [x, y, z, radius] points: tails, horns, cords, locks of hair. */
export function tube(points: readonly (readonly [number, number, number, number])[], steps = 5): Shape {
  const samples = points.length === 2 ? points.map((p) => [...p]) : spline(points, steps);
  return new Shape({ op: 'tube', samples: samples.flatMap((s) => [s[0], s[1], s[2], Math.max(0.001, s[3])]) });
}

/** A flat piece cut along an outline in the xy plane: leather, brims, collars. `smooth` rounds the outline. */
export function slab(outline: readonly (readonly [number, number])[], half: number, round = 0.02, smooth = 0): Shape {
  const closed = smooth > 0 ? closedSpline(outline, smooth) : outline;
  return new Shape({ op: 'slab', outline: closed.flatMap((p) => [p[0], p[1]]), half, round });
}

function closedSpline(points: readonly (readonly [number, number])[], steps: number): number[][] {
  const n = points.length;
  const wrapped = [points[n - 1], ...points, points[0], points[1]];
  return spline(wrapped, steps).slice(steps, steps * (n + 1));
}

/** An outline of [radius, y] points turned around the y axis: hats, cups, bells. */
export function lathe(outline: readonly (readonly [number, number])[], round = 0.02, smooth = 0): Shape {
  const points = smooth > 0 ? spline(outline, smooth) : outline;
  return new Shape({ op: 'lathe', outline: points.flatMap((p) => [p[0], p[1]]), round });
}

const LOFT_ROWS = 49;

/**
 * A closed form drawn by its outlines, like a head or a trunk: at each
 * height [y, half width, front z, back z, z of the widest place], bottom to
 * top. It ends at -half and +half; keep the given heights a little inside.
 * `power`: 2 = elliptic sections, more = squarer. The curvature is continuous.
 */
export function loft(half: number, outline: readonly (readonly [number, number, number, number, number])[], power = 2): Shape {
  const ys = outline.map((p) => p[0]);
  // Stored as the scale of a round form, which keeps the ends closed and smooth
  const curves = [1, 2, 3].map((d) => cubicSpline(ys, outline.map((p) => {
    const round = (1 - Math.abs(p[0] / half) ** power) ** (1 / power);
    return (d === 1 ? p[1] : Math.abs(p[d] - p[4])) / round;
  })));
  const centre = cubicSpline(ys, outline.map((p) => p[4]));
  const rows = Array.from({ length: LOFT_ROWS }, (_, i) => {
    const y = ((2 * i) / (LOFT_ROWS - 1) - 1) * half;
    return [...curves, centre].map((curve) => curve(y));
  });
  return new Shape({ op: 'loft', half, power, rows: rows.flat() });
}

/** Natural cubic spline through (x, y), constant beyond its ends. */
function cubicSpline(xs: number[], ys: number[]): (x: number) => number {
  const n = xs.length;
  const bend = new Array<number>(n).fill(0), u = new Array<number>(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const a = (xs[i] - xs[i - 1]) / (xs[i + 1] - xs[i - 1]);
    const p = a * bend[i - 1] + 2;
    bend[i] = (a - 1) / p;
    const slopes = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]) - (ys[i] - ys[i - 1]) / (xs[i] - xs[i - 1]);
    u[i] = ((6 * slopes) / (xs[i + 1] - xs[i - 1]) - a * u[i - 1]) / p;
  }
  for (let i = n - 2; i >= 0; i--) bend[i] = bend[i] * bend[i + 1] + u[i];
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 1;
    while (x > xs[i]) i++;
    const h = xs[i] - xs[i - 1], a = (xs[i] - x) / h, b = 1 - a;
    return a * ys[i - 1] + b * ys[i] + (((a * a * a - a) * bend[i - 1] + (b * b * b - b) * bend[i]) * h * h) / 6;
  };
}

function packStroke(stroke: Stroke): PackedStroke[] {
  const { push } = stroke;
  if ('at' in stroke) {
    const reach = typeof stroke.reach === 'number' ? ([stroke.reach, stroke.reach, stroke.reach] as const) : stroke.reach;
    const [x, y, z] = stroke.at;
    const dab = (sign: number): PackedStroke => ({ kind: 'dab', at: [sign * x, y, z], reach, push });
    return stroke.mirrored ? [dab(1), dab(-1)] : [dab(1)];
  }
  const samples = spline(stroke.path, 6);
  const roll = (sign: number): PackedStroke => ({
    kind: 'roll', flat: stroke.flat ?? false, samples: samples.flatMap((s) => [sign * s[0], s[1], s[2], Math.max(0.001, s[3]), s[4] * push]),
  });
  return stroke.mirrored ? [roll(1), roll(-1)] : [roll(1)];
}

/** Forms melted together over the radius k. */
export const blend = (k: number, ...shapes: Shape[]): Shape =>
  new Shape({ op: 'blend', k, kids: shapes.map((s) => s.node) });
/** Forms simply put together, with a crease where they meet. */
export const join = (...shapes: Shape[]): Shape => blend(0, ...shapes);
