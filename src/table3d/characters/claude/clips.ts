// How Claude behaves: attentive, warm, a little shy about winning, and
// honestly pleased when the other side plays well. What he does not have of
// his own comes from android/clips.ts. The ember follows the wag channel.

import type { Mood, Reaction } from '../../contract';
import { ANDROID_MOODS, ANDROID_THINKING, touching } from '../android/clips';
import { CLAP, GESTURES } from '../android/poses';
import type { ChannelValues, Clip, HandPose, Key } from '../rig/pose';

const { heart: HEART, heartLow, offer: OFFER } = GESTURES;
/** The ember between both hands; with cards only the free one. */
const HUG = { free: HEART, hold: heartLow } as const satisfies Pick<Key, 'free' | 'hold'>;
/** On the way from there up into the air: first apart, or the elbows whip round. */
const OPENED: HandPose = { at: [1.85, 2.1, 1.6], fingers: [0.2, 0.95, 0.25], palm: [-0.5, 0.1, 0.85], shape: 'open', elbow: 0.3 };
/** "Perfetto!", held out to the player. */
const PERFECT: HandPose = { at: [1.2, 2.3, 2.05], fingers: [0.1, 1, 0.15], palm: [-0.3, 0, 1], shape: 'ring', elbow: 0.15 };

// His head is much wider than the one the kit's places are made for: there the finger went into the glass
const MUSE: HandPose = { ...GESTURES.muse, at: [0.62, -0.2, 0.9] };
const TEMPLE: HandPose = { ...GESTURES.temple, at: [0.97, 0.4, 0.56] };
const CHEEK: HandPose = { ...GESTURES.cheek, at: [1.0, -0.72, 0.72] };

const GIGGLE = { rise: [0.022, 4.6], nod: [1.6, 4.6], shrugL: [0.02, 4.6], shrugR: [0.02, 4.6] } as const;
/** With an open mouth; once it closes, GLOW, or the smile becomes a grin. The brows come down again after an OH. */
const BEAM = { smileL: 0.85, smileR: 0.88, squint: 0.8, lidLow: 0.75, frown: 0, browL: 0.35, browR: 0.38, browTilt: -0.2 } as const;
const GLOW = { smileL: 0.58, smileR: 0.64, squint: 0.4, lidLow: 0.42 } as const;
const OH = { lidL: 1.14, lidR: 1.14, browL: 1, browR: 1, pucker: 0.3, jaw: 0.42, pupil: 1.2, nod: -7 } as const;

/** At most a little hurt where others are cross, and never above anybody. */
export const CLAUDE_MOODS: Partial<Record<Mood, ChannelValues>> = {
  ...ANDROID_MOODS,
  smug: { ...ANDROID_MOODS.smug, smileL: 0.3, smileR: 0.46, lidL: 0.68, lidR: 0.64 },
  angry: { ...ANDROID_MOODS.angry, frown: 0.32, sneer: 0, browL: -0.15, browR: -0.05, browTilt: 0.3, lidTilt: 0.15, lean: -2, tilt: -6 },
  focused: { ...ANDROID_MOODS.focused, browL: 0, browR: 0.22, browTilt: 0.05, lidTilt: 0 },
};

/** Curious rather than worried; he leans in to see the cards on the table better, and then has it. */
export const PONDER: readonly Clip[] = [
  {
    length: 9,
    keys: [
      { at: 0, haste: 1.6, free: MUSE, look: 'cards', nod: -9, tilt: 9, lean: 1, lidL: 0.86, lidR: 0.9, browL: 0.05, browR: 0.5, smileL: -0.16, smileR: -0.2, wag: 0.65, prop: 0.4 },
      { at: 1.1, haste: 2.3, turn: 5, tilt: 6 },
      { at: 1.8, turn: -3, browL: 0.25 },
      { at: 2.7, haste: 1.9, look: 'table', turn: 0, lean: 9, headOut: 0.14, nod: -11, tilt: -7, browL: 0.4, browR: 0.4, prop: 0.8 },
      { at: 4.5, haste: 1.8, look: 'up', lean: -4, nod: -3, headOut: 0, tilt: 12, pucker: 0.45, lidL: 0.98, lidR: 0.98, browR: 0.7, prop: 1 },
      { at: 7, haste: 2.1, look: 'cards', lean: 1, nod: -9, tilt: 4, pucker: 0, browL: 0.7, browR: 0.75, smileL: 0.25, smileR: 0.32, wag: 0.95, prop: 0.2 },
    ],
  },
  touching(ANDROID_THINKING.temple, TEMPLE),
];

export const CLAUDE_CLIPS: Partial<Record<Reaction, Clip>> = {
  // Hand on the ember, a bow, and a smile that comes up with the head
  greet: {
    length: 3,
    keys: [
      { at: 0, haste: 2, look: 'player', browL: 0.7, browR: 0.7, lidL: 0.95, lidR: 0.95, nod: -4, free: HEART, prop: 0.8, wag: 0.5 },
      { at: 0.5, haste: 1.6, lean: 11, nod: 12, lidL: 0.45, lidR: 0.45, smileL: 0.45, smileR: 0.45, prop: 0, wag: 0.9 },
      { at: 1.15, haste: 1.9, lean: 0, nod: -3, tilt: 8, lidL: 0.8, lidR: 0.8, ...GLOW, browL: 0.4, browR: 0.45, wag: 0.7 },
      { at: 2.2, haste: 1.3, free: null, nod: 0, tilt: 4 },
    ],
  },
  // Surprised by himself first
  scopa: {
    length: 3.7,
    keys: [
      { at: 0, haste: 2.2, look: 'table', ...OH, lean: 8, headOut: 0.1, rise: -0.06, prop: 1.2 },
      { at: 0.5, haste: 1.8, look: 'player', both: GESTURES.high, wave: { degrees: 11, hz: 2.6 }, rise: 0.3, lean: -9, headOut: 0, nod: -9, jaw: 0.8, pucker: 0, ...BEAM, lidL: 0.75, lidR: 0.75, prop: 0, wag: 1.2,
        fan: [0.3, 1.0, -0.2], swing: { sway: [4, 1.3] } },
      { at: 1.75, haste: 1.6, ...HUG, wave: null, rise: 0.04, lean: 4, nod: 8, tilt: 8, jaw: 0.2, lidL: 0.55, lidR: 0.55, wag: 0.9, fan: [0, 0, 0], swing: GIGGLE },
      { at: 2.9, haste: 1.4, both: null, swing: null, ...GLOW, jaw: 0, nod: 0, lean: 0, lidL: 0.72, lidR: 0.72 },
    ],
  },
  setteBello: {
    length: 2.8,
    keys: [
      { at: 0, haste: 2.1, look: 'table', ...OH, lean: 9, headOut: 0.12, prop: 1.2 },
      { at: 0.6, haste: 1.8, look: 'player', free: HEART, ...BEAM, lidL: 0.7, lidR: 0.7, pucker: 0, jaw: 0.25, nod: -4, lean: -3, headOut: 0, rise: 0.12, tilt: 10, wag: 1.2, prop: 0 },
      { at: 2, haste: 1.4, free: null, ...GLOW, jaw: 0, rise: 0 },
    ],
  },
  capture: {
    length: 1.8,
    keys: [
      { at: 0, haste: 2, look: 'table', lean: 6, nod: -9, browL: 0.5, browR: 0.5, prop: 0.6 },
      { at: 0.3, haste: 2.2, look: 'player', tilt: 9, lean: -3, nod: -5, rise: 0.1, prop: 0 },
      { at: 0.55, ...GLOW, wag: 0.9 },
      { at: 1.2, haste: 1.4, tilt: 4, nod: 0, rise: 0 },
    ],
  },
  oppBigCapture: {
    length: 2.6,
    keys: [
      { at: 0, haste: 2.2, look: 'table', lean: 9, headOut: 0.12, ...OH, prop: 1.1 },
      { at: 0.7, haste: 1.8, look: 'player', nod: 0, lean: -2, headOut: 0, jaw: 0, pucker: 0, smileL: 0.52, smileR: 0.58, tilt: 9, free: OFFER, lidL: 0.75, lidR: 0.75, browL: 0.5, browR: 0.5, wag: 0.4, prop: 0 },
      { at: 1.15, nod: 10 },
      { at: 1.6, nod: 0 },
      { at: 1.9, haste: 1.3, free: null },
    ],
  },
  // Your scopa: "oh!", and then he is happier about it than you are
  oppScopa: {
    length: 3.8,
    keys: [
      { at: 0, haste: 2.3, look: 'table', lean: 9, headOut: 0.14, ...OH, prop: 1.2, shrugL: 0.08, shrugR: 0.08 },
      { at: 0.75, haste: 1.9, look: 'player', free: PERFECT, shake: { by: [0, 0.13, 0.06], hz: 2.2 }, lean: -5, headOut: 0, rise: 0.18, nod: -5, tilt: 8, jaw: 0.55, pucker: 0, ...BEAM, lidL: 0.75, lidR: 0.75,
        prop: 0, wag: 1.1, shrugL: 0, shrugR: 0, swing: { sway: [3.5, 1.1] } },
      { at: 2.1, haste: 1.6, shake: null, swing: null, free: HEART, rise: 0, lean: 10, nod: 12, jaw: 0, ...GLOW, lidL: 0.5, lidR: 0.5 },
      { at: 2.85, haste: 1.8, lean: 0, nod: 0, tilt: 5, lidL: 0.75, lidR: 0.75 },
      { at: 3.2, haste: 1.3, free: null },
    ],
  },
  oppSetteBello: {
    length: 2.7,
    keys: [
      { at: 0, haste: 2.2, look: 'table', ...OH, lean: 8, headOut: 0.13, prop: 1.1 },
      { at: 0.65, haste: 1.8, look: 'player', free: PERFECT, lean: 0, headOut: 0, jaw: 0, pucker: 0, smileL: 0.56, smileR: 0.62, browL: 0.5, browR: 0.5, browTilt: -0.4, lidL: 0.75, lidR: 0.75, tilt: 9, nod: 5, prop: 0, wag: 0.6 },
      { at: 1.85, haste: 1.3, free: null, nod: 0, browTilt: 0 },
    ],
  },
  // Patience itself: rests his cheek, then shows politely that it is your turn
  impatient: {
    length: 4,
    keys: [
      { at: 0, haste: 1.2, free: CHEEK, tilt: -9, sway: -4, lean: 5, look: 'player', smileL: 0.45, smileR: 0.5, lidL: 0.6, lidR: 0.6 },
      { at: 1.8, haste: 1.7, free: OFFER, tilt: 6, sway: 0, look: 'table', browL: 0.6, browR: 0.6, lidL: 0.8, lidR: 0.8 },
      { at: 2.5, haste: 2, look: 'player', nod: 6 },
      { at: 2.95, nod: 0 },
      { at: 3.3, haste: 1.3, free: null, lean: 0 },
    ],
  },
  // Ticklish
  poked: {
    length: 2.5,
    keys: [
      { at: 0, haste: 2.7, look: 'player', lean: -10, rise: 0.12, headOut: -0.1, ...OH, shrugL: 0.16, shrugR: 0.16, prop: 1.2, wag: 0.4 },
      { at: 0.55, haste: 1.9, ...BEAM, lidL: 0.6, lidR: 0.6, pucker: 0, jaw: 0.35, lean: 2, rise: 0, headOut: 0, nod: 5, tilt: -8, prop: 0, wag: 1.1, free: HEART, shrugL: 0.05, shrugR: 0.05, swing: GIGGLE },
      { at: 1.65, haste: 1.4, free: null, swing: null, jaw: 0, ...GLOW, shrugL: 0, shrugR: 0, nod: 0, tilt: 4 },
    ],
  },
  loseRound: {
    length: 3.3,
    keys: [
      { at: 0, haste: 1.6, look: 'table', nod: 8, lean: 5, rise: -0.1, browL: 0.4, browR: 0.4, browTilt: -0.7, lidL: 0.55, lidR: 0.55, frown: 0.35, smileL: 0, smileR: 0, wag: -0.6 },
      { at: 1.2, haste: 1.9, look: 'player', nod: 0, lean: 1, rise: 0, tilt: 9, browTilt: -0.3, frown: 0, smileL: 0.5, smileR: 0.55, lidL: 0.75, lidR: 0.75, wag: 0.3 },
      { at: 1.7, haste: 1.8, free: OFFER, nod: 10 },
      { at: 2.15, nod: 0 },
      { at: 2.6, haste: 1.3, free: null },
    ],
  },
  // "Who, me?"
  winMatch: {
    length: 5.6,
    keys: [
      { at: 0, haste: 2.1, look: 'player', ...HUG, ...OH, headOut: 0.08, rise: -0.05, prop: 1.2 },
      { at: 0.8, haste: 1.6, both: OPENED },
      { at: 0.98, haste: 1.7, both: GESTURES.high, wave: { degrees: 12, hz: 2.4 }, rise: 0.34, lean: -10, nod: -11, headOut: 0, jaw: 0.85, pucker: 0, ...BEAM, lidL: 0.7, lidR: 0.7, prop: 0, wag: 1.2,
        fan: [0.3, 1.0, -0.2], swing: { sway: [5, 1.2] } },
      { at: 2.35, haste: 1.8, wave: null, both: GESTURES.clapReady, rise: 0.08, lean: -3, nod: -3, jaw: 0.4, fan: [0, 0, 0], swing: GIGGLE },
      { at: 2.65, haste: 2.4, both: GESTURES.clap, shake: CLAP },
      { at: 3.75, haste: 1.6, shake: null, swing: null, ...HUG, ...GLOW, lean: 12, nod: 12, jaw: 0, rise: 0, lidL: 0.45, lidR: 0.45 },
      { at: 4.7, haste: 1.8, both: null, lean: 0, nod: -2, tilt: 8, lidL: 0.75, lidR: 0.75 },
    ],
  },
  // A sigh that nearly blows the ember out, and then applause for you
  loseMatch: {
    length: 5.8,
    keys: [
      { at: 0, haste: 1.9, look: 'table', nod: 5, lean: 4, browL: 0.7, browR: 0.7, browTilt: -0.7, lidL: 0.85, lidR: 0.85, frown: 0.4, smileL: 0, smileR: 0, wag: -0.4, prop: 0.8 },
      { at: 0.8, haste: 1.2, rise: -0.22, nod: 15, lidL: 0.12, lidR: 0.12, shrugL: -0.05, shrugR: -0.05, wag: -1, prop: 0 },
      { at: 2.0, haste: 2, look: 'player', rise: 0.05, nod: -2, lean: 0, tilt: 8, browTilt: -0.2, frown: 0, smileL: 0.52, smileR: 0.58, browL: 0.4, browR: 0.4, lidL: 0.8, lidR: 0.8, wag: 0.8, shrugL: 0, shrugR: 0 },
      { at: 2.45, haste: 1.8, both: GESTURES.clapReady },
      { at: 2.75, haste: 2.4, both: GESTURES.clap, shake: CLAP, ...BEAM, squint: 0.5, jaw: 0.25 },
      { at: 4.0, haste: 1.6, shake: null, ...HUG, ...GLOW, lean: 11, nod: 12, jaw: 0, lidL: 0.45, lidR: 0.45 },
      { at: 4.95, haste: 1.6, both: null, lean: 0, nod: 0, tilt: 5, lidL: 0.75, lidR: 0.75 },
    ],
  },
};
