// The arms of an android: shells in the shape of human muscles, divided by
// dark joints. Nothing bends: every piece belongs to one bone. The rig lets
// arms stretch a little when they reach far; the dark rods inside then
// slide out of the shells instead of opening a gap.

import { Quaternion } from 'three';
import { armPlan, type ArmPlan, type BodyPlan } from '../rig/body';
import { limbRotation } from '../rig/ik';
import { blend, cylinder, ellipsoid, join, lathe, limb, sphere, torus, type Shape } from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';
import { beyond, both, finish, RIGID, rowsOf, type AndroidLook } from './bodyLook';
import { inlay, seam } from './light';
import { ballRadius } from './shoulder';

/** The frames of upper arm and forearm, turned as their bones are: +x along the hinge of the elbow. */
function armFrames({ shoulder, elbow, wrist }: ArmPlan): { upper: number[]; fore: number[] } {
  const upper = elbow.clone().sub(shoulder).normalize();
  const fore = wrist.clone().sub(elbow).normalize();
  const hinge = wrist.clone().sub(shoulder).normalize().cross(upper).normalize();
  return { upper: rowsOf(limbRotation(upper, hinge, new Quaternion())), fore: rowsOf(limbRotation(fore, hinge, new Quaternion())) };
}

export function armParts(plan: BodyPlan, look: AndroidLook): SculptPart[] {
  const arm = armPlan(plan, 'L');
  const frames = armFrames(arm);
  const r = plan.armRadius * (look.girth ?? 1);
  const L = arm.upperLength, F = arm.foreLength;
  const accents = look.accents ?? 1;
  const onUpper = (s: Shape) => s.place(frames.upper, arm.shoulder.toArray()).mirrored();
  const onFore = (s: Shape) => s.place(frames.fore, arm.elbow.toArray()).mirrored();
  const part = (name: string, bone: string, shape: Shape, cell: number): SculptPart =>
    ({ name, shape, cell, bones: both(bone), sharpness: RIGID });
  const elbow = r * 0.62;

  // Shoulder and upper arm are one flowing form, parted by a slanting gap
  const upperForm = blend(0.14,
    sphere(ballRadius(plan, look)),
    limb([r * 0.26, 0.14, 0], [r * 0.16, L * 0.42, 0], r * 0.92, r * 0.62),
    lathe([[0, 0.12], [r * 0.7, 0.12], [r * 0.76, L * 0.35], [r * 0.7, L * 0.6], [r * 0.56, L - elbow * 1.2], [0, L - elbow * 1.2]], 0.02, 4),
    // Biceps and triceps
    ellipsoid(r * 0.52, L * 0.25, r * 0.54).at(0, L * 0.5, -r * 0.32),
    ellipsoid(r * 0.52, L * 0.24, r * 0.5).at(r * 0.05, L * 0.42, r * 0.32),
  );
  const skinned = upperForm.skin(look.shell);
  const cap = skinned.cut(0.06, beyond([0.5, 1, 0], [0, L * 0.34, 0]));
  const outer = ellipsoid(1, L * 0.95, 1).at(r * 0.12 - 1, L * 0.62, -0.3);
  const upper = inlay(skinned, sphere(9).cut(0, outer), look.inlay ?? look.shell)
    .cut(0.06, beyond([-0.5, -1, 0], [0, L * 0.345, 0]), beyond([0, 1, -0.3], [0, L - elbow * 1.1, 0]));
  const upperCore = join(limb([0, L * 0.72, 0], [0, L + elbow * 0.5, 0], r * 0.46), limb([0, L * 0.26, 0], [0, L * 0.42, 0], r * 0.68));

  const seamAt = F * 0.63;
  const foreForm = blend(0.12,
    lathe([[0, elbow * 0.5], [r * 0.7, elbow * 0.5], [r * 0.84, F * 0.24], [r * 0.78, F * 0.42], [r * 0.64, seamAt], [r * 0.6, seamAt + 0.1], [0, seamAt + 0.1]], 0.02, 4),
    ellipsoid(r * 0.52, F * 0.24, r * 0.56).at(r * 0.26, F * 0.26, -r * 0.18),
    ellipsoid(r * 0.5, F * 0.24, r * 0.5).at(-r * 0.24, F * 0.27, r * 0.1),
  );
  // The seam runs along the top of the forearm, and part of it shines
  const fore = seam(foreForm.skin(look.shell), ellipsoid(1, F * 0.9, 1).at(r * 0.3 - 1, F * 0.3, 0))
    .paint(ellipsoid(0.12, F * 0.17, 0.4).at(r * 0.1, F * 0.36, -r), { glow: 0.5 * accents }, 0.05)
    .cut(0.06, beyond([0, -1, -0.62], [0, elbow * 0.9, 0]), beyond([0, 1, 0], [0, seamAt - 0.004, 0]));

  // Begins inside the shell of the forearm and turns in it
  const cuff = blend(0.05,
    lathe([[0, seamAt], [r * 0.62, seamAt], [r * 0.57, F * 0.78], [r * 0.5, F - 0.12], [0, F - 0.12]], 0.02, 3),
    ellipsoid(r * 0.56, 0.1, r * 0.44).at(0, F - 0.17, 0),
  ).skin(look.shell).cut(0.06, beyond([0, -1, 0], [0, seamAt + 0.004, 0])).cut(0.03, beyond([0, 1, 0], [0, F - 0.1, 0]));

  const foreCore = join(
    // The hinge
    cylinder(elbow, elbow * 0.86, 0.03).rotate(0, 0, 90),
    limb([0, 0, 0], [0, F * 0.16, 0], r * 0.5),
    limb([0, seamAt - 0.12, 0], [0, seamAt + 0.12, 0], r * 0.54),
  );
  const hinge = lathe([[0, 0], [elbow * 0.62, 0], [elbow * 0.7, 0.012], [elbow * 0.7, 0.03], [elbow * 0.58, 0.04], [elbow * 0.5, 0.026], [0, 0.026]], 0.006);
  const wristCore = join(limb([0, F - 0.22, 0], [0, F, 0], r * 0.4), sphere(r * 0.38).at(0, F, 0));

  return [
    part('shoulderCaps', 'upper', finish(look, 'cap', cap, onUpper), 0.047),
    part('upperArms', 'upper', finish(look, 'upper', upper, onUpper), 0.044),
    part('upperCores', 'upper', onUpper(upperCore.skin(look.joint)), 0.06),
    part('foreArms', 'fore', finish(look, 'fore', fore, onFore), 0.041),
    part('foreCores', 'fore', onFore(foreCore.skin(look.joint)), 0.035),
    part('hinges', 'fore', onFore(join(
      hinge.rotate(0, 0, -90).at(elbow * 0.86, 0, 0), hinge.rotate(0, 0, 90).at(-elbow * 0.86, 0, 0),
    ).skin(look.trim)), 0.02),
    part('cuffs', 'twist', finish(look, 'cuff', cuff, onFore), 0.039),
    part('wrists', 'twist', onFore(wristCore.skin(look.joint)), 0.036),
    part('wristRings', 'twist', onFore(torus(r * 0.47, 0.013).at(0, F - 0.085, 0).skin(look.trim)), 0.015),
  ];
}
