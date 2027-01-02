// La Maschera greets the player with a smile and a wave. Save the flourish
// with the hat for the cards and the end of the match.
//
// `prop` and `prop2` (the hat in the hand, the plume) are explained in loose.ts.
// The Feelings, and more performances for what happens all the time, are in
// feelings.ts.

import type { Mood, Reaction } from '../../contract';
import type { ChannelValues, Clip, HandPose } from '../rig/pose';
import { TAKE_HAT, withHat } from './loose';

export const HANDS = {
  /** Laid down side by side, or the free one alone before the cards. */
  folded: { at: [0.62, 0.36, 1.72], fingers: [-0.8, -0.04, 0.6], palm: [0, -1, 0], shape: 'relaxed' },
  table: { at: [0.95, 0.37, 1.8], fingers: [-0.5, -0.04, 0.86], palm: [0, -1, 0], shape: 'relaxed' },
  heart: { at: [0.1, 1.5, 1.02], fingers: [-0.86, 0.5, 0.1], palm: [0, 0.05, -1], shape: 'flat', elbow: 0.35 },
  crossed: { at: [-0.35, 1.75, 1.35], fingers: [-0.8, 0.6, 0.1], palm: [0, 0.1, -1], shape: 'flat', elbow: 0.45 },
  /** Arms thrown wide: the cape opens like a pair of wings. */
  wide: { at: [2.5, 3.1, 0.8], fingers: [0.8, 0.6, 0.2], palm: [-0.15, 0.1, 1], shape: 'open', elbow: 0.5 },
  offer: { at: [1.42, 1.15, 2.4], fingers: [0.3, 0.08, 0.95], palm: [-0.2, 1, 0.1], shape: 'flat' },
  /** A finger in front of the lips. */
  hush: { at: [0.03, -0.3, 1.2], frame: 'head', touch: 'tip', fingers: [-0.12, 1, 0.05], palm: [-0.55, 0, -0.85], shape: 'point', elbow: 0.2 },
  halt: { at: [1.35, 2.55, 2.15], fingers: [0.08, 1, 0.05], palm: [-0.1, 0, 1], shape: 'open', elbow: 0.45 },
  /** The courtly way to clap: the lower hand offers its palm, the other comes down on it. */
  salver: { at: [0.28, 1.5, 1.95], fingers: [-0.8, 0.12, 0.58], palm: [0.05, 0.97, -0.2], shape: 'flat', elbow: 0.3 },
  clapUp: { at: [0.42, 2.3, 1.95], fingers: [-0.85, 0.42, 0.3], palm: [-0.35, -0.9, 0.1], shape: 'flat', elbow: 0.55 },
  clapDown: { at: [0.3, 1.78, 1.97], fingers: [-0.86, 0.12, 0.48], palm: [0, -1, 0.1], shape: 'flat', elbow: 0.45 },
  /** The back of the hand against the brow: ahime! */
  brow: { at: [0.16, 0.54, 1.46], frame: 'head', fingers: [-0.98, 0.12, -0.12], palm: [-0.1, -0.22, 1], shape: 'relaxed', elbow: 0.95 },
  /** The palm before the eyes, under the brim. */
  hidden: { at: [0.12, 0.06, 1.5], frame: 'head', fingers: [-0.95, 0.26, -0.12], palm: [-0.1, -0.05, -1], shape: 'relaxed', elbow: 0.8 },
  /** Thinking, with the fingertip at the chin. */
  chin: { at: [0.16, -0.74, 0.98], frame: 'head', touch: 'tip', fingers: [-0.55, 0.82, -0.1], palm: [-0.3, 0.1, -1], shape: 'point', elbow: 0.15 },
  brim: { at: [0.34, 1.12, 1.45], frame: 'head', touch: 'tip', fingers: [-0.85, 0.35, -0.35], palm: [-0.2, -0.75, -0.6], shape: 'pinch', elbow: 0.45 },
  kiss: { at: [0.05, -0.46, 1.14], frame: 'head', touch: 'tip', fingers: [-0.45, 0.88, 0.05], palm: [-0.25, 0.05, -1], shape: 'purse', elbow: 0.2 },
  blown: { at: [1.55, 2.55, 2.45], fingers: [0.4, 0.55, 0.75], palm: [-0.1, 0.9, 0.4], shape: 'open', elbow: 0.3 },
  /** Open palms, weighing one thing against another. */
  scaleUp: { at: [1.55, 2.25, 1.85], fingers: [0.45, 0.1, 0.88], palm: [0, 1, 0.1], shape: 'flat', elbow: 0.2 },
  scaleDown: { at: [1.55, 1.15, 1.85], fingers: [0.45, 0.02, 0.88], palm: [0, 1, 0.1], shape: 'flat' },
  twirl: { at: [1.45, 2.3, 1.95], fingers: [0.12, 0.97, 0.2], palm: [-0.35, -0.1, 0.93], shape: 'ring', elbow: 0.25 },
} as const satisfies Record<string, HandPose>;

export const HANDS_AT_REST = { empty: HANDS.folded, free: HANDS.table } as const;

export const MOODS: Partial<Record<Mood, ChannelValues>> = {
  neutral: { lidL: 0.76, lidR: 0.76 },
  happy: { lidL: 0.8, lidR: 0.8, lidLow: 0.35, nod: -6, tilt: 8, rise: 0.13, sway: 3, prop2: 1 },
  smug: { lidL: 0.44, lidR: 0.44, lidLow: 0.2, nod: -9, turn: 10, tilt: -9, lean: -6, rise: 0.06, prop2: 0.5 },
  worried: { lidL: 1, lidR: 1, lidTilt: -0.6, shrugL: 0.26, shrugR: 0.26, tilt: -13, nod: 5, lean: -5, sway: -4, rise: -0.08, pupil: 0.8, prop2: -0.5 },
  sad: { lidL: 0.4, lidR: 0.4, lidTilt: -0.9, shrugL: -0.12, shrugR: -0.12, nod: 19, tilt: 12, lean: 11, rise: -0.28, prop2: -1.1 },
  // From under the brim, the shoulders up
  angry: { lidL: 0.5, lidR: 0.5, lidLow: 0.3, lidTilt: 0.9, shrugL: 0.2, shrugR: 0.2, nod: 15, lean: 9, headOut: 0.1, prop2: 0.4 },
  focused: { lidL: 0.7, lidR: 0.7, lidLow: 0.15, nod: 4, tilt: 6, lean: 5, prop2: 0.1 },
};

export const BOW = { lean: 20, nod: 17, rise: -0.08, lidL: 0.2, lidR: 0.2 } as const;
export const PROUD = { lean: -7, nod: -7, rise: 0.16, lidL: 0.8, lidR: 0.8, prop2: 1 } as const;
export const CALM = { lean: 0, nod: 0, turn: 0, tilt: 3, twist: 0, sway: 0, rise: 0, shrugL: 0, shrugR: 0, shake: null, swing: null, wave: null } as const;

// Bring the brim down to meet the glove. The elbow stays in front of the cape.
const AT_BRIM = { free: TAKE_HAT, nod: 8, lean: 4, tilt: 9, turn: -5, shrugR: 0.31, pushR: 0.14 } as const;
const HAT_UP = { free: withHat([1.54, 4.03, 2.12], [15, 0, -10], 0.12), shrugR: 0.27, pushR: 0.12 } as const;

/** Hat off, a sweep through the air, a bow behind it, and back on again. */
const reverence = (from: number): Clip['keys'] => [
  { at: from, haste: 1.5, look: 'player', ...AT_BRIM, hold: HANDS.heart, rise: 0, prop2: 0.6 },
  { at: from + 0.42, haste: 1.35, prop: 1, ...HAT_UP, nod: -5, lean: 0, rise: 0.11, tilt: 3, turn: 0 },
  { at: from + 0.82, haste: 1.15, free: withHat([2.72, 1.81, 2.5], [56, 0, 66], 0.12), ...BOW, sway: -5, twist: -9, shrugR: 0.09, pushR: 0 },
  { at: from + 1.68, haste: 1.1, ...HAT_UP, lean: 2, nod: 4, sway: 0, twist: 0, rise: 0.04, lidL: 0.7, lidR: 0.7 },
  { at: from + 2.1, haste: 1.4, ...AT_BRIM },
  { at: from + 2.42, prop: 0, pushR: 0 },
];

export const PONDER: readonly Clip[] = [
  // One finger at the chin
  {
    length: 6.4,
    keys: [
      { at: 0, haste: 0.9, look: 'cards', free: HANDS.chin, tilt: 9, nod: 3, lean: 4, shake: { by: [0.01, 0.06, 0], hz: 1.1 } },
      { at: 2, look: 'table', tilt: -5 },
      { at: 3.6, look: 'up', tilt: 12, nod: -6, shake: null, prop2: 0.5 },
      { at: 5, look: 'cards', tilt: 5, nod: 3, prop2: 0, shake: { by: [0.01, 0.06, 0], hz: 1.1 } },
    ],
  },
  // This card, or that one? Weighs them in the open palm
  {
    length: 6,
    keys: [
      { at: 0, haste: 0.9, look: 'cards', free: HANDS.scaleDown, tilt: 8, sway: 2, lean: 3 },
      { at: 1.4, look: 'table', free: HANDS.scaleUp, tilt: -8, sway: -2 },
      { at: 2.8, look: 'cards', free: HANDS.scaleDown, tilt: 7, sway: 2 },
      { at: 4.2, look: 'player', free: HANDS.table, drum: 0.7, tilt: 3, sway: 0, nod: -3 },
      { at: 5.4, drum: 0 },
    ],
  },
  // Fans itself with the cards, lost in thought
  {
    length: 5.6,
    keys: [
      { at: 0, haste: 1, look: 'up', fan: [-0.3, 0.75, 0.1], swing: { tilt: [2, 0.6] }, tilt: -9, nod: -5, prop2: 0.4 },
      { at: 0.5, fanTurn: [16, 0, 0] }, { at: 0.85, fanTurn: [-10, 0, 0] }, { at: 1.2, fanTurn: [16, 0, 0] }, { at: 1.55, fanTurn: [-10, 0, 0] },
      { at: 1.9, fanTurn: [16, 0, 0], look: 'table' }, { at: 2.25, fanTurn: [-10, 0, 0] }, { at: 2.6, fanTurn: [0, 0, 0] },
      { at: 3.1, look: 'cards', fan: [0, 0.1, 0], tilt: 8, nod: 2, swing: null },
    ],
  },
];

/** Small vanities, when nothing is asked of it. */
export const HABITS: readonly Clip[] = [
  // Straightens the hat with two fingers
  {
    length: 2.6,
    keys: [
      { at: 0, haste: 1.1, free: HANDS.brim, nod: 4, tilt: -3 },
      { at: 0.7, haste: 1.4, tilt: 7, nod: -5, prop2: 0.7, look: 'player' },
      { at: 1.4, haste: 1, free: null, ...CALM },
    ],
  },
  // A little air from the cards
  {
    length: 3,
    keys: [
      { at: 0, haste: 1, look: 'away', fan: [-0.35, 0.8, 0.1], tilt: -8, nod: -4 },
      { at: 0.5, fanTurn: [16, 0, 0] }, { at: 0.85, fanTurn: [-10, 0, 0] }, { at: 1.2, fanTurn: [16, 0, 0] }, { at: 1.55, fanTurn: [-10, 0, 0] },
      { at: 1.9, fanTurn: [0, 0, 0], fan: [0, 0, 0], ...CALM },
    ],
  },
  // Watches something go by in the square
  {
    length: 3.2,
    keys: [
      { at: 0, haste: 0.8, look: 'away', turn: 16, tilt: -5, prop2: 0.4 },
      { at: 1.5, turn: -10, tilt: 7 },
      { at: 2.4, look: null, ...CALM },
    ],
  },
];

export const CLIPS: Record<Reaction, Clip> = {
  greet: {
    length: 3.2,
    keys: [
      { at: 0, haste: 1.15, look: 'player', nod: -2, tilt: 1, rise: 0.1, prop2: 0.3, lidL: 0.76, lidR: 0.76, smileL: 0.45, smileR: 0.39 },
      { at: 0.12, haste: 1.08, free: { at: [1.74, 2.77, 1.58], fingers: [0.115, 0.97, 0.085], palm: [-0.22, -0.05, 1], shape: 'flat', elbow: 0.08 },
        tilt: -8, sway: -1, lean: 3, shrugR: 0.13, pushR: 0.08, prop2: 0.52 },
      { at: 0.52, wave: { degrees: 17, hz: 1.65 }, smileL: 0.91, smileR: 0.83, tilt: -5, lidL: 0.71, lidR: 0.71, lidLow: 0.3 },
      { at: 1.58, wave: null, tilt: 1, nod: 3, lean: 2, shrugR: 0.03, pushR: 0, prop2: 0.24 },
      { at: 1.78, haste: 0.98, free: null, smileL: 0.62, smileR: 0.55, lean: 7, nod: 7, tilt: 4, lidL: 0.56, lidR: 0.56, rise: 0, prop2: -0.3 },
      { at: 2.15, haste: 1.05, ...CALM, tilt: -4, smileL: 0.18, smileR: 0.1, lidL: 0.73, lidR: 0.73, lidLow: 0, prop2: 0.15 },
    ],
  },
  /** Peers over the cards like a lady over her fan. */
  pickUpCards: {
    length: 2.7,
    keys: [
      { at: 0, haste: 1.1, look: 'cards', fan: [-0.1, 0.35, -0.1], lean: 5, nod: 4 },
      { at: 0.75, haste: 1.2, fan: [-1.0, 1.55, 0.35], fanTurn: [0, 14, 0], look: 'player', nod: 5, tilt: 9, lidL: 0.85, lidR: 0.85, shrugL: 0.12, shrugR: 0.05 },
      { at: 1.75, tilt: -6, lidLow: 0.35, lidL: 0.6, lidR: 0.6 },
      { at: 2.1, haste: 1, fan: [0, 0, 0], fanTurn: [0, 0, 0], ...CALM, lidLow: 0 },
    ],
  },
  /** Prego! */
  yourTurn: {
    length: 1.8,
    keys: [
      { at: 0, haste: 1.1, look: 'player', free: HANDS.offer, nod: 9, lean: 4, tilt: 6 },
      { at: 0.7, nod: -2, lean: 0 },
      { at: 1.1, free: null, tilt: 3 },
    ],
  },
  capture: {
    length: 2,
    keys: [
      { at: 0, haste: 1.3, look: 'table', free: HANDS.twirl, lean: 3 },
      { at: 0.35, haste: 1.2, look: 'player', nod: -8, rise: 0.12, tilt: 8, turn: -6, prop2: 0.8, lidLow: 0.35, wave: { degrees: 16, hz: 1.6 } },
      { at: 1.15, haste: 1, free: null, ...CALM, nod: 5 },
    ],
  },
  bigCapture: {
    length: 2.7,
    keys: [
      { at: 0, haste: 1.4, look: 'table', free: HANDS.crossed, lean: 7, nod: 8, rise: -0.05 },
      { at: 0.3, haste: 1.35, look: 'player', free: HANDS.wide, ...PROUD, twist: -12, tilt: 7, fan: [0.1, 0.3, 0], lidLow: 0.35 },
      { at: 1.25, haste: 1.15, free: HANDS.heart, twist: 0, lean: 8, nod: 12, rise: 0, fan: [0, 0, 0] },
      { at: 2.05, haste: 1, free: null, ...CALM, prop2: 0.6 },
    ],
  },
  /** The cape closes, and then it flies open. */
  scopa: {
    length: 3.8,
    keys: [
      { at: 0, haste: 1.6, look: 'player', both: HANDS.crossed, lean: 9, nod: 14, rise: -0.14, lidL: 0.3, lidR: 0.3 },
      { at: 0.3, haste: 1.5, both: HANDS.wide, ...PROUD, lean: -9, nod: -8, rise: 0.22, fan: [0.45, 1.35, -0.2], fanTurn: [0, 0, -18], lidLow: 0.3, swing: { sway: [5, 0.9] } },
      { at: 1.6, haste: 1.15, swing: null, both: HANDS.heart, ...BOW, fan: [0, 0, 0], fanTurn: [0, 0, 0] },
      { at: 2.7, haste: 1, both: null, ...CALM, nod: -5, tilt: 7, lidL: 0.68, lidR: 0.68, prop2: 0.8 },
    ],
  },
  /** A kiss from the fingertips, for the beautiful seven. */
  setteBello: {
    length: 2.9,
    keys: [
      { at: 0, haste: 1.5, look: 'table', free: HANDS.kiss, nod: 6, lean: 4, lidL: 0.95, lidR: 0.95 },
      { at: 0.4, haste: 1.3, look: 'player', lidL: 0.05, lidR: 0.05, nod: 6, tilt: 9, shrugR: 0.12 },
      { at: 0.95, haste: 1.5, look: 'player', free: HANDS.blown, ...PROUD, lean: -5, tilt: -9, shrugR: 0, lidLow: 0.4 },
      { at: 2.0, haste: 1, free: null, ...CALM, prop2: 0.7, lidLow: 0 },
    ],
  },
  noCapture: {
    length: 1.9,
    keys: [
      { at: 0, haste: 1.1, look: 'table', free: { ...HANDS.scaleDown, at: [1.5, 1.05, 2.1] }, shrugL: 0.2, shrugR: 0.24, tilt: -12, lidL: 0.55, lidR: 0.55 },
      { at: 0.55, look: 'player' },
      { at: 1.15, haste: 0.9, free: null, ...CALM },
    ],
  },
  oppCapture: {
    length: 1.9,
    keys: [
      { at: 0, haste: 1, look: 'table', lean: 5, tilt: -8, headOut: 0.08, lidL: 0.55, lidR: 0.55 },
      { at: 0.7, look: 'player', nod: 11, tilt: -3, lidL: 0.4, lidR: 0.4 },
      { at: 1.25, ...CALM, headOut: 0, nod: -2, lidL: 0.68, lidR: 0.68 },
    ],
  },
  /** Struck to the heart. */
  oppBigCapture: {
    length: 2.6,
    keys: [
      { at: 0, haste: 1.7, look: 'table', free: HANDS.heart, lean: -11, nod: -9, rise: 0.14, shrugL: 0.18, shrugR: 0.18, lidL: 1.05, lidR: 1.05, prop2: 1, fan: [0.1, 0.15, -0.2] },
      { at: 0.75, haste: 0.9, lean: 5, nod: 10, tilt: -12, rise: -0.1, shrugL: -0.04, shrugR: -0.04, lidL: 0.3, lidR: 0.3, prop2: -0.7, fan: [0, 0, 0] },
      { at: 1.9, look: 'player', free: null, ...CALM, nod: 5, lidL: 0.6, lidR: 0.6, prop2: 0 },
    ],
  },
  /** Startled; and then, one has to admit it: hats off. */
  oppScopa: {
    length: 3.7,
    keys: [
      { at: 0, haste: 1.8, look: 'table', both: HANDS.halt, lean: -14, nod: -8, rise: 0.16, shrugL: 0.2, shrugR: 0.2, lidL: 1.1, lidR: 1.1, pupil: 0.7, prop2: 1, fan: [0.25, 0.4, -0.2] },
      { at: 0.8, haste: 1.35, look: 'player', free: TAKE_HAT, hold: HANDS.heart, ...CALM, lean: -2, nod: -2, lidL: 0.7, lidR: 0.7, pupil: 1, prop2: 0.3, fan: [0, 0, 0] },
      { at: 1.25, haste: 1.2, prop: 1, free: withHat([1.35, 4.3, 1.8], [14, 0, -12], 0.6), nod: 13, lean: 7, tilt: 9, lidL: 0.35, lidR: 0.35 },
      { at: 2.05, haste: 1.3, free: TAKE_HAT, nod: -2, lean: 0, lidL: 0.7, lidR: 0.7 },
      { at: 2.45, prop: 0 },
      { at: 2.75, haste: 1, both: null, ...CALM },
    ],
  },
  /** Cannot bear to look. */
  oppSetteBello: {
    length: 3,
    keys: [
      { at: 0, haste: 1.6, look: 'table', lean: -5, rise: 0.12, lidL: 1.05, lidR: 1.05, prop2: 0.8 },
      { at: 0.3, haste: 1.4, look: 'player', free: HANDS.halt, turn: 44, twist: 14, nod: -8, tilt: 11, lean: -9, lidL: 0.05, lidR: 0.05, fan: [0.1, 0.1, -0.1] },
      { at: 1.6, haste: 1, turn: 26, nod: 3, lidL: 0.75, lidR: 0.75 },
      { at: 2.15, free: null, fan: [0, 0, 0], ...CALM, prop2: 0 },
    ],
  },
  impatient: {
    length: 3.8,
    keys: [
      { at: 0, haste: 1, look: 'up', free: HANDS.table, drum: 0.9, tilt: -9, nod: -4 },
      { at: 1.5, look: 'player', tilt: 8, nod: 4, headOut: 0.1 },
      { at: 2.3, haste: 1.1, drum: 0, free: HANDS.offer, nod: 9, tilt: 4 },
      { at: 3.2, free: null, ...CALM, headOut: 0 },
    ],
  },
  /** Hush! Nobody asks who is behind a mask. */
  poked: {
    length: 3,
    keys: [
      { at: 0, haste: 1.9, look: 'player', lean: -11, rise: 0.14, headOut: -0.12, shrugL: 0.2, shrugR: 0.2, lidL: 1.1, lidR: 1.1, prop2: 1, fan: [0.2, 0.15, -0.25] },
      { at: 0.4, haste: 1.3, free: HANDS.hush, lean: 5, rise: 0, headOut: 0.08, shrugL: 0.08, shrugR: 0.08, tilt: 11, nod: 5, lidL: 0.6, lidR: 0.6, lidLow: 0.3, fan: [0, 0, 0] },
      { at: 1.35, haste: 1.5, free: { ...HANDS.hush, at: [0.5, -0.05, 2.0], fingers: [0.05, 1, 0.1], palm: [-0.2, 0, 1] }, wave: { degrees: 13, hz: 2.4 }, swing: { turn: [6, 1.2] }, tilt: 3 },
      { at: 2.25, haste: 1, free: null, ...CALM, headOut: 0, lidLow: 0, prop2: 0 },
    ],
  },
  winRound: {
    length: 3.8,
    keys: [
      { at: 0, haste: 1.4, look: 'player', both: HANDS.crossed, lean: 6, nod: 10, rise: -0.08 },
      { at: 0.32, haste: 1.35, both: HANDS.wide, ...PROUD, tilt: 7, lidLow: 0.35, fan: [0.3, 0.8, 0], swing: { sway: [4, 0.8] } },
      { at: 1.5, haste: 1.1, swing: null, both: HANDS.heart, ...BOW, fan: [0, 0, 0] },
      { at: 2.7, haste: 1, both: null, ...CALM, nod: -5, tilt: 7, lidL: 0.68, lidR: 0.68, prop2: 0.8 },
    ],
  },
  /** Ahime! The back of the hand to the brow, and a glance to see whether it was noticed. */
  loseRound: {
    length: 4,
    keys: [
      { at: 0, haste: 1.4, look: 'table', lean: -7, nod: -6, lidL: 1, lidR: 1 },
      { at: 0.3, haste: 1.15, hold: HANDS.heart, free: HANDS.brow, turn: 20, tilt: 15, nod: -7, lean: -8, sway: 5, lidL: 0, lidR: 0, prop2: -0.9 },
      { at: 1.7, look: 'player', turn: 12, lidR: 0.7, lidL: 0.15 },
      { at: 2.35, haste: 1, both: null, free: HANDS.offer, ...CALM, nod: 13, lean: 8, lidL: 0.35, lidR: 0.35, prop2: -0.3 },
      { at: 3.4, free: null, ...CALM, lidL: 0.65, lidR: 0.65 },
    ],
  },
  tieRound: {
    length: 3.2,
    keys: [
      { at: 0, haste: 1.1, look: 'table', free: HANDS.scaleUp, hold: HANDS.scaleDown, sway: -5, tilt: 9, fan: [0, -0.1, 0] },
      { at: 0.75, free: HANDS.scaleDown, hold: HANDS.scaleUp, sway: 5, tilt: -9, fan: [0, 0.5, 0] },
      { at: 1.5, look: 'player', both: { ...HANDS.scaleUp, at: [1.55, 1.7, 1.85] }, sway: 0, tilt: 0, shrugL: 0.2, shrugR: 0.2, fan: [0, 0.2, 0] },
      { at: 2.3, both: null, fan: [0, 0, 0], ...CALM, nod: 8 },
    ],
  },
  winMatch: {
    length: 6,
    keys: [
      { at: 0, haste: 1.6, look: 'player', both: HANDS.crossed, lean: 10, nod: 15, rise: -0.16, lidL: 0.3, lidR: 0.3 },
      { at: 0.32, haste: 1.45, both: HANDS.wide, ...PROUD, lean: -9, nod: -8, rise: 0.26, fan: [0.45, 1.35, -0.2], fanTurn: [0, 0, -18], lidLow: 0.35, swing: { sway: [6, 0.9] } },
      { at: 2.1, swing: null, both: null, fan: [0, 0, 0], fanTurn: [0, 0, 0] },
      ...reverence(2.15),
      { at: 5.0, haste: 1, free: null, hold: null, ...CALM, tilt: 7, nod: -5, prop2: 0.8 },
    ],
  },
  /** Sinks, plume and all; then a slow, honest round of applause for the winner. */
  loseMatch: {
    length: 7.2,
    keys: [
      { at: 0, haste: 1.5, look: 'table', both: HANDS.halt, lean: -12, nod: -8, rise: 0.14, lidL: 1.1, lidR: 1.1, prop2: 0.9 },
      { at: 0.6, haste: 0.85, hold: HANDS.folded, free: HANDS.hidden, lean: 13, nod: 18, tilt: 9, rise: -0.3, shrugL: -0.1, shrugR: -0.1, lidL: 0.05, lidR: 0.05, prop2: -1.25 },
      { at: 2.4, haste: 1.1, look: 'player', hold: HANDS.salver, free: HANDS.clapUp, ...CALM, nod: 3, tilt: 8, rise: 0.05, lidL: 0.62, lidR: 0.62, prop2: -0.2 },
      ...[0, 1, 2, 3].flatMap((i) => [
        { at: 2.85 + i * 0.58, haste: 1.7, free: HANDS.clapDown, nod: 6 }, { at: 3.12 + i * 0.58, free: HANDS.clapUp, nod: 2 },
      ]),
      { at: 5.2, haste: 1, free: HANDS.heart, hold: HANDS.folded, ...BOW },
      { at: 6.4, haste: 1, ...CALM, both: null, lidL: 0.62, lidR: 0.62, prop2: 0.2 },
    ],
  },
};
