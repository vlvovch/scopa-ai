// Scimmietta's head, modelled around its centre: +z forward, +y up, +x to her
// left. It is drawn at a handy size and enlarged at the end: SIZE.

import { SURFACES } from '../sculpt/materials';
import type { Morph } from '../sculpt/morph';
import { SurfaceProbe } from '../sculpt/place';
import {
  blend, box, ellipsoid, halfSpace, join, lathe, limb, sphere, torus, tube, type Shape, type Vec3,
} from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';
import type { BodyPlan } from '../rig/body';

/** A big head on a small body. */
export const SIZE = 1.13;
export const enlarged = (p: Vec3): Vec3 => [p[0] * SIZE, p[1] * SIZE, p[2] * SIZE];

export const FUR = { ...SURFACES.fur, color: 0x94592c };
export const FUR_CREAM = { color: 0xe6cfa6 };
/** Bare skin of hands and feet. */
export const SKIN_DARK = { ...SURFACES.skin, color: 0x5c3829, roughness: 0.6, fuzz: 0.3, scatter: 0.35 };
export const FELT_RED = { ...SURFACES.felt, color: 0xb01c1a };
export const BRAID = { ...SURFACES.brass, color: 0xd09a3c, roughness: 0.42, metal: 0.75 };
const FUR_CAP = { color: 0x2c1710 };
const FACE = { color: 0xe4c494, fuzz: 0.45, felt: 0.3, scatter: 0.4 };
const MUZZLE = { color: 0xdcaa80, fuzz: 0.25, felt: 0.12, scatter: 0.5, roughness: 0.62 };
const BLUSH = { color: 0xdf8468 };
const LINER = { ...SURFACES.fur, color: 0x23120d, fuzz: 0.05, felt: 0.2 };
const MOUTH = { ...SURFACES.skin, color: 0x64191a, roughness: 0.75 };

export const EYE: { at: Vec3; radius: number } = { at: [0.455, 0.06, 0.6], radius: 0.385 };
export const JAW: Vec3 = [0, -0.34, 0.05];
export const BROW: Vec3 = [0.46, 0.6, 0.93];
export const EAR: { base: Vec3; tip: Vec3 } = { base: [0.94, 0.1, -0.12], tip: [1.62, 0.28, -0.2] };

/** One lock of fur: wide under the skin, ending in a point. */
export const lock = (from: Vec3, mid: Vec3, tip: Vec3, r: number) => tube([[...from, r], [...mid, r * 0.7], [...tip, 0.012]], 6);

const eyeSpace = (shape: Shape): Shape => shape.rotate(0, 10, 6).at(...EYE.at);

/** A soft lock with a rounded tip. */
const tuft = (from: Vec3, mid: Vec3, tip: Vec3, r: number) => tube([[...from, r], [...mid, r * 0.8], [...tip, 0.035]], 6);

/** Fluff around the face: uncombed at the temples, and whiskers from the ears down to the jaw. */
function ruff(): Shape {
  return blend(0.08,
    tuft([0.58, 0.78, -0.02], [0.67, 0.93, 0.0], [0.72, 1.08, -0.04], 0.13),
    tuft([0.7, 0.62, 0.0], [0.89, 0.74, 0.03], [1.04, 0.89, -0.01], 0.16),
    tuft([0.74, -0.16, 0.06], [0.98, -0.29, 0.1], [1.17, -0.31, 0.07], 0.2),
    tuft([0.68, -0.36, 0.12], [0.94, -0.54, 0.15], [1.12, -0.65, 0.1], 0.21),
    tuft([0.56, -0.52, 0.18], [0.77, -0.75, 0.19], [0.9, -0.93, 0.13], 0.2),
  ).mirrored();
}

/** The lips run along the surface of `face` in the plane y + LIP_SLOPE * z = LIP_LEVEL, so the jaw parts them cleanly. */
const LIP_SLOPE = 0.45;
const LIP_LEVEL = -0.148;
function lipLine(face: Shape): Vec3[] {
  const probe = new SurfaceProbe(face);
  return [-0.6, -0.5, -0.36, -0.18, 0, 0.18, 0.36, 0.5, 0.6].map((x): Vec3 => {
    let at: Vec3 = [x, -0.55, 0.9];
    for (let i = 0; i < 6; i++) at = probe.hit([x, LIP_LEVEL - LIP_SLOPE * at[2], 3], [0, 0, -1]).at;
    return at;
  });
}

/** The head without its colours and its mouth, and the line of the lips on it. */
function bareHead(): { form: Shape; line: Vec3[] } {
  const skull = blend(0.34,
    ellipsoid(1.02, 0.92, 0.94).at(0, 0.16, -0.12),
    ellipsoid(0.46, 0.4, 0.44).at(0.5, -0.36, 0.3).mirrored(),
    ellipsoid(0.6, 0.37, 0.43).at(0, -0.44, 0.64),
    limb([0, 0.16, 0.66], [0, -0.14, 0.98], 0.17, 0.13),
  );
  const pads = ellipsoid(0.24, 0.17, 0.2).at(0.17, -0.38, 0.94).mirrored();
  const brows = ellipsoid(0.36, 0.14, 0.16).rotate(0, 0, 8).at(0.45, 0.52, 0.72).mirrored();
  const lids = eyeSpace(sphere(EYE.radius + 0.08)).mirrored();
  const upper = blend(0.13, blend(0.18, skull, brows, ruff()), blend(0.05, pads), lids);
  const jaw = blend(0.2,
    limb([0, -0.68, 0.42], [0, -0.73, 0.78], 0.26, 0.18),
    ellipsoid(0.46, 0.2, 0.34).at(0, -0.7, 0.44),
  );
  const form = blend(0.08, upper, jaw);
  return { form, line: lipLine(form) };
}

function skin(form: Shape, line: Vec3[]): Shape {
  const middle: Vec3 = [0, -0.15, 1.3];
  // The heart: a lobe over each eye, a dark peak between them, and the cheeks running down to the chin
  const heart = blend(0.12,
    ellipsoid(0.43, 0.5, 1.1).rotate(0, 0, -12).at(0.45, 0.33, 0.9).mirrored(),
    ellipsoid(0.97, 0.5, 1.1).at(0, -0.34, 0.9),
    ellipsoid(0.6, 0.4, 1).at(0, -0.8, 0.8),
  ).fur({ amount: 0.08, width: 0.075, length: 0.3, from: middle, seed: 4 });
  const muzzle = blend(0.1, ellipsoid(0.44, 0.3, 0.5).at(0, -0.46, 0.98), ellipsoid(0.16, 0.36, 0.5).at(0, -0.08, 0.95));
  const liner = eyeSpace(ellipsoid(0.365, 0.35, 0.7).at(0, 0, 0.3).keep(0, sphere(EYE.radius + 0.1))).mirrored();

  // The mouth: a slit along the lips, with a hollow behind it. Modelled a
  // little open, so that the jaw has two lips to close.
  const lips = tube(line.map(([x, y, z], i) => [x, y, z - 0.012, i % (line.length - 1) === 0 ? 0.012 : 0.05] as const), 6);
  const hollow = ellipsoid(0.44, 0.15, 0.42).rotate(16, 0, 0).at(0, -0.54, 0.6);
  // Soft wrinkles over the bridge of the nose
  const bridge = new SurfaceProbe(form);
  const folds = join(...[0.16, 0.27].map((y) => tube([-0.13, -0.06, 0, 0.06, 0.13].map((x) => {
    const [, , z] = bridge.hit([x, y, 3], [0, 0, -1]).at;
    return [x, y + x * x * 2, z + 0.008, Math.abs(x) > 0.1 ? 0.004 : 0.026] as const;
  }), 4)));

  return form
    .skin(FUR)
    .paint(ellipsoid(1.1, 1.0, 1.4).at(0, 1.05, -0.35).fur({ amount: 0.12, width: 0.1, length: 0.35, from: middle, seed: 8 }), FUR_CAP, 0.05)
    .paint(heart, FACE, 0.025)
    .paint(muzzle, MUZZLE, 0.12, 0.85)
    .paint(ellipsoid(0.19, 0.14, 0.3).at(0.66, -0.32, 0.72).mirrored(), BLUSH, 0.12, 0.6)
    .paint(liner, LINER, 0.032)
    .fur({ amount: 0.035, width: 0.11, length: 0.5, from: middle, where: sphere(4).cut(0, heart.grow(0.05)), soft: 0.12 })
    .cut(0.05, folds)
    .cut(0.03, eyeSpace(ellipsoid(0.345, 0.33, 0.7).at(0, 0, 0.3)).mirrored())
    .paint(join(lips.grow(0.016), lips.at(0, -0.035, 0)), { color: 0x4a1c16 }, 0.018, 0.92)
    .cut(0.035, blend(0.06, lips, hollow).skin(MOUTH));
}

/** Small and flat, with two round nostrils. */
function nose(): Shape {
  return blend(0.05, ellipsoid(0.12, 0.08, 0.08), ellipsoid(0.07, 0.055, 0.06).at(0.1, -0.03, -0.01).mirrored())
    .cut(0.02, sphere(0.034).at(0.062, -0.055, 0.075).mirrored())
    .rotate(12, 0, 0).at(0, -0.17, 1.12)
    .skin({ ...SURFACES.skin, color: 0x5b3024, roughness: 0.36, scatter: 0.4 });
}

/** Round and pink inside, like two saucers. */
function ears(): Shape {
  const outer = blend(0.1, ellipsoid(0.46, 0.5, 0.13), ellipsoid(0.24, 0.28, 0.2).at(-0.28, -0.1, -0.02));
  const bowl = ellipsoid(0.35, 0.39, 0.16).at(0.02, 0, 0.14).skin({ ...SURFACES.skin, color: 0xe08e78, scatter: 0.8, fuzz: 0.35 });
  return outer.skin(FUR).cut(0.06, bowl)
    .rotate(0, -14, 14).at(1.22, 0.2, -0.15).mirrored();
}

/** Half a ball: the eyeball hides that it is solid. */
function lid(side: 1 | -1): Shape {
  const half = sphere(EYE.radius + 0.04)
    .keep(0.012, halfSpace([0, -side, 0]), side > 0 ? halfSpace([0, 0, -1], [0, 0, -0.12]) : halfSpace([0, -0.57, -0.82]))
    .skin({ ...SURFACES.fur, ...FACE, color: 0xe2b98c })
    // The mesh is coarser than the rim: on the lower lid, which comes up in a blink, a hard edge would show as steps
    .paint(halfSpace([0, side, 0], [0, side * 0.055, 0]), LINER, side > 0 ? 0.03 : 0.065, side > 0 ? 1 : 0.6);
  return half.at(...EYE.at).mirrored();
}

const brow = (): Shape =>
  blend(0.03, tube([[-0.21, -0.02, 0.02, 0.035], [-0.04, 0.045, 0.03, 0.055], [0.14, 0.04, -0.03, 0.045], [0.28, -0.03, -0.14, 0.01]], 6))
    .skin({ ...SURFACES.fur, color: 0x2c1710, scatter: 0.1 }).at(...BROW).mirrored();

/** The upper row, just behind the lip: a glimpse of it in every smile. */
function teeth(line: Vec3[]): Shape {
  const middle = (line.length - 1) / 2;
  const row = line.slice(middle - 2, middle + 3).flatMap((p, i, some) => {
    if (i === some.length - 1) return [p];
    const next = some[i + 1];
    return [p, [(p[0] + next[0]) / 2, (p[1] + next[1]) / 2, (p[2] + next[2]) / 2 + 0.012] as const];
  });
  return blend(0.014, ...row.map(([x, y, z]) => ellipsoid(0.05, 0.075 - x * x * 0.35, 0.035).rotate(0, x * 50, 0).at(x * 0.86, y - 0.01 + x * x * 0.6, z - 0.13)))
    .skin({ ...SURFACES.ceramic, color: 0xf6ecd6 });
}

export const TONGUE: { root: Vec3; mid: Vec3; tip: Vec3 } = { root: [0, -0.7, 0.34], mid: [0, -0.69, 0.62], tip: [0, -0.72, 0.84] };

const tongue = (): Shape =>
  blend(0.06, ellipsoid(0.21, 0.055, 0.28).at(0, -0.71, 0.55), ellipsoid(0.18, 0.045, 0.16).at(0, -0.72, 0.69))
    .cut(0.05, box(0.006, 0.1, 0.4).at(0, -0.6, 0.66))
    .skin({ ...SURFACES.skin, color: 0xd9635f, roughness: 0.32 });

// -- the fez ------------------------------------------------------------------

/** The fez stands on the middle of its brim. Its own frame: y up through the crown. */
export const FEZ: { at: Vec3; tilt: readonly [number, number, number]; brim: number; crown: number; height: number } = {
  at: [0.16, 0.92, 0.02], tilt: [4, 0, -15], brim: 0.6, crown: 0.46, height: 0.72,
};
/** Which way the cord runs over the crown (degrees from the front to her left), where it falls over the edge, and the tassel. */
const CORD = (46 * Math.PI) / 180;
const onFez = (shape: Shape): Shape => shape.rotate(...FEZ.tilt).at(...FEZ.at);
const cordAt = (r: number, y: number): Vec3 => [Math.sin(CORD) * r, y, Math.cos(CORD) * r];

/** A point of the fez's own frame, in head coordinates. */
export function fezPoint(p: Vec3): Vec3 {
  const node = onFez(sphere(0.001).at(...p)).node;
  if (node.op !== 'place') throw new Error('expected a placed shape');
  return node.pos;
}
export const TASSEL: { edge: Vec3; knot: Vec3; end: Vec3 } = (() => {
  const edge = fezPoint(cordAt(FEZ.crown + 0.035, FEZ.height - 0.02));
  return { edge, knot: [edge[0] + 0.01, edge[1] - 0.3, edge[2] + 0.01], end: [edge[0] + 0.01, edge[1] - 0.8, edge[2] + 0.01] };
})();

function fez(): Shape {
  const { brim, crown, height } = FEZ;
  return onFez(
    lathe([[0, -0.06], [brim, -0.06], [brim + 0.005, 0.02], [(brim + crown) / 2 - 0.012, height * 0.52], [crown, height - 0.03], [crown - 0.06, height], [0, height + 0.02]], 0.035)
      .noise({ amount: 0.012, size: 0.4, seed: 6 })
      // Open below: it shows its lining when it flies off her head
      .cut(0.02, ellipsoid(brim - 0.06, 0.42, brim - 0.06).at(0, -0.06, 0).skin({ ...SURFACES.cloth, color: 0x3a1512 })),
  ).skin(FELT_RED);
}

function fezBraid(): Shape {
  const { brim, height } = FEZ;
  const band = join(torus(brim + 0.03, 0.03).at(0, 0.03, 0), torus(brim + 0.012, 0.03).at(0, 0.13, 0));
  const button = ellipsoid(0.075, 0.05, 0.075).at(0, height + 0.045, 0);
  const cord = tube([[0, height + 0.05, 0, 0.026], [...cordAt(0.25, height + 0.055), 0.026], [...cordAt(FEZ.crown - 0.02, height + 0.03), 0.026], [...cordAt(FEZ.crown + 0.035, height - 0.02), 0.026]], 6);
  return onFez(join(band, button, cord)).ribs({ amount: 0.006, size: 0.05, along: [0.6, 0.7, 0.4] }).skin(BRAID);
}

function tassel(): Shape {
  const { edge, knot, end } = TASSEL;
  const mid: Vec3 = [(knot[0] + end[0]) / 2, (knot[1] + end[1]) / 2, (knot[2] + end[2]) / 2];
  const skirt = blend(0.03, limb([knot[0], knot[1] - 0.07, knot[2]], mid, 0.075, 0.115), limb(mid, [end[0], end[1] + 0.1, end[2]], 0.115, 0.135))
    .cut(0.01, halfSpace([0, 1, 0], [0, end[1] + 0.03, 0]))
    .fur({ amount: 0.02, width: 0.035, length: 1.5, along: [0, -1, 0], seed: 3 });
  return join(limb(edge, knot, 0.026), sphere(0.085).at(...knot), torus(0.076, 0.025).at(knot[0], knot[1] - 0.1, knot[2]), skirt).skin(BRAID);
}

// -- faces --------------------------------------------------------------------

const CORNER: Vec3 = [0.6, -0.42, 0.68];
const other = (v: Vec3): Vec3 => [-v[0], v[1], v[2]];
const smile = (name: 'smileL' | 'smileR', side: (v: Vec3) => Vec3): Morph => ({
  name,
  brushes: [
    { at: side(CORNER), size: 0.4, move: side([0.09, 0.17, -0.02]) },
    // The cheek has to bulge, or the lower lid would come through it
    { at: side([0.58, -0.24, 0.8]), size: 0.36, puff: 0.09 },
  ],
});

const MORPHS: Morph[] = [
  smile('smileL', (v) => v),
  smile('smileR', other),
  {
    name: 'frown',
    brushes: [
      { at: CORNER, size: 0.42, move: [-0.02, -0.15, 0.03], mirrored: true },
      { at: [0, -0.7, 1.0], size: 0.3, move: [0, 0.07, 0.04] },
    ],
  },
  {
    name: 'pucker',
    brushes: [
      { at: CORNER, size: 0.52, move: [-0.24, -0.04, 0.2], mirrored: true },
      { at: [0, -0.56, 1.05], size: [0.4, 0.3, 0.4], move: [0, 0.01, 0.14] },
    ],
  },
  { name: 'sneer', brushes: [{ at: [0.22, -0.4, 1.05], size: 0.34, move: [0.02, 0.11, -0.02], mirrored: true }] },
  { name: 'squint', brushes: [{ at: [0.54, -0.28, 0.82], size: [0.42, 0.3, 0.5], move: [0, 0.1, 0.05], mirrored: true }] },
  { name: 'puff', brushes: [{ at: [0.6, -0.44, 0.6], size: 0.5, puff: 0.2, mirrored: true }] },
  { name: 'browL', brushes: [{ at: [0.46, 0.58, 0.8], size: 0.4, move: [0, 0.08, 0] }] },
  { name: 'browR', brushes: [{ at: [-0.46, 0.58, 0.8], size: 0.4, move: [0, 0.08, 0] }] },
];

/** A pout shows no teeth: they draw back behind the lip. */
const HIDDEN_TEETH: Morph[] = (['frown', 'pucker'] as const).map((name) => ({ name, brushes: [{ at: [0, -0.6, 0.9], size: 2, move: [0, 0.1, -0.14] }] }));

const enlargedMorph = ({ name, brushes }: Morph): Morph => ({
  name,
  brushes: brushes.map((b) => {
    const size = b.size === undefined ? undefined : typeof b.size === 'number' ? b.size * SIZE : enlarged(b.size);
    const stroke = { ...b, at: enlarged(b.at), size };
    if ('move' in stroke) return { ...stroke, move: enlarged(stroke.move) };
    return 'puff' in stroke ? { ...stroke, puff: stroke.puff * SIZE } : stroke;
  }),
});

const enlargedPart = (part: SculptPart): SculptPart => ({
  ...part,
  shape: part.shape.scale(SIZE),
  morphs: part.morphs?.map(enlargedMorph),
  boneMasks: part.boneMasks?.map((m) => ({ ...m, mask: m.mask.scale(SIZE), soft: m.soft * SIZE })),
});

export function headParts(plan: BodyPlan): SculptPart[] {
  // Everything below the line of the lips goes with the jaw
  const belowLips = halfSpace([0, 1, LIP_SLOPE], [0, LIP_LEVEL, 0]).keep(0, ellipsoid(0.68, 0.62, 0.95).at(0, -0.74, 0.62));
  const shared = { mesh: 'head', origin: plan.head };
  const { form, line } = bareHead();
  const parts: SculptPart[] = [
    {
      ...shared, name: 'face', shape: skin(form, line), cell: 0.041, bones: 'head', morphs: MORPHS, shadedBy: ['fez', 'ears'],
      boneMasks: [{ bone: 'jaw', mask: belowLips, soft: 0.05 }],
    },
    { ...shared, name: 'nose', shape: nose(), cell: 0.021, bones: 'head' },
    { ...shared, name: 'ears', shape: ears(), cell: 0.044, bones: ['earL', 'earR'], sharpness: 20, shadedBy: ['face'] },
    { ...shared, name: 'lidsUp', shape: lid(1), cell: 0.039, bones: ['lidUpL', 'lidUpR'], sharpness: 24 },
    { ...shared, name: 'lidsLow', shape: lid(-1), cell: 0.039, bones: ['lidLowL', 'lidLowR'], sharpness: 24 },
    { ...shared, name: 'brows', shape: brow(), cell: 0.024, bones: ['browL', 'browR'], sharpness: 20 },
    { ...shared, name: 'teeth', shape: teeth(line), cell: 0.02, bones: 'head', morphs: HIDDEN_TEETH },
    { ...shared, name: 'tongue', shape: tongue(), cell: 0.026, bones: ['tongueA', 'tongueB'], sharpness: 6 },
    { ...shared, name: 'fez', shape: fez(), cell: 0.055, bones: 'fez' },
    { ...shared, name: 'fezBraid', shape: fezBraid(), cell: 0.023, bones: 'fez' },
    { ...shared, name: 'tassel', shape: tassel(), cell: 0.021, bones: ['tasselA', 'tasselB'], sharpness: 6 },
  ];
  return parts.map(enlargedPart);
}
