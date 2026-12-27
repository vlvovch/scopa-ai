// How Scimmietta behaves. She is delighted first and thinks later, so most
// performances begin at full height and end with a doubt. Everything runs
// faster and larger than written here (temper in scimmietta.ts); the
// channels prop..prop4 are explained in loose.ts. The Feelings, and more
// performances for what happens all the time, are in feelings.ts.

import type { Mood, Reaction } from '../../contract';
import { MOODS as USUAL } from '../rig/moods';
import type { ChannelValues, Clip, HandPose } from '../rig/pose';

export const HANDS = {
  /** Resting on the edge of the table, on either side of her toes. */
  table: { at: [1.24, 0.16, 1.8], fingers: [-0.2, -0.05, 1], palm: [0, -1, 0], shape: 'relaxed' },
  up: { at: [1.6, 4.75, 0.7], fingers: [0.25, 1, 0.1], palm: [-0.2, 0, 1], shape: 'open', elbow: 0.7 },
  wave: { at: [2.05, 3.25, 1.35], fingers: [0.3, 1, 0], palm: [0, 0, 1], shape: 'open', elbow: 0.4 },
  clap: { at: [0.12, 2.1, 1.95], fingers: [0, 0.88, 0.45], palm: [-1, 0, 0], shape: 'flat', elbow: 0.75 },
  apart: { at: [0.66, 2.1, 1.9], fingers: [0.1, 0.85, 0.5], palm: [-1, 0, 0.15], shape: 'open', elbow: 0.7 },
  /** Over the eyes; then one slides down for a peep. */
  eyes: { at: [0.47, 0.06, 1.3], frame: 'head', fingers: [-0.4, 0.92, 0.02], palm: [0, 0, -1], shape: 'flat', elbow: 0.5 },
  peep: { at: [0.66, -0.62, 1.22], frame: 'head', fingers: [-0.1, 0.98, 0.02], palm: [-0.15, 0, -1], shape: 'open', elbow: 0.45 },
  /** Holding both cheeks in delight, or in despair. */
  cheeks: { at: [0.94, -0.72, 0.92], frame: 'head', fingers: [0.42, 0.88, -0.25], palm: [-0.7, 0.2, -0.7], shape: 'flat', elbow: 0.45 },
  mouth: { at: [0.12, -0.6, 1.42], frame: 'head', fingers: [-0.85, 0.5, 0], palm: [0, 0.1, -1], shape: 'flat', elbow: 0.45 },
  scalp: { at: [1.06, 1.0, 0.12], frame: 'head', touch: 'tip', fingers: [-0.6, 0.35, -0.55], palm: [-0.35, -0.9, -0.1], shape: 'claw', elbow: 0.95 },
  armpit: { at: [0.98, 1.12, 0.12], touch: 'tip', fingers: [-0.5, 0.78, -0.2], palm: [-0.85, -0.45, 0], shape: 'claw', elbow: 1 },
  /** Thumb at the ear, fingers flapping. */
  nyah: { at: [2.05, 0.35, 0.35], frame: 'head', fingers: [0.35, 0.95, 0.05], palm: [-0.15, 0, 1], shape: 'open', elbow: 0.45 },
  /** One finger under the brim of the fez. */
  brim: { at: [0.32, 1.02, 1.2], frame: 'head', touch: 'tip', fingers: [-0.35, 0.85, -0.45], palm: [0, -0.4, -1], shape: 'point', elbow: 0.5 },
  flick: { at: [0.62, 1.5, 0.85], frame: 'head', touch: 'tip', fingers: [-0.7, 0.55, -0.3], palm: [-0.4, -0.2, -0.9], shape: 'point', elbow: 0.9 },
  chest: { at: [0.1, 1.42, 0.78], fingers: [-0.85, 0.35, 0.1], palm: [0, 0, -1], shape: 'flat', elbow: 0.35 },
  grab: { at: [0.75, 0.75, 2.9], fingers: [-0.15, 0.25, 1], palm: [0, -1, 0.2], shape: 'open', elbow: 0.3 },
  beg: { at: [0.95, 1.75, 2.25], fingers: [-0.1, 0.3, 1], palm: [-0.35, 1, 0], shape: 'flat' },
  oops: { at: [1.55, 1.75, 1.55], fingers: [0.75, 0.45, 0.5], palm: [-0.1, 0.9, 0.45], shape: 'open', elbow: 0.2 },
  pat: { at: [0.85, 0.3, 2.05], fingers: [-0.2, 0.05, 1], palm: [0, -1, 0], shape: 'flat', elbow: 0.35 },
} as const satisfies Record<string, HandPose>;

export const HANDS_AT_REST = { empty: HANDS.table, free: HANDS.table } as const;

/** Her troubles are a child's: a pout, puffed cheeks. They also take back her resting smile. */
const GRIEVED = { smileL: -0.42, smileR: -0.42, pucker: 0.35 } as const;
export const MOODS: Partial<Record<Mood, ChannelValues>> = {
  happy: { ...USUAL.happy, lidL: 0.7, lidR: 0.7, lidLow: 0.15, jaw: 0.1, prop4: 0.25 },
  // All eyes: what is not understood can still be admired
  focused: { lidL: 0.73, lidR: 0.73, lidLow: -0.08, browL: 0.15, browR: 0.5, browTilt: -0.15, pucker: 0.25, smileL: -0.2, smileR: -0.2, lean: 5, headOut: 0.08, nod: -5, wag: 0.4 },
  worried: { ...USUAL.worried, ...GRIEVED, lidL: 0.76, lidR: 0.76, pupil: 0.85, frown: 0.6 },
  sad: { ...USUAL.sad, ...GRIEVED, lidL: 0.62, lidR: 0.62, frown: 1, pupil: 1.2, prop: 0.25, prop4: -0.25 },
  angry: { ...USUAL.angry, ...GRIEVED, frown: 0.8, sneer: 0, puff: 0.75, prop4: 0.7 },
};

/** Bouncing on the cushion, rocking from foot to foot. */
export const HOP = { rise: [0.1, 2.7], sway: [6, 1.35], jaw: [0.15, 2.7] } as const;
export const GIGGLE = { rise: [0.045, 5.2], shrugL: [0.06, 5.2], shrugR: [0.06, 5.2], jaw: [0.16, 5.2] } as const;

// The iris is free of the upper lid from 0.82 on. Wider than that is for surprises: held for long, it is a stare
export const DELIGHT = { smileL: 1.1, smileR: 1.1, browL: 0.95, browR: 0.95, lidL: 0.82, lidR: 0.82, lidLow: 0.25, squint: 0.35, pupil: 1.15 } as const;
export const STARTLED = { lidL: 1.15, lidR: 1.15, browL: 1.1, browR: 1.1, lidLow: 0, squint: 0, pupil: 0.62, prop4: 1 } as const;
export const CALM = { rise: 0, lean: 0, sway: 0, nod: 0, tilt: 0, jaw: 0, swing: null, shake: null, wave: null, prop4: 0 } as const;

export const PONDER: readonly Clip[] = [
  // Scratches her head, and then, since it is so nice, her armpit
  {
    length: 5.6,
    keys: [
      { at: 0, haste: 1.5, look: 'cards', free: HANDS.scalp, shake: { by: [0.07, 0.1, 0.06], hz: 4.6 }, tilt: -12, nod: -11, browL: 0.9, browR: 0.1, browTilt: -0.4, lidL: 0.88, lidR: 0.82, lidLow: 0, pucker: 0.75, smileL: 0, smileR: 0, prop: -0.25 },
      { at: 1.5, look: 'table', tilt: 9, headOut: 0.12, browL: 0.2, browR: 0.9 },
      { at: 2.6, look: 'up', free: HANDS.armpit, shake: { by: [0.02, 0.1, 0.06], hz: 5.2 }, tilt: -14, sway: 7, nod: 0, pucker: 0, jaw: 0.35, smileL: 0.9, smileR: 0.9, lidL: 0.7, lidR: 0.7, prop: 0 },
      { at: 4.3, look: 'cards', free: null, shake: null, sway: 0, jaw: 0, tilt: 6, nod: -11, pucker: 0.5, lidL: 0.84, lidR: 0.84 },
    ],
  },
  // Turns the cards upside down, and herself after them
  {
    length: 5.4,
    keys: [
      { at: 0, haste: 1.4, look: 'cards', fan: [0.05, 1.45, -0.05], fanTurn: [0, 0, 118], tilt: -24, nod: -12, headOut: 0.1, lidL: 0.6, lidR: 0.92, lidLow: 0, browL: -0.2, browR: 1, pucker: 0.7, smileL: 0, smileR: 0 },
      { at: 1.8, fan: [0.3, 0.7, 0], fanTurn: [0, 0, -28], tilt: 22, lidL: 0.92, lidR: 0.6, browL: 1, browR: -0.2 },
      { at: 3.2, haste: 1.8, look: 'player', fan: [0, 0.1, 0], fanTurn: [0, 0, 0], tilt: 0, nod: -4, headOut: 0, ...DELIGHT, pucker: 0, rise: 0.12, prop4: 1 },
      { at: 4.2, haste: 1.2, look: 'cards', prop4: 0, rise: 0, nod: -11, tilt: -8, lidLow: 0 },
    ],
  },
  // Do they taste of anything? Nibbles a corner, and is somewhere else entirely
  {
    length: 5.8,
    keys: [
      { at: 0, haste: 1.5, look: 'cards', fan: [-0.3, 0.32, -0.36], turn: -14, nod: -8, tilt: 6, pucker: 0.55, lidL: 0.84, lidR: 0.84, lidLow: 0, browL: 0.5, browR: 0.8, smileL: 0, smileR: 0, swing: { nod: [3, 4.2], sneer: [0.35, 4.2] } },
      { at: 0.85, haste: 1.8, look: 'player', turn: 7, nod: 5, pucker: 0, jaw: 0.42, swing: { jaw: [0.3, 3.1], squint: [0.3, 3.1] } },
      { at: 2.2, look: 'up', tilt: 12, nod: 2 },
      { at: 3.5, haste: 1.8, fan: [0, 0, 0], look: 'player', swing: null, turn: 0, nod: 0, sneer: 0.9, frown: 0.6, prop3: 0.9, jaw: 0.42, tilt: -10, lidL: 0.35, lidR: 0.35, squint: 0.5, browL: -0.3, browR: -0.3 },
      { at: 4.6, haste: 1.2, look: 'cards', prop3: 0, jaw: 0, sneer: 0, frown: 0, squint: 0, lidL: 0.84, lidR: 0.84, nod: -11, tilt: 4 },
    ],
  },
];

/** What she gets up to when nobody asks anything of her. */
export const IDLES: readonly Clip[] = [
  // Something flies past
  {
    length: 2.6,
    keys: [
      { at: 0, haste: 1.6, look: 'up', turn: 26, tilt: -6, browL: 0.8, browR: 0.8, lidL: 0.84, lidR: 0.84, jaw: 0.2, prop4: 1 },
      { at: 0.7, haste: 1, turn: -28, tilt: 8 },
      { at: 1.5, haste: 1.8, look: 'player', turn: 0, tilt: 0, jaw: 0, ...DELIGHT, prop4: 0 },
    ],
  },
  {
    length: 2.3,
    keys: [
      { at: 0, haste: 1.5, free: HANDS.armpit, shake: { by: [0.02, 0.1, 0.06], hz: 5.2 }, sway: 7, tilt: -11, look: 'away', lidL: 0.7, lidR: 0.7, jaw: 0.25, smileL: 0.8, smileR: 0.8 },
      { at: 1.6, free: null, ...CALM },
    ],
  },
  // The fez slips; one finger puts it back
  {
    length: 2.7,
    keys: [
      { at: 0, haste: 1.1, prop: 0.95, nod: 5, look: 'up' },
      { at: 0.65, haste: 1.5, free: HANDS.brim, pucker: 0.4, browL: 0.6, browR: 0.6 },
      { at: 1.25, haste: 1.9, free: { ...HANDS.brim, at: [0.42, 1.5, 0.75] }, prop: -0.3, nod: -6, look: 'player', ...DELIGHT, pucker: 0 },
      { at: 1.8, haste: 1.2, free: null, prop: 0, nod: 0 },
    ],
  },
];

export const CLIPS: Record<Reaction, Clip> = {
  /** Waves with everything she has, until the fez falls over her eyes. */
  greet: {
    length: 3.3,
    keys: [
      { at: 0, haste: 1.6, look: 'player', rise: -0.14, ...DELIGHT },
      { at: 0.12, both: HANDS.wave, wave: { degrees: 26, hz: 2.9 }, rise: 0.22, jaw: 0.65, wag: 1, prop4: 1, swing: HOP },
      { at: 1.45, haste: 1.5, wave: null, swing: null, both: HANDS.apart, rise: 0, nod: 8, prop: 1.1, jaw: 0.15, prop4: 0, smileL: 0.2, smileR: 0.2 },
      { at: 2.0, haste: 1.6, hold: null, free: HANDS.brim },
      { at: 2.35, haste: 1.9, free: { ...HANDS.brim, at: [0.42, 1.5, 0.75] }, prop: -0.3, nod: -5, tilt: 9, ...DELIGHT },
      { at: 2.85, haste: 1.2, free: null, prop: 0, nod: 0 },
    ],
  },
  /** Holds them the wrong way round, then beams as if she had won already. */
  pickUpCards: {
    length: 2.7,
    keys: [
      { at: 0, haste: 1.6, look: 'cards', fan: [0.05, 1.4, 0], fanTurn: [0, 0, 118], tilt: -24, nod: -11, lidL: 0.92, lidR: 0.7, browL: 1, browR: 0, pucker: 0.6, smileL: 0, smileR: 0 },
      { at: 0.95, haste: 1.8, fan: [0, 0.2, 0], fanTurn: [0, 0, 0], tilt: 5, pucker: 0, ...DELIGHT, jaw: 0.5, rise: 0.16, wag: 1 },
      { at: 1.35, look: 'player', swing: GIGGLE, jaw: 0.2 },
      { at: 2.2, ...CALM, fan: [0, 0, 0] },
    ],
  },
  /** Pats the table: go on, go on! */
  yourTurn: {
    length: 1.5,
    keys: [
      { at: 0, haste: 1.5, look: 'player', free: HANDS.pat, shake: { by: [0, 0.16, 0], hz: 3.6 }, browL: 0.9, browR: 0.9, rise: 0.08, lean: 5, swing: { nod: [5, 3.6] } },
      { at: 0.95, free: null, ...CALM, tilt: 7 },
    ],
  },
  /** Mine! Hugged to the chest. */
  capture: {
    length: 1.9,
    keys: [
      { at: 0, haste: 1.7, look: 'table', free: HANDS.grab, lean: 7, ...DELIGHT, jaw: 0.4 },
      { at: 0.28, haste: 1.8, free: HANDS.chest, lean: -4, rise: 0.12, shrugL: 0.2, shrugR: 0.2, look: 'player', wag: 1, swing: GIGGLE, tilt: 11, jaw: 0.2, squint: 0.8, lidL: 0.55, lidR: 0.55 },
      { at: 1.35, haste: 1.2, free: null, ...CALM, shrugL: 0, shrugR: 0 },
    ],
  },
  bigCapture: {
    length: 2.5,
    keys: [
      { at: 0, haste: 1.8, look: 'table', free: HANDS.grab, lean: 9, rise: -0.1, ...STARTLED, jaw: 0.5 },
      { at: 0.3, haste: 1.7, look: 'player', ...DELIGHT, free: HANDS.up, wave: { degrees: 18, hz: 3.4 }, fan: [0.1, 0.55, 0], rise: 0.26, lean: -6, jaw: 0.85, wag: 1, swing: HOP },
      { at: 1.3, haste: 1.6, wave: null, free: HANDS.mouth, fan: [0, 0, 0], prop4: 0, rise: 0.05, lean: 3, jaw: 0.15, squint: 0.9, lidL: 0.4, lidR: 0.4, shrugL: 0.18, shrugR: 0.18, swing: GIGGLE, tilt: 9 },
      { at: 2.0, haste: 1.2, free: null, ...CALM, shrugL: 0, shrugR: 0 },
    ],
  },
  scopa: {
    length: 3.5,
    keys: [
      { at: 0, haste: 1.9, look: 'player', rise: -0.2, lean: 8, nod: 6, ...STARTLED, jaw: 0.3 },
      { at: 0.13, haste: 1.7, ...DELIGHT, both: HANDS.up, wave: { degrees: 18, hz: 3.2 }, rise: 0.24, lean: -5, nod: -7, jaw: 1, prop4: 1, wag: 1, fan: [0.15, 1.05, -0.1], swing: HOP },
      { at: 1.15, haste: 1.8, wave: null, both: HANDS.clap, shake: { by: [0.4, 0, 0], hz: 3.6 }, fan: [-0.45, 0.45, 0.05], rise: 0.16, lean: 0, nod: -3, jaw: 0.75, prop4: 0 },
      { at: 2.15, haste: 1.7, swing: null, shake: null, hold: null, free: HANDS.flick, fan: [0, 0, 0], rise: 0.1, jaw: 0.3, prop2: 1.7, tilt: 6 },
      { at: 2.4, free: { ...HANDS.flick, at: [1.35, 1.35, 1.05] }, swing: { tilt: [5, 1.4] } },
      { at: 2.85, haste: 1.2, free: null, prop2: 0, ...CALM },
    ],
  },
  /** So shiny. */
  setteBello: {
    length: 2.8,
    keys: [
      { at: 0, haste: 1.8, look: 'table', ...STARTLED, pupil: 1.35, jaw: 0.55, pucker: 0.6, lean: 9, headOut: 0.14, smileL: 0.2, smileR: 0.2 },
      { at: 0.4, haste: 1.5, both: HANDS.cheeks, ...DELIGHT, pupil: 1.4, prop4: 0, pucker: 0, jaw: 0.4, lean: 2, headOut: 0, rise: 0.14, wag: 1, look: 'player', swing: { sway: [8, 1.2], tilt: [8, 1.2] } },
      { at: 1.9, haste: 1.7, hold: null, swing: null, rise: 0.05, free: HANDS.chest, jaw: 0.1, tilt: 12, lidL: 0.05, lidR: 0.05 },
      { at: 2.35, haste: 1.2, free: null, ...CALM, lidL: 0.8, lidR: 0.8 },
    ],
  },
  /** Oops. */
  noCapture: {
    length: 1.7,
    keys: [
      { at: 0, haste: 1.7, look: 'table', browL: 0.9, browR: 0.9, jaw: 0.35, lidL: 0.88, lidR: 0.88, smileL: 0, smileR: 0, pucker: 0.5 },
      { at: 0.35, haste: 1.6, look: 'player', free: HANDS.oops, shrugL: 0.24, shrugR: 0.24, tilt: -14, jaw: 0, pucker: 0, smileL: 0.9, smileR: 0.9, browTilt: -0.5 },
      { at: 1.15, haste: 1.2, free: null, shrugL: 0, shrugR: 0, tilt: 0 },
    ],
  },
  /** Follows the cards as they leave, and does not see why. */
  oppCapture: {
    length: 1.9,
    keys: [
      { at: 0, haste: 1.4, look: 'table', lean: 9, headOut: 0.16, browL: 0.9, browR: 0.2, lidL: 0.84, lidR: 0.8, pucker: 0.45, smileL: 0, smileR: 0, tilt: 13 },
      { at: 0.7, tilt: -13, browL: 0.2, browR: 0.9 },
      { at: 1.25, look: 'player', lean: 0, headOut: 0, tilt: 5, pucker: 0, smileL: 0.5, smileR: 0.5 },
    ],
  },
  /** Hey! Come back! */
  oppBigCapture: {
    length: 2.6,
    keys: [
      { at: 0, haste: 1.9, look: 'table', ...STARTLED, rise: 0.16, jaw: 0.6, smileL: 0, smileR: 0, earBackL: 14, earBackR: 14 },
      { at: 0.28, haste: 1.7, free: HANDS.grab, lean: 17, rise: 0.08, headOut: 0.18, shake: { by: [0.18, 0.1, 0.1], hz: 3 }, browTilt: -0.8, frown: 0.4 },
      { at: 1.25, haste: 1.2, look: 'player', shake: null, free: HANDS.mouth, lean: 2, rise: -0.12, headOut: 0, nod: 10, jaw: 0, frown: 0.8, earDrop: 24, prop4: -0.2, pupil: 1.3, lidL: 0.85, lidR: 0.85 },
      { at: 2.15, free: null, frown: 0.3, nod: 0 },
    ],
  },
  /** A scopa! Hooray! ... whose? Oh no. */
  oppScopa: {
    length: 4.4,
    keys: [
      { at: 0, haste: 1.9, look: 'player', ...DELIGHT, both: HANDS.clap, shake: { by: [0.4, 0, 0], hz: 3.6 }, rise: 0.24, jaw: 0.85, wag: 1, fan: [-0.45, 0.45, 0.05], swing: HOP },
      { at: 0.95, haste: 2.3, ...STARTLED, prop4: 0, look: 'table', both: HANDS.apart, shake: null, swing: null, rise: 0.12, lean: 6, jaw: 0.2, wag: 0, fan: [0, 0.15, 0] },
      { at: 1.4, look: 'player', smileL: 0, smileR: 0, jaw: 0.6, prop4: 1, prop: 0.35, lean: -6, browTilt: -0.9, earBackL: 20, earBackR: 20 },
      { at: 1.85, haste: 1.7, both: HANDS.eyes, fan: [-0.55, 0.95, -0.25], lean: 9, rise: -0.16, nod: 9, jaw: 0.1, frown: 0.9, lidL: 0, lidR: 0, prop4: -0.25, earDrop: 26, earBackL: 0, earBackR: 0 },
      { at: 2.75, haste: 1.3, free: HANDS.peep, fan: [-0.5, 0.45, -0.25], nod: 2, lidL: 0.88, lidR: 0.88, browL: 0.9, browR: 0.9, pupil: 1.2 },
      { at: 3.6, haste: 1.1, both: null, fan: [0, 0, 0], prop: 0, frown: 0.25, lean: 0, rise: 0, smileL: 0.45, smileR: 0.45, tilt: -10, shrugL: 0.12, shrugR: 0.12 },
    ],
  },
  oppSetteBello: {
    length: 2.8,
    keys: [
      { at: 0, haste: 1.9, look: 'table', ...STARTLED, free: HANDS.grab, shake: { by: [0.12, 0.12, 0.12], hz: 3.4 }, lean: 16, headOut: 0.15, jaw: 0.9, smileL: 0, smileR: 0, browTilt: -0.8 },
      { at: 0.95, haste: 1.6, shake: null, look: 'player', both: HANDS.cheeks, lidL: 0.88, lidR: 0.88, lean: -4, headOut: 0, frown: 1, jaw: 0.7, prop4: 0, pupil: 1.25, earDrop: 22, swing: { turn: [10, 2.2] } },
      { at: 2.0, haste: 1.1, both: null, swing: null, turn: 0, jaw: 0, puff: 0.7, frown: 0.6, nod: 8, lidL: 0.6, lidR: 0.6 },
      { at: 2.5, puff: 0, nod: 0 },
    ],
  },
  /** Bored within seconds: armpit, fez, table. */
  impatient: {
    length: 4.2,
    keys: [
      { at: 0, haste: 1.4, free: HANDS.armpit, shake: { by: [0.02, 0.1, 0.06], hz: 5.2 }, sway: 7, tilt: -12, look: 'up', jaw: 0.25, lidL: 0.7, lidR: 0.7 },
      { at: 1.4, haste: 1.7, shake: null, free: HANDS.flick, sway: 0, tilt: 0, jaw: 0, prop2: 1.5, look: 'up', lidL: 0.82, lidR: 0.82, smileL: 0.8, smileR: 0.8 },
      { at: 1.65, free: { ...HANDS.flick, at: [1.35, 1.35, 1.05] } },
      { at: 2.3, haste: 1.6, prop2: 0, look: 'player', free: HANDS.pat, shake: { by: [0, 0.18, 0], hz: 3.6 }, lean: 7, rise: 0.08, browL: 0.9, browR: 0.9, swing: { rise: [0.07, 3.6] } },
      { at: 3.5, haste: 1.2, free: null, ...CALM },
    ],
  },
  /** Jumps, then blows a raspberry with her thumb at her ear. */
  poked: {
    length: 2.6,
    keys: [
      { at: 0, haste: 2.3, look: 'player', ...STARTLED, lean: -12, rise: 0.26, jaw: 0.4, shrugL: 0.24, shrugR: 0.24, smileL: 0, smileR: 0, earBackL: 26, earBackR: 26, fan: [0.2, 0.2, -0.3] },
      { at: 0.38, haste: 1.9, both: HANDS.nyah, wave: { degrees: 20, hz: 4.2 }, lean: 7, rise: 0.06, headOut: 0.16, shrugL: 0, shrugR: 0, earBackL: 0, earBackR: 0, tilt: 9, fan: [0, 0, 0],
        prop3: 1.05, jaw: 0.42, puff: 0.5, sneer: 0.4, lidL: 0.12, lidR: 0.82, squint: 0.6, browL: -0.2, browR: 0.9, pupil: 1.1, prop4: 0, wag: 1, swing: { prop3: [0.1, 11], puff: [0.4, 11], tilt: [6, 1.9] } },
      { at: 1.6, haste: 1.6, wave: null, both: null, prop3: 0, puff: 0, sneer: 0, ...DELIGHT, jaw: 0.25, headOut: 0, lean: 0, swing: GIGGLE },
      { at: 2.2, ...CALM },
    ],
  },
  /** Who, me? ME! */
  winRound: {
    length: 4,
    keys: [
      { at: 0, haste: 1.5, look: 'away', tilt: 12, browL: 1, browR: 0.4, lidL: 0.88, lidR: 0.88, pucker: 0.4, smileL: 0, smileR: 0 },
      { at: 0.45, look: 'player', free: HANDS.chest, tilt: -10, jaw: 0.35, pucker: 0, browL: 0.8, browR: 1 },
      { at: 0.95, haste: 1.8, rise: -0.16, lean: 6, ...DELIGHT },
      { at: 1.1, both: HANDS.up, wave: { degrees: 18, hz: 3.2 }, rise: 0.24, lean: -5, tilt: 0, nod: -7, jaw: 1, prop4: 1, wag: 1, fan: [0.15, 0.9, -0.1], swing: HOP },
      { at: 2.2, wave: null, both: HANDS.clap, shake: { by: [0.4, 0, 0], hz: 3.6 }, fan: [-0.45, 0.45, 0.05], rise: 0.22, jaw: 0.7, prop4: 0 },
      { at: 3.4, haste: 1.2, both: null, fan: [0, 0, 0], ...CALM, tilt: 8 },
    ],
  },
  loseRound: {
    length: 3.8,
    keys: [
      { at: 0, haste: 1.5, look: 'table', ...STARTLED, jaw: 0.45, smileL: 0, smileR: 0, browTilt: -0.7 },
      { at: 0.5, haste: 1.4, look: 'player', both: HANDS.cheeks, prop4: -0.25, pupil: 1.25, jaw: 0, frown: 1, lean: 9, rise: -0.16, nod: 6, earDrop: 26, wag: 0, lidL: 0.75, lidR: 0.75, puff: 0.9 },
      // "Uffa": all the air goes out
      { at: 1.5, haste: 1.6, puff: 0, pucker: 0.9, jaw: 0.18, frown: 0.3, nod: 14, rise: -0.24, swing: { pucker: [0.3, 12] }, lidL: 0.3, lidR: 0.3 },
      { at: 2.3, haste: 1.6, swing: null, both: null, pucker: 0, ...DELIGHT, browTilt: 0, frown: 0, earDrop: 0, rise: 0.12, lean: 0, nod: 0, jaw: 0.35, prop4: 1, wag: 0.8, tilt: 8 },
      { at: 3.2, haste: 1.2, ...CALM },
    ],
  },
  tieRound: {
    length: 2.8,
    keys: [
      { at: 0, haste: 1.5, look: 'player', tilt: 16, browL: 1, browR: 0.1, pucker: 0.6, smileL: 0, smileR: 0, lidL: 0.84, lidR: 0.84 },
      { at: 0.75, tilt: -16, browL: 0.1, browR: 1 },
      { at: 1.4, haste: 1.6, both: HANDS.oops, shrugL: 0.26, shrugR: 0.26, tilt: 8, pucker: 0, smileL: 0.9, smileR: 0.9, jaw: 0.25, browL: 0.8, browR: 0.8 },
      { at: 2.2, haste: 1.2, both: null, shrugL: 0, shrugR: 0, ...CALM },
    ],
  },
  /** Dances, spins the fez, and bows until it covers her face. */
  winMatch: {
    length: 6.4,
    keys: [
      { at: 0, haste: 1.9, look: 'player', rise: -0.2, lean: 8, nod: 6, ...STARTLED, jaw: 0.3 },
      { at: 0.13, haste: 1.7, ...DELIGHT, both: HANDS.up, wave: { degrees: 20, hz: 3.2 }, rise: 0.26, lean: -5, nod: -7, jaw: 1, prop4: 1, wag: 1, fan: [0.15, 1.05, -0.1], swing: HOP },
      { at: 1.4, wave: null, both: HANDS.clap, shake: { by: [0.4, 0, 0], hz: 3.6 }, fan: [-0.45, 0.45, 0.05], prop2: 1.4, prop4: 0, jaw: 0.75, rise: 0.22, swing: { rise: [0.1, 2.7], sway: [11, 1.35] } },
      { at: 2.7, shake: null, both: HANDS.up, wave: { degrees: 20, hz: 3.2 }, fan: [0.15, 1.05, -0.1], rise: 0.24, jaw: 1, prop4: 1, prop2: 0 },
      { at: 3.6, haste: 1.4, wave: null, swing: null, both: HANDS.chest, fan: [0, 0, 0], lean: 20, nod: 18, rise: 0, jaw: 0, lidL: 0, lidR: 0, prop: 1.15, prop4: 0 },
      { at: 4.5, haste: 1.5, lean: 0, nod: 2, hold: null, free: HANDS.brim, lidL: 0.82, lidR: 0.82 },
      { at: 4.95, haste: 1.9, free: { ...HANDS.brim, at: [0.42, 1.5, 0.75] }, prop: -0.3, nod: -6, tilt: 8, jaw: 0.4 },
      { at: 5.6, haste: 1.2, free: null, prop: 0, ...CALM },
    ],
  },
  /** Hides, peeps out, and asks for a banana instead. */
  loseMatch: {
    length: 6,
    keys: [
      { at: 0, haste: 1.9, look: 'table', ...STARTLED, rise: 0.16, jaw: 0.8, smileL: 0, smileR: 0, browTilt: -0.9, earBackL: 20, earBackR: 20 },
      { at: 0.5, haste: 1.6, both: HANDS.eyes, fan: [-0.55, 0.95, -0.25], lean: 11, rise: -0.22, nod: 11, jaw: 0, frown: 1, lidL: 0, lidR: 0, prop4: -0.3, prop: 0.35, earBackL: 0, earBackR: 0, earDrop: 28, wag: 0, look: 'player' },
      { at: 1.7, haste: 1.2, free: HANDS.peep, fan: [-0.5, 0.45, -0.25], nod: 3, lidL: 0.88, lidR: 0.88, pupil: 1.3 },
      { at: 2.6, haste: 1.6, both: HANDS.eyes, lidL: 0, lidR: 0, nod: 11, fan: [-0.55, 0.95, -0.25] },
      { at: 3.3, haste: 1.1, hold: null, free: HANDS.beg, fan: [0, 0, 0], prop: 0, lean: 7, rise: -0.05, nod: 2, tilt: -13, frown: 0.45, lidL: 0.82, lidR: 0.82, browL: 0.8, browR: 0.8, pupil: 1.45 },
      { at: 4.7, haste: 1.4, smileL: 0.8, smileR: 0.8, frown: 0, browTilt: -0.3, earDrop: 0, prop4: 0, tilt: 10 },
      { at: 5.4, haste: 1.1, free: null, tilt: 0, lean: 0 },
    ],
  },
};
