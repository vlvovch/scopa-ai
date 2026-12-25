// Gemini's head: a narrow pearl face, and a cranium of midnight-blue glass
// (Dome.ts). There is no edge between the two: the pearl goes on under the
// glass, and the glass grows out of nothing above it, so that the skull
// itself turns transparent. An edge across the forehead made it a cap.

import { androidHead, type AndroidFace, type HeadLook } from '../android/AndroidHead';
import { plateRegion, type FaceShape, type Outline } from '../android/faceForm';
import { trimHidden } from '../android/headTrim';
import type { BodyPlan } from '../rig/body';
import type { Humanoid } from '../rig/Humanoid';
import { blend, box, cylinder, halfSpace, join, lathe, limb, loft, slab, type Shape } from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';
import { BLUE, GUNMETAL, PEARL, SILVER } from './body';

const WIDTH = 0.94;
const FACE: FaceShape = {
  width: WIDTH, jaw: 0.94, chin: 0.9, chinOut: -0.034, cheekbones: 0.36, cheeks: 1.75, browRidge: 0.35,
  nose: { out: 0.74, width: 0.84, tip: 0.045, bridge: 1.05 },
  lips: { width: 0.74, upper: 0.95, lower: 1, corners: 0.008 },
  eyes: { width: 1, height: 1.08, tilt: 5, peak: 0.2 },
};

/** Rosier than the body: the face mostly lies in the shade, where the blue of the body turns to grey. */
const SKIN = { ...PEARL, color: 0xf0dde2, scatter: 0.7 };

/** Height of the middle of the cranium's outline. */
const MIDDLE = 0.33;
/**
 * The cranium: along the face it is the head the face was made for (headForm), so that the one runs into the other
 * without a step; behind that it is a little higher, and widest far back, as a skull is: bent over the cards he shows
 * the top of it, and a longer or narrower one looks like a bell jar. y, half width, front, back, z of the widest place.
 */
export const CRANIUM = loft(0.84, ([
  [-0.45, 0.62, 0.795, -0.62, 0.02], [-0.3, 0.68, 0.8, -0.78, -0.05], [-0.05, 0.74, 0.8, -0.91, -0.12], [0.2, 0.77, 0.815, -0.95, -0.17],
  [0.45, 0.775, 0.822, -0.955, -0.21], [0.65, 0.735, 0.782, -0.925, -0.23], [0.81, 0.66, 0.68, -0.86, -0.24], [0.94, 0.56, 0.525, -0.76, -0.24],
  [1.05, 0.41, 0.31, -0.6, -0.23], [1.13, 0.23, 0.07, -0.42, -0.21],
] as const).map(([y, half, front, back, middle]) => [y - MIDDLE, half * WIDTH, front, back, middle] as const), 2.2).at(0, MIDDLE, 0);

/** Edge of the faceplate below the glass, from the side (z, y): down in front of the ear. */
const SIDE: Outline = [[0.8, 1.4], [0.76, 0.95], [0.68, 0.76], [0.56, 0.64], [0.42, 0.55], [0.27, 0.42], [0.165, 0.2], [0.11, -0.1], [0.04, -0.4], [-0.02, -0.62]];
/** Where the pearl begins to turn into glass, from the side: behind the ring at the temple. */
const TEMPLE: Outline = [[0.8, 1.4], [0.76, 0.95], [0.7, 0.72], [0.6, 0.6], [0.48, 0.52], [0.36, 0.42], [0.25, 0.2], [0.2, -0.1], [0.12, -0.4], [0.06, -0.62]];
/** The same from the front (x, y): close above the brows. */
const HAIRLINE: Outline = [
  [-1.3, 0.24], [-0.9, 0.27], [-0.62, 0.32], [-0.38, 0.36], [-0.1, 0.38], [0.2, 0.39], [0.45, 0.36], [0.7, 0.29], [1.3, 0.24], [1.3, -1.5], [-1.3, -1.5],
];
/** What is pearl through and through: the face, and one wave of it that runs up over the left brow. */
export const PEARLY = blend(0.12,
  plateRegion(TEMPLE).keep(0.03, slab(HAIRLINE, 2, 0.01, 4)),
  limb([0.1, 0.28, 0.78], [0.24, 0.54, 0.77], 0.13, 0.03),
);
/** The pearl turns into glass within this distance of it. */
export const FADE = 0.4;

/** The glass ends in a slanting line from above the ears down to the nape; this is everything above it. */
export const ABOVE = halfSpace([0, -0.963, -0.27], [0, 0.0559, 0.0157]);

/** What of the face lies in front of the lower end of the glass. */
export const CHEEKS = plateRegion(SIDE);
/** Below the glass the faceplate goes on as far as anything of it can be seen. */
const PLATE = join(CHEEKS, PEARLY.grow(FADE + 0.02).keep(0, ABOVE));

/** Flat silver lenses close to the head, for a narrower one than the kit's. */
function ears(): Shape {
  const r = 0.15;
  return lathe([[0, -0.08], [r, -0.08], [r, 0.01], [r * 0.86, 0.04], [r * 0.62, 0.045], [r * 0.5, 0.025], [0, 0.03]], 0.01, 4)
    .skin(SILVER).paint(cylinder(r * 0.54, 1), GUNMETAL, 0.012).rotate(0, 0, -90).rotate(0, 9, 0).at(0.7, -0.1, -0.14).mirrored();
}

/** A pearl shell closes the back of the head below the glass, as far down as a skull goes. */
const nape = (): Shape =>
  CRANIUM.grow(-0.016).skin(PEARL)
    .cut(0.012, ABOVE.grow(0.012))
    .keep(0.03, halfSpace([0, -1, 0.1], [0, -0.27, -0.6]))
    .keep(0.03, halfSpace([0, 0, 1], [0, 0, -0.01]))
    .cut(0.02, cylinder(0.19, 1).rotate(0, 0, -90).at(0, -0.1, -0.14));

function crown(): SculptPart[] {
  return [
    // Over the pearl, not beside it. Not called 'crown', or the face would lie in its shade
    { name: 'dome', mesh: 'dome', cell: 0.036, shape: CRANIUM.grow(0.01).keep(0.01, ABOVE).cut(0.002, PEARLY.grow(-0.02)) },
    // Both in the mesh of the body, where trimHidden() does not reach
    { name: 'ownEars', mesh: 'body', cell: 0.022, shape: ears() },
    { name: 'nape', mesh: 'body', cell: 0.042, shape: nape() },
  ];
}

/**
 * What the kit puts into every head and this one cannot have: rods behind the jaw and ears for a broader head, which would
 * hang free here, and the mechanism where one looks into the glass.
 */
const UNWANTED = join(
  limb([0.6, -0.34, -0.02], [0.5, -0.66, 0.12], 0.06).mirrored(), limb([0.61, -0.3, -0.04], [0.56, -0.48, 0.04], 0.075).mirrored(),
  cylinder(0.24, 0.1, 0.01).rotate(0, 0, -90).rotate(0, 9, 0).at(0.735, -0.1, -0.12).mirrored(),
  halfSpace([0, -1, 0], [0, 0.1, 0]).keep(0, halfSpace([0, 0, 1], [0, 0, 0.2])),
);

const LOOK: HeadLook = {
  face: FACE,
  shell: {
    seam: { color: 0x8f9cc4, width: 0.005, metal: 0.9 },
    light: { color: BLUE, width: 0.008 },
    brow: { color: 0x55639c, metal: 0.6, glow: 0 },
    lash: 0x141a38,
    lips: { color: 0xc08a9c, amount: 0.6 },
  },
  skin: SKIN,
  blush: { color: 0xffb9c2, amount: 0.3 },
  skull: PEARL,
  mechanism: GUNMETAL,
  trim: SILVER,
  ears: SILVER,
  brow: { line: [[0.17, 0.35, 0.007], [0.22, 0.361, 0.0135], [0.3, 0.376, 0.0165], [0.39, 0.38, 0.0145], [0.48, 0.364, 0.009], [0.55, 0.338, 0.001]] },
  eyes: {
    white: 0xe6e8f0,
    iris: [{ inner: 0xa8e0ff, outer: 0x1c5fd0 }, { inner: 0xe0b8ff, outer: 0x6a2cc4 }],
    rim: 0x0c0f2c, size: 0.535, pupil: 0.4, power: 0.5,
  },
  plate: PLATE,
  crown,
  lights: [{ border: halfSpace([1, 0, 0]), within: box(0.2, 0.13, 1, 0.01).at(0, 0.47, 0.5) }],
};

const ANDROID = androidHead(LOOK);

/** In a face so pale the creases beside the nose and under the eyes are the first thing one sees: let light into them. */
export const SOFT_FOLDS = /* glsl */ `
  sculptedOcclusion = mix( 1.0, sculptedOcclusion, 0.42 );`;

/** Height of the ring at the temple. */
const RING_Y = 0.43;

/** Lilac lids: as pale as the face they would be taken for the white of the eye when they come down, darker they look sly. */
const LIDS = { color: 0xc6b6da };

export const HEAD = {
  ...ANDROID,
  parts: (plan: BodyPlan): SculptPart[] =>
    ANDROID.parts(plan).map((part) => (part.name.startsWith('lids') ? { ...part, shape: part.shape.paint(box(1, 1, 1), LIDS) } : part)),
  face: (figure: Humanoid): AndroidFace => {
    const face = ANDROID.face(figure);
    const [, centre] = figure.spec.plan.head;
    trimHidden(figure.meshes.head.geometry, UNWANTED, figure.spec.plan.head);
    // The seam of the face mask ends at the ring: further up it would be a crack in the pearl that turns into glass
    const at = figure.meshes.face.geometry.getAttribute('position'), line = figure.meshes.face.geometry.getAttribute('lineA');
    for (let i = 0; i < at.count; i++) if (at.getY(i) - centre > RING_Y) line.setY(i, 0);
    return face;
  },
};
