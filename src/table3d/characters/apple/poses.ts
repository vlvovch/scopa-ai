// Where the hands of the small one go. Its arms are shorter, its chest is
// narrower, and its head is shrunk about the neck, which the rig does not
// know of: places at the head are given for the common face and moved here.

import { GESTURES } from '../android/poses';
import type { HandPose } from '../rig/pose';
import { HEAD, PLAN } from './plan';

const atHead = (pose: HandPose): HandPose => ({
  ...pose,
  at: [
    HEAD[0] * pose.at[0],
    HEAD[1] * pose.at[1] + (HEAD[1] - 1) * (PLAN.head[1] - PLAN.skull[1]),
    HEAD[2] * pose.at[2] + (HEAD[2] - 1) * (PLAN.head[2] - PLAN.skull[2]),
  ],
});

/** Together on the table: with empty hands the finger tips meet, light on light. */
export const TOGETHER: HandPose = { at: [0.6, 0.24, 1.66], fingers: [-0.86, 0.1, 0.5], palm: [-0.12, -0.99, 0.02], shape: 'relaxed' };
/** Beside the cards, close to the body. */
export const BY_ITSELF: HandPose = { at: [0.82, 0.17, 1.72], fingers: [-0.42, -0.04, 0.9], palm: [0, -1, 0], shape: 'relaxed' };

/** A small wave beside the shoulder. */
export const HELLO: HandPose = { at: [1.36, 2.3, 1.2], fingers: [0.1, 1, 0.04], palm: [-0.1, 0, 1], shape: 'open' };
/** "Me?": one finger tip on the chest. */
export const ME: HandPose = { at: [0.1, 1.28, 0.58], frame: 'chest', touch: 'tip', fingers: [-0.86, 0.12, -0.5], palm: [-0.45, -0.2, -0.87], shape: 'point', elbow: 0.15 };
/** The palm where the light is. */
export const HEART: HandPose = { at: [0.16, 1.32, 0.54], frame: 'chest', fingers: [-0.95, 0.3, -0.04], palm: [-0.04, -0.06, -1], shape: 'flat', elbow: 0.15 };
/** The other hand, below it. */
export const HEART_LOW: HandPose = { ...HEART, at: [0.18, 0.94, 0.48], fingers: [-0.98, 0.16, -0.02] };
/** An open hand, not far from the body. */
export const OFFER: HandPose = { at: [1.1, 0.95, 2.0], fingers: [0.1, 0.12, 1], palm: [-0.3, 1, 0], shape: 'flat' };
/** Two finger tips, "just right". */
export const NICE: HandPose = { at: [1.02, 1.95, 1.62], fingers: [0.02, 1, 0.12], palm: [-0.35, 0, 1], shape: 'ring' };
/** Loose little fists of joy, below the chin. */
export const YAY: HandPose = { at: [0.72, 1.86, 1.12], fingers: [-0.2, 0.95, 0.24], palm: [-0.72, 0.1, -0.68], shape: 'fist', elbow: 0.12 };
/** Before the first clap. */
export const CLAP_READY: HandPose = { at: [0.34, 1.62, 1.5], fingers: [-0.05, 0.9, 0.42], palm: [-1, 0, 0], shape: 'flat', elbow: 0.15 };
export const CLAPPING: HandPose = { ...CLAP_READY, at: [0.06, 1.62, 1.5] };
/** The palms just meet: at this pace the hands go half as far as they are told. */
export const CLAP = { by: [0.17, 0, 0], hz: 3 } as const;
/** Finger tips before the lips: a giggle, or "oh dear". */
export const LIPS: HandPose = atHead({ ...GESTURES.kiss, at: [0.08, -0.57, 0.95], shape: 'relaxed' });
/** The thinking finger at the temple, where the lines of light begin. */
export const TEMPLE: HandPose = atHead(GESTURES.temple);
/** One finger along the cheek. */
export const MUSE: HandPose = atHead(GESTURES.muse);
/** The cheek in the hand. */
export const CHEEK: HandPose = atHead(GESTURES.cheek);
/** A finger tip draws on the cloth. */
export const DOODLE: HandPose = { at: [0.72, 0.1, 2.05], touch: 'tip', fingers: [-0.3, -0.5, 0.8], palm: [-0.1, -0.85, -0.5], shape: 'point', elbow: 0.15 };
