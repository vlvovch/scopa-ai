// How Furbo behaves. He is never beaten, only temporarily misunderstood:
// every blow ends in a face that says he meant it that way. `prop` lifts his
// cap. What is not here he does as everybody does (rig/clips.ts).

import type { Act } from '../../contract';
import { CLIPS as USUAL } from '../rig/clips';
import { HANDS, type Clip, type HandPose } from '../rig/pose';
import { asList, type Takes } from '../rig/Repertoire';

const peak = (y: number): HandPose => ({
  at: [0.5, y, 1.16], frame: 'head', touch: 'tip', fingers: [-0.8, 0.55, 0.15], palm: [-0.3, -0.55, -0.8], shape: 'pinch', elbow: 0.45,
});
/** Out after a card that is leaving him. */
const REACH: HandPose = { at: [0.7, 0.7, 3.3], fingers: [-0.12, 0.15, 1], palm: [-0.1, -1, 0.15], shape: 'open', elbow: 0.35 };
/** A paw comes down on a fly, or on a card; and has a look what it has caught. */
const PAW_UP: HandPose = { at: [1.75, 3.1, 1.9], fingers: [-0.1, 0.95, 0.25], palm: [-0.1, -0.2, 1], shape: 'open', elbow: 0.6 };
const PAW_DOWN: HandPose = { at: [0.22, 0.2, 3.05], fingers: [-0.22, -0.04, 1], palm: [0, -1, 0], shape: 'open', elbow: 0.35 };
const PAW_LIFTED: HandPose = { at: [0.55, 0.8, 3.0], fingers: [-0.35, -0.3, 0.9], palm: [-0.55, -0.6, -0.5], shape: 'flat', elbow: 0.75 };
/** There it lay. */
const RIGHT_THERE: HandPose = { at: [0.55, 0.42, 3.55], touch: 'tip', fingers: [-0.12, -0.62, 0.78], palm: [-0.5, -0.6, -0.6], shape: 'point', elbow: 0.6 };
const AND_YOU: HandPose = { at: [1.55, 2.3, 2.35], fingers: [-0.22, 0.12, 1], palm: [-0.8, -0.6, 0], shape: 'point', elbow: 0.35 };
/** One finger at the temple: brains. */
const BRAINS: HandPose = { at: [1.0, 0.42, 0.92], frame: 'head', touch: 'tip', fingers: [-0.72, 0.6, -0.35], palm: [-0.5, -0.6, -0.6], shape: 'point', elbow: 0.6 };
/** A paw before the muzzle, to hide a grin. */
const MOUTH: HandPose = { at: [0.12, -0.42, 1.78], frame: 'head', fingers: [-0.85, 0.5, 0], palm: [0, 0.1, -1], shape: 'flat', elbow: 0.4 };
/** Two fingers behind the neckerchief: warm in here. */
const COLLAR: HandPose = { at: [0.3, 1.96, 0.98], touch: 'tip', fingers: [-0.6, 0.72, -0.35], palm: [-0.2, -0.1, -1], shape: 'claw', elbow: 0.35 };
/** The back of the hand along the brow, under the peak. */
const BROW_IN: HandPose = { at: [-0.35, 0.62, 1.32], frame: 'head', fingers: [-0.98, 0.15, -0.1], palm: [0, -0.15, -1], shape: 'flat', elbow: 0.7 };
const BROW_OUT: HandPose = { at: [1.05, 0.66, 1.05], frame: 'head', fingers: [-0.75, 0.55, 0.1], palm: [0.1, -0.25, -1], shape: 'flat', elbow: 0.7 };
const FLICK: HandPose = { at: [2.1, 2.5, 1.7], fingers: [0.55, -0.35, 0.6], palm: [0.1, -0.9, 0.4], shape: 'open', elbow: 0.4 };
/** That much, before one narrowed eye. */
const THIS_MUCH: HandPose = { at: [1.42, -0.12, 1.5], frame: 'head', fingers: [-0.35, 0.93, 0.05], palm: [-0.55, 0, 0.84], shape: 'pinch', elbow: 0.3 };

/** His usual smirk is gone as well. */
const FALLEN = { smileL: -0.12, smileR: -0.5, browL: 0.25, browR: 0, browTilt: -0.9, frown: 1, lidL: 0.5, lidR: 0.5, lidTilt: -0.7, earDrop: 26, earBackL: 12, earBackR: 12, wag: 0 } as const;
const AGHAST = { lidL: 1.15, lidR: 1.15, browL: 1, browR: 0.7, smileL: -0.12, smileR: -0.5, earBackL: 26, earBackR: 26, pupil: 0.65 } as const;
const CHUCKLE = { rise: [0.045, 4.4], shrugL: [0.05, 4.4], shrugR: [0.05, 4.4], jaw: [0.1, 4.4] } as const;

/** Lifts his cap and winks. */
const GREET: Clip = {
  length: 2.4,
  keys: [
    { at: 0, haste: 1.5, look: 'player', free: peak(1.14), browL: 0.7, browR: 0.7, lidL: 0.95, lidR: 0.95, rise: 0.12, smileR: 0.8, smileL: 0.6 },
    { at: 0.42, haste: 1.3, free: peak(1.46), prop: 1, nod: 9, lean: 6, tilt: 7, lidR: 0, squint: 0.4, smileR: 1.2, smileL: 0.9, jaw: 0.25, wag: 1 },
    { at: 1.05, lidR: 0.8, jaw: 0, nod: 0 },
    { at: 1.25, haste: 1.2, free: peak(1.14), prop: 0, lean: 0 },
    { at: 1.65, free: null, tilt: 3 },
  ],
};

export const CLIPS: Partial<Record<Act, Takes>> = {
  greet: GREET,
  capture: [
    ...asList(USUAL.capture),
    // All in here, my friend
    {
      length: 1.9,
      keys: [
        { at: 0, haste: 1.5, look: 'table', nod: 6, lean: 5, smileR: 0.8 },
        { at: 0.22, haste: 1.6, look: 'player', free: BRAINS, tilt: -8, nod: -4, lean: -4, smileL: 0.7, smileR: 1.2, lidL: 0.45, lidR: 0.6, browR: 0.9, wag: 0.8 },
        { at: 0.62, free: { ...BRAINS, at: [1.12, 0.44, 1.0] } },
        { at: 0.78, free: BRAINS },
        { at: 1.2, haste: 1.2, free: null, tilt: 4 },
      ],
    },
  ],
  noCapture: [
    ...asList(USUAL.noCapture),
    // Looks away, whistling: nobody left anything there
    {
      length: 2,
      keys: [
        { at: 0, haste: 1.3, look: 'up', turn: 10, tilt: 9, nod: -5, pucker: 1, smileR: 0.1, browL: 0.7, browR: 0.8, lidL: 0.6, lidR: 0.6, swing: { sway: [4, 1.1], nod: [2, 2.2] } },
        { at: 1.1, haste: 1.7, look: 'player', turn: 0, pucker: 0, swing: null, tilt: 3, nod: 0, browL: -0.1, smileR: 0.9 },
      ],
    },
  ],
  // ---- Feelings
  robbed: [
    // Hey, hey! The paw goes after it, too late; and then that look
    {
      length: 2.9,
      keys: [
        { at: 0, haste: 2, look: 'table', ...AGHAST, jaw: 0.7, lean: 13, rise: 0.08, headOut: 0.16, free: REACH, shake: { by: [0.08, 0.05, 0.12], hz: 3.2 } },
        { at: 0.7, haste: 1.3, shake: null, free: HANDS.table, jaw: 0, ...FALLEN, pupil: 1, lean: 5, headOut: 0, rise: -0.26, nod: -3, tilt: -11 },
        { at: 1.55, haste: 1.6, look: 'player', nod: 5, rise: -0.1, lean: 4, tilt: -5, browL: -0.6, browR: 0.6, browTilt: 0.5, lidL: 0.42, lidR: 0.62, lidTilt: 0.3, sneer: 0.4, earBackL: 28, earBackR: 28, earDrop: 0, frown: 0.7 },
        { at: 2.4, haste: 1.1, free: null, nod: 0, sneer: 0 },
      ],
    },
    // Slaps his paw down on it, too late; lifts it a little: nothing there
    {
      length: 3.1,
      keys: [
        { at: 0, haste: 2.7, look: 'table', ...AGHAST, jaw: 0.6, free: PAW_UP, rise: 0.2, lean: -5, nod: -9 },
        { at: 0.24, haste: 3, free: PAW_DOWN, rise: -0.05, lean: 16, headOut: 0.14, nod: -6 },
        { at: 0.85, haste: 1.6, free: PAW_LIFTED, jaw: 0, pupil: 1, lean: 14, rise: -0.16, nod: -9, tilt: 13, lidL: 0.3, lidR: 0.95, browL: -0.4, browR: 0.9, frown: 0.4 },
        { at: 1.5, haste: 1.5, look: 'player', free: HANDS.table, ...FALLEN, lean: 5, headOut: 0, rise: -0.2, nod: 4, tilt: -9 },
        { at: 2.5, haste: 1.1, free: null, nod: 0, rise: 0 },
      ],
    },
  ],
  robbedAgain: [
    // Ancora?! The hand asks it as well
    {
      length: 3.4,
      keys: [
        { at: 0, haste: 2.1, look: 'table', ...AGHAST, jaw: 0.8, rise: 0.2, lean: -10, nod: -8 },
        { at: 0.4, haste: 1.7, look: 'player', free: HANDS.purse, shake: { by: [0, 0.34, 0.08], hz: 2.5 }, lean: 12, rise: 0.06, nod: 2, headOut: 0.14, browL: -0.3, browR: 0.5, browTilt: 0.8, lidL: 0.9, lidR: 0.9, frown: 0.9, jaw: 0.4, pupil: 1,
          swing: { jaw: [0.28, 5], nod: [5, 2.5] } },
        { at: 1.75, haste: 1.5, shake: null, swing: null, free: FLICK, jaw: 0, headOut: 0, lean: -8, nod: -7, turn: 13, look: 'away', lidL: 0.35, lidR: 0.35, browL: 0.4, browTilt: 0 },
        { at: 2.5, haste: 1.5, look: 'player', free: null, turn: 5, nod: 3, lean: 0, lidL: 0.4, lidR: 0.6 },
        { at: 3, turn: 0 },
      ],
    },
    // There it lay! And you! From me!
    {
      length: 3.5,
      keys: [
        { at: 0, haste: 2.2, look: 'table', ...AGHAST, jaw: 0.7, lean: 15, rise: 0.1, headOut: 0.14, nod: -7, free: RIGHT_THERE, shake: { by: [0, 0.24, 0.05], hz: 3.6 } },
        { at: 0.85, haste: 2, look: 'player', shake: { by: [0, 0.06, 0.22], hz: 3 }, free: AND_YOU, pupil: 1, lean: 14, headOut: 0.16, nod: 3, browL: -0.5, browR: 0.2, browTilt: 0.9, frown: 0.9, jaw: 0.35, swing: { jaw: [0.22, 4.4] } },
        { at: 1.65, haste: 1.7, shake: null, swing: null, free: HANDS.heart, lean: -8, headOut: 0, rise: 0.1, nod: -6, tilt: 9, jaw: 0.25, browL: 0.8, browR: 0.8, browTilt: -0.9, earBackL: 10, earBackR: 10, earDrop: 18 },
        { at: 2.6, haste: 1.2, free: null, jaw: 0, lean: 0, rise: -0.08, nod: 5, tilt: -4, browL: 0.1, browR: 0.4, browTilt: 0, lidL: 0.45, lidR: 0.6 },
        { at: 3.1, nod: 0, rise: 0 },
      ],
    },
  ],
  // Holds his head, pulls the cap over his eyes, and lifts it a finger's breadth to see whether it is over
  robbedDespair: {
    length: 4.4,
    keys: [
      { at: 0, haste: 2.1, look: 'table', ...AGHAST, both: HANDS.temples, jaw: 0.9, rise: 0.22, lean: -5, nod: -6, fan: [0.1, 0.3, -0.2] },
      { at: 0.55, look: 'up', nod: -10, swing: { turn: [11, 2.2], sway: [4, 1.1] }, browTilt: -1 },
      { at: 1.4, haste: 1.3, swing: null, both: HANDS.face, ...FALLEN, look: 'down', pupil: 1, jaw: 0, lidL: 0, lidR: 0, lean: 18, nod: 6, rise: -0.44, fan: [0, -0.1, 0] },
      { at: 2.65, haste: 1.5, free: { ...HANDS.face, at: [0.62, 0.3, 1.4] }, look: 'player', nod: 6, lean: 12, lidR: 0.95, browR: 0.9 },
      { at: 3.5, haste: 1.1, both: null, lean: 0, nod: 0, rise: -0.05, lidL: 0.5, lidR: 0.6, frown: 0.5, fan: [0, 0, 0], earDrop: 8 },
    ],
  },
  resigned: [
    // An open paw, and not even a look: help yourself
    {
      length: 2,
      keys: [
        { at: 0, haste: 1.4, look: 'away', free: HANDS.offer, turn: 9, tilt: 10, nod: -5, lean: -3, lidL: 0.28, lidR: 0.32, browL: 0.5, browR: 0.6, frown: 0.5, smileL: 0, smileR: -0.2, earDrop: 14 },
        { at: 0.75, haste: 1.3, free: { ...HANDS.offer, at: [1.35, 0.5, 2.3] }, rise: -0.14, turn: 0, look: 'player', nod: 3 },
        { at: 1.4, haste: 1.1, free: null, rise: 0, nod: 0 },
      ],
    },
    // Shuts his eyes and blows out his cheeks
    {
      length: 1.9,
      keys: [
        { at: 0, haste: 1.6, look: 'table', lidL: 0, lidR: 0, puff: 1.1, browL: 0.4, browR: 0.4, browTilt: -0.4, nod: 3, rise: 0.08, smileL: 0, smileR: -0.3, earDrop: 14 },
        { at: 0.6, haste: 1.4, puff: 0, pucker: 1, rise: -0.24, lean: 6, shrugL: -0.08, shrugR: -0.08, swing: { turn: [5, 1.5] } },
        { at: 1.25, haste: 1.3, look: 'player', swing: null, pucker: 0.1, lidL: 0.4, lidR: 0.6, browR: 0.7, browTilt: 0, rise: 0, lean: 0, shrugL: 0, shrugR: 0 },
      ],
    },
  ],
  snatched: [
    // Grazie! Touches his cap
    {
      length: 2.1,
      keys: [
        { at: 0, haste: 1.8, look: 'player', free: peak(1.14), browL: 0.6, browR: 0.9, smileR: 1, smileL: 0.6, lean: 4, wag: 1 },
        { at: 0.36, haste: 1.6, free: peak(1.44), prop: 1, nod: 10, lean: 8, tilt: 8, lidR: 0, squint: 0.4, smileR: 1.25, smileL: 0.9, jaw: 0.2 },
        { at: 0.95, haste: 1.4, free: peak(1.14), prop: 0, lidR: 0.7, nod: 0, lean: 0, jaw: 0 },
        { at: 1.35, haste: 1.2, free: null },
      ],
    },
    // Oh, for me? You should not have
    {
      length: 2.2,
      keys: [
        { at: 0, haste: 1.7, look: 'player', free: HANDS.heart, browL: 0.9, browR: 0.9, browTilt: -0.5, smileL: 0.8, smileR: 1.1, tilt: 10, nod: -5, lean: -4, rise: 0.08, wag: 1 },
        { at: 0.55, haste: 1.3, nod: 12, lean: 10, lidL: 0.2, lidR: 0.2, rise: 0 },
        { at: 1.1, haste: 1.6, nod: -5, lean: -5, lidL: 0.5, lidR: 0.55, browTilt: 0, browL: -0.1, browR: 0.9, jaw: 0.15, swing: CHUCKLE },
        { at: 1.7, haste: 1.2, free: null, swing: null, jaw: 0 },
      ],
    },
    // Tut, tut: one does not leave such things lying about
    {
      length: 2.1,
      keys: [
        { at: 0, haste: 1.7, look: 'player', free: HANDS.scold, wave: { degrees: 18, hz: 2.4 }, tilt: 9, nod: -4, lean: 4, smileL: 0.6, smileR: 1.2, lidL: 0.45, lidR: 0.5, browR: 0.9, browL: -0.1, wag: 1, swing: { turn: [5, 2.4] } },
        { at: 1.15, haste: 1.2, wave: null, swing: null, free: null, tilt: 4 },
      ],
    },
  ],
  nervous: [
    // Warm in here, isn't it?
    {
      length: 3.3,
      keys: [
        { at: 0, haste: 1.5, free: COLLAR, nod: -8, rise: 0.12, lean: -4, browL: 0.8, browR: 0.6, browTilt: -0.8, lidL: 1, lidR: 1, smileL: -0.1, smileR: -0.35, frown: 0.6, earBackL: 20, earBackR: 20, pupil: 0.75 },
        { at: 0.6, haste: 1.8, tilt: 11, swing: { turn: [5, 1.7] }, shake: { by: [0.1, 0.03, 0.04], hz: 1.7 } },
        { at: 1.7, haste: 2, nod: 5, rise: 0.02, tilt: -4 },
        { at: 2, nod: -5, rise: 0.1, swing: null },
        { at: 2.5, haste: 1.2, free: null, shake: null, nod: 0, tilt: 0 },
      ],
    },
    // Whistles, looks at the ceiling, and cannot help looking back
    {
      length: 3.6,
      keys: [
        { at: 0, haste: 1.3, look: 'up', turn: 14, tilt: 8, nod: -7, pucker: 1.1, smileR: -0.2, browL: 0.8, browR: 0.9, lidL: 0.7, lidR: 0.7, free: HANDS.table, drum: 1, swing: { sway: [4, 1.1] } },
        { at: 1.2, haste: 2.1, look: null, turn: 0, tilt: -3, nod: 0, lean: 5, lidL: 1.05, lidR: 1.05, browTilt: -0.7 },
        { at: 1.9, haste: 1.6, look: 'up', turn: -13, tilt: -8, nod: -7, lean: 0, lidL: 0.65, lidR: 0.65, browTilt: 0 },
        { at: 2.8, haste: 1.9, look: null, turn: 0, tilt: 0, nod: 0, pucker: 0.3, lean: 4, lidL: 0.95, lidR: 0.95, drum: 0, swing: null },
      ],
    },
  ],
  // Wipes his brow, and shakes the drops off
  relieved: {
    length: 2.5,
    keys: [
      { at: 0, haste: 1.8, look: 'table', free: BROW_IN, ...AGHAST, earBackL: 0, earBackR: 0, rise: 0.1, nod: -4 },
      { at: 0.5, haste: 1.3, look: 'player', free: BROW_OUT, pucker: 0.9, lidL: 0.1, lidR: 0.1, nod: 6, rise: -0.14, lean: 3, pupil: 1, browTilt: -0.4, browL: 0.5, browR: 0.5, shrugL: -0.05, shrugR: -0.05 },
      { at: 1.05, haste: 2, free: FLICK, pucker: 0, lidL: 0.55, lidR: 0.65, nod: -3, browTilt: 0, browL: -0.1, browR: 0.8, smileL: 0.5, smileR: 1.1, tilt: 6, wag: 0.6 },
      { at: 1.5, haste: 1.2, free: null, rise: 0, shrugL: 0, shrugR: 0 },
    ],
  },
  gloat: [
    {
      length: 2.4,
      keys: [
        { at: 0, haste: 1.4, look: 'table', nod: 4, browR: 0.7, smileR: 0.8 },
        { at: 0.4, haste: 1.4, look: 'player', lean: -10, nod: -9, tilt: 8, rise: 0.06, smileL: 0.6, smileR: 1.3, lidL: 0.32, lidR: 0.38, lidLow: 0.4, browL: -0.2, browR: 1, wag: 0.9, swing: CHUCKLE },
        { at: 1.6, swing: null, nod: -4 },
      ],
    },
    // You did not see it, did you?
    {
      length: 2.2,
      keys: [
        { at: 0, haste: 1.6, look: 'player', free: MOUTH, lean: 6, tilt: 10, nod: 4, smileL: 0.7, smileR: 1.2, squint: 0.7, lidL: 0.35, lidR: 0.35, browR: 0.7, wag: 1, swing: CHUCKLE },
        { at: 1.35, haste: 1.2, free: null, swing: null, lean: 0, nod: -4 },
      ],
    },
  ],
  // Just what he had planned: a slow nod, and one finger for the good pupil
  respect: {
    length: 3.1,
    keys: [
      { at: 0, haste: 2, look: 'table', ...AGHAST, jaw: 0.55, lean: 9, headOut: 0.12 },
      { at: 0.7, haste: 1.7, look: 'away', free: HANDS.fistLow, jaw: 0, pupil: 1, lean: -6, headOut: 0, nod: -8, turn: 8, earBackL: 0, earBackR: 0, lidL: 0.4, lidR: 0.45, browL: 0.1, browR: 0.6, smileR: 0.2, pucker: 0.5 },
      { at: 1.25, haste: 1.5, look: 'player', turn: 0, free: BRAINS, nod: 8, lean: 5, tilt: -8, pucker: 0, smileL: 0.6, smileR: 1.2, browR: 0.9, browL: -0.1, wag: 0.6 },
      { at: 1.75, nod: -2 },
      { at: 2.0, free: HANDS.point, nod: 7, tilt: 5 },
      { at: 2.5, haste: 1.2, free: null, nod: 0, lean: 0 },
    ],
  },
  // Tanto così!
  byAHair: {
    length: 2.8,
    keys: [
      { at: 0, haste: 2, look: 'table', ...AGHAST, jaw: 0.6, lean: 11, headOut: 0.14 },
      { at: 0.45, haste: 1.7, look: 'player', free: THIS_MUCH, jaw: 0.1, pupil: 1, lean: 6, headOut: 0.06, tilt: -9, lidL: 0.05, lidR: 0.75, squint: 0.5, browL: -0.6, browR: 0.8, frown: 0.7, sneer: 0.4 },
      { at: 1.6, haste: 1.6, free: FLICK, look: 'away', lidL: 0.4, lidR: 0.4, turn: 12, nod: -6, lean: -5, headOut: 0, sneer: 0.2 },
      { at: 2.15, haste: 1.2, free: null, turn: 0, nod: 0 },
    ],
  },
};
