// What the last few moves mean to Scimmietta (contract.ts, Feeling), and
// more ways of doing what she does all the time. Whatever is taken from her
// has vanished by magic; whatever she takes is a present.

import type { Act } from '../../contract';
import type { HandPose } from '../rig/pose';
import type { Takes } from '../rig/Repertoire';
import { CALM, CLIPS, DELIGHT, GIGGLE, HANDS, HOP, STARTLED } from './clips';

/** Turned up before her nose: there was something in it. */
const EMPTY: HandPose = { at: [0.55, 1.75, 2.0], fingers: [-0.25, 0.75, 0.6], palm: [0, 0.6, -0.8], shape: 'open', elbow: 0.3 };
const FIST_UP: HandPose = { at: [1.1, 1.25, 2.05], fingers: [-0.2, 0.3, 1], palm: [0, -1, 0.2], shape: 'fist', elbow: 0.5 };
/** One arm around her cards. */
const HUG: HandPose = { at: [-0.45, 1.35, 2.05], fingers: [-0.9, 0.35, 0.05], palm: [0, 0, -1], shape: 'flat', elbow: 0.5 };
/** That much. */
const THIS_MUCH: HandPose = { at: [0.85, 2.5, 2.05], fingers: [-0.35, 0.93, 0.1], palm: [-0.5, 0, 0.86], shape: 'pinch', elbow: 0.4 };
/** Blown from the lips. */
const KISS: HandPose = { at: [0.1, -0.5, 1.5], frame: 'head', touch: 'tip', fingers: [-0.45, 0.85, 0.1], palm: [-0.2, 0.1, -1], shape: 'flat', elbow: 0.4 };
const BLOWN: HandPose = { at: [1.35, 2.6, 2.4], fingers: [0.2, 0.6, 0.8], palm: [-0.1, 0.9, 0.3], shape: 'open', elbow: 0.4 };

const POUT = { smileL: -0.42, smileR: -0.42, pucker: 0.7, frown: 0.8, browTilt: -0.8, browL: 0.4, browR: 0.4, pupil: 1.35, earDrop: 24, prop4: -0.25, wag: 0 } as const;
const HAPPY_AGAIN = { frown: 0, earDrop: 0, browTilt: 0, pucker: 0, puff: 0 } as const;

export const ACTS: Partial<Record<Act, Takes>> = {
  ...CLIPS,
  capture: [
    CLIPS.capture,
    // Kisses it goodbye, or hello
    {
      length: 2,
      keys: [
        { at: 0, haste: 1.7, look: 'table', free: HANDS.pat, ...DELIGHT, rise: 0.1, swing: HOP, jaw: 0.4, wag: 1 },
        { at: 0.75, haste: 1.6, look: 'player', free: HANDS.mouth, swing: GIGGLE, jaw: 0.1, squint: 0.8, lidL: 0.4, lidR: 0.4, tilt: -10 },
        { at: 1.45, haste: 1.2, free: null, ...CALM },
      ],
    },
    // Bobs from side to side, and has forgotten it already
    {
      length: 1.7,
      keys: [
        { at: 0, haste: 1.6, look: 'table', ...DELIGHT, lean: 6 },
        { at: 0.25, look: 'player', lean: 0, swing: { sway: [8, 1.5], tilt: [7, 1.5] }, jaw: 0.2, wag: 1 },
        { at: 1.25, haste: 1.2, look: 'up', ...CALM, pucker: 0.4 },
      ],
    },
  ],
  oppCapture: [
    CLIPS.oppCapture,
    // Waves after them
    {
      length: 1.9,
      keys: [
        { at: 0, haste: 1.5, look: 'table', free: HANDS.wave, wave: { degrees: 20, hz: 3 }, tilt: 9, jaw: 0.15, browL: 0.8, browR: 0.8 },
        { at: 1, haste: 1.3, wave: null, look: 'player', free: null, tilt: -6, jaw: 0 },
      ],
    },
    {
      length: 1.7,
      keys: [
        { at: 0, haste: 1.6, look: 'table', headOut: 0.18, lean: 11, lidL: 0.92, lidR: 0.92, browL: 1, browR: 1, pucker: 0.5, smileL: 0, smileR: 0 },
        { at: 0.9, haste: 1.3, look: 'player', lean: 0, headOut: 0, pucker: 0, puff: 0.5, tilt: 8 },
        { at: 1.35, puff: 0 },
      ],
    },
  ],
  noCapture: [
    CLIPS.noCapture,
    // Pushes it over with one finger: have it!
    {
      length: 1.7,
      keys: [
        { at: 0, haste: 1.6, look: 'table', free: HANDS.beg, tilt: 10, browL: 0.9, browR: 0.9, smileL: 0.8, smileR: 0.8, lean: 5 },
        { at: 0.5, look: 'player', nod: 7 },
        { at: 0.75, nod: -3 },
        { at: 1.1, haste: 1.2, free: null, ...CALM },
      ],
    },
    {
      length: 1.5,
      keys: [
        { at: 0, haste: 1.5, look: 'up', tilt: -12, prop: 0.5, pucker: 0.6, smileL: 0.1, smileR: 0.1, sway: 5 },
        { at: 0.8, haste: 1.7, look: 'player', prop: -0.2, ...DELIGHT, pucker: 0, sway: 0, tilt: 6 },
        { at: 1.15, prop: 0 },
      ],
    },
  ],
  yourTurn: [
    CLIPS.yourTurn,
    { length: 1.3, keys: [{ at: 0, haste: 1.6, look: 'player', ...DELIGHT, tilt: 12, rise: 0.12, prop4: 0.8 }, { at: 0.6, haste: 1.3, ...CALM, tilt: -8 }] },
    {
      length: 1.5,
      keys: [
        { at: 0, haste: 1.6, look: 'player', swing: { rise: [0.06, 3.2], nod: [6, 3.2] }, browL: 0.9, browR: 0.9, jaw: 0.2 },
        { at: 0.9, haste: 1.2, ...CALM },
      ],
    },
  ],
  pickUpCards: [
    CLIPS.pickUpCards,
    // One after the other, and the last is the prettiest
    {
      length: 2.6,
      keys: [
        { at: 0, haste: 1.6, look: 'cards', fan: [-0.1, 0.4, -0.05], nod: -8, turn: -8, ...STARTLED, prop4: 0.3, jaw: 0.2 },
        { at: 0.55, turn: 0, tilt: 8, lidL: 0.88, lidR: 0.88 },
        { at: 1.05, turn: 8, tilt: -8 },
        { at: 1.5, haste: 1.8, look: 'player', turn: 0, tilt: 6, ...DELIGHT, rise: 0.15, jaw: 0.4, swing: GIGGLE, fan: [-0.35, 0.2, -0.45], wag: 1 },
        { at: 2.2, haste: 1.2, ...CALM, fan: [0, 0, 0] },
      ],
    },
  ],
  oppBigCapture: [
    CLIPS.oppBigCapture,
    // All of them? Counts on her fingers, and gives up
    {
      length: 2.7,
      keys: [
        { at: 0, haste: 1.9, look: 'table', ...STARTLED, rise: 0.14, lean: -8, jaw: 0.7, smileL: 0, smileR: 0, prop: 0.4 },
        { at: 0.6, haste: 1.6, free: EMPTY, look: 'down', lidL: 0.84, lidR: 0.84, lean: 4, prop4: 0, jaw: 0.1, pucker: 0.5, nod: 8, swing: { nod: [4, 3] }, browTilt: -0.6 },
        { at: 1.6, haste: 1.4, swing: null, look: 'player', free: HANDS.oops, prop: 0, shrugL: 0.24, shrugR: 0.24, tilt: -13, ...POUT, puff: 0.6 },
        { at: 2.25, haste: 1.2, free: null, ...HAPPY_AGAIN, ...CALM, shrugL: 0, shrugR: 0 },
      ],
    },
  ],
  impatient: [
    CLIPS.impatient,
    // Balances the fez, then falls asleep for a second
    {
      length: 3.8,
      keys: [
        { at: 0, haste: 1.3, look: 'up', free: HANDS.cheeks, tilt: 14, sway: 6, puff: 0.8, lidL: 0.6, lidR: 0.6 },
        { at: 1, haste: 0.9, look: 'down', puff: 0, lidL: 0, lidR: 0, nod: 15, prop: 0.7, jaw: 0.2 },
        { at: 1.9, haste: 2.2, look: 'player', ...STARTLED, free: HANDS.table, nod: -5, tilt: 0, sway: 0, prop: 0, rise: 0.16, jaw: 0.3 },
        { at: 2.5, haste: 1.5, ...DELIGHT, free: HANDS.pat, shake: { by: [0, 0.18, 0], hz: 3.6 }, prop4: 0.4, lean: 5 },
        { at: 3.2, haste: 1.2, free: null, ...CALM },
      ],
    },
  ],

  // ---- Feelings
  robbed: [
    // Grabs after it, and looks into her empty hand
    {
      length: 3,
      keys: [
        { at: 0, haste: 2, look: 'table', ...STARTLED, free: HANDS.grab, shake: { by: [0.14, 0.1, 0.12], hz: 3.6 }, lean: 16, headOut: 0.16, jaw: 0.6, smileL: 0, smileR: 0 },
        { at: 0.75, haste: 1.6, shake: null, look: 'down', free: EMPTY, lidL: 0.88, lidR: 0.88, lean: 3, headOut: 0, prop4: 0, jaw: 0, pucker: 0.4, nod: 0, tilt: 12, browL: 0.9, browR: 0.1 },
        { at: 1.4, haste: 1.4, look: 'player', free: HANDS.oops, nod: 2, tilt: -9, rise: -0.14, ...POUT, lidL: 0.8, lidR: 0.8 },
        { at: 2.4, haste: 1.2, free: null, ...HAPPY_AGAIN, ...CALM },
      ],
    },
    // Ohhh: follows it to the edge of the table, lips first
    {
      length: 2.8,
      keys: [
        { at: 0, haste: 1.9, look: 'table', ...STARTLED, both: HANDS.cheeks, lean: 10, headOut: 0.2, jaw: 0.35, pucker: 1, smileL: 0, smileR: 0, rise: 0.05 },
        { at: 0.95, haste: 1.2, lean: 5, headOut: 0, rise: -0.2, nod: -2, jaw: 0, ...POUT, lidL: 0.75, lidR: 0.75 },
        { at: 1.6, haste: 1.4, look: 'player', nod: 1, tilt: 10 },
        { at: 2.2, haste: 1.2, both: null, ...HAPPY_AGAIN, ...CALM },
      ],
    },
  ],
  robbedAgain: [
    // Drums on the table with her fist, cheeks blown up
    {
      length: 3.2,
      keys: [
        { at: 0, haste: 2.1, look: 'table', ...STARTLED, rise: 0.22, lean: -9, jaw: 0.8, smileL: 0, smileR: 0, prop: 0.4 },
        { at: 0.45, haste: 1.9, look: 'player', free: { ...FIST_UP, at: [1.1, 0.72, 2.05] }, shake: { by: [0, 0.5, 0], hz: 3 }, ...POUT, pupil: 1, lidL: 0.7, lidR: 0.7, browTilt: 0.9, browL: -0.4, browR: -0.4, puff: 1.2, pucker: 0.2, earDrop: 0, lean: 8, rise: 0.08, prop: 0, prop4: 1, jaw: 0,
          swing: { rise: [0.1, 3], turn: [7, 1.5] } },
        { at: 1.9, haste: 1.5, shake: null, swing: null, free: HANDS.nyah, puff: 0.3, prop3: 0.9, jaw: 0.35, rise: 0, lean: 5, tilt: 9 },
        { at: 2.6, haste: 1.2, free: null, prop3: 0, ...HAPPY_AGAIN, browL: 0.3, browR: 0.3, ...CALM },
      ],
    },
    // Hugs the cards she has left and turns away with them: these you do not get
    {
      length: 3.3,
      keys: [
        { at: 0, haste: 2.1, look: 'table', ...STARTLED, rise: 0.2, lean: 8, jaw: 0.8, smileL: 0, smileR: 0, prop: 0.4, free: HANDS.grab },
        { at: 0.5, haste: 1.9, look: 'player', free: HUG, fan: [-0.75, 0.25, -0.35], fanTurn: [0, 10, 0], twist: 20, turn: -10, lean: -3, rise: -0.05, shrugL: 0.24, shrugR: 0.24, ...POUT, pupil: 1, earDrop: 0, browL: -0.5, browR: -0.3, browTilt: 0.9, lidL: 0.6, lidR: 0.7, puff: 1, pucker: 0.1, prop: 0, prop4: 1, jaw: 0 },
        { at: 1.35, haste: 1.6, swing: { turn: [9, 2] } },
        { at: 2.2, haste: 1.4, swing: null, prop3: 0.8, jaw: 0.3, puff: 0.2 },
        { at: 2.7, haste: 1.3, free: null, fan: [0, 0, 0], fanTurn: [0, 0, 0], twist: 0, turn: 0, shrugL: 0, shrugR: 0, prop3: 0, ...HAPPY_AGAIN, browL: 0.3, browR: 0.3, ...CALM },
      ],
    },
  ],
  // The fez goes down over the eyes, and the world with it
  robbedDespair: {
    length: 4.4,
    keys: [
      { at: 0, haste: 2.1, look: 'table', ...STARTLED, both: HANDS.up, wave: { degrees: 18, hz: 3.6 }, rise: 0.26, lean: -8, jaw: 1, smileL: 0, smileR: 0, browTilt: -0.9, fan: [0.1, 0.6, 0], swing: { turn: [12, 2.4] } },
      { at: 0.95, haste: 1.7, wave: null, swing: null, both: HANDS.brim, fan: [0, 0, 0], ...POUT, lidL: 0.88, lidR: 0.88, jaw: 0, lean: 4, rise: 0, nod: 4 },
      { at: 1.35, haste: 1.6, both: { ...HANDS.brim, at: [0.42, 0.55, 1.35] }, prop: 1.25, nod: 15, lean: 13, rise: -0.3, lidL: 0, lidR: 0, puff: 0.5 },
      { at: 2.7, haste: 1.5, free: { ...HANDS.brim, at: [0.42, 0.95, 1.25] }, prop: 0.55, look: 'player', nod: 1, lean: 6, rise: -0.12, lidL: 0.3, lidR: 0.92, puff: 0, tilt: -9 },
      { at: 3.4, haste: 1.7, free: { ...HANDS.brim, at: [0.42, 1.5, 0.75] }, prop: -0.3, ...HAPPY_AGAIN, ...DELIGHT, tilt: 8, lean: 0, rise: 0.06 },
      { at: 3.9, haste: 1.2, both: null, prop: 0, ...CALM },
    ],
  },
  resigned: [
    // Pfff: the air goes out of her cheeks, and the ears hang
    {
      length: 1.9,
      keys: [
        { at: 0, haste: 1.7, look: 'up', puff: 1.2, tilt: 9, rise: 0.08, lidL: 0.6, lidR: 0.6, smileL: 0, smileR: 0, browL: 0.6, browR: 0.6 },
        { at: 0.6, haste: 1.5, look: 'player', free: HANDS.oops, puff: 0, pucker: 1, rise: -0.18, tilt: -8, earDrop: 20, prop4: -0.2, shrugL: 0.16, shrugR: 0.16 },
        { at: 1.3, haste: 1.2, free: null, shrugL: 0, shrugR: 0, ...HAPPY_AGAIN, ...CALM },
      ],
    },
    // Waves it goodbye with two fingers, chin on the table
    {
      length: 2,
      keys: [
        { at: 0, haste: 1.5, look: 'table', free: HANDS.pat, ...POUT, rise: -0.3, lean: 13, nod: -6, lidL: 0.55, lidR: 0.55, shake: { by: [0, 0.14, 0], hz: 2.6 } },
        { at: 1.2, haste: 1.4, free: null, look: 'player', ...HAPPY_AGAIN, ...CALM },
      ],
    },
  ],
  snatched: [
    // Finders keepers
    {
      length: 2.1,
      keys: [
        { at: 0, haste: 1.9, look: 'player', both: HANDS.nyah, wave: { degrees: 20, hz: 4 }, prop3: 1, jaw: 0.4, tilt: 9, lean: 6, lidL: 0.15, lidR: 0.82, browR: 0.9, squint: 0.5, wag: 1, swing: { tilt: [6, 1.9] } },
        { at: 1.05, haste: 1.6, wave: null, both: null, prop3: 0, ...DELIGHT, lean: 0, swing: GIGGLE },
        { at: 1.65, haste: 1.2, ...CALM },
      ],
    },
    // Blows a kiss for the present
    {
      length: 2.1,
      keys: [
        { at: 0, haste: 1.9, look: 'player', free: KISS, pucker: 1, lidL: 0, lidR: 0, nod: 6, rise: 0.05, browL: 0.8, browR: 0.8 },
        { at: 0.5, haste: 1.9, free: BLOWN, nod: -8, lean: 7, rise: 0.14, pucker: 0, ...DELIGHT, jaw: 0.35, wag: 1, prop4: 0.6 },
        { at: 1.2, haste: 1.4, swing: GIGGLE, lean: 0 },
        { at: 1.6, haste: 1.2, free: null, ...CALM },
      ],
    },
  ],
  nervous: [
    // Cannot look. Has to look
    {
      length: 3.4,
      keys: [
        { at: 0, haste: 1.7, both: HANDS.eyes, lidL: 0, lidR: 0, frown: 0.6, smileL: -0.2, smileR: -0.2, rise: -0.08, nod: 6, fan: [-0.55, 0.95, -0.25], prop4: 0.8, shrugL: 0.2, shrugR: 0.2 },
        { at: 0.9, haste: 1.7, free: HANDS.peep, fan: [-0.5, 0.4, -0.25], nod: 0, lidL: 0.92, lidR: 0.92, browL: 1, browR: 1, browTilt: -0.7, pupil: 0.8 },
        { at: 1.9, haste: 1.8, both: HANDS.eyes, fan: [-0.55, 0.95, -0.25], nod: 6, lidL: 0, lidR: 0 },
        { at: 2.4, haste: 1.6, free: HANDS.peep, fan: [-0.5, 0.35, -0.25], nod: 0, lidL: 0.92, lidR: 0.92 },
        { at: 3.0, haste: 1.2, both: null, fan: [0, 0, 0], shrugL: 0, shrugR: 0 },
      ],
    },
    // Nibbles her cards
    {
      length: 3,
      keys: [
        { at: 0, haste: 1.6, fan: [-0.3, 0.32, -0.36], turn: -10, nod: -5, lidL: 0.92, lidR: 0.92, browL: 0.9, browR: 0.9, browTilt: -0.6, smileL: -0.2, smileR: -0.2, pupil: 0.8, prop4: 0.8, shrugL: 0.15, shrugR: 0.15, swing: { sneer: [0.4, 5], nod: [2.5, 5] } },
        { at: 2.2, haste: 1.3, swing: null, fan: [0, 0, 0], turn: 0, shrugL: 0, shrugR: 0 },
      ],
    },
  ],
  relieved: {
    length: 2.3,
    keys: [
      { at: 0, haste: 1.7, look: 'table', ...STARTLED, rise: 0.12, smileL: 0, smileR: 0 },
      { at: 0.4, haste: 1.4, look: 'player', free: HANDS.chest, prop4: 0, lidL: 0, lidR: 0, pucker: 1, puff: 0.4, rise: -0.18, nod: 8, prop: 0.5 },
      { at: 1.1, haste: 1.7, pucker: 0, puff: 0, ...DELIGHT, rise: 0.1, nod: -3, prop: -0.1, jaw: 0.35, swing: GIGGLE, wag: 1 },
      { at: 1.8, haste: 1.2, free: null, prop: 0, ...CALM },
    ],
  },
  // He he he, behind her hand
  gloat: {
    length: 1.9,
    keys: [
      { at: 0, haste: 1.7, look: 'player', free: HANDS.mouth, squint: 1, lidL: 0.35, lidR: 0.35, smileL: 1.1, smileR: 1.1, shrugL: 0.2, shrugR: 0.2, tilt: 11, prop4: 0.5, wag: 1, swing: GIGGLE },
      { at: 1.3, haste: 1.2, free: null, ...CALM, shrugL: 0, shrugR: 0 },
    ],
  },
  // Do it again! Do it again!
  respect: {
    length: 2.7,
    keys: [
      { at: 0, haste: 1.9, look: 'table', ...STARTLED, jaw: 0.8, lean: 11, headOut: 0.16, smileL: 0.2, smileR: 0.2 },
      { at: 0.6, haste: 1.8, look: 'player', both: HANDS.clap, shake: { by: [0.4, 0, 0], hz: 3.6 }, fan: [-0.45, 0.45, 0.05], ...DELIGHT, lean: 0, headOut: 0, rise: 0.16, jaw: 0.6, wag: 1, swing: HOP },
      { at: 2.0, haste: 1.2, both: null, fan: [0, 0, 0], ...CALM, tilt: 8 },
    ],
  },
  byAHair: {
    length: 2.6,
    keys: [
      { at: 0, haste: 1.9, look: 'table', ...STARTLED, jaw: 0.7, lean: 12, headOut: 0.14, smileL: 0, smileR: 0 },
      { at: 0.45, haste: 1.7, look: 'player', free: THIS_MUCH, shake: { by: [0.05, 0.12, 0.05], hz: 3.4 }, lean: 6, headOut: 0.08, jaw: 0.2, frown: 0.6, browTilt: -0.7, lidL: 0.2, lidR: 0.88, tilt: -11, swing: { rise: [0.07, 3.4] } },
      { at: 1.6, haste: 1.4, shake: null, swing: null, free: HANDS.cheeks, ...POUT, lidL: 0.8, lidR: 0.8, headOut: 0 },
      { at: 2.15, haste: 1.2, free: null, ...HAPPY_AGAIN, ...CALM },
    ],
  },
};
