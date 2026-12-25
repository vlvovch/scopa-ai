// What the last few moves mean to La Maschera (contract.ts, Feeling), and
// more ways of doing what it does all the time. There is a person behind the
// mask who says nothing, so none of this may pretend to know more than the
// table shows; the gestures are large and end in a courtesy.

import type { Act } from '../../contract';
import type { Clip, HandPose } from '../rig/pose';
import type { Takes } from '../rig/Repertoire';
import { BOW, CALM, CLIPS, HANDS, PROUD } from './clips';
import { TAKE_HAT, withHat } from './loose';

/** Stretched out after the card that is leaving. */
const REACH: HandPose = { at: [0.85, 0.8, 3.0], fingers: [-0.1, 0.2, 1], palm: [-0.2, -0.95, 0.1], shape: 'open', elbow: 0.35 };
/** The hand springs open; it presents the empty place, and then whoever is to blame. */
const STARTLED: HandPose = { at: [1.35, 1.9, 1.85], fingers: [0.1, 0.95, 0.3], palm: [-0.2, -0.1, 1], shape: 'open', elbow: 0.45 };
const THERE: HandPose = { at: [0.35, 0.75, 3.05], fingers: [-0.2, -0.05, 1], palm: [-0.2, 1, 0.1], shape: 'flat', elbow: 0.35 };
const YOU: HandPose = { at: [1.35, 2.15, 2.8], fingers: [-0.05, 0.45, 0.9], palm: [-0.3, 0.9, -0.35], shape: 'open', elbow: 0.4 };
/** Over what is left on the table. */
const GUARD: HandPose = { at: [-0.25, 0.3, 2.8], fingers: [-0.7, -0.03, 0.7], palm: [0, -1, 0], shape: 'open', elbow: 0.7 };
/** Hanging in the air, empty. */
const DROOP: HandPose = { at: [1.05, 0.62, 2.35], fingers: [-0.1, -0.55, 0.8], palm: [0, -0.8, -0.55], shape: 'relaxed', elbow: 0.3 };
/** One finger, raised against somebody. */
const WAG: HandPose = { at: [1.25, 2.55, 2.1], fingers: [0.02, 1, 0.12], palm: [-0.2, 0, 1], shape: 'point', elbow: 0.2 };
const THIS_MUCH: HandPose = { at: [0.95, 2.35, 2.2], fingers: [-0.35, 0.93, 0.1], palm: [-0.5, 0, 0.86], shape: 'pinch', elbow: 0.25 };
/** A slap on the table, before and after. */
const RAISED: HandPose = { at: [1.05, 1.15, 2.05], fingers: [-0.3, 0.3, 0.95], palm: [0, -1, 0.2], shape: 'flat', elbow: 0.35 };

/** Fanning itself with the cards, `n` strokes from `at` on. */
const fanning = (at: number, n: number, beat: number): Clip['keys'] =>
  Array.from({ length: n * 2 }, (_, i) => ({ at: at + i * beat, fanTurn: i % 2 ? [-12, 0, 0] : [18, 0, 0] } as const));

export const ACTS: Partial<Record<Act, Takes>> = {
  ...CLIPS,
  capture: [
    CLIPS.capture,
    // One nod, with the shoulder in it
    {
      length: 1.8,
      keys: [
        { at: 0, haste: 1.3, look: 'table', nod: 8, lean: 4, tilt: 6, shrugR: 0.14 },
        { at: 0.6, look: 'player', nod: -6, lean: -3, tilt: -7, shrugR: 0, rise: 0.08, prop2: 0.8 },
        { at: 1.25, haste: 1, ...CALM },
      ],
    },
    // Two fingers to the brim
    {
      length: 2,
      keys: [
        { at: 0, haste: 1.4, look: 'player', free: HANDS.brim, nod: 6, tilt: 6, lean: 3 },
        { at: 0.75, haste: 1.5, nod: -4, prop2: 0.8 },
        { at: 1.3, haste: 1, free: null, ...CALM },
      ],
    },
  ],
  oppCapture: [
    CLIPS.oppCapture,
    {
      length: 1.8,
      keys: [
        { at: 0, haste: 1.1, look: 'table', tilt: 11, sway: 3, nod: -3 },
        { at: 0.8, look: 'player', tilt: -4, sway: 0, nod: 7 },
        { at: 1.3, ...CALM },
      ],
    },
    {
      length: 1.8,
      keys: [
        { at: 0, haste: 1.2, look: 'table', free: HANDS.table, drum: 0.9, nod: 5, lean: 4 },
        { at: 0.9, haste: 1, drum: 0, look: 'player', tilt: 8, lean: 0 },
      ],
    },
  ],
  noCapture: [
    CLIPS.noCapture,
    {
      length: 1.8,
      keys: [
        { at: 0, haste: 1.2, look: 'table', free: HANDS.offer, nod: 8, lean: 4, tilt: 5 },
        { at: 0.6, look: 'player', nod: -3, tilt: 9 },
        { at: 1.1, haste: 1, free: null, ...CALM },
      ],
    },
    {
      length: 1.6,
      keys: [
        { at: 0, haste: 1.2, look: 'away', turn: 12, tilt: 7, nod: -7, shrugL: 0.14, shrugR: 0.14 },
        { at: 0.85, look: 'player', ...CALM },
      ],
    },
  ],
  yourTurn: [
    CLIPS.yourTurn,
    { length: 1.4, keys: [{ at: 0, haste: 1.2, look: 'player', tilt: -10, nod: 4 }, { at: 0.65, tilt: 4, nod: -3 }, { at: 1.05, nod: 0 }] },
    { length: 1.5, keys: [{ at: 0, haste: 1.2, look: 'player', nod: 11, lean: 4 }, { at: 0.55, nod: -4, lean: 0, tilt: 5, prop2: 0.5 }, { at: 1.1, ...CALM }] },
  ],
  pickUpCards: [
    CLIPS.pickUpCards,
    // Holds them close, then far away, like somebody who has left the glasses at home
    {
      length: 2.8,
      keys: [
        { at: 0, haste: 1.1, look: 'cards', fan: [-0.15, 0.3, -0.35], nod: 6, lean: 5, tilt: 6 },
        { at: 0.75, fan: [-0.1, 0.25, 0.35], nod: -5, lean: -5, tilt: -5 },
        { at: 1.45, haste: 1.3, look: 'player', fan: [-0.4, 0.5, -0.3], nod: 3, lean: 0, tilt: 9, prop2: 0.6 },
        { at: 2.1, haste: 1, fan: [0, 0, 0], ...CALM },
      ],
    },
  ],
  oppBigCapture: [
    CLIPS.oppBigCapture,
    // Turns its back on it, nearly
    {
      length: 2.7,
      keys: [
        { at: 0, haste: 1.6, look: 'table', lean: -8, rise: 0.14, nod: -6, shrugL: 0.16, shrugR: 0.16, lidL: 1.05, lidR: 1.05, prop2: 0.9 },
        { at: 0.6, haste: 1.2, look: 'away', turn: 30, twist: 12, nod: -7, tilt: 9, shrugL: 0, shrugR: 0 },
        { at: 1.7, haste: 1.1, look: 'player', ...CALM, nod: 9, prop2: 0 },
        { at: 2.2, nod: 0 },
      ],
    },
  ],
  impatient: [
    CLIPS.impatient,
    // Hides a yawn behind the cards
    {
      length: 3.8,
      keys: [
        { at: 0, haste: 0.9, look: 'player', fan: [-0.9, 1.4, 0.3], fanTurn: [0, 12, 0], nod: -10, lean: -7, rise: 0.12, lidL: 0.2, lidR: 0.2, tilt: 8 },
        { at: 1.7, haste: 1.1, nod: 8, lean: 3, rise: -0.05, lidL: 0.6, lidR: 0.6, tilt: -5 },
        { at: 2.4, fan: [0, 0, 0], fanTurn: [0, 0, 0], ...CALM },
      ],
    },
  ],

  // ---- Feelings
  robbed: [
    // The hand goes after it, hangs there, and drops; then the mask turns to the player
    {
      length: 3.2,
      keys: [
        { at: 0, haste: 1.8, look: 'table', free: REACH, lean: 14, rise: 0.06, nod: -4, headOut: 0.14, lidL: 1.05, lidR: 1.05, prop2: 0.9 },
        { at: 0.8, haste: 1.05, free: DROOP, lean: 6, headOut: 0, nod: 8, tilt: 10, rise: -0.24, shrugL: -0.1, shrugR: -0.1, prop2: -1, lidL: 0.5, lidR: 0.5 },
        { at: 1.65, haste: 1.2, look: 'player', nod: 3, tilt: -15, rise: -0.1 },
        { at: 2.5, haste: 1, free: null, ...CALM, prop2: 0 },
      ],
    },
    // Presents the empty place, looks after the card all its way, and then presents the player
    {
      length: 3.4,
      keys: [
        { at: 0, haste: 2.1, look: 'table', free: STARTLED, lean: -7, rise: 0.18, nod: -5, shrugL: 0.16, shrugR: 0.16, lidL: 1.1, lidR: 1.1, prop2: 1 },
        { at: 0.32, haste: 1.6, free: THERE, lean: 12, rise: 0, headOut: 0.12, nod: 2, tilt: 9, shrugL: 0, shrugR: 0 },
        { at: 0.8, haste: 1, turn: -16, tilt: 5, prop2: 0.2 },
        { at: 1.35, haste: 1.45, look: 'player', free: YOU, turn: 0, tilt: -14, lean: 6, headOut: 0.04, nod: 4, shrugR: 0.12, lidL: 0.7, lidR: 0.7 },
        { at: 2.65, haste: 1, free: null, ...CALM, headOut: 0, prop2: 0 },
      ],
    },
  ],
  robbedAgain: [
    // Very slowly the mask turns to the player; then one finger: once more, and ...
    {
      length: 3.6,
      keys: [
        { at: 0, haste: 1.9, look: 'table', free: RAISED, lean: -8, rise: 0.18, nod: -7, shrugL: 0.2, shrugR: 0.2, prop2: 1 },
        { at: 0.35, haste: 2.2, free: { ...RAISED, at: [1.05, 0.34, 2.1] }, lean: 5, rise: 0, nod: 6 },
        { at: 0.95, haste: 1.05, look: 'player', shrugL: 0.1, shrugR: 0.1, nod: 8, headOut: 0.1 },
        { at: 1.4, haste: 1.4, free: WAG, wave: { degrees: 15, hz: 1.9 }, swing: { turn: [7, 1.9] }, lean: 8, tilt: 7 },
        { at: 2.7, haste: 1, free: null, ...CALM, headOut: 0, prop2: 0.2 },
      ],
    },
    // Lays an arm around what is left, and shakes its head from under the brim: these stay here
    {
      length: 3.5,
      keys: [
        { at: 0, haste: 2, look: 'table', free: STARTLED, lean: -8, rise: 0.2, nod: -7, shrugL: 0.2, shrugR: 0.2, lidL: 1.1, lidR: 1.1, prop2: 1 },
        { at: 0.35, haste: 1.8, free: GUARD, lean: 17, rise: -0.1, nod: 0, headOut: 0.14 },
        { at: 0.95, haste: 1.15, look: 'player', nod: 9, tilt: 5, swing: { turn: [9, 1.1] }, lidL: 0.55, lidR: 0.55, lidTilt: 0.8, prop2: 0.3 },
        { at: 2.6, haste: 1, free: null, ...CALM, headOut: 0, lidTilt: 0, lidL: 0.7, lidR: 0.7, prop2: 0 },
      ],
    },
  ],
  // Ahimè! Swoons, back of the hand to the brow; peeps; nobody helps; goes down on the table
  robbedDespair: {
    length: 4.6,
    keys: [
      { at: 0, haste: 1.8, look: 'table', both: HANDS.halt, lean: -7, nod: -8, rise: 0.2, shrugL: 0.2, shrugR: 0.2, lidL: 1.1, lidR: 1.1, prop2: 1, fan: [0.2, 0.3, -0.2] },
      { at: 0.55, haste: 1.15, look: 'up', hold: HANDS.heart, free: HANDS.brow, turn: 20, tilt: 17, nod: -9, lean: -4, sway: 8, rise: 0, lidL: 0, lidR: 0, shrugL: 0, shrugR: 0, prop2: -0.8 },
      { at: 1.9, haste: 1.4, look: 'player', turn: 12, lidR: 0.8 },
      { at: 2.45, haste: 0.95, free: HANDS.folded, hold: HANDS.folded, look: 'table', turn: 0, tilt: 8, sway: 0, lean: 16, nod: 15, rise: -0.42, lidL: 0, lidR: 0, prop2: -1.25, fan: [0, -0.12, 0] },
      { at: 3.7, haste: 1, both: null, fan: [0, 0, 0], look: 'player', ...CALM, lidL: 0.6, lidR: 0.6, prop2: -0.2 },
    ],
  },
  resigned: [
    // To heaven, for patience; and then: prego
    {
      length: 2.2,
      keys: [
        { at: 0, haste: 1.2, look: 'up', nod: -8, tilt: 10, lean: -4, lidL: 0.35, lidR: 0.35, shrugL: 0.16, shrugR: 0.16, prop2: -0.3 },
        { at: 0.6, haste: 1.15, look: 'player', free: HANDS.offer, nod: 7, tilt: -8, lean: 3, shrugL: 0, shrugR: 0, lidL: 0.5, lidR: 0.5 },
        { at: 1.4, haste: 1, free: null, ...CALM, prop2: 0 },
      ],
    },
    // Shakes its head behind one hand
    {
      length: 2.2,
      keys: [
        { at: 0, haste: 1.3, look: 'table', free: HANDS.hidden, nod: 9, rise: -0.12, lean: 3, lidL: 0.1, lidR: 0.1, prop2: -0.7, swing: { turn: [5, 1.3] } },
        { at: 1.25, haste: 1.1, look: 'player', free: null, ...CALM, tilt: 9, lidL: 0.6, lidR: 0.6, prop2: 0 },
      ],
    },
  ],
  snatched: [
    // Hat off, for the kind giver
    {
      length: 2.8,
      keys: [
        { at: 0, haste: 1.6, look: 'player', free: TAKE_HAT, nod: -4, lean: -3, rise: 0.1, prop2: 0.6 },
        { at: 0.38, haste: 1.4, prop: 1, free: withHat([1.35, 4.3, 1.8], [14, 0, -12], 0.6), nod: 14, lean: 11, tilt: 9, lidL: 0.35, lidR: 0.35 },
        { at: 1.2, haste: 1.4, free: TAKE_HAT, nod: -2, lean: 0 },
        { at: 1.6, prop: 0 },
        { at: 1.9, haste: 1, free: null, ...CALM, prop2: 0.5 },
      ],
    },
    // A kiss from the finger tips
    {
      length: 2.3,
      keys: [
        { at: 0, haste: 1.6, look: 'player', free: HANDS.kiss, nod: 6, tilt: 9, lean: 2, lidL: 0.2, lidR: 0.2 },
        { at: 0.5, haste: 1.5, free: HANDS.blown, ...PROUD, lean: 4, tilt: -8 },
        { at: 1.4, haste: 1, free: null, ...CALM, prop2: 0.5 },
      ],
    },
  ],
  nervous: [
    // Air! Air!
    {
      length: 3.4,
      keys: [
        { at: 0, haste: 1.7, fan: [-0.35, 0.8, 0.1], shrugL: 0.2, shrugR: 0.2, nod: -5, lean: -5, tilt: -7, prop2: 0.6, lidL: 1.05, lidR: 1.05 },
        ...fanning(0.35, 6, 0.2),
        { at: 2.8, haste: 1, fan: [0, 0, 0], fanTurn: [0, 0, 0], ...CALM },
      ],
    },
    // Creeps forward, shoulders up, fingers drumming
    {
      length: 3.3,
      keys: [
        { at: 0, haste: 1.2, free: HANDS.table, drum: 1, lean: 14, headOut: 0.18, shrugL: 0.34, shrugR: 0.34, nod: -2, tilt: 11, lidL: 1.05, lidR: 1.05, rise: -0.2 },
        { at: 1.3, haste: 1.6, tilt: -12 },
        { at: 2.2, haste: 1.6, tilt: 6 },
        { at: 2.9, haste: 1, drum: 0, ...CALM, headOut: 0 },
      ],
    },
  ],
  relieved: {
    length: 2.6,
    keys: [
      { at: 0, haste: 1.6, look: 'table', free: HANDS.heart, rise: 0.2, nod: -8, lean: -6, shrugL: 0.2, shrugR: 0.2, prop2: 0.9 },
      { at: 0.6, haste: 1, look: 'player', rise: -0.2, nod: 13, lean: 6, shrugL: -0.12, shrugR: -0.12, lidL: 0.15, lidR: 0.15, prop2: 0 },
      { at: 1.5, haste: 1.2, nod: -4, lean: -2, rise: 0.05, tilt: 9, lidL: 0.7, lidR: 0.7, prop2: 0.7 },
      { at: 2, haste: 1, free: null, ...CALM },
    ],
  },
  // Laughs without a sound, behind the cards
  gloat: {
    length: 2.6,
    keys: [
      { at: 0, haste: 1.4, look: 'player', fan: [-0.95, 1.4, 0.3], fanTurn: [0, 14, 0], nod: 4, tilt: 11, lidL: 0.5, lidR: 0.5, lidLow: 0.35, prop2: 0.8 },
      { at: 0.5, swing: { shrugL: [0.09, 3.4], shrugR: [0.09, 3.4], rise: [0.05, 3.4], nod: [2.5, 3.4] } },
      { at: 1.8, haste: 1, fan: [0, 0, 0], fanTurn: [0, 0, 0], ...CALM, lidLow: 0 },
    ],
  },
  // Bravo: an open hand presents the player to an audience, and a bow follows
  respect: {
    length: 3.2,
    keys: [
      { at: 0, haste: 1.7, look: 'table', lean: 9, headOut: 0.12, nod: -3, lidL: 1.05, lidR: 1.05, prop2: 0.9 },
      { at: 0.6, haste: 1.3, look: 'player', free: HANDS.wide, ...PROUD, headOut: 0, twist: -9, tilt: 7 },
      { at: 1.4, haste: 1.1, free: HANDS.heart, twist: 0, ...BOW },
      { at: 2.4, haste: 1, free: null, ...CALM, lidL: 0.7, lidR: 0.7, prop2: 0.4 },
    ],
  },
  byAHair: {
    length: 2.9,
    keys: [
      { at: 0, haste: 1.7, look: 'table', lean: 11, headOut: 0.14, nod: -3, shrugL: 0.14, shrugR: 0.14, lidL: 1.05, lidR: 1.05 },
      { at: 0.55, haste: 1.4, look: 'player', free: THIS_MUCH, shake: { by: [0.02, 0.09, 0.02], hz: 2 }, lean: 5, headOut: 0.06, tilt: -12, nod: 5, shrugL: 0, shrugR: 0 },
      { at: 1.7, haste: 1, free: DROOP, ...CALM, nod: 11, prop2: -0.6 },
      { at: 2.3, free: null, nod: 0, prop2: 0 },
    ],
  },
};
