// How GPT behaves: composed, polite, exact. A movement begins, arrives and
// stops; hands lie parallel, cards are squared, and most of what he feels is
// said by one eyebrow. Beaten, he halts for a moment, the light in the chest
// goes out, and with a correcting nod it is noted. Now and then plain
// delight gets away from him; then he puts it back in order.
// `wag` is the light in the chest, `prop` lights the keys on his skull. What
// he does not have of his own he does as every android (android/clips.ts).

import type { Act, Mood } from '../../contract';
import { ANDROID_MOODS } from '../android/clips';
import { GESTURES } from '../android/poses';
import type { ChannelValues, Clip, HandPose, Key } from '../rig/pose';
import type { Takes } from '../rig/Repertoire';

const { heart: HEART, offer: OFFER, ring: RING } = GESTURES;

/** Flat on the table, fingers together, square to its edge. */
export const PLACED: HandPose = { at: [1.06, 0.16, 1.84], fingers: [-0.1, -0.03, 1], palm: [0, -1, 0], shape: 'flat' };
export const PLACED_BOTH: HandPose = { at: [0.6, 0.16, 1.8], fingers: [-0.1, -0.03, 1], palm: [0, -1, 0], shape: 'flat' };
/** The edge of the hand beside the fan, and against it. */
const ASIDE: HandPose = { at: [-0.26, 1.45, 1.95], fingers: [-0.08, 0.98, 0.1], palm: [-1, 0.05, 0.05], shape: 'flat', elbow: 0.2 };
const SQUARED: HandPose = { ...ASIDE, at: [-0.46, 1.45, 1.95] };
/** The arm opens to the side: "ecco". */
const VOILA: HandPose = { at: [2.05, 1.85, 1.75], fingers: [0.8, 0.35, 0.45], palm: [-0.15, 0.85, 0.5], shape: 'flat', elbow: 0.2 };
/** One finger down at the first, second, third card. */
const at = (card: number): HandPose =>
  ({ at: [0.95 - card * 0.52, 0.62, 2.6], touch: 'tip', fingers: [-0.08, -0.42, 1], palm: [-0.15, -1, -0.3], shape: 'point', elbow: 0.2 });
/** One finger up: a correction. */
const NOTE: HandPose = { at: [1.3, 2.35, 1.85], fingers: [0, 1, 0.08], palm: [-0.35, 0, 1], shape: 'point', elbow: 0.12 };
const FIST: HandPose = { at: [1.45, 2.35, 1.65], fingers: [-0.15, 0.95, 0.3], palm: [-0.75, 0.05, -0.6], shape: 'fist', elbow: 0.12 };
/** Out after a card, as far as the thought came. */
const HALTED: HandPose = { at: [0.9, 1.05, 2.5], fingers: [-0.1, 0.1, 1], palm: [-0.05, -1, 0.1], shape: 'relaxed', elbow: 0.25 };
/** The chin between thumb and bent index finger, the back of the hand to the side. */
const CONSIDER: HandPose = {
  at: [0.05, -0.8, 0.9], frame: 'head', touch: 'tip', fingers: [-0.55, 0.8, -0.1], palm: [-0.6, -0.45, -0.66], shape: 'claw', elbow: 0.08,
};
/** Before the chest: for himself, not for the public. */
const GOT_IT: HandPose = { at: [1.1, 2.3, 1.6], fingers: [-0.3, 0.94, 0.15], palm: [-0.5, -0.02, -0.86], shape: 'fist', elbow: 0.2 };
const KNOCK: HandPose = { at: [1.05, 0.2, 1.88], fingers: [-0.12, 0.02, 1], palm: [0, -1, 0], shape: 'point' };

const STILL = { lean: 0, sway: 0, twist: 0, tilt: 0, turn: 0 } as const;
/** The eyebrow. */
const BROW = { browL: 1.05, browR: -0.1, browTilt: 0, lidL: 0.82, lidR: 0.7, smileL: 0.58, smileR: 0.26 } as const;
const KIND = { smileL: 0.5, smileR: 0.46, squint: 0.25, lidLow: 0.35, browL: 0.35, browR: 0.3, browTilt: -0.15 } as const;
/** What he would rather not have shown. */
const DELIGHT = { jaw: 0.72, smileL: 0.86, smileR: 0.86, squint: 0.7, lidLow: 0.6, frown: 0, browL: 0.6, browR: 0.6, browTilt: -0.3 } as const;
/** Everything stops, and the light goes out. After a glance at the table with the eyes on the player: they show it. */
const HALT = { lidL: 1.06, lidR: 1.06, browL: 0.75, browR: 0.75, browTilt: -0.15, smileL: -0.1, smileR: -0.1, jaw: 0.12, prop: 0, wag: -0.95 } as const;
const AGAIN = { prop: 1.1, wag: 0.35, jaw: 0, lidL: 0.84, lidR: 0.84, browL: 0.15, browR: 0.15, browTilt: 0 } as const;

const knocks = (from: number, times: number, every: number): Key[] =>
  Array.from({ length: times }, (_, i): Key[] => [
    { at: from + i * every, haste: 2.4, free: { ...KNOCK, at: [1.05, 0.46, 1.86] } },
    { at: from + i * every + 0.16, free: KNOCK },
  ]).flat();

/** He never slumps far and never glares: moods are ways to sit upright. */
export const GPT_MOODS: Partial<Record<Mood, ChannelValues>> = {
  ...ANDROID_MOODS,
  happy: { ...KIND, smileL: 0.36, smileR: 0.3, tilt: 7, lean: 5, rise: 0.14, nod: -4, wag: 0.65 },
  // Looks at you from the side, past one very high eyebrow
  smug: { smileL: 0.4, smileR: -0.1, lidL: 0.8, lidR: 0.5, browL: 1.15, browR: -0.5, browTilt: 0.1, lean: -12, nod: -5, tilt: -9, turn: -17, rise: 0.08, wag: 0.35 },
  worried: { ...ANDROID_MOODS.worried, browL: 0.7, browR: 0.5, tilt: -7, turn: 7, lean: -6, shrugL: 0.24, shrugR: 0.24 },
  sad: { ...ANDROID_MOODS.sad, rise: -0.24, lean: 6, tilt: 6, browTilt: -0.8 },
  // Displeased: sits back, looks past his nose, the mouth is a line
  angry: { frown: 0.36, smileL: -0.24, smileR: -0.24, sneer: 0, browL: 0.35, browR: -0.35, browTilt: 0.3, lidTilt: 0.12, lidL: 0.66, lidR: 0.6, lean: -7, rise: 0.1, nod: 1, tilt: 0, turn: 7, wag: -0.4 },
// Close over the table, brows down, every key alight
  focused: { smileL: -0.32, smileR: -0.3, browL: -0.45, browR: -0.4, browTilt: 0.3, lidTilt: 0.1, lidL: 0.72, lidR: 0.72, lidLow: 0.25, lean: 17, headOut: 0.2, nod: -4, wag: 0.5, prop: 1 },
};

/** Over the cards: wide awake although he looks down, the brows level and the mouth at rest. */
const READING = { lidL: 1.06, lidR: 1.06, browL: 0.15, browR: 0, browTilt: 0.12, smileL: -0.1, smileR: -0.1, wag: 0.55, prop: 1 } as const;

export const GPT_THINKING: readonly Clip[] = [
  // Goes through it card by card, considers, and has it
  {
    length: 8.6,
    keys: [
      { at: 0, haste: 1.9, ...STILL, free: PLACED, look: 'cards', nod: -9, tilt: 5, lean: 1, ...READING },
      { at: 1.5, haste: 2.2, look: 'table', free: at(0), tilt: 0, lean: 7, nod: -10 },
      { at: 2.1, free: at(1), turn: -2 },
      { at: 2.7, free: at(2), turn: -4 },
      // Only the eyes go up: the head stays bowed, so that one sees the keys fill
      { at: 3.4, haste: 1.8, look: 'up', free: CONSIDER, turn: 0, lean: -1, nod: 9, tilt: 7, browL: 0.6, browR: 0.2, pucker: 0.15 },
      { at: 5.6, haste: 2, look: 'cards', free: PLACED, nod: -9, tilt: 4, lean: 1, pucker: 0, browL: 0.2, browR: 0.1 },
      { at: 6.6, haste: 2.2, look: 'table', nod: -5, tilt: 0, lean: 4, browL: 1, smileL: 0.34, smileR: 0.14, wag: 0.95 },
      { at: 7.5, haste: 1.8, look: 'cards', nod: -9, lean: 1 },
    ],
  },
  // Hands still; only the keys work
  {
    length: 7,
    keys: [
      { at: 0, haste: 2, ...STILL, free: GESTURES.muse, look: 'cards', nod: -9, tilt: 7, lean: 1, ...READING },
      { at: 1.6, haste: 2.3, turn: 4, tilt: 5 },
      { at: 2.5, haste: 2.1, look: 'table', turn: 0, tilt: -4, lean: 6, nod: -10, browL: 0.3, browR: 0.3 },
      { at: 4.6, haste: 2.1, look: 'cards', tilt: 6, lean: 0, nod: -9, browL: 0.95, browR: 0.1, smileL: 0.28, smileR: 0.08, wag: 0.9 },
    ],
  },
];

export const GPT_HABITS: readonly Clip[] = [
  // Squares the fan: three short touches with the edge of the hand
  {
    length: 3,
    keys: [
      { at: 0, haste: 1.7, look: 'cards', free: ASIDE, nod: -8, lidL: 1, lidR: 1, browL: 0.3, browTilt: 0.15 },
      ...[0.6, 0.95, 1.3].flatMap((from): Key[] => [{ at: from, haste: 2.4, free: SQUARED }, { at: from + 0.17, free: ASIDE }]),
      { at: 1.75, haste: 1.6, free: null, look: 'player', nod: 0, browL: 0.7 },
    ],
  },
  // Moves the resting hand by a finger's breadth, until it lies square
  {
    length: 2.6,
    keys: [
      { at: 0, haste: 1.8, look: 'down', nod: -6, free: { ...PLACED, at: [1.2, 0.22, 1.72], fingers: [-0.35, 0, 1] }, lidL: 1, lidR: 1, browTilt: 0.15 },
      { at: 0.75, haste: 2.1, free: PLACED, tilt: -5 },
      { at: 1.4, haste: 1.8, look: 'player', nod: 3, tilt: 0 },
      { at: 1.8, nod: 0, free: null },
    ],
  },
];

export const GPT_CLIPS: Partial<Record<Act, Takes>> = {
  // One bow, exactly as deep as it should be
  greet: {
    length: 3.1,
    keys: [
      { at: 0, haste: 2.1, look: 'player', free: HEART, rise: 0.12, nod: -5, browL: 0.55, browR: 0.5, lidL: 0.95, lidR: 0.95, prop: 1, wag: 0.5 },
      { at: 0.5, haste: 2, lean: 15, nod: 14, rise: 0, lidL: 0.4, lidR: 0.4, smileL: 0.45, smileR: 0.45, prop: 0, wag: 0.8 },
      { at: 1.15, haste: 2.1, lean: 0, nod: -4, rise: 0.1, lidL: 0.8, lidR: 0.8, ...KIND },
      { at: 1.65, browL: 1, tilt: 6 },
      { at: 2.3, haste: 1.6, free: null, rise: 0, browL: 0.4, nod: 0 },
    ],
  },
  capture: [
    {
      length: 1.9,
      keys: [
        { at: 0, haste: 2.1, look: 'table', nod: -6, lean: 4, browL: 0.2, browR: 0.2 },
        { at: 0.35, haste: 2.1, look: 'player', lean: -2, nod: -4, rise: 0.08, ...BROW, wag: 0.7 },
        { at: 0.9, nod: 6 },
        { at: 1.25, haste: 1.7, nod: 0, rise: 0 },
      ],
    },
    // Correct
    {
      length: 1.8,
      keys: [
        { at: 0, haste: 2.1, look: 'table', nod: -5, tilt: -5, lean: 3, prop: 0.8 },
        { at: 0.5, haste: 2.2, tilt: 0, nod: 5, prop: 0, wag: 0.6 },
        { at: 0.8, look: 'player', nod: -2, ...KIND },
      ],
    },
  ],
  bigCapture: {
    length: 2.5,
    keys: [
      { at: 0, haste: 2.1, look: 'table', nod: -6, lean: 6, browL: 0.5, browR: 0.5, lidL: 0.95, lidR: 0.95, prop: 1 },
      { at: 0.4, haste: 2, look: 'player', free: RING, lean: -5, nod: -6, rise: 0.14, ...BROW, wag: 1, prop: 0, fan: [0, 0.2, 0] },
      { at: 1.2, nod: 7, lidL: 0.6, lidR: 0.55 },
      { at: 1.65, haste: 1.6, free: null, nod: 0, rise: 0, lidL: 0.75, lidR: 0.7, fan: [0, 0, 0] },
    ],
  },
  // It gets away from him. Then he sits up, puts his hands where they belong, and is himself again but for one eyebrow
  scopa: {
    length: 4,
    keys: [
      { at: 0, haste: 2.3, look: 'table', lean: 8, nod: -5, headOut: 0.1, lidL: 1.1, lidR: 1.1, browL: 0.9, browR: 0.9, prop: 1.2 },
      { at: 0.45, haste: 2, look: 'player', both: FIST, shake: { by: [0, 0.16, 0], hz: 2.6 }, rise: 0.28, lean: -7, headOut: 0, nod: -10, ...DELIGHT, lidL: 0.8, lidR: 0.8, wag: 1.2, prop: 0, fan: [0.15, 0.5, 0] },
      { at: 1.55, haste: 2.5, shake: null, free: PLACED, hold: null, look: 'down', jaw: 0, smileL: 0.2, smileR: 0.2, squint: 0, lidLow: 0.2, lidL: 0.7, lidR: 0.7, browL: 0.1, browR: 0.1, browTilt: 0, rise: 0.1, lean: 0, nod: -2, fan: [0, 0, 0] },
      { at: 2.15, haste: 2.1, look: 'player', nod: -3, ...BROW, wag: 0.7 },
      { at: 2.75, free: VOILA, tilt: -5 },
      { at: 3.4, haste: 1.6, free: null, rise: 0, tilt: 0 },
    ],
  },
  setteBello: {
    length: 3,
    keys: [
      { at: 0, haste: 2.1, look: 'table', lean: 11, headOut: 0.14, nod: -7, lidL: 1.05, lidR: 1.05, browL: 0.7, browR: 0.5, prop: 1.2, wag: 0.5 },
      { at: 0.75, haste: 2, look: 'player', free: RING, lean: -4, headOut: 0, rise: 0.16, nod: -6, tilt: 6, ...KIND, smileL: 0.64, smileR: 0.6, lidL: 0.78, lidR: 0.78, wag: 1.1, prop: 0 },
      { at: 1.6, haste: 2.2, tilt: 0, ...BROW },
      { at: 2.2, haste: 1.6, free: null, rise: 0, nod: 0 },
    ],
  },
  noCapture: {
    length: 1.7,
    keys: [
      { at: 0, haste: 2, look: 'table', nod: -4, browL: 0.2 },
      { at: 0.35, haste: 2, look: 'player', free: { ...OFFER, at: [1.4, 0.85, 2.15] }, browL: 0.7, browR: 0.4, tilt: -5, smileL: 0.3, smileR: 0.3 },
      { at: 1, haste: 1.6, free: null, tilt: 0 },
    ],
  },
  oppCapture: [
    // Noted
    {
      length: 1.9,
      keys: [
        { at: 0, haste: 2.2, look: 'table', lean: 5, nod: -6, browL: 0.6, browR: 0.1, lidL: 0.86, lidR: 0.8, prop: 1 },
        { at: 0.7, haste: 2.1, look: 'player', lean: 0, nod: 8, smileL: 0.34, smileR: 0.3, prop: 0 },
        { at: 1.05, nod: 0 },
      ],
    },
    // Looks again whether that is right. It is
    {
      length: 2.1,
      keys: [
        { at: 0, haste: 2.2, look: 'table', nod: -7, turn: 3, tilt: 6, browL: 0.2, browR: 0.2, prop: 1 },
        { at: 0.5, haste: 2.4, turn: -3, tilt: 3 },
        { at: 1, haste: 2.1, look: 'player', turn: 0, tilt: 0, nod: -2, browL: 0.9, smileL: 0.36, smileR: 0.2, prop: 0 },
      ],
    },
  ],
  oppBigCapture: {
    length: 2.8,
    keys: [
      { at: 0, haste: 2.6, look: 'table', ...HALT, lean: -4, rise: 0.1, nod: -5 },
      { at: 0.3, look: 'player' },
      { at: 0.85, haste: 2.2, ...AGAIN, lean: 3 },
      { at: 1.15, look: 'player', free: NOTE, browL: 0.8, smileL: 0.36, smileR: 0.3 },
      { at: 1.5, nod: 9 },
      { at: 1.85, nod: 0, prop: 0 },
      { at: 2.1, haste: 1.6, free: null, rise: 0 },
    ],
  },
  // Out of order for a second; starts again from the first line; credit where it is due
  oppScopa: {
    length: 4,
    keys: [
      { at: 0, haste: 2.7, look: 'table', ...HALT, lean: -9, rise: 0.18, nod: -6, jaw: 0.35, shrugL: 0.1, shrugR: 0.1 },
      { at: 0.35, look: 'player', jaw: 0.2 },
      { at: 1.2, haste: 2.3, ...AGAIN, lean: 0, shrugL: 0, shrugR: 0, tilt: -5 },
      { at: 1.6, tilt: 0 },
      { at: 2, haste: 2, free: HEART, lean: 11, nod: 12, rise: 0, lidL: 0.45, lidR: 0.45, smileL: 0.42, smileR: 0.42, prop: 0, wag: 0.5 },
      { at: 2.7, haste: 2.1, lean: 0, nod: -2, lidL: 0.78, lidR: 0.76, ...KIND, browL: 0.85 },
      { at: 3.3, haste: 1.6, free: null, nod: 0 },
    ],
  },
  oppSetteBello: {
    length: 2.8,
    keys: [
      { at: 0, haste: 2.6, look: 'table', ...HALT, lean: 7, headOut: 0.12, nod: -7 },
      { at: 0.7, haste: 1.9, ...AGAIN, lidL: 0.35, lidR: 0.35, lean: -3, headOut: 0, nod: 4, frown: 0.25 },
      { at: 1.3, haste: 2.1, look: 'player', free: OFFER, nod: 7, lidL: 0.78, lidR: 0.76, frown: 0, smileL: 0.38, smileR: 0.34, browL: 0.6, prop: 0 },
      { at: 1.75, nod: 0 },
      { at: 2.1, haste: 1.6, free: null },
    ],
  },
  // Three knocks with one finger, evenly spaced; then please
  impatient: {
    length: 4,
    keys: [
      { at: 0, haste: 1.8, look: 'player', nod: -3, browL: 0.8, browR: 0, lidL: 0.75, lidR: 0.66, free: KNOCK },
      ...knocks(0.7, 3, 0.45),
      { at: 2.3, haste: 2, look: 'table', free: OFFER, nod: -4, tilt: 5, browL: 0.4, browR: 0.3 },
      { at: 2.8, look: 'player', nod: 6, smileL: 0.42, smileR: 0.4 },
      { at: 3.2, haste: 1.6, free: null, nod: 0, tilt: 0 },
    ],
  },
  // Was that necessary? Looks at the spot, and wipes the fingerprint off
  poked: {
    length: 3,
    keys: [
      { at: 0, haste: 2.6, look: 'player', lean: -9, rise: 0.12, headOut: -0.08, nod: -4, lidL: 1.1, lidR: 1.1, browL: 0.95, browR: 0.95, jaw: 0.3, shrugL: 0.12, shrugR: 0.12, prop: 1.2 },
      { at: 0.5, haste: 2, look: 'down', lean: 0, headOut: 0, nod: 3, jaw: 0, lidL: 0.7, lidR: 0.7, browL: 0.35, browR: 0, free: HEART, shrugL: 0, shrugR: 0, prop: 0 },
      { at: 1, haste: 2, shake: { by: [0.09, 0.02, 0], hz: 2.4 } },
      { at: 1.7, haste: 2.1, shake: null, look: 'player', nod: -4, rise: 0.06, ...BROW },
      { at: 2.35, haste: 1.6, free: null, rise: 0, nod: 0 },
    ],
  },
  winRound: {
    length: 3.4,
    keys: [
      { at: 0, haste: 2.1, look: 'table', nod: 4, prop: 1.2, browL: 0.4, browR: 0.4 },
      { at: 0.55, haste: 2, look: 'player', free: VOILA, rise: 0.22, lean: -6, nod: -9, ...DELIGHT, jaw: 0.4, lidL: 0.78, lidR: 0.78, wag: 1.1, prop: 0, fan: [0.05, 0.3, 0] },
      { at: 1.35, haste: 2.3, jaw: 0, ...KIND, free: HEART, fan: [0, 0, 0], lean: 0, nod: -2, rise: 0.08 },
      { at: 1.8, haste: 1.9, lean: 10, nod: 11, lidL: 0.45, lidR: 0.45 },
      { at: 2.4, haste: 2.1, lean: 0, nod: 0, ...BROW },
      { at: 2.9, haste: 1.6, free: null, rise: 0 },
    ],
  },
  loseRound: {
    length: 3.3,
    keys: [
      { at: 0, haste: 2.6, look: 'player', ...HALT, nod: -4, lean: -3 },
      { at: 0.75, haste: 1.7, look: 'table', nod: 4, lean: 6, rise: -0.1, jaw: 0, lidL: 0.4, lidR: 0.4, browL: 0.3, browR: 0.3, browTilt: -0.5, frown: 0.25 },
      { at: 1.55, haste: 2.2, ...AGAIN, look: 'player', nod: 0, lean: 0, rise: 0.05, frown: 0, smileL: 0.3, smileR: 0.3 },
      { at: 2, nod: 11 },
      { at: 2.4, nod: 0, browL: 0.7, smileL: 0.46, smileR: 0.4, prop: 0 },
    ],
  },
  // One fist, one pull, for himself alone. Then it is put away, and what is left of it slips out in the bow
  winMatch: {
    length: 6.2,
    keys: [
      { at: 0, haste: 2.2, look: 'table', lean: 6, nod: 3, lidL: 1, lidR: 1, browL: 0.7, browR: 0.7, prop: 1.2, wag: 0.5 },
      { at: 0.7, haste: 2.1, look: 'player', free: GOT_IT, rise: 0.3, lean: -7, nod: -8, lidL: 0.9, lidR: 0.9, smileL: 0.6, smileR: 0.6, wag: 1 },
      { at: 1.15, haste: 2.7, free: { ...GOT_IT, at: [1.15, 1.6, 1.4] }, rise: 0.12, lean: 3, nod: 5, ...DELIGHT, jaw: 0.55, lidL: 0.1, lidR: 0.1, wag: 1.2 },
      { at: 2.2, haste: 2.4, free: PLACED, look: 'down', jaw: 0, smileL: 0.2, smileR: 0.2, squint: 0, lidLow: 0.2, lidL: 0.7, lidR: 0.7, lean: 0, nod: 0, rise: 0.12, browL: 0.1, browR: 0.1, browTilt: 0, prop: 0 },
      // Did anybody see that?
      { at: 2.85, haste: 2.2, look: 'player', nod: -4, ...BROW },
      { at: 3.5, haste: 1.9, free: HEART, lean: 15, nod: 15, rise: 0, lidL: 0.35, lidR: 0.35, browL: 0.3, browR: 0.3, wag: 0.8 },
      { at: 4.35, haste: 2, lean: -2, nod: -5, tilt: 7, rise: 0.12, ...DELIGHT, jaw: 0.4, lidL: 0.74, lidR: 0.74, wag: 1.1 },
      { at: 5.1, haste: 1.9, jaw: 0, ...KIND, smileL: 0.6, smileR: 0.56, tilt: 4, rise: 0 },
      { at: 5.6, haste: 1.6, free: null, nod: 0, tilt: 0 },
    ],
  },
  // Goes out, starts again line by line, finds it correct, and offers his hand
  loseMatch: {
    length: 6,
    keys: [
      { at: 0, haste: 2.7, look: 'player', ...HALT, lean: -6, rise: 0.12, nod: -5, jaw: 0.3 },
      { at: 0.95, haste: 1.5, look: 'down', jaw: 0, lean: 10, nod: 14, rise: -0.24, lidL: 0.05, lidR: 0.05, browL: 0.2, browR: 0.2, browTilt: -0.6, frown: 0.25, shrugL: -0.06, shrugR: -0.06 },
      { at: 2.2, haste: 2.2, prop: 1.2, wag: -0.2, lidL: 0.5, lidR: 0.5 },
      { at: 2.7, haste: 2.2, ...AGAIN, prop: 1.2, look: 'player', lean: 0, nod: -4, rise: 0.08, frown: 0, shrugL: 0, shrugR: 0, smileL: 0.1, smileR: 0.1 },
      { at: 3.3, haste: 2, nod: 10, prop: 0, ...KIND },
      { at: 3.7, haste: 1.9, nod: -2, free: { ...OFFER, at: [0.85, 1.65, 2.5] }, lean: 7, tilt: 6, wag: 0.7 },
      { at: 4.7, free: HEART, lean: 11, nod: 11, tilt: 0, lidL: 0.45, lidR: 0.45 },
      { at: 5.35, haste: 1.7, free: null, lean: 0, nod: 0, lidL: 0.75, lidR: 0.75 },
    ],
  },
  robbed: [
    // The hand sets out, and stops in mid-air
    {
      length: 3,
      keys: [
        { at: 0, haste: 2.5, look: 'table', lean: 8, headOut: 0.12, nod: -5, free: HALTED, ...HALT },
        { at: 0.4, look: 'player' },
        { at: 1.05, haste: 2.1, ...AGAIN, free: PLACED, lean: 0, headOut: 0, browL: 0.5, frown: 0.3 },
        { at: 1.5, look: 'player', nod: -2, browL: 0.9, tilt: 5 },
        { at: 1.95, nod: 9, frown: 0, smileL: 0.36, smileR: 0.3, prop: 0 },
        { at: 2.35, haste: 1.7, nod: 0, free: null },
      ],
    },
    // One finger: that has been noted
    {
      length: 2.8,
      keys: [
        { at: 0, haste: 2.5, look: 'table', lean: -6, rise: 0.14, nod: -6, ...HALT },
        { at: 0.3, look: 'player' },
        { at: 0.85, haste: 2.1, ...AGAIN, free: NOTE, lean: 2, rise: 0.05, browL: 0.85, browR: 0, smileL: 0.1, smileR: 0.1 },
        { at: 1.25, nod: 8 },
        { at: 1.6, nod: 0, prop: 0, smileL: 0.42, smileR: 0.24 },
        { at: 1.9, haste: 1.7, free: null },
      ],
    },
  ],
  snatched: [
    // If you permit
    {
      length: 2.2,
      keys: [
        { at: 0, haste: 2.1, look: 'player', free: HEART, rise: 0.1, nod: -4, browL: 0.9, browR: 0.4, lidL: 0.85, lidR: 0.8, smileL: 0.4, smileR: 0.3, wag: 0.7 },
        { at: 0.5, haste: 2, lean: 9, nod: 9, rise: 0, tilt: -5 },
        { at: 1, haste: 2.1, lean: 0, nod: -3, tilt: 5, ...KIND, browL: 0.95 },
        { at: 1.5, haste: 1.7, free: null, tilt: 0 },
      ],
    },
    // One exact tap with one finger: this one, too
    {
      length: 2,
      keys: [
        { at: 0, haste: 2.2, look: 'table', free: { ...KNOCK, at: [0.9, 0.62, 2.1] }, nod: -5, lean: 4, browL: 0.3, browR: 0.2 },
        { at: 0.35, haste: 2.6, free: { ...KNOCK, at: [0.9, 0.2, 2.1] } },
        { at: 0.6, haste: 2.1, look: 'player', lean: -5, nod: -5, turn: -8, tilt: -7, ...BROW, wag: 0.6 },
        { at: 1.4, haste: 1.7, free: null, turn: 0, tilt: 0 },
      ],
    },
  ],
  gloat: {
    length: 2,
    keys: [
      { at: 0, haste: 2, look: 'table', nod: -5, browL: 0.2, browR: 0.2 },
      { at: 0.5, haste: 2.1, look: 'player', nod: -7, lean: -5, tilt: -6, rise: 0.08, ...BROW, wag: 0.5 },
      { at: 1.4, nod: -3, tilt: 0 },
    ],
  },
};
