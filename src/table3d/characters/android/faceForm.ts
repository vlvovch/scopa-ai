// The form of an android's face: a human face as a sculptor would draw it,
// outline first (front and side view), then the features pressed out of it
// and into it with soft strokes. No edge anywhere but the lids and the lips,
// so highlights run over it in one line. Head coordinates: +z forward, +y
// up, +x to the figure's left; all measures in table units, for a head about
// 2 units high.

import { blend, ellipsoid, halfSpace, limb, loft, slab, sphere, type Shape, type Stroke, type Vec3 } from '../sculpt/sdf';

/** What makes one person differ from another. Everything is a factor or a small shift around 0; {} is the average face. */
export interface FaceShape {
  /** Width of the whole face, 1 = average. */
  width?: number;
  /** Width of the jaw against the rest: below 1 pointed, above 1 square. */
  jaw?: number;
  /** Squareness of the whole head seen from above, 1 = average: more gives it flat sides and a flat forehead. */
  square?: number;
  /** Size of the chin, and how far it comes forward (units). */
  chin?: number;
  chinOut?: number;
  /** Cheekbones: 0 = soft round face .. 1 = average .. 2 = chiselled. */
  cheekbones?: number;
  /** Fullness of the cheeks below them, -1 hollow .. 1 childlike. */
  cheeks?: number;
  /** Height of the bony ridge under the brows, 1 = average. */
  browRidge?: number;
  nose?: {
    /** How far it stands out, and how wide tip and wings are, 1 = average. */
    out?: number;
    width?: number;
    /** Units the tip lies higher (+) or lower. */
    tip?: number;
    /** Height of the bridge, 1 = average: more makes the profile straighter. */
    bridge?: number;
  };
  lips?: {
    width?: number;
    /** Fullness of the upper and lower lip. */
    upper?: number;
    lower?: number;
    /** Units the corners sit higher at rest. */
    corners?: number;
  };
  eyes?: {
    width?: number;
    height?: number;
    /** Degrees the outer corners lie higher. */
    tilt?: number;
    /** -1 = highest point towards the nose .. 1 = towards the temple. */
    peak?: number;
    /** Units the lids stand out from the face. */
    lids?: number;
  };
}

/** The eyeball. It lies deeper than in plan.ts, so that brow and cheekbone protect it as in a real skull. */
export const EYE: { at: Vec3; radius: number } = { at: [0.338, 0.045, 0.47], radius: 0.26 };
/**
 * Degrees the eye openings look outwards, following the curve of the face. The balls look straight
 * ahead: much more than this, and the white is all on the outer side, which reads as a squint.
 */
export const EYE_YAW = 4;
/** Moving lids run in the gap between eyeball and faceplate. */
export const LID_THICKNESS = 0.014;
export const SOCKET = EYE.radius + 0.02;
export const PLATE = 0.046;

/** Height of the line between the lips. */
export const MOUTH_Y = -0.548;
const HALF_HEIGHT = 1.02;

/** Head without a face: what skull and faceplate share. */
export function headForm(shape: FaceShape = {}): Shape {
  const w = shape.width ?? 1, jaw = w * (shape.jaw ?? 1);
  return loft(HALF_HEIGHT, [
    // y, half width, front, back, z of the widest place
    [-0.97, 0.2 * jaw, 0.735, 0.2, 0.46],
    [-0.88, 0.335 * jaw, 0.795, 0.04, 0.36],
    [-0.72, 0.475 * jaw, 0.79, -0.24, 0.2],
    [-0.52, 0.59 * (w + jaw) / 2, 0.795, -0.56, 0.05],
    [-0.3, 0.68 * w, 0.8, -0.78, -0.04],
    [-0.05, 0.735 * w, 0.8, -0.91, -0.08],
    [0.2, 0.755 * w, 0.815, -0.95, -0.1],
    [0.45, 0.74 * w, 0.82, -0.94, -0.11],
    [0.68, 0.635 * w, 0.765, -0.83, -0.12],
    [0.86, 0.48 * w, 0.595, -0.61, -0.12],
    [0.96, 0.285 * w, 0.33, -0.4, -0.12],
  ], 2.25 * (shape.square ?? 1));
}

/** x, y pairs. */
export type Outline = readonly (readonly [number, number])[];

/** Edge of the faceplate from the side (z, y): over the forehead, down in front of the ear, to the corner of the jaw. */
const PLATE_EDGE: Outline = [[0.6, 1.15], [0.56, 0.92], [0.465, 0.74], [0.3, 0.5], [0.165, 0.2], [0.11, -0.1], [0.04, -0.4], [-0.02, -0.62]];

/** Everything in front of that edge. */
export const plateRegion = (edge: Outline = PLATE_EDGE): Shape =>
  slab([...edge, [0.2, -1.2], [1.8, -1.2], [1.8, 1.15]], 2, 0.005, 5).rotate(0, -90, 0);

const FRONT = Infinity;

/** The wide, gentle strokes: what the lids lie on. */
function bones(shape: FaceShape): Stroke[] {
  const w = shape.width ?? 1, bone = shape.cheekbones ?? 1, cheeks = shape.cheeks ?? 0, ridge = shape.browRidge ?? 1;
  return [
    // Eye sockets, deepest next to the nose
    { at: [0.33 * w, 0.03, 0], reach: [0.42, 0.33, FRONT], push: -0.062, mirrored: true },
    { at: [0.155, 0.08, 0], reach: [0.17, 0.24, FRONT], push: -0.04, mirrored: true },
    // Brow ridge, falling off towards the temple
    { path: [[0.1, 0.3, 0, 0.17, 0.7], [0.3, 0.355, 0, 0.19, 1], [0.52 * w, 0.32, 0, 0.18, 0.8], [0.68 * w, 0.2, 0, 0.16, 0.2]], push: 0.05 * ridge, flat: true, mirrored: true },
    // Cheekbones and the plane below them
    { at: [0.54 * w, -0.13, 0.5], reach: [0.36, 0.26, 0.6], push: 0.06 * bone, mirrored: true },
    { at: [0.5 * w, -0.46, 0.45], reach: [0.34, 0.34, 0.6], push: -0.02 + 0.05 * cheeks, mirrored: true },
    // Temples
    { at: [0.74 * w, 0.3, 0.3], reach: [0.4, 0.36, 0.42], push: -0.035, mirrored: true },
  ];
}

function features(shape: FaceShape): Stroke[] {
  const { nose = {}, lips = {} } = shape;
  const out = nose.out ?? 1, wide = nose.width ?? 1, tip = nose.tip ?? 0, bridge = nose.bridge ?? 1;
  const lip = lips.width ?? 1, upper = lips.upper ?? 1, lower = lips.lower ?? 1, up = lips.corners ?? 0;
  return [
    // Nose: from between the brows to the tip, then the wings
    {
      path: [
        [0, 0.36, 0, 0.2, 0.0], [0, 0.22, 0, 0.165, 0.16 * bridge], [0, 0.06, 0, 0.155, 0.46 * bridge], [0, -0.08, 0, 0.165, 0.75],
        [0, -0.175 + tip, 0, 0.185 * wide, 0.97], [0, -0.22 + tip, 0, 0.165 * wide, 1], [0, -0.262 + tip, 0, 0.125 * wide, 0.92],
      ],
      push: 0.2 * out, flat: true,
    },
    { at: [0.108 * wide, -0.262 + tip * 0.6, 0], reach: [0.125, 0.115, FRONT], push: 0.056 * out, mirrored: true },
    { at: [0, -0.2 + tip, 0], reach: [0.12, 0.12, FRONT], push: 0.018 * out },
    // The nose ends here, and does not run out into the lip. Beside it the cheek stays full: a fold there makes a face old
    { path: [[-0.18 * wide, -0.37, 0, 0.11, 0.12], [0, -0.375 + tip * 0.5, 0, 0.12, 1], [0.18 * wide, -0.37, 0, 0.11, 0.12]], push: -0.035, flat: true },
    // The mouth lies on a gentle hill
    { at: [0, -0.5, 0], reach: [0.46, 0.34, FRONT], push: 0.026 },
    // Philtrum
    { path: [[0, -0.4, 0, 0.05, 0.6], [0, -0.47, 0, 0.055, 1]], push: -0.02, flat: true },
    // Lips: the upper with its bow, the lower fuller
    {
      path: [
        [0.265 * lip, MOUTH_Y + 0.012 + up, 0, 0.055, 0.1], [0.17 * lip, MOUTH_Y + 0.04, 0, 0.085, 0.62], [0.06 * lip, MOUTH_Y + 0.068, 0, 0.1, 1],
        [0, MOUTH_Y + 0.06, 0, 0.1, 0.94],
      ],
      push: 0.054 * upper, flat: true, mirrored: true,
    },
    {
      path: [
        [-0.24 * lip, MOUTH_Y - 0.018 + up, 0, 0.055, 0.1], [-0.12 * lip, MOUTH_Y - 0.062, 0, 0.11, 0.85], [0, MOUTH_Y - 0.07, 0, 0.12, 1],
        [0.12 * lip, MOUTH_Y - 0.062, 0, 0.11, 0.85], [0.24 * lip, MOUTH_Y - 0.018 + up, 0, 0.055, 0.1],
      ],
      push: 0.064 * lower, flat: true,
    },
    // Dimples at the corners of the mouth, and the hollow above the chin
    { at: [0.3 * lip, MOUTH_Y + up, 0], reach: [0.1, 0.1, FRONT], push: -0.01, mirrored: true },
    { at: [0, -0.735, 0], reach: [0.3, 0.13, FRONT], push: -0.03 },
    { at: [0, -0.89, 0], reach: [0.3 * (shape.chin ?? 1), 0.22, FRONT], push: 0.055 + (shape.chinOut ?? 0) },
  ];
}

/** A shape modelled in front of the left eye (x outwards, y up, z out of the face), put in its place on both sides. */
export function atEyes(shape: Shape, face: FaceShape, angle = 0): Shape {
  return shape.rotate(-2, 0, (face.eyes?.tilt ?? 0) + angle).rotate(0, EYE_YAW, 0).at(...EYE.at).mirrored();
}

/** Outline of the opening between the lids, as a prism through the face. */
export function eyeOpening(face: FaceShape): Shape {
  const { width = 1, height = 1, peak = 0 } = face.eyes ?? {};
  const p = 0.035 * peak;
  const outline = ([
    [-0.214, -0.04], [-0.175, 0.008], [-0.11 + p, 0.074], [-0.005 + p, 0.113], [0.1 + p, 0.099], [0.172, 0.055], [0.216, 0.012],
    [0.16, -0.05], [0.05, -0.096], [-0.07, -0.092], [-0.165, -0.06],
  ] as const).map(([x, y]) => [x * width, y * height] as const);
  return atEyes(slab(outline, 1, 0.004, 4).at(0, 0, 1), face);
}

/** The nostrils: two small hollows that rise into the tip of the nose. */
export function nostrils(face: FaceShape): Shape {
  const { out = 1, width = 1, tip = 0 } = face.nose ?? {};
  const x = 0.062 * width, y = -0.345 + tip * 0.8, z = 0.86 + 0.06 * out;
  return limb([x, y, z], [x * 0.75, y + 0.06, z + 0.012], 0.017, 0.011).mirrored();
}

/** The gap between the lips, seen from the front: a thin lens that follows them, pressed through to the hollow. */
function lipGap(face: FaceShape): Shape {
  const w = 0.262 * (face.lips?.width ?? 1), up = face.lips?.corners ?? 0;
  // Share of the half width, height of the line, half the gap
  const half = [[0, -0.004, 0.0125], [0.28, -0.007, 0.012], [0.6, 0.002, 0.0092], [0.85, 0.005, 0.0052], [1, 0.008 + up, 0.001]] as const;
  const right = half.map(([x, y, r]) => [x * w, MOUTH_Y + y + r, MOUTH_Y + y - r] as const);
  const left = right.slice(1).map(([x, top, low]) => [-x, top, low] as const).reverse();
  const all = [...left, ...right];
  return slab([...all.map(([x, top]) => [x, top] as const), ...all.reverse().map(([x, , low]) => [x, low] as const)], 0.45, 0.002, 3).at(0, 0, 0.9);
}

/** The red of the lips, seen from the front. */
export function lipsOutline(face: FaceShape): [number, number][] {
  const { width = 1, upper = 1, lower = 1, corners = 0 } = face.lips ?? {};
  const w = 0.275 * width;
  const top = [[0, 0.07], [0.2, 0.086], [0.42, 0.068], [0.72, 0.034]] as const;
  const under = [[0.78, -0.05], [0.5, -0.098], [0.2, -0.122]] as const;
  const right: [number, number][] = [
    ...top.map(([x, y]): [number, number] => [x * w, MOUTH_Y + y * (0.4 + 0.6 * upper)]),
    [w, MOUTH_Y + 0.006 + corners],
    ...under.map(([x, y]): [number, number] => [x * w, MOUTH_Y + y * (0.4 + 0.6 * lower)]),
  ];
  return [...right, [0, MOUTH_Y - 0.125 * (0.4 + 0.6 * lower)], ...right.slice(1).reverse().map(([x, y]): [number, number] => [-x, y])];
}

/** The solid face with features but without openings. */
export function faceSolid(face: FaceShape): Shape {
  const bulge = sphere(SOCKET + PLATE + (face.eyes?.lids ?? 0)).at(...EYE.at).mirrored();
  // The edge of the jaw rises from the chin to the ear
  const throat = halfSpace([0, -0.8, -0.6], [0, -0.985, 0.56]);
  // The steep strokes come last: among those under the lids they would bend its distances, and leave a crease below the eyes
  return blend(0.11, headForm(face).keep(0.12, throat).swell(...bones(face)), bulge).swell(...features(face));
}

/** Slit between the lips, and the hollow of the mouth behind them. */
export function mouthOpening(face: FaceShape): { slit: Shape; hollow: Shape } {
  const hollow = blend(0.05,
    ellipsoid(0.27 * (face.lips?.width ?? 1), 0.1, 0.34).at(0, MOUTH_Y - 0.03, 0.42),
    limb([-0.1, MOUTH_Y, 0.3], [0.1, MOUTH_Y, 0.3], 0.14),
  );
  return { slit: lipGap(face), hollow };
}
