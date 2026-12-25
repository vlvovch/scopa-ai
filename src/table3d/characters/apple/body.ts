// The small one below the head: satin pearl in few large shells without a
// seam. The trunk is one calm form that narrows towards the hips; where the
// body bends, ribbed sleeves show (sleeves.ts), and only the neck lets one
// see what is inside.

import { neckRadius, PELVIS_END } from '../android/body';
import { beyond, type AndroidLook, type Piece } from '../android/bodyLook';
import type { SeamLook } from '../android/light';
import type { PelvisForm } from '../android/pelvis';
import { ballRadius, cutShoulders, shoulderEnd } from '../android/shoulder';
import { armPlan } from '../rig/body';
import { blend, ellipsoid, halfSpace, lathe, limb, loft, slab, sphere, type Shape } from '../sculpt/sdf';
import { PLAN } from './plan';
import { SLEEVE } from './sleeves';

export const PEARL = { color: 0xcfcbdc, roughness: 0.3, scatter: 0.45 };
export const DARK = { color: 0x2c2740, roughness: 0.36, metal: 0.55 };
export const SILVER = { color: 0xc6c0d4, roughness: 0.28, metal: 0.9 };

const ARM = armPlan(PLAN, 'L');

/** Rib cage and belly in one line, without a bust. */
const TRUNK = loft(0.95, [
  [-0.85, 0.4, 0.29, -0.6, -0.2],
  [-0.6, 0.47, 0.305, -0.62, -0.2],
  [-0.25, 0.62, 0.33, -0.66, -0.2],
  [0.1, 0.76, 0.335, -0.68, -0.2],
  [0.4, 0.78, 0.29, -0.68, -0.2],
  [0.65, 0.62, 0.18, -0.6, -0.2],
  [0.85, 0.4, 0.06, -0.48, -0.2],
], 2.25).at(0, 1.0, 0);

/** Its lower edge, seen from the front: deepest in the middle, high at the flanks. */
const HEM = [[0, 0.4], [0.2, 0.45], [0.38, 0.6], [0.56, 0.82], [0.8, 0.96], [1.3, 1.0]] as const;

function chest(): Shape {
  const [, neckY, neckZ] = PLAN.neck, end = shoulderEnd(PLAN, BODY);
  const neck = neckRadius(BODY), collar = neck + 0.07;
  const form = blend(0.26,
    TRUNK,
    limb([0.2, PLAN.shoulder[1] + 0.02, -0.2], end.at, 0.27, end.radius).mirrored(0.1),
    lathe([[0, 1.3], [0.4, 1.3], [0.42, 1.52], [collar + 0.03, neckY - 0.08], [collar, neckY + 0.05], [0, neckY + 0.05]], 0.03, 4).at(0, 0, neckZ),
  );
  const hem = slab([...HEM.map(([a, b]) => [-a, b] as const).reverse(), ...HEM.slice(1), [1.3, -1], [-1.3, -1]], 2, 0.03);
  return cutShoulders(form.skin(PEARL)
    .paint(ellipsoid(0.85, 0.8, 0.9).at(0, 1.1, 0.1), { glow: 0.7 }, 0.6)
    .paint(ellipsoid(0.5, 0.5, 0.6).at(0, 1.12, 0.2), { glow: 0.95 }, 0.5), PLAN, BODY)
    .cut(0.06,
      limb([0, neckY - 0.3, neckZ], [0, neckY + 0.6, neckZ], neck + 0.04),
      beyond([0, 1, 0.42], [0, neckY + 0.02, neckZ + neck]),
    )
    // Softer: the corner where the hem meets the flank shows as soon as an arm reaches out
    .cut(0.15, hem)
    .paint(limb([0, neckY - 0.7, neckZ], [0, neckY - 0.4, neckZ], neck + 0.09), DARK, 0.045);
}

const PELVIS: PelvisForm = { at: [0, -0.3, -0.2], radii: [0.66, 0.85, 0.52] };

/** A shallow bowl for the ribbed waist to stand in. */
function hips(): Shape {
  const rim = [[0, 0.02], [0.25, 0.04], [0.45, 0.14], [0.62, 0.22], [1.2, 0.24], [1.2, 1], [-1.2, 1], [-1.2, 0.24], [-0.62, 0.22], [-0.45, 0.14], [-0.25, 0.04]] as const;
  return ellipsoid(...PELVIS.radii).at(...PELVIS.at).skin({ ...PEARL, glow: 0.6 })
    .cut(0.05, slab(rim, 2, 0.02, 3))
    .cut(0.02, halfSpace([0, 1, 0], [0, PELVIS_END, 0]));
}

/** Shoulder and upper arm in one. */
function upperArm(): Shape {
  const r = PLAN.armRadius, L = ARM.upperLength;
  return blend(0.16,
    sphere(ballRadius(PLAN, BODY)),
    lathe([[0, 0.08], [r * 0.9, 0.08], [r * 0.88, L * 0.3], [r * 0.82, L * 0.56], [r * 0.72, L - 0.17], [0, L - 0.17]], 0.03, 4),
    ellipsoid(r * 0.5, L * 0.26, r * 0.5).at(0, L * 0.44, -r * 0.34),
  ).skin({ ...PEARL, glow: 0.6 });
}

/** The forearm in one piece from the elbow to the wrist. */
function foreArm(): Shape {
  const r = PLAN.armRadius, F = ARM.foreLength;
  return blend(0.12,
    lathe([[0, 0.14], [r * 0.7, 0.14], [r * 0.86, F * 0.26], [r * 0.8, F * 0.44], [r * 0.66, F * 0.66], [r * 0.58, F * 0.84], [0, F * 0.84]], 0.03, 4),
    ellipsoid(r * 0.5, F * 0.24, r * 0.5).at(r * 0.2, F * 0.3, -r * 0.16),
  ).skin({ ...PEARL, glow: 0.6 });
}

function shape(piece: Piece, given: Shape): Shape {
  switch (piece) {
    case 'chest':
      return chest();
    case 'hips':
      return hips();
    case 'cap':
      return upperArm();
    case 'fore':
      return foreArm();
    case 'upper':
      // In one with the shoulder; what must be left of it hides in the sleeve of the elbow
      return limb([0, ARM.upperLength * 0.8, 0], [0, ARM.upperLength - 0.1, 0], PLAN.armRadius * 0.4).skin(SLEEVE);
    case 'cuff':
      return limb([0, ARM.foreLength * 0.8, 0], [0, ARM.foreLength * 0.94, 0], PLAN.armRadius * 0.36).skin(SLEEVE);
    default:
      // Hands: without the seams everybody has, and with light under every shell, most in the finger tips
      return given.paint(sphere(9), { fleck: 0, glow: piece === 'tip' ? 0.74 : 0.62 });
  }
}

export const BODY: AndroidLook = {
  shell: PEARL,
  joint: SLEEVE,
  trim: SILVER,
  spine: DARK,
  pad: { color: 0xd9bccb, roughness: 0.5, scatter: 0.5 },
  cables: [{ color: 0xbfb8d0, roughness: 0.4 }, { color: 0x3a3350, roughness: 0.45 }],
  // Thin enough for the kit's hinges to disappear in the sleeves
  girth: 0.8,
  ball: 0.255,
  // The sleeve of the shoulder: ribs that close round the ball
  bearing: [{
    outline: [
      [0.9, -0.06], [0.925, -0.01], [0.905, 0.04], [0.87, 0.03], [0.885, 0.07], [0.86, 0.105], [0.825, 0.085], [0.835, 0.125], [0.81, 0.15], [0.78, 0.115],
    ],
    surface: SLEEVE,
  }],
  neck: 0.29,
  // Of the kit's trunk nothing is seen but the neck: keep all of it well inside
  trunk: { breadth: 0.75, depth: 0.5, fullness: 0, waist: 0.36, plates: [], arch: { top: 0.85, sides: 0.75 } },
  // What shines in the chest is the pearl itself
  core: { y: 0.5, size: [0.02, 0.02], color: 0x000000, hot: 0x000000 },
  pelvis: PELVIS,
  accents: 0,
  shape,
};

export const SEAMS: SeamLook = { color: 0x8d84a8, metal: 0.4, roughness: 0.4, width: 0.004 };
