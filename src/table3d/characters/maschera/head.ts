// La Maschera's face: a white bauta. Modelled around the centre of the head:
// +z forward, +y up, +x to the figure's left.
//
// It never moves, so its light has to: the brows hang over the eyes and the
// lower half juts out like a prow, which makes it brighten when the head is
// raised and darken when it sinks. Everything curves upwards at the outer
// ends, or the empty face would look stern.

import { SurfaceProbe } from '../sculpt/place';
import {
  blend, box, ellipsoid, halfSpace, join, slab, sphere, tube, type Shape, type Vec3,
} from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';
import type { BodyPlan, EyePlan } from '../rig/body';
import { GOLD, PAPIER, RUBY, SHADOW } from './materials';

export const EYE: EyePlan = { at: [0.375, 0.09, 0.545], radius: 0.29 };

/** The opening of the left eye, seen from the front, around EYE.at. */
const ALMOND = [[-0.27, -0.075], [-0.12, 0.095], [0.09, 0.15], [0.31, 0.135], [0.2, -0.05], [-0.04, -0.14]] as const;
const opening = (grow: number): Shape =>
  slab(ALMOND, 0.7, 0.02, 5).grow(grow).at(EYE.at[0], EYE.at[1], 1.1);

/** Where the hood leaves the mask free, seen from the front (around the centre of the head). */
export const FACE_OPENING = Array.from({ length: 24 }, (_, i) => {
  const a = (i / 24) * 2 * Math.PI, x = Math.sin(a), y = Math.cos(a);
  const peak = y > 0 ? 0.09 * Math.exp(-((x / 0.28) ** 2)) : 0;
  return [x * 0.8, (y > 0 ? y * 0.78 : y * 1.02) - peak] as const;
});
/** The mask ends at the hood's rolled edge; only the cheeks and the prow stand out in front of it. */
const BEFORE_HOOD = join(slab(FACE_OPENING, 2, 0.02).at(0, 0, 1), box(1.5, 1, 1, 0).at(0, -1.02, 1.44));

/** The solid behind the painted face. */
function form(): Shape {
  const face = blend(0.12,
    ellipsoid(0.88, 1.04, 0.76).at(0, 0.12, 0.2),
    // brows: one high calm arch over each eye, running down into the nose
    tube([[0.09, 0.12, 1.02, 0.06], [0.13, 0.32, 0.99, 0.085], [0.34, 0.45, 0.93, 0.095], [0.6, 0.42, 0.75, 0.085], [0.8, 0.24, 0.48, 0.04]], 5).mirrored(),
    // cheekbones
    ellipsoid(0.33, 0.2, 0.26).rotate(0, 0, 20).at(0.54, -0.18, 0.68).mirrored(),
  ).cut(0.18, ellipsoid(0.27, 0.16, 0.2).at(0.4, 0.09, 1.05).mirrored());
  // Long and narrow, slightly hooked
  const nose = blend(0.07,
    tube([[0, 0.4, 0.93, 0.07], [0, 0.16, 1.1, 0.082], [0, -0.06, 1.27, 0.098], [0, -0.23, 1.31, 0.105]], 5),
    ellipsoid(0.085, 0.065, 0.13).at(0.1, -0.24, 1.17).mirrored(),
  );
  // The prow: two planes that meet in a ridge below the nose and flare outwards
  const prow = ellipsoid(0.95, 1.0, 1.5).at(0, -0.62, 0.1).keep(0.07,
    halfSpace([0.56, 0.3, 0.77], [0, -0.6, 1.42]).mirrored(0.09),
    // its upper rim rises towards the cheeks: as near to a smile as a bauta gets
    halfSpace([-0.5, 1, 0.2], [0, -0.35, 1.3]).mirrored(),
    halfSpace([1, -0.3, -0.1], [0.77, -0.3, 0.9]).mirrored(),
    halfSpace([0.34, -1, 0], [0, -1.04, 0]).mirrored(0.06),
  );
  return blend(0.045, blend(0.1, face, nose), prow)
    .noise({ amount: 0.012, size: 0.3, seed: 3 });
}

function mask(solid: Shape): Shape {
  const worn = (at: Vec3, r: Vec3, seed: number) => ellipsoid(...r).at(...at).noise({ amount: 0.09, size: 0.14, seed });
  return solid.keep(0.03, halfSpace([0, 0, -1], [0, 0, 0.12]), BEFORE_HOOD).skin(PAPIER)
    // The wax has yellowed in the hollows, and hands have worn the edges
    .paint(join(worn([0.42, 0.02, 0.95], [0.4, 0.26, 0.4], 5), worn([-0.42, 0.02, 0.95], [0.4, 0.26, 0.4], 6)), { color: 0xb59a6c }, 0.13, 0.7)
    .paint(worn([0, -0.32, 1.2], [0.5, 0.05, 0.4], 8), { color: 0xb59a6c }, 0.09, 0.6)
    .paint(join(worn([-0.34, -0.95, 1.2], [0.1, 0.04, 0.3], 11), worn([0.47, -0.9, 1.1], [0.06, 0.035, 0.3], 12), worn([0.03, -1.05, 1.4], [0.07, 0.035, 0.2], 13)),
      { color: 0x9a8160, roughness: 0.85 }, 0.012, 0.85)
    .cut(0.015, opening(0).skin(SHADOW).mirrored());
}

/** Gold leaf laid on in relief: rims, scrolls, a jewel between the brows. */
function ornament(solid: Shape): Shape {
  const probe = new SurfaceProbe(solid);
  const line = (points: readonly (readonly [number, number, number])[], steps = 5) =>
    tube(points.map(([x, y, r]) => {
      const { at, normal } = probe.hit([x, y, 3], [0, 0, -1]);
      return [at[0] + normal[0] * r * 0.35, at[1] + normal[1] * r * 0.35, at[2] + normal[2] * r * 0.35, r] as const;
    }), steps);
  /** A line that rolls up at its end. */
  const scroll = (cx: number, cy: number, r0: number, from: number, turns: number, thick: number) =>
    Array.from({ length: 11 }, (_, i) => {
      const t = i / 10, a = ((from + turns * 360 * t) * Math.PI) / 180, r = r0 * (1 - 0.82 * t);
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, thick * (1 - 0.35 * t)] as const;
    });
  const [ex, ey] = EYE.at;
  const rim = [...ALMOND, ALMOND[0]].map(([x, y]) => [ex + x * 1.12, ey + y * 1.17, 0.026] as const);
  const side = join(
    line(rim, 6),
    // From the outer corner up along the temple, and down over the cheek
    line([[0.6, 0.215, 0.018], [0.665, 0.31, 0.022], ...scroll(0.625, 0.385, 0.068, -50, -0.95, 0.021)], 3),
    line([[0.55, -0.045, 0.014], [0.68, -0.1, 0.022], ...scroll(0.645, -0.19, 0.08, 45, 0.9, 0.022)], 3),
    line([[0.09, 0.0, 0.012], [0.17, -0.12, 0.018], [0.3, -0.175, 0.02], [0.43, -0.15, 0.016], [0.5, -0.1, 0.01]], 5),
    // Above the brow
    line([[0.12, 0.5, 0.013], [0.27, 0.59, 0.022], [0.45, 0.58, 0.02], [0.57, 0.5, 0.012]], 5),
    // Studs at the temples and on the forehead
    ...[[0.8, 0.2, 0.024], [0.79, -0.02, 0.02], [0.36, 0.68, 0.024]].map(([x, y, r]) =>
      sphere(r).at(...probe.hit([x, y, 3], [0, 0, -1]).at)),
  ).mirrored();
  const setting = probe.attach(join(
    slab([[0, -0.15], [0.075, 0], [0, 0.15], [-0.075, 0]], 0.03, 0.02),
    slab([[0, -0.085], [0.042, 0], [0, 0.085], [-0.042, 0]], 0.055, 0.02).skin(RUBY),
  ), [0, 0.53, 3], [0, 0, -1]);
  return join(side.skin(GOLD), setting.skin(GOLD));
}

/** Half a ball in the colour of the shadow; it is seen only when it shuts. */
const lid = (side: 1 | -1): Shape =>
  sphere(EYE.radius + 0.035)
    .keep(0.012, halfSpace([0, -side, 0]), halfSpace([0, 0, -1], [0, 0, -0.1]))
    .skin({ ...SHADOW, color: side > 0 ? 0x4a3026 : 0x35221b })
    .at(...EYE.at).mirrored();

export function maskParts(plan: BodyPlan): SculptPart[] {
  const solid = form();
  const shared = { mesh: 'head', origin: plan.head, bones: 'head' };
  return [
    { ...shared, name: 'mask', shape: mask(solid), cell: 0.038, occlusionReach: 0.4 },
    { ...shared, name: 'ornament', shape: ornament(solid), cell: 0.0165, occlusionReach: 0.2 },
    { ...shared, name: 'lidsUp', shape: lid(1), cell: 0.034, bones: ['lidUpL', 'lidUpR'], sharpness: 24 },
    { ...shared, name: 'lidsLow', shape: lid(-1), cell: 0.034, bones: ['lidLowL', 'lidLowR'], sharpness: 24 },
  ];
}
