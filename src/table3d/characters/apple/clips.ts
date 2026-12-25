// How the small one behaves: quiet, friendly, a little shy. Its movements
// are short and stay close to the body; it looks down and up again, smiles
// with closed lips, and with its cards in hand it hides behind them when it
// is praised. When it wins, nobody is more surprised. What others do with
// their arms the light does here: `wag` lets it bloom in the chest and over
// the whole body, `prop` gathers it in the head and makes it glide faster.
// What it does not have of its own it does as every android.

import type { Act, Mood } from '../../contract';
import { ANDROID_MOODS } from '../android/clips';
import type { ChannelValues, Clip, Key } from '../rig/pose';
import type { Takes } from '../rig/Repertoire';
import {
  BY_ITSELF, CHEEK, CLAP, CLAP_READY, CLAPPING, DOODLE, HEART, HEART_LOW, HELLO, LIPS, ME, MUSE, NICE, OFFER, TEMPLE, YAY,
} from './poses';

type Fan = Pick<Key, 'fan'>;
/** The fan comes up in front of the mouth; the eyes look over it. */
const PEEK: Fan = { fan: [-1.2, 0.85, -0.3] };
/** The whole face behind it. */
const HIDE: Fan = { fan: [-1.3, 1.6, -0.25] };
const DOWN: Fan = { fan: [0, 0, 0] };

/** Both hands over the light in the chest; with cards only the free one. */
const HUG = { free: HEART, hold: HEART_LOW } as const satisfies Pick<Key, 'free' | 'hold'>;
const LET_GO = { free: null, hold: null } as const satisfies Pick<Key, 'free' | 'hold'>;

/** With closed lips. */
const SMILE = { smileL: 0.6, smileR: 0.64, squint: 0.35, lidLow: 0.4, jaw: 0, pucker: 0, frown: 0, browL: 0.3, browR: 0.34, browTilt: -0.25 } as const;
/** Delight that opens the mouth a little. */
const BEAM = { smileL: 0.82, smileR: 0.84, squint: 0.65, lidLow: 0.6, jaw: 0.36, pucker: 0, frown: 0, browL: 0.45, browR: 0.45, browTilt: -0.3 } as const;
const OH = { lidL: 1.13, lidR: 1.13, browL: 0.95, browR: 0.95, browTilt: -0.25, jaw: 0.3, pucker: 0.35, pupil: 1.2 } as const;
/** Chin low, eyes up to the player: from below, as the smallest looks at everybody. */
const COY = { look: 'player', nod: 8, tilt: 9, lidL: 0.82, lidR: 0.82 } as const satisfies ChannelValues & Pick<Key, 'look'>;
const SMALL = { shrugL: 0.2, shrugR: 0.2 } as const;
const WIDE_AGAIN = { shrugL: 0, shrugR: 0 } as const;

/** Lasting states. It makes itself small or tall, turns away or comes closer: that shows from across the table. */
export const SHY_MOODS: Partial<Record<Mood, ChannelValues>> = {
  ...ANDROID_MOODS,
  happy: { smileL: 0.36, smileR: 0.4, squint: 0.2, lidLow: 0.25, browL: 0.25, browR: 0.25, browTilt: -0.3, rise: 0.12, shrugL: 0.09, shrugR: 0.09, tilt: 10, nod: 1, wag: 0.8 },
  // Looks from the side, pleased, and will not say why
  smug: { smileL: 0.06, smileR: 0.36, lidL: 0.62, lidR: 0.62, lidLow: 0.25, browL: 0.05, browR: 0.55, turn: -16, twist: -8, tilt: -7, nod: -6, lean: -7, wag: 0.4 },
  worried: { frown: 0.25, smileL: -0.42, smileR: -0.42, browL: 0.6, browR: 0.6, browTilt: -0.85, lidL: 1.02, lidR: 1.02, lidTilt: -0.3, pupil: 1.15, lean: -8, rise: -0.1, headOut: -0.1, nod: 1, tilt: -6, shrugL: 0.24, shrugR: 0.24, wag: -0.45, prop: 0.5 },
  // A bowed face seen from above curves every mouth upwards: so no nod, and a frown
  sad: { frown: 0.42, smileL: -0.5, smileR: -0.5, browL: 0.35, browR: 0.35, browTilt: -0.6, lidL: 0.62, lidR: 0.62, lean: 7, rise: -0.3, nod: 0, tilt: -11, turn: 5, shrugL: -0.1, shrugR: -0.1, wag: -0.85 },
  // It sulks: turned away, cheeks full
  angry: { smileL: -0.45, smileR: -0.45, frown: 0.35, sneer: 0, puff: 0.4, pucker: 0.15, browL: -0.15, browR: -0.15, browTilt: 0.5, lidTilt: 0.3, lidL: 0.66, lidR: 0.66, turn: 15, twist: 8, tilt: -5, nod: -3, lean: -4, shrugL: 0.13, shrugR: 0.13, wag: -0.2 },
  focused: { smileL: -0.42, smileR: -0.42, browL: -0.25, browR: -0.25, browTilt: 0.35, squint: 0.35, pucker: 0.2, lidL: 0.76, lidR: 0.76, lean: 17, headOut: 0.16, nod: -9, tilt: 5, wag: 0.1, prop: 1 },
};

/** Quick and inward: short glances, a still body, and all the light in the head. */
export const INWARD: readonly Clip[] = [
  {
    length: 6.2,
    keys: [
      { at: 0, haste: 1.8, free: TEMPLE, look: 'cards', nod: -9, tilt: 7, lean: 1, lidL: 0.9, lidR: 0.9, browL: 0.25, browR: 0.4, smileL: -0.1, smileR: -0.1, prop: 0.9, wag: 0.1 },
      { at: 0.8, haste: 2.5, turn: 5 },
      { at: 1.2, turn: -4 },
      { at: 1.7, haste: 2.3, look: 'table', turn: 0, nod: -12, lean: 5, tilt: -4, prop: 1.1 },
      { at: 2.6, turn: 4 },
      { at: 3.2, haste: 2, look: 'up', turn: 0, nod: -2, lean: -3, tilt: 11, pucker: 0.35, browL: 0.5, browR: 0.5, lidL: 1, lidR: 1 },
      { at: 4.6, haste: 2.2, look: 'cards', nod: -8, tilt: 4, lean: 0, pucker: 0, smileL: 0.22, smileR: 0.26, prop: 0.6, wag: 0.6 },
    ],
  },
  {
    length: 5.4,
    keys: [
      { at: 0, haste: 1.7, free: MUSE, look: 'table', nod: -11, tilt: -7, lean: 4, lidL: 0.9, lidR: 0.9, browL: 0.35, browR: 0.2, smileL: -0.1, smileR: -0.1, prop: 1, wag: 0.1 },
      { at: 1.3, haste: 2.4, look: 'cards', nod: -9, turn: 4 },
      { at: 1.9, turn: -3, tilt: -3 },
      { at: 2.8, look: 'table', nod: -11, turn: 0, tilt: 6, pucker: 0.3 },
      { at: 4.1, haste: 2.1, look: 'cards', nod: -8, pucker: 0, browL: 0.5, browR: 0.5, smileL: 0.2, smileR: 0.24, wag: 0.6 },
    ],
  },
];

export const SHY_CLIPS: Partial<Record<Act, Takes>> = {
  // A hand that comes up only half, and goes away again as soon as it was seen
  greet: {
    length: 3.1,
    keys: [
      { at: 0, haste: 1.8, look: 'down', nod: 6, lidL: 0.6, lidR: 0.6, ...SMALL, prop: 0.5 },
      { at: 0.45, haste: 1.8, ...COY, nod: 4, free: HELLO, wave: { degrees: 13, hz: 2.3 }, browL: 0.6, browR: 0.6, wag: 0.8, prop: 0 },
      { at: 0.75, ...SMILE, ...WIDE_AGAIN },
      { at: 1.75, haste: 1.7, wave: null, free: HEART, nod: 13, lean: 5, lidL: 0.5, lidR: 0.5, wag: 1 },
      { at: 2.4, haste: 1.4, free: null, nod: 2, lean: 0, tilt: 5, lidL: 0.75, lidR: 0.75 },
    ],
  },
  yourTurn: {
    length: 1.6,
    keys: [
      { at: 0, haste: 1.9, look: 'player', free: OFFER, browL: 0.55, browR: 0.55, tilt: 7, nod: 0 },
      { at: 0.3, nod: 7, smileL: 0.42, smileR: 0.46 },
      { at: 0.7, nod: 1 },
      { at: 1.1, haste: 1.3, free: null },
    ],
  },
  capture: [
    // Looks up to see whether that was allowed
    {
      length: 2,
      keys: [
        { at: 0, haste: 2, look: 'table', nod: -7, lean: 4, browL: 0.4, browR: 0.4, prop: 0.5 },
        { at: 0.4, haste: 1.8, ...COY, ...SMALL, prop: 0, wag: 0.7 },
        { at: 0.65, ...SMILE },
        { at: 1.35, haste: 1.4, nod: 0, tilt: 4, ...WIDE_AGAIN },
      ],
    },
    {
      length: 2,
      keys: [
        { at: 0, haste: 2, look: 'table', nod: -7, lean: 4, browL: 0.4, browR: 0.4 },
        { at: 0.35, haste: 1.8, look: 'player', free: NICE, nod: 0, lean: 0, tilt: -8, ...SMILE, wag: 0.8 },
        { at: 1.25, haste: 1.3, free: null, tilt: 3 },
      ],
    },
  ],
  bigCapture: {
    length: 2.8,
    keys: [
      { at: 0, haste: 2.1, look: 'table', ...OH, nod: -7, lean: 7, prop: 1, wag: 0.4 },
      { at: 0.55, haste: 1.8, look: 'player', free: LIPS, nod: 2, lean: -2, tilt: 8, rise: 0.06, ...SMALL, prop: 0, wag: 1 },
      { at: 0.8, ...SMILE, squint: 0.6, lidL: 0.75, lidR: 0.75 },
      { at: 1.7, haste: 1.4, free: null, rise: 0, nod: 3, ...WIDE_AGAIN },
    ],
  },
  // Cannot believe it; joy in a small space; then behind the cards with it
  scopa: {
    length: 4.2,
    keys: [
      { at: 0, haste: 2.2, look: 'table', ...OH, nod: -8, lean: 8, headOut: 0.1, prop: 1.2, wag: 0.3 },
      { at: 0.65, haste: 1.9, look: 'player', both: YAY, shake: { by: [0, 0.07, 0], hz: 3.4 }, ...BEAM, lidL: 0.75, lidR: 0.75, rise: 0.18, lean: -4, headOut: 0, nod: -5, tilt: 6, ...SMALL, prop: 0.3, wag: 1.3,
        swing: { rise: [0.03, 3.4] } },
      { at: 1.75, haste: 1.7, shake: null, swing: null, both: null, ...HIDE, ...SMILE, nod: 9, lean: 3, rise: -0.06, tilt: 5, lidL: 0.6, lidR: 0.6, prop: 0, wag: 1.1 },
      { at: 2.65, haste: 1.6, ...PEEK, ...COY, browL: 0.6, browR: 0.6, squint: 0.45 },
      { at: 3.5, haste: 1.3, ...DOWN, ...WIDE_AGAIN, nod: 1, rise: 0, lean: 0, tilt: 5 },
    ],
  },
  setteBello: {
    length: 3.2,
    keys: [
      { at: 0, haste: 2.1, look: 'table', ...OH, nod: -8, lean: 8, headOut: 0.12, prop: 1.2, wag: 0.3 },
      { at: 0.7, haste: 1.6, ...HUG, lidL: 0, lidR: 0, ...SMILE, nod: 5, lean: -2, headOut: 0, rise: 0.1, tilt: 11, ...SMALL, prop: 0, wag: 1.3 },
      { at: 1.6, haste: 1.8, look: 'player', lidL: 0.85, lidR: 0.85, nod: 4 },
      { at: 2.4, haste: 1.3, ...LET_GO, rise: 0, ...WIDE_AGAIN, tilt: 4, nod: 0 },
    ],
  },
  noCapture: {
    length: 1.9,
    keys: [
      { at: 0, haste: 1.9, look: 'table', nod: -5, prop: 0.6 },
      { at: 0.3, haste: 1.8, look: 'player', shrugL: 0.24, shrugR: 0.24, tilt: -10, nod: 3, browL: 0.65, browR: 0.65, browTilt: -0.4, pucker: 0.3, smileL: 0.1, smileR: 0.25, prop: 0 },
      { at: 1.05, haste: 1.4, ...WIDE_AGAIN, pucker: 0, tilt: 2, nod: 0, smileL: 0.35, smileR: 0.4 },
    ],
  },
  oppCapture: {
    length: 1.9,
    keys: [
      { at: 0, haste: 2.1, look: 'table', lean: 5, nod: -8, headOut: 0.08, tilt: -6, browL: 0.5, browR: 0.5, lidL: 0.95, lidR: 0.95, prop: 0.8 },
      { at: 0.7, haste: 1.8, look: 'player', lean: 0, headOut: 0, tilt: 7, nod: 8, smileL: 0.42, smileR: 0.46, prop: 0 },
      { at: 1.15, nod: 0 },
    ],
  },
  oppBigCapture: {
    length: 2.8,
    keys: [
      { at: 0, haste: 2.2, look: 'table', ...OH, nod: -7, lean: 5, headOut: 0.1, prop: 1, wag: -0.2 },
      { at: 0.65, haste: 1.6, free: LIPS, jaw: 0, pucker: 0, nod: 3, lean: -3, headOut: 0, ...SMALL, browTilt: -0.8, frown: 0.25, lidL: 0.85, lidR: 0.85, wag: -0.5, prop: 0.3 },
      { at: 1.5, haste: 1.6, look: 'player', free: null, ...WIDE_AGAIN, tilt: 8, nod: 9, frown: 0, browTilt: -0.3, smileL: 0.45, smileR: 0.5, wag: 0.2, prop: 0 },
      { at: 2.05, nod: 1 },
    ],
  },
  // Ducks behind the cards, comes up again, and is pleased for the player
  oppScopa: {
    length: 4.2,
    keys: [
      { at: 0, haste: 2.3, look: 'table', ...OH, jaw: 0.45, nod: -7, lean: -5, rise: 0.08, shrugL: 0.16, shrugR: 0.16, prop: 1.2, wag: 0.2 },
      { at: 0.65, haste: 1.9, ...HIDE, lean: 3, rise: -0.18, nod: 10, jaw: 0, pucker: 0, shrugL: 0.24, shrugR: 0.24, browTilt: -0.9, lidL: 0.3, lidR: 0.3, wag: -0.8, prop: 0 },
      { at: 1.6, haste: 1.6, ...PEEK, look: 'player', nod: 6, tilt: 7, rise: -0.1, lidL: 1, lidR: 1, browL: 0.7, browR: 0.7, browTilt: -0.5, wag: 0 },
      { at: 2.35, haste: 1.7, ...DOWN, ...SMILE, ...WIDE_AGAIN, rise: 0, lean: 0, nod: 2, free: NICE, lidL: 0.78, lidR: 0.78, wag: 0.7 },
      { at: 3.4, haste: 1.3, free: null, nod: 0, tilt: 4 },
    ],
  },
  oppSetteBello: {
    length: 3,
    keys: [
      { at: 0, haste: 2.2, look: 'table', ...OH, nod: -8, lean: 7, headOut: 0.14, prop: 1.1 },
      { at: 0.7, haste: 1.4, jaw: 0, pucker: 0.2, nod: -4, lean: 2, headOut: 0, rise: -0.14, tilt: -9, browL: 0.4, browR: 0.4, browTilt: -0.9, frown: 0.3, lidL: 0.75, lidR: 0.75, wag: -0.7, prop: 0 },
      { at: 1.6, haste: 1.7, look: 'player', free: OFFER, rise: 0, tilt: 7, nod: 5, frown: 0, pucker: 0, browTilt: -0.3, smileL: 0.46, smileR: 0.5, wag: 0.3 },
      { at: 2.35, haste: 1.3, free: null, nod: 0 },
    ],
  },
  // Draws on the cloth with one finger, then looks up: still there?
  impatient: {
    length: 4.6,
    keys: [
      { at: 0, haste: 1.3, look: 'table', free: DOODLE, shake: { by: [0.09, 0, 0.05], hz: 0.9 }, nod: -7, tilt: -8, lean: 4, lidL: 0.8, lidR: 0.8, pucker: 0.2 },
      { at: 1.7, haste: 1.8, look: 'player', nod: 5, tilt: 6, browL: 0.55, browR: 0.55, lidL: 0.95, lidR: 0.95 },
      { at: 2.5, haste: 1.7, look: 'table', nod: -7, tilt: -5 },
      { at: 3.2, haste: 1.8, shake: null, free: OFFER, ...COY, nod: 5, pucker: 0, smileL: 0.42, smileR: 0.46 },
      { at: 4, haste: 1.3, free: null, nod: 0, lean: 0, tilt: 3 },
    ],
  },
  // Startled, then ticklish
  poked: {
    length: 2.9,
    keys: [
      { at: 0, haste: 2.6, look: 'player', ...OH, lean: -9, rise: 0.08, headOut: -0.1, nod: -2, shrugL: 0.28, shrugR: 0.28, prop: 1.2, wag: 0.9, fan: [-0.4, 0.3, -0.4] },
      { at: 0.6, haste: 1.8, free: LIPS, ...DOWN, ...SMILE, smileL: 0.68, smileR: 0.7, squint: 0.7, lidL: 0.62, lidR: 0.62, lean: 1, rise: 0, headOut: 0, nod: 7, tilt: 10, prop: 0, wag: 1.1, swing: { rise: [0.018, 4.8], nod: [1.3, 4.8] } },
      { at: 1.7, haste: 1.4, free: null, swing: null, ...WIDE_AGAIN, squint: 0.3, nod: 2, tilt: 5, lidL: 0.75, lidR: 0.75 },
    ],
  },
  winRound: {
    length: 3.6,
    keys: [
      { at: 0, haste: 2.1, look: 'player', ...OH, nod: -2, lean: 2, prop: 1.1, wag: 0.4 },
      { at: 0.55, haste: 1.8, both: CLAP_READY, ...BEAM, lidL: 0.75, lidR: 0.75, rise: 0.12, lean: -3, tilt: 7, nod: 0, ...SMALL, prop: 0, wag: 1.2 },
      { at: 0.85, haste: 2.4, both: CLAPPING, shake: CLAP },
      { at: 1.95, haste: 1.6, shake: null, ...HUG, ...SMILE, lidL: 0.55, lidR: 0.55, nod: 11, lean: 5, rise: 0, wag: 1 },
      { at: 2.8, haste: 1.4, ...LET_GO, ...WIDE_AGAIN, nod: 1, lean: 0, tilt: 6, lidL: 0.75, lidR: 0.75 },
    ],
  },
  loseRound: {
    length: 3.4,
    keys: [
      { at: 0, haste: 1.7, look: 'table', nod: -3, lean: 4, browL: 0.5, browR: 0.5, browTilt: -0.8, lidL: 0.8, lidR: 0.8, frown: 0.3, smileL: 0, smileR: 0, wag: -0.5, prop: 0.5 },
      { at: 0.75, haste: 1.2, look: 'down', rise: -0.2, nod: 10, tilt: -8, lidL: 0.35, lidR: 0.35, wag: -0.85, prop: 0 },
      { at: 1.7, haste: 1.7, ...COY, rise: 0, lean: 0, browTilt: -0.4, frown: 0, smileL: 0.46, smileR: 0.52, wag: 0.4 },
      { at: 2.3, haste: 1.6, nod: 12 },
      { at: 2.75, nod: 1 },
    ],
  },
  tieRound: {
    length: 2.8,
    keys: [
      { at: 0, haste: 2, look: 'table', nod: -6, browL: 0.4, browR: 0.4, prop: 1 },
      { at: 0.45, haste: 1.8, look: 'player', free: OFFER, tilt: 9, nod: 1, ...SMALL, browL: 0.7, browR: 0.7, smileL: 0.3, smileR: 0.35, prop: 0 },
      { at: 1.15, haste: 1.8, free: HEART, tilt: -7 },
      { at: 1.9, haste: 1.4, free: null, ...WIDE_AGAIN, tilt: 3, ...SMILE, wag: 0.6 },
    ],
  },
  // "Me?" It looks round for somebody else who could have won
  winMatch: {
    length: 6.4,
    keys: [
      { at: 0, haste: 2.1, look: 'player', ...OH, nod: -1, lean: -2, prop: 1.2, wag: 0.2 },
      { at: 0.55, haste: 1.9, free: ME, jaw: 0.2, headOut: 0.06 },
      { at: 1.05, haste: 2.1, turn: 17, tilt: -4 },
      { at: 1.5, haste: 2, turn: 0, tilt: 5, nod: 3, browTilt: -0.6 },
      { at: 2.05, haste: 1.8, both: YAY, shake: { by: [0, 0.07, 0], hz: 3.2 }, ...BEAM, jaw: 0.5, lidL: 0.72, lidR: 0.72, rise: 0.2, lean: -5, nod: -6, tilt: 4, headOut: 0, ...SMALL, prop: 0.5, wag: 1.4, swing: { rise: [0.03, 3.2], sway: [3, 1.1] } },
      { at: 3.5, haste: 1.6, shake: null, swing: null, ...HUG, ...HIDE, ...SMILE, lidL: 0.4, lidR: 0.4, nod: 12, lean: 5, rise: -0.04, prop: 0, wag: 1.2 },
      { at: 4.5, haste: 1.6, ...PEEK, ...COY, lean: 1, browL: 0.55, browR: 0.55 },
      { at: 5.4, haste: 1.3, ...DOWN, ...LET_GO, ...WIDE_AGAIN, rise: 0, lean: 0, nod: 1, tilt: 5 },
    ],
  },
  // The light sinks, and comes back for the winner
  loseMatch: {
    length: 6,
    keys: [
      { at: 0, haste: 1.8, look: 'table', nod: -3, lean: 3, browL: 0.65, browR: 0.65, browTilt: -0.8, lidL: 0.95, lidR: 0.95, frown: 0.3, smileL: 0, smileR: 0, prop: 0.8, wag: -0.2 },
      { at: 0.85, haste: 1.1, look: 'down', rise: -0.26, lean: 7, nod: 13, tilt: -7, lidL: 0.15, lidR: 0.15, shrugL: -0.07, shrugR: -0.07, prop: 0, wag: -1 },
      { at: 2.2, haste: 1.7, look: 'player', rise: 0, lean: 0, nod: 5, tilt: 8, lidL: 0.9, lidR: 0.9, browL: 0.5, browR: 0.5, browTilt: -0.4, frown: 0, ...WIDE_AGAIN, wag: 0.5 },
      { at: 2.7, haste: 1.8, both: CLAP_READY, smileL: 0.5, smileR: 0.55 },
      { at: 3.0, haste: 2.4, both: CLAPPING, shake: CLAP, ...BEAM, jaw: 0.25, nod: 1, wag: 0.9 },
      { at: 4.2, haste: 1.6, shake: null, free: OFFER, hold: null, ...SMILE, nod: 13, lean: 7, lidL: 0.5, lidR: 0.5 },
      { at: 5.1, haste: 1.4, free: null, nod: 1, lean: 0, tilt: 5, lidL: 0.78, lidR: 0.78 },
    ],
  },

  // -- about more than the last move -------------------------------------------
  robbed: {
    length: 3.1,
    keys: [
      { at: 0, haste: 2.1, look: 'table', ...OH, nod: -8, lean: 8, headOut: 0.12, prop: 0.8 },
      { at: 0.75, haste: 1.3, jaw: 0, pucker: 0.45, headOut: 0, lean: 1, rise: -0.16, nod: -3, tilt: -10, browL: 0.45, browR: 0.45, browTilt: -0.95, frown: 0.2, lidL: 0.8, lidR: 0.8, ...SMALL, wag: -0.7, prop: 0 },
      { at: 1.6, haste: 1.6, ...COY, nod: 6 },
      { at: 2.2, haste: 1.4, pucker: 0, frown: 0, rise: 0, ...WIDE_AGAIN, smileL: 0.36, smileR: 0.42, browTilt: -0.4, nod: 2, tilt: 4, wag: 0.1 },
    ],
  },
  // Sorry about that. But thank you
  snatched: {
    length: 2.3,
    keys: [
      { at: 0, haste: 1.8, look: 'player', free: LIPS, ...SMALL, nod: 5, tilt: 9, browL: 0.7, browR: 0.7, browTilt: -0.5, lidL: 0.95, lidR: 0.95, wag: 0.6 },
      { at: 0.5, ...SMILE, squint: 0.55, lidL: 0.75, lidR: 0.75 },
      { at: 1, haste: 1.6, nod: 11 },
      { at: 1.5, haste: 1.4, free: null, nod: 1, ...WIDE_AGAIN },
    ],
  },
  nervous: [
    {
      length: 3.2,
      keys: [
        { at: 0, haste: 1.4, ...PEEK, ...SMALL, lean: -3, nod: 4, browL: 0.7, browR: 0.7, browTilt: -0.8, lidL: 1.05, lidR: 1.05, pucker: 0.3, smileL: 0, smileR: 0, wag: -0.3, prop: 0.7 },
        { at: 1.5, haste: 1.8, tilt: -8 },
        { at: 2.4, haste: 1.3, ...DOWN, ...WIDE_AGAIN, nod: 0, tilt: 0 },
      ],
    },
    {
      length: 2.8,
      keys: [
        { at: 0, haste: 1.4, free: BY_ITSELF, drum: 0.7, ...SMALL, lean: 6, rise: -0.08, nod: -3, browL: 0.7, browR: 0.7, browTilt: -0.8, lidL: 1.02, lidR: 1.02, pucker: 0.4, smileL: 0, smileR: 0, wag: -0.3, prop: 0.8 },
        { at: 1.5, haste: 1.7, tilt: -8, drum: 0.4 },
        { at: 2.3, haste: 1.2, drum: 0 },
      ],
    },
  ],
  // Breathes out, and all the light comes back
  relieved: {
    length: 2.6,
    keys: [
      { at: 0, haste: 1.6, look: 'table', rise: 0.14, shrugL: 0.24, shrugR: 0.24, nod: -6, browL: 0.8, browR: 0.8, lidL: 1.05, lidR: 1.05, free: HEART },
      { at: 0.5, haste: 1.1, rise: -0.14, shrugL: -0.06, shrugR: -0.06, nod: 8, lidL: 0, lidR: 0, browL: 0.4, browR: 0.4, browTilt: -0.5, pucker: 0.7, wag: 0.6 },
      { at: 1.3, haste: 1.6, look: 'player', ...SMILE, rise: 0, ...WIDE_AGAIN, nod: 3, tilt: 8, lidL: 0.8, lidR: 0.8 },
      { at: 1.9, haste: 1.2, free: null },
    ],
  },
  // It should not smile. It does, behind the cards
  gloat: {
    length: 2.4,
    keys: [
      { at: 0, haste: 1.6, ...PEEK, look: 'table', nod: -2, smileL: 0.4, smileR: 0.6, squint: 0.4, ...SMALL, wag: 0.6 },
      { at: 0.8, haste: 1.6, look: 'player', nod: 6, tilt: 8, browL: 0.5, browR: 0.5 },
      { at: 1.7, haste: 1.3, ...DOWN, ...WIDE_AGAIN, nod: 0 },
    ],
  },
  respect: {
    length: 3,
    keys: [
      { at: 0, haste: 2, look: 'table', ...OH, nod: -7, lean: 6, headOut: 0.1, prop: 1 },
      { at: 0.7, haste: 1.8, look: 'player', both: CLAP_READY, ...BEAM, jaw: 0.25, lidL: 0.8, lidR: 0.8, nod: 0, lean: -1, headOut: 0, tilt: 7, prop: 0, wag: 0.9 },
      { at: 0.95, haste: 2.4, both: CLAPPING, shake: CLAP },
      { at: 1.9, haste: 1.6, shake: null, both: null, ...SMILE, nod: 11, lean: 4 },
      { at: 2.5, haste: 1.4, nod: 0, lean: 0 },
    ],
  },
};

/** Between moves, when nobody asks anything of it. */
export const SHY_HABITS: readonly Clip[] = [
  // Counts its cards, peeps over them, and is caught
  {
    length: 4,
    keys: [
      { at: 0, haste: 1.2, look: 'cards', nod: -4, tilt: 5 },
      { at: 0.9, haste: 1.3, ...PEEK, look: 'player', nod: 5, lidL: 0.95, lidR: 0.95, browL: 0.4, browR: 0.4 },
      { at: 2.1, haste: 1.8, look: 'down', nod: 7, smileL: 0.5, smileR: 0.55, lidL: 0.6, lidR: 0.6, wag: 0.6 },
      { at: 3, haste: 1.2, ...DOWN, look: null, nod: 0 },
    ],
  },
  // Watches a colour run over its finger tips
  {
    length: 4.4,
    keys: [
      { at: 0, haste: 1.1, free: { ...HELLO, at: [0.62, 1.05, 1.7], fingers: [-0.45, 0.6, 0.65], palm: [-0.2, 0.75, -0.65], shape: 'relaxed' }, look: 'down', nod: -2, tilt: 8, lidL: 0.8, lidR: 0.8, wag: 0.7, prop: 0.5 },
      { at: 1.6, tilt: -6, smileL: 0.35, smileR: 0.4 },
      { at: 3.2, haste: 1.1, free: null, look: null, nod: 0, tilt: 2 },
    ],
  },
  // Rests its cheek and looks at the lamps
  {
    length: 5,
    keys: [
      { at: 0, haste: 1, free: CHEEK, look: 'up', tilt: -9, sway: -3, lean: 4, nod: -3, lidL: 0.85, lidR: 0.85, smileL: 0.3, smileR: 0.34, wag: 0.4 },
      { at: 3.6, haste: 1.2, free: null, look: null, tilt: 2, sway: 0, lean: 0, nod: 0 },
    ],
  },
];
