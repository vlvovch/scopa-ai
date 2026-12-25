// The proportions all androids start from: those of a grown-up person, with
// a head and eyes a little larger than life so that a face can be read from
// across the table. Seat space; the face in head coordinates (+z forward,
// +y up, +x to the figure's left).

import { SEATED, type BodyPlan } from '../rig/body';
import type { HandSpec } from '../rig/hand';

/** Long and slender, four fingers and a thumb in human proportion. */
export const ANDROID_HAND: HandSpec = {
  palm: [0.235, 0.28, 0.095],
  fingers: [
    { base: [0.19, 0.47, 0], direction: [0.09, 1, 0], lengths: [0.31, 0.27], radii: [0.07, 0.056] },
    { base: [0.064, 0.52, 0], direction: [0.03, 1, 0], lengths: [0.35, 0.29], radii: [0.072, 0.057] },
    { base: [-0.064, 0.5, 0], direction: [-0.04, 1, 0], lengths: [0.33, 0.27], radii: [0.07, 0.056] },
    { base: [-0.184, 0.43, 0], direction: [-0.12, 1, 0], lengths: [0.26, 0.22], radii: [0.063, 0.051] },
  ],
  thumb: { base: [0.165, 0.12, 0.04], direction: [0.78, 0.6, 0.18], lengths: [0.29, 0.24], radii: [0.084, 0.066] },
  poses: {
    // Long fingers lie along the backs of the cards; bent as much as short ones they would go through them
    fan: { curl: [[6, 13], [5, 12], [6, 13], [9, 16]], spread: 8, thumb: [0.35, 0.8, 0.5, 6] },
  },
};

export const ANDROID_PLAN: BodyPlan = {
  ...SEATED,
  neck: [0, 1.95, -0.2],
  skull: [0, 2.7, -0.12],
  head: [0, 3.5, 0.06],
  collar: [0.32, 1.78, -0.14],
  shoulder: [1.26, 1.6, -0.12],
  elbow: [1.68, 0.5, 0.28],
  armRadius: 0.24,
  hand: ANDROID_HAND,
  // The hinge of the jaw lies in front of the ear
  jaw: [0, -0.28, -0.08],
  eye: { at: [0.33, 0.05, 0.62], radius: 0.25 },
  brow: [0.34, 0.37, 0.84],
};
