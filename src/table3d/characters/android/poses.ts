// Where the hands of an android go. The table's gestures are the shared ones
// (rig/pose.ts); everything that touches head or chest is made for this body,
// whose head is narrower than that of the other figures and whose fingers
// are longer. The places are those of the average face (faceForm.ts): a
// figure with a much wider jaw or crown has to move them outwards
// (claude/clips.ts; touching() in clips.ts does it for a whole clip).
//
// To check a contact, look from the front and from the side:
// /lab3d.html?lab=character&persona=apple&cam=close&turn=50&reaction=...

import { HANDS, type HandPose } from '../rig/pose';

export const GESTURES = {
  ...HANDS,
  /** Side by side in front of the chest; long fingers would run into each other if they crossed. */
  folded: { at: [0.6, 0.16, 1.74], fingers: [-0.36, -0.03, 0.92], palm: [0, -1, 0], shape: 'relaxed' },

  // -- at the head -------------------------------------------------------------
  /** The thinker: index finger along the cheek, the chin on the bent ones. */
  muse: {
    at: [0.565, -0.16, 0.635], frame: 'head', touch: 'tip', fingers: [-0.1, 0.98, -0.2], palm: [-0.72, -0.05, -0.68], shape: 'point', elbow: 0.05,
  },
  /** Finger tips under the chin. */
  chin: {
    at: [0.09, -0.96, 0.84], frame: 'head', touch: 'tip', fingers: [-0.5, 0.72, -0.48], palm: [-0.25, 0.5, -0.83], shape: 'claw', elbow: 0.1,
  },
  /** One finger on the ring at the temple. */
  temple: {
    at: [0.665, 0.43, 0.49], frame: 'head', touch: 'tip', fingers: [-0.74, 0.5, -0.45], palm: [-0.3, -0.8, -0.5], shape: 'point', elbow: 0.42,
  },
  /** The cheek leans on the loosely closed hand. */
  cheek: {
    at: [0.76, -0.62, 0.62], frame: 'head', fingers: [-0.28, 0.88, -0.38], palm: [-0.85, -0.05, -0.5], shape: 'fist', elbow: 0.1,
  },
  /** The head between both hands. */
  temples: {
    at: [0.8, 0.12, 0.14], frame: 'head', fingers: [-0.14, 0.94, -0.3], palm: [-1, -0.08, -0.1], shape: 'relaxed', elbow: 0.55,
  },
  /** Finger tips at the brow: "how could I miss that". */
  brow: {
    at: [0.3, 0.5, 0.84], frame: 'head', touch: 'tip', fingers: [-0.5, 0.72, -0.48], palm: [-0.3, -0.1, -0.95], shape: 'relaxed', elbow: 0.3,
  },
  /** Finger tips at the lips. */
  kiss: {
    at: [0.02, -0.54, 0.93], frame: 'head', touch: 'tip', fingers: [-0.42, 0.72, -0.55], palm: [-0.25, 0.25, -0.93], shape: 'purse', elbow: 0.2,
  },

  // -- at the chest --------------------------------------------------------------
  /** The palm above the lens. */
  heart: {
    at: [0.14, 1.62, 0.5], frame: 'chest', fingers: [-0.94, 0.32, -0.06], palm: [-0.05, -0.12, -1], shape: 'flat', elbow: 0.2,
  },
  /** The other hand for the same: below the lens, so that its light stays free between them. */
  heartLow: {
    at: [0.16, 1.08, 0.43], frame: 'chest', fingers: [-0.98, 0.16, -0.04], palm: [-0.05, 0.1, -1], shape: 'flat', elbow: 0.15,
  },

  // -- in the air ----------------------------------------------------------------
  /** Up in joy. */
  high: { at: [1.72, 3.97, 1.03], fingers: [0.22, 1, 0.1], palm: [-0.25, 0, 1], shape: 'open', elbow: 0.5 },
  /** Apart, before the first clap. */
  clapReady: { at: [0.42, 1.95, 1.75], fingers: [-0.05, 0.9, 0.42], palm: [-1, 0, 0], shape: 'flat', elbow: 0.3 },
  /** With `shake: CLAP` the palms just meet. */
  clap: { at: [0.16, 1.95, 1.75], fingers: [-0.05, 0.9, 0.42], palm: [-1, 0, 0], shape: 'flat', elbow: 0.3 },
} as const satisfies Record<string, HandPose>;

export const CLAP = { by: [0.15, 0, 0], hz: 2.8 } as const;
