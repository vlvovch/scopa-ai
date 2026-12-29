// The hands of an android: long human hands with a shell plate on the back
// and on every phalanx, over dark knuckles, and soft pads where they touch
// things. Modelled as a right hand (rig/hand.ts): +y along the fingers,
// +z out of the palm, +x towards the thumb.

import { Vector3 } from 'three';
import { armPlan, type BodyPlan } from '../rig/body';
import { digitBone, type DigitSpec } from '../rig/hand';
import { alongY } from '../sculpt/place';
import { blend, cylinder, ellipsoid, halfSpace, join, limb, slab, type Shape, type Vec3 } from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';
import { beyond, finish, RIGID, rowsOf, type AndroidLook } from './bodyLook';
import { inlay, seam } from './light';

/** Share of the last segment before the third knuckle, which is only sculpted. */
const THIRD = 0.52;
/** Thickness of the digits compared to the plan: slim, so that they stand apart. */
const SLIM = 0.88;
/** Width of the dark line round a knuckle. */
const GAP = 0.009;

export function handParts(plan: BodyPlan, look: AndroidLook): SculptPart[] {
  const { hand } = plan;
  const arm = armPlan(plan, 'L');
  const rows = rowsOf(arm.hand);
  const [w, h, t] = hand.palm;
  const onHand = (s: Shape) => s.flipped().place(rows, arm.wrist.toArray()).mirrored();
  const bones = (n: number | 'T', joint: 'a' | 'b') => [digitBone('L', n, joint), digitBone('R', n, joint)];
  const digits = [...hand.fingers.map((d, i) => ({ d, name: i as number | 'T' })), { d: hand.thumb, name: 'T' as number | 'T' }];

  // -- the palm ---------------------------------------------------------------
  const outline = [
    [-0.42 * w, -0.06], [0.42 * w, -0.06], [0.86 * w, h * 0.5], [1.0 * w, h * 1.1], [0.96 * w, h * 1.62], [0.3 * w, h * 1.84], [-0.4 * w, h * 1.72],
    [-0.98 * w, h * 1.44], [-0.98 * w, h * 0.9], [-0.76 * w, h * 0.4],
  ] as const;
  const form = blend(0.08,
    slab(outline, t * 0.72, 0.05, 4),
    ellipsoid(w * 0.8, h * 0.95, t * 0.95).at(0, h * 0.98, -t * 0.25),
    // Ball of the thumb, edge of the hand
    ellipsoid(w * 0.42, h * 0.62, t * 0.85).rotate(0, 0, -24).at(w * 0.52, h * 0.62, t * 0.3),
    ellipsoid(w * 0.3, h * 0.7, t * 0.7).at(-w * 0.6, h * 0.8, t * 0.2),
    // Over the joint of the wrist (limbs.ts)
    ellipsoid(w * 0.52, 0.13, plan.armRadius * (look.girth ?? 1) * 0.47).at(0, 0.02, 0),
  );
  // One line across the back, in an arc about the wrist
  const heel = ellipsoid(w * 1.5, h * 0.62, 1).at(0, h * 0.12, 0);
  const plate = seam(form.grow(0.004).skin(look.shell), heel, 1, 0.06).cut(0.03,
    beyond([0, 0, 1], [0, 0, t * 0.05]),
    // Reaches over the joint of the wrist
    beyond([0, -1, 0], [0, -0.05, 0]),
    ...digits.map(({ d }) => limb(d.base, along(d, 0.25), d.radii[0] * SLIM + GAP)),
  );
  // The inner side: a shell over the ball of the thumb and the edge of the hand, with one large pad let into it
  const inner = halfSpace([0, 0, -1], [0, 0, t * 0.34]);
  const hollow = slab([[-0.72 * w, h * 0.5], [-0.2 * w, h * 0.42], [0.12 * w, h * 0.86], [0.7 * w, h * 1.22], [0.72 * w, h * 1.46], [0.1 * w, h * 1.58], [-0.76 * w, h * 1.36]], 1, 0.02, 4);
  const cushion = inlay(form.grow(0.004).skin(look.shell), hollow, look.pad, 0.06).keep(0.02, inner)
    .cut(0.02, beyond([0, -1, 0], [0, 0.05, 0]), ...hand.fingers.map((d) => limb(d.base, along(d, 0.25), d.radii[0] * SLIM + GAP)));
  const palm = form.grow(-0.022).cut(0.02, beyond([0, -1, 0], [0, 0.02, 0])).skin(look.joint);

  // -- the digits -------------------------------------------------------------
  const parts: SculptPart[] = digits.flatMap(({ d, name }) => {
    const [r0, r2] = d.radii;
    const r1 = (r0 + r2) / 2;
    const [a, b] = d.lengths;
    const axis = alongY(d.direction);
    const onA = (s: Shape) => onHand(s.place(axis, [...d.base]));
    const onB = (s: Shape) => onHand(s.place(axis, along(d, a)));
    const third = b * THIRD;
    /**
     * A shell round a phalanx, closed on all sides: when a hand shows a card or waves, the player looks at the
     * inside of it. It begins with a dome about the knuckle, which looks the same however far the finger bends,
     * and stops short of the dome of the next one.
     */
    const shell = (to: number, ra: number, rb: number, next: number): Shape => blend(0.02,
      limb([0, 0, 0], [0, to, 0], ra * SLIM, rb * SLIM),
      ellipsoid(ra * SLIM * 0.98, to * 0.36, ra * 0.8).at(0, to * 0.42, 0),
    ).skin(look.shell).cut(0.022, beyond([0, 1, 0.22], [0, to - next * 0.62, 0]));
    const end = b - third;
    const proximal = shell(a, r0, r1, r1);
    const middle = shell(third, r1, r2 * 1.03, r2);
    const tip = limb([0, 0, 0], [0, end - r2 * 0.8, 0], r2 * SLIM, r2 * 0.76).skin(look.shell)
      .paint(ellipsoid(r2 * 1.1, end * 0.42, r2 * 0.95).at(0, end * 0.62, r2 * 0.85), look.pad, 0.008);
    // The last joint is a little bent, as in a hand at ease
    const bent = (s: Shape) => s.rotate(name === 'T' ? 0 : 9, 0, 0).at(0, third, 0);
    /** The mechanism: a piece at the far end, which shows as a dark line before the next knuckle. */
    const core = (length: number, ra: number, rb: number, next: number) => join(
      limb([0, length * 0.72, 0], [0, length, 0], (ra + rb) * 0.3, rb * 0.6),
      cylinder(next * SLIM * 0.95, next * 0.34, next * 0.08).rotate(12, 0, 0).at(0, length - next * 0.4, 0),
    );
    const label = `digit${name}`;
    return [
      { name: `${label}a`, bones: bones(name, 'a'), sharpness: RIGID, cell: 0.021, shape: finish(look, 'finger', proximal, onA) },
      { name: `${label}ac`, bones: bones(name, 'a'), sharpness: RIGID, cell: 0.031, shape: onA(core(a, r0, r1, r1).skin(look.joint)) },
      { name: `${label}b`, bones: bones(name, 'b'), sharpness: RIGID, cell: 0.0195, shape: finish(look, 'finger', middle, onB) },
      { name: `${label}bc`, bones: bones(name, 'b'), sharpness: RIGID, cell: 0.029, shape: onB(core(third, r1, r2, r2).skin(look.joint)) },
      { name: `${label}t`, bones: bones(name, 'b'), sharpness: RIGID, cell: 0.0185, shape: finish(look, 'tip', bent(tip), onB) },
    ];
  });

  return [
    { name: 'handPlates', seams: true, bones: ['handL', 'handR'], sharpness: RIGID, cell: 0.0235, shape: finish(look, 'hand', plate, onHand) },
    { name: 'cushions', bones: ['handL', 'handR'], sharpness: RIGID, cell: 0.025, shape: finish(look, 'palm', cushion, onHand) },
    { name: 'palms', bones: ['handL', 'handR'], sharpness: RIGID, cell: 0.038, shape: onHand(palm) },
    ...parts,
  ];
}

/** A point down the middle of a digit. */
function along(d: DigitSpec, distance: number): Vec3 {
  return new Vector3(...d.direction).normalize().multiplyScalar(distance).add(new Vector3(...d.base)).toArray();
}
