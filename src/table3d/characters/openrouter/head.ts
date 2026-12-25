// The head: a broad, lively face in brass-coloured enamel with a panel of
// petrol let into it round the left eye. Behind it no closed skull but a
// frame (skull.ts) and the mane that is plugged into it (Mane.ts).

import type { BodyPlan } from '../rig/body';
import { androidHead, type HeadLook } from '../android/AndroidHead';
import type { FaceShape } from '../android/faceForm';
import { cylinder, join, lathe, slab, torus, type Shape } from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';
import { AMBER, BONE, BRASS, CORAL, GILT, GUNMETAL } from './palette';

export const FACE: FaceShape = {
  width: 1.07, jaw: 1, chin: 1.05, chinOut: 0.012, cheekbones: 1.55, cheeks: 0.25, browRidge: 1.15,
  nose: { out: 1.04, width: 1.14, tip: 0.012, bridge: 1.05 },
  lips: { width: 1.16, upper: 0.98, lower: 1.05, corners: 0.012 },
  eyes: { width: 1.02, height: 0.98, tilt: 4, peak: 0.5 },
};

const SKIN = { color: 0xc79560, roughness: 0.4, scatter: 0.3 };

/** The inlaid panel: forehead, eye and cheekbone of the left side. Its seam runs down the flank of the nose and sweeps back to the ear. */
const PANEL_OUTLINE = [
  [-0.4, 1.4], [-0.24, 0.98], [-0.08, 0.66], [0.02, 0.4], [0.06, 0.14], [0.085, -0.08], [0.155, -0.24], [0.29, -0.365], [0.44, -0.5], [0.56, -0.68], [0.64, -0.95], [1.3, -1.2], [1.3, 1.4],
] as const;
export const PANEL = slab(PANEL_OUTLINE, 2, 0.002, 4);

/** The skull itself is made of bars and cables (skull.ts, Mane.ts); here only the hinges it hangs in, which differ from left to right. */
function hinges(): SculptPart[] {
  /** A flat round piece where a person has an ear; `out`: how far from the middle of the head. */
  const ear = (size: number, out: number): Shape =>
    lathe([[0, -0.1], [size, -0.1], [size, 0.02], [size * 0.86, 0.06], [size * 0.66, 0.06], [size * 0.58, 0.03], [0, 0.03]], 0.012, 4)
      .skin(BRASS).paint(cylinder(size * 0.6, 1), GUNMETAL, 0.012).rotate(0, 0, -90).rotate(0, 9, 0).at(out, -0.1, -0.12);
  return [
    { name: 'earHinges', cell: 0.033, shape: join(ear(0.2, 0.79), ear(0.165, 0.775).flipped(), torus(0.2, 0.016).rotate(0, 0, -90).rotate(0, 9, 0).at(0.8, -0.1, -0.12).skin(CORAL)) },
  ];
}

const LOOK: HeadLook = {
  face: FACE,
  shell: {
    seam: { color: 0xe0b56a, width: 0.006, metal: 0.9 },
    light: { color: AMBER, width: 0.0095 },
    brow: { color: 0x2c2230, metal: 0.2, glow: 0 },
    lash: 0x1c1218,
    lips: { color: 0xa8483a, amount: 0.42 },
  },
  skin: SKIN,
  blush: { color: 0xd9774f, amount: 0.3 },
  skull: BONE,
  mechanism: GUNMETAL,
  trim: GILT,
  brow: { line: [[0.145, 0.33, 0.017], [0.2, 0.35, 0.027], [0.3, 0.375, 0.029], [0.42, 0.38, 0.0235], [0.53, 0.35, 0.014], [0.61, 0.305, 0.003]] },
  eyes: {
    white: 0xe9e4dc, rim: 0x1a0d14, size: 0.52, pupil: 0.42, power: 0.5,
    iris: [{ inner: 0xffb03e, outer: 0x9a4208 }, { inner: 0xc79aff, outer: 0x4a1f8e }],
  },
  crown: hinges,
};

const { parts, ...rest } = androidHead(LOOK);
/** Coarser than usual: most of the mechanism lies under the mane. */
const CELLS: Record<string, number> = { lidsUp: 0.03, lidsLow: 0.03, mechanism: 0.055 };

export const HEAD = {
  ...rest,
  /** With ears of its own, which differ from left to right, and a row of teeth as wide as the mouth. */
  parts: (plan: BodyPlan): SculptPart[] =>
    parts(plan).filter(({ name }) => name !== 'ears').map((part) => ({
      ...part, cell: CELLS[part.name] ?? part.cell, shape: part.name === 'teeth' ? part.shape.stretch(1.25, 1, 1) : part.shape,
    })),
};
