// How OpenRouter behaves: never alone. There is always somebody in there who
// has just said something, so it nods to nobody in particular, glances aside,
// talks with its hands, and laughs with the whole body. The channels `wag`
// (the light in the chest) and `prop` (something is being worked out: the
// ring at the temple, and here the lights in the mane) are those of all
// androids (android/clips.ts); `prop2` going up means that the next voice
// answers (Voices.ts), and `prop3` that there is cause for complaint.

import type { Act, Mood } from '../../contract';
import { ANDROID_MOODS } from '../android/clips';
import { CLAP, GESTURES } from '../android/poses';
import type { ChannelValues, Clip, HandPose, Key } from '../rig/pose';
import type { Takes } from '../rig/Repertoire';

// The head is a little broader than the average one, and has a mane
/** The hand behind the ear: speak up, all of you! */
const LISTEN: HandPose = { at: [1.08, -0.12, 0.2], frame: 'head', fingers: [0.02, 0.98, -0.05], palm: [-0.5, 0, 0.86], shape: 'flat', elbow: 0.35 };
/** The mane is put in order. */
const COMB: HandPose = { at: [0.6, 1.4, 0.4], frame: 'head', fingers: [-0.62, 0.42, -0.66], palm: [-0.3, -0.86, -0.42], shape: 'relaxed', elbow: 0.75 };
const COMBED: HandPose = { at: [1.12, 0.5, 0.0], frame: 'head', fingers: [-0.35, 0.55, -0.76], palm: [-0.9, -0.3, 0.05], shape: 'relaxed', elbow: 0.7 };
/** The head between both hands, clear of the cables. */
const TEMPLES: HandPose = { at: [0.99, -0.02, 0.36], frame: 'head', fingers: [-0.1, 0.97, -0.22], palm: [-1, -0.05, -0.1], shape: 'relaxed', elbow: 0.6 };
/** The way to the head and back leads round the outside: straight from the table a hand would cross the face, and the elbow whip up. */
const ROUND: HandPose = { at: [1.95, 2.35, 1.5], fingers: [0.05, 0.95, 0.3], palm: [-0.95, 0, 0.1], shape: 'open', elbow: 0.45 };
const HELLO: HandPose = { at: [1.65, 3.2, 1.45], fingers: [0.16, 1, 0], palm: [-0.1, 0, 1], shape: 'open', elbow: 0.2 };
/** Open hands: "on the one hand", "on the other". */
const WEIGH: HandPose = { at: [1.35, 1.45, 2.05], fingers: [0.3, 0.2, 1], palm: [-0.2, 1, 0.1], shape: 'flat', elbow: 0.1 };
const WEIGH_MORE: HandPose = { at: [0.7, 1.6, 2.15], fingers: [0.05, 0.25, 1], palm: [-0.1, 1, 0.15], shape: 'flat', elbow: 0.2 };
/** "Look at that!" */
const BEHOLD: HandPose = { at: [1.75, 1.8, 2.0], fingers: [0.6, 0.35, 0.7], palm: [-0.2, 1, 0.3], shape: 'open', elbow: 0.25 };
/** "But what are you doing?" Beside the shoulder and from the side: there one sees that the finger tips meet. */
const MA: HandPose = { at: [1.75, 2.35, 1.5], fingers: [0.5, 0.85, 0.1], palm: [-0.8, 0.5, -0.2], shape: 'purse', elbow: 0.1 };
/** Points into the air: that voice there had the idea. */
const THERE: HandPose = { at: [1.55, 3.0, 1.55], fingers: [0.35, 0.92, 0.15], palm: [-0.2, -0.2, 1], shape: 'point', elbow: 0.25 };
/** Arms wide: all of us! */
const ALL_OF_US: HandPose = { at: [2.2, 2.75, 1.3], fingers: [0.72, 0.68, 0.15], palm: [-0.15, 0.35, 1], shape: 'open', elbow: 0.4 };
/** Fists that cheer. */
const CHEER: HandPose = { at: [1.6, 3.15, 1.35], fingers: [-0.1, 0.98, 0.1], palm: [-0.7, 0, 0.7], shape: 'fist', elbow: 0.3 };
/** "Quiet back there!" */
const HUSH: HandPose = { at: [1.2, 1.55, 1.95], fingers: [-0.2, 0.15, 1], palm: [0, -1, 0.15], shape: 'flat', elbow: 0.4 };
/** Over the shoulder: "those behind me." */
const BEHIND: HandPose = { at: [1.75, 2.75, 0.75], fingers: [0.25, 0.8, -0.55], palm: [-0.5, 0.3, 0.8], shape: 'relaxed', elbow: 0.35 };

/** Laughter shakes everything. */
const LAUGH = { rise: [0.045, 3.9], nod: [2.6, 3.9], shrugL: [0.05, 3.9], shrugR: [0.05, 3.9], sway: [2.2, 1.95] } as const;
/** Lips that say something to somebody else. */
const MURMUR = { jaw: [0.13, 4.3] } as const;

/** With an open mouth only; once it closes, WARM. */
const BEAM = { smileL: 0.7, smileR: 0.86, sneer: 0.45, squint: 0.65, lidLow: 0.6, frown: 0, browL: 0.35, browR: 0.4, browTilt: -0.15 } as const;
const WARM = { smileL: 0.46, smileR: 0.68, sneer: 0, squint: 0.35, lidLow: 0.38 } as const;
const OH = { lidL: 1.12, lidR: 1.12, browL: 1, browR: 1, jaw: 0.4, pucker: 0.25 } as const;

/** `resting` smiles on one side: moods that do not take it away again. */
const NO_SMILE = { smileL: -0.2, smileR: -0.42 } as const;

export const MOODS: Partial<Record<Mood, ChannelValues>> = {
  ...ANDROID_MOODS,
  happy: { smileL: 0.42, smileR: 0.24, squint: 0.2, lidLow: 0.2, browL: 0.3, browR: 0.12, browTilt: -0.15, tilt: 8, lean: -2, rise: 0.15, nod: -2, wag: 0.7, shrugL: 0.05, shrugR: 0.05 },
  // Who, us? Both brows up, and a shoulder
  smug: { smileL: 0.3, smileR: 0.16, lidL: 0.68, lidR: 0.64, lidLow: 0.3, browL: 0.8, browR: 0.35, browTilt: -0.2, lean: -9, nod: -6, turn: 8, tilt: -9, shrugL: 0.02, shrugR: 0.14, wag: 0.6 },
  worried: { ...NO_SMILE, frown: 0.34, pucker: 0.15, browL: 0.5, browR: 0.35, browTilt: -0.85, lidL: 1, lidR: 1, lidTilt: -0.3, lean: -4, headOut: -0.06, nod: -1, tilt: -9, shrugL: 0.24, shrugR: 0.24, wag: -0.3, prop: 0.55 },
  sad: { ...NO_SMILE, frown: 0.42, browL: 0.2, browR: 0.05, browTilt: -0.9, lidL: 0.55, lidR: 0.55, lidTilt: -0.4, lean: 10, rise: -0.27, nod: 8, tilt: 7, shrugL: -0.12, shrugR: -0.12, wag: -0.85 },
  // Well, really! Indignant, not evil: brows up, cheeks full of air. What the hands think of it is in COMPLAINTS
  angry: { ...NO_SMILE, frown: 0.42, sneer: 0, puff: 1, pucker: 0.35, browL: 0.6, browR: 0.42, browTilt: 0.24, lidL: 0.9, lidR: 0.86, lidTilt: 0.08, lidLow: 0.15, lean: -5, rise: 0.1, headOut: -0.04, nod: -5, turn: -9, tilt: 7, shrugL: 0.2, shrugR: 0.2, wag: 0.5, prop3: 1 },
  focused: { ...NO_SMILE, browL: 0.35, browR: -0.35, browTilt: 0.35, lidL: 0.78, lidR: 0.72, lidLow: 0.2, lean: 14, headOut: 0.18, nod: -4, tilt: -10, turn: 5, wag: 0.2, prop: 0.8 },
};

/** Between two moves, now and then: another one has just answered. */
export const ASIDES: readonly Clip[] = [
  // "Mhm." "Mhm!"
  {
    length: 1.9,
    keys: [
      { at: 0, haste: 1.9, look: 'away', tilt: 7, browL: 0.4, browR: 0.45, prop2: 1 },
      { at: 0.5, nod: 5 },
      { at: 0.75, nod: -4, prop2: 0 },
      { at: 1.0, nod: 5, smileL: 0.35, smileR: 0.6 },
      { at: 1.3, nod: -3 },
    ],
  },
  // Listens up into the air, and is not sure about that
  {
    length: 2,
    keys: [
      { at: 0, haste: 1.8, look: 'up', tilt: -9, browL: 0.7, browR: 0.1, pucker: 0.3, prop2: 1 },
      { at: 0.9, swing: { turn: [4, 2.1] }, prop2: 0 },
      { at: 1.5, swing: null, pucker: 0, smileR: 0.6 },
    ],
  },
  // Says something over its shoulder
  {
    length: 1.9,
    keys: [
      { at: 0, haste: 1.9, look: 'away', tilt: -5, lean: -2, browR: 0.5, prop2: 1 },
      { at: 0.35, swing: MURMUR, jaw: 0.14 },
      { at: 1.2, swing: null, jaw: 0, look: 'player', smileL: 0.3, smileR: 0.62, tilt: 5, prop2: 0 },
    ],
  },
];

/** The same while it is cross: somebody has to be told. */
export const COMPLAINTS: readonly Clip[] = [
  // "But I ask you!"
  {
    length: 2.2,
    keys: [
      { at: 0, haste: 1.9, look: 'player', free: MA, shake: { by: [0, 0.09, 0.05], hz: 2.8 }, puff: 0, pucker: 0, jaw: 0.14, swing: MURMUR, lean: 3, browL: 0.8, browR: 0.6, browTilt: 0.1, tilt: -7 },
      { at: 1.15, haste: 1.8, look: 'away', shake: null, free: BEHIND, tilt: 6, prop2: 1 },
      { at: 1.8, haste: 1.4, swing: null, jaw: 0, free: null, prop2: 0 },
    ],
  },
  // Lets the air out, shows an empty hand and takes a new breath
  {
    length: 2.2,
    keys: [
      { at: 0, haste: 1.8, look: 'table', free: WEIGH, puff: 0, pucker: 0.7, rise: -0.05, shrugL: 0.02, shrugR: 0.02, nod: 3 },
      { at: 0.7, haste: 1.9, look: 'player', free: BEHOLD, pucker: 0.1, browL: 0.85, browR: 0.7, browTilt: 0, tilt: -6, nod: -4, swing: { turn: [5, 1.9] } },
      { at: 1.6, haste: 1.4, swing: null, free: null },
    ],
  },
];

const AWAKE = { lidL: 0.86, lidR: 0.86, smileL: 0, smileR: 0.2 } as const;

export const THINKING: readonly Clip[] = [
  // Asks around, with a hand behind the ear
  {
    length: 8,
    keys: [
      { at: 0, haste: 1.6, free: LISTEN, look: 'cards', nod: -8, tilt: -7, lean: 2, ...AWAKE, browL: 0.35, browR: 0.1, wag: 0.55, prop: 1, prop2: 0 },
      { at: 1.5, haste: 2.2, look: 'up', nod: -3, turn: 7, tilt: 7, browL: 0.6, browR: 0.6, lidL: 0.95, lidR: 0.95, prop2: 1 },
      { at: 2.3, nod: 5 },
      { at: 2.6, nod: -3, prop2: 0 },
      { at: 3.2, haste: 2.3, look: 'table', turn: -5, nod: -9, lean: 7, headOut: 0.1, tilt: -4, browL: 0.2, browR: 0.2, prop2: 1 },
      { at: 4.6, swing: { turn: [5, 2] }, pucker: 0.35, prop2: 0 },
      { at: 5.3, swing: null, look: 'up', turn: -7, nod: -3, lean: -2, headOut: 0, tilt: 9, pucker: 0, prop2: 1 },
      { at: 6.4, haste: 2, look: 'cards', turn: 0, nod: -6, tilt: 3, browL: 0.7, browR: 0.75, smileL: 0.3, smileR: 0.6, prop2: 0 },
    ],
  },
  // On the one hand, on the other, and all of it half aloud
  {
    length: 7.2,
    keys: [
      { at: 0, haste: 1.7, free: WEIGH, look: 'cards', nod: -8, tilt: 7, lean: 3, ...AWAKE, browL: 0.5, browR: 0.1, wag: 0.55, prop: 0.9, jaw: 0.1, swing: MURMUR, prop2: 1 },
      { at: 1.5, haste: 1.9, free: WEIGH_MORE, look: 'table', nod: -9, tilt: -7, browL: 0.1, browR: 0.55, prop2: 0 },
      { at: 3, free: WEIGH, tilt: 6, look: 'cards', prop2: 1 },
      { at: 4.1, haste: 1.7, swing: null, jaw: 0, free: { ...GESTURES.chin, at: [0.09, -0.85, 0.9] }, look: 'up', nod: -2, tilt: -8, lean: 0, pucker: 0.35, browL: 0.55, browR: 0.6, lidL: 0.96, lidR: 0.96, prop: 1.1, prop2: 0 },
      { at: 5.8, haste: 1.8, free: WEIGH, look: 'cards', nod: -8, pucker: 0, tilt: 4, prop2: 1 },
    ],
  },
];

/** Ends with a look round: well done, all of you. */
const THANKS = (at: number): Key[] => [
  { at, haste: 2.1, look: 'away', nod: 6, tilt: 5, ...WARM, prop2: 1 },
  { at: at + 0.35, nod: -4, prop2: 0 },
];

export const CLIPS: Partial<Record<Act, Takes>> = {
  // Waves, tells the others who is here, and is all there
  greet: {
    length: 3.3,
    keys: [
      { at: 0, haste: 2.2, look: 'player', nod: -6, browL: 0.9, browR: 0.9, lidL: 1, lidR: 1, free: HELLO, wave: { degrees: 17, hz: 2.3 }, prop: 0.7, wag: 0.5 },
      { at: 0.22, haste: 1.9, jaw: 0.35, ...BEAM, rise: 0.12, tilt: 9, nod: 0, prop: 0, wag: 0.9 },
      { at: 1.1, haste: 2.2, wave: null, look: 'away', jaw: 0.12, ...WARM, tilt: -6, nod: 5, prop2: 1, swing: MURMUR, free: { ...HELLO, at: [1.5, 2.6, 1.7] } },
      { at: 1.75, haste: 2, look: 'player', free: GESTURES.offer, swing: null, jaw: 0, nod: 10, tilt: 6, rise: 0.04, prop2: 0 },
      { at: 2.25, nod: -1 },
      { at: 2.6, haste: 1.3, free: null },
    ],
  },
  yourTurn: {
    length: 1.6,
    keys: [
      { at: 0, haste: 2.1, look: 'player', free: WEIGH, nod: -6, tilt: 6, browL: 0.7, browR: 0.6 },
      { at: 0.24, nod: 8, ...WARM },
      { at: 0.55, nod: -2, tilt: -4 },
      { at: 1.1, haste: 1.3, free: null },
    ],
  },
  capture: [
    {
      length: 2,
      keys: [
        { at: 0, haste: 2.1, look: 'table', nod: -7, lean: 5, browL: 0.5, browR: 0.4 },
        { at: 0.3, haste: 2, look: 'player', free: GESTURES.ring, rise: 0.12, lean: -4, nod: -5, tilt: 8, ...WARM, browL: 0.7, wag: 0.8 },
        ...THANKS(0.95),
        { at: 1.6, haste: 1.3, free: null, rise: 0, nod: 0 },
      ],
    },
    // "That was your idea!"
    {
      length: 2,
      keys: [
        { at: 0, haste: 2.1, look: 'table', nod: -7, lean: 4, prop: 0.6 },
        { at: 0.3, haste: 2.1, look: 'up', free: THERE, tilt: -8, nod: -4, lean: -4, ...WARM, browL: 0.7, browR: 0.6, prop: 0, prop2: 1, wag: 0.8 },
        { at: 0.85, nod: 6, prop2: 0 },
        { at: 1.15, haste: 1.8, look: 'player', nod: -3, tilt: 5, free: null },
      ],
    },
  ],
  bigCapture: {
    length: 2.6,
    keys: [
      { at: 0, haste: 2.2, look: 'table', lean: 8, nod: -6, ...OH, prop: 1 },
      { at: 0.32, haste: 1.9, look: 'player', free: BEHOLD, rise: 0.2, lean: -7, nod: -7, tilt: 8, pucker: 0, jaw: 0.42, ...BEAM, lidL: 0.75, lidR: 0.75, fan: [0.1, 0.25, 0], wag: 1, prop: 0, swing: LAUGH },
      { at: 1.25, haste: 1.8, jaw: 0, ...WARM, lean: -2, swing: null, fan: [0, 0, 0] },
      ...THANKS(1.45),
      { at: 2.1, haste: 1.3, free: null, look: 'player', rise: 0, nod: 0 },
    ],
  },
  // Up with everything; then doubled up with laughter; then thanks all round
  scopa: {
    length: 4,
    keys: [
      { at: 0, haste: 2.3, look: 'table', ...OH, lean: 9, headOut: 0.1, rise: -0.08, prop: 1.2, shrugL: 0.1, shrugR: 0.1 },
      { at: 0.4, haste: 1.9, look: 'player', both: CHEER, shake: { by: [0.03, 0.13, 0.03], hz: 3.1 }, rise: 0.36, lean: -12, headOut: 0, nod: -10, jaw: 0.55, pucker: 0, ...BEAM, lidL: 0.72, lidR: 0.72, shrugL: 0, shrugR: 0,
        prop: 0, wag: 1.2, fan: [0.3, 1.0, -0.2], swing: LAUGH },
      { at: 1.45, haste: 1.7, shake: null, both: { ...GESTURES.heartLow, elbow: 0.3 }, lean: 14, nod: 12, rise: -0.08, jaw: 0.5, lidL: 0.3, lidR: 0.3, fan: [0, 0, 0] },
      { at: 2.3, haste: 2, hold: null, free: BEHOLD, look: 'player', lean: -5, nod: -5, rise: 0.12, tilt: 9, jaw: 0.35, lidL: 0.75, lidR: 0.75, swing: null },
      { at: 2.75, haste: 2.1, jaw: 0, ...WARM },
      ...THANKS(2.9),
      { at: 3.5, haste: 1.3, look: 'player', free: null, rise: 0, lean: 0, nod: 0 },
    ],
  },
  setteBello: {
    length: 3,
    keys: [
      { at: 0, haste: 2.1, look: 'table', free: GESTURES.kiss, ...OH, jaw: 0.2, nod: -5, lean: 6, prop: 1, wag: 0.4 },
      { at: 0.42, haste: 1.9, look: 'player', lidL: 0, lidR: 0, lidLow: 0.4, pucker: 0.9, jaw: 0, nod: 5, browL: 0.5, browR: 0.5, prop: 0 },
      { at: 0.9, haste: 2.1, free: GESTURES.fling, lidL: 0.85, lidR: 0.85, pucker: 0, jaw: 0.5, ...BEAM, nod: -9, lean: -6, rise: 0.18, fan: [0.1, 0.2, 0], wag: 1.1, swing: LAUGH },
      { at: 1.75, haste: 1.8, jaw: 0, ...WARM, swing: null, free: null, fan: [0, 0, 0], rise: 0 },
      ...THANKS(1.95),
    ],
  },
  noCapture: {
    length: 1.9,
    keys: [
      { at: 0, haste: 2.1, look: 'away', prop: 0.6, prop2: 1, browL: 0.5, browR: 0.5 },
      { at: 0.35, haste: 2, look: 'player', free: GESTURES.shrug, shrugL: 0.2, shrugR: 0.26, tilt: -10, browL: 0.85, browR: 0.6, smileR: 0.5, pucker: 0.2, prop: 0, prop2: 0 },
      { at: 1.05, haste: 1.4, free: null, shrugL: 0, shrugR: 0, pucker: 0, tilt: 2 },
    ],
  },
  oppBigCapture: {
    length: 2.6,
    keys: [
      { at: 0, haste: 2.2, look: 'table', lean: 8, headOut: 0.12, ...OH, prop: 1.1 },
      { at: 0.5, haste: 2, look: 'away', headOut: 0, lean: -2, tilt: 7, jaw: 0.12, pucker: 0, swing: MURMUR, browL: 0.7, browR: 0.2, prop2: 1, prop: 0.4, free: BEHOLD },
      { at: 1.3, haste: 1.9, look: 'player', swing: null, jaw: 0, nod: 8, ...WARM, free: GESTURES.offer, prop: 0, prop2: 0 },
      { at: 1.7, nod: -2 },
      { at: 2, haste: 1.3, free: null },
    ],
  },
  // All of them talk at once; then a big hand for the player
  oppScopa: {
    length: 4.2,
    keys: [
      { at: 0, haste: 2.4, look: 'table', lean: -10, rise: 0.18, nod: -6, ...OH, jaw: 0.65, browTilt: -0.5, pupil: 0.7, prop: 1.2, wag: 0.6, fan: [0.15, 0.3, -0.2] },
      { at: 0.1, haste: 1.9, both: ROUND },
      { at: 0.34, haste: 1.7, both: TEMPLES },
      { at: 0.85, haste: 2.4, look: 'away', turn: 9, jaw: 0.25, swing: { jaw: [0.2, 5.2] }, prop2: 1 },
      { at: 1.25, turn: -11, prop2: 0 },
      { at: 1.6, turn: 5, prop2: 1 },
      { at: 1.75, haste: 1.7, both: ROUND },
      { at: 2, haste: 1.8, both: GESTURES.clapReady, look: 'player', turn: 0, swing: null, lean: -2, nod: 0, rise: 0.08, jaw: 0.35, pupil: 1, pucker: 0, ...BEAM, lidL: 0.75, lidR: 0.75, prop: 0, prop2: 0, wag: 0.8, fan: [0, 0, 0] },
      { at: 2.3, haste: 2.4, both: GESTURES.clap, shake: CLAP },
      { at: 3.2, haste: 1.6, shake: null, both: null, jaw: 0, ...WARM, nod: 9, rise: 0 },
      { at: 3.65, nod: 0 },
    ],
  },
  oppSetteBello: {
    length: 2.8,
    keys: [
      { at: 0, haste: 2.2, look: 'table', ...OH, lean: 8, headOut: 0.14, prop: 1.1, pupil: 0.75 },
      { at: 0.55, haste: 1.9, look: 'player', free: MA, shake: { by: [0, 0.08, 0.04], hz: 2.8 }, lean: 1, headOut: 0, jaw: 0.14, swing: MURMUR, pucker: 0, tilt: -9, browL: 0.8, browR: 0.2, pupil: 1, lidL: 0.7, lidR: 0.7, prop: 0.2 },
      { at: 1.5, haste: 1.9, shake: null, swing: null, jaw: 0, free: GESTURES.offer, ...WARM, tilt: 6, nod: 7, prop: 0 },
      { at: 1.95, nod: -1 },
      { at: 2.2, haste: 1.3, free: null },
    ],
  },
  // Has a chat meanwhile; then all of them look at you
  impatient: {
    length: 4.6,
    keys: [
      { at: 0, haste: 1.7, look: 'away', free: GESTURES.table, drum: 0.8, tilt: 7, lean: 3, browL: 0.4, browR: 0.4, jaw: 0.12, swing: MURMUR, prop2: 1 },
      { at: 1.0, swing: null, jaw: 0, nod: 5, smileR: 0.65, prop2: 0 },
      { at: 1.35, nod: -3 },
      { at: 1.7, haste: 1.9, look: 'up', tilt: -8, free: WEIGH, drum: 0, browL: 0.7, prop2: 1 },
      { at: 2.6, haste: 2, look: 'player', free: GESTURES.offer, tilt: 5, nod: 7, lean: 6, browL: 0.7, browR: 0.6, prop2: 0 },
      { at: 3.1, nod: -2 },
      { at: 3.8, haste: 1.3, free: null, lean: 0, nod: 0 },
    ],
  },
  // Not the hair!
  poked: {
    length: 3,
    keys: [
      { at: 0, haste: 2.7, look: 'player', lean: -11, rise: 0.14, headOut: -0.1, ...OH, pupil: 0.65, shrugL: 0.18, shrugR: 0.18, prop: 1.2, wag: 0.6, fan: [0.2, 0.15, -0.3] },
      { at: 0.3, haste: 1.9, free: ROUND },
      { at: 0.56, haste: 1.7, free: COMB, lean: 1, rise: 0, headOut: 0, tilt: -7, jaw: 0, pucker: 0.2, pupil: 1, lidL: 0.55, lidR: 0.6, browL: 0.75, browR: -0.2, shrugL: 0, shrugR: 0, prop: 0, fan: [0, 0, 0] },
      { at: 1.15, haste: 1.6, free: COMBED, pucker: 0, ...WARM },
      { at: 1.75, haste: 2, free: GESTURES.scold, wave: { degrees: 12, hz: 2.3 }, tilt: 6, nod: 3, jaw: 0.25, ...BEAM, lidL: 0.7, lidR: 0.7, wag: 0.8 },
      { at: 2.5, haste: 1.4, wave: null, free: null, jaw: 0, ...WARM, nod: 0 },
    ],
  },
  winRound: {
    length: 3.6,
    keys: [
      { at: 0, haste: 2.1, look: 'player', lean: 5, nod: 4, browL: 0.9, browR: 0.9, lidL: 1, lidR: 1, prop: 1 },
      { at: 0.24, haste: 1.9, both: ALL_OF_US, rise: 0.26, lean: -9, nod: -9, jaw: 0.55, ...BEAM, lidL: 0.72, lidR: 0.72, wag: 1, prop: 0, fan: [0.1, 0.4, 0], swing: LAUGH },
      { at: 1.2, haste: 2, hold: null, free: THERE, look: 'up', rise: 0.08, lean: -3, nod: -3, tilt: -8, jaw: 0.2, swing: null, fan: [0, 0, 0], prop2: 1 },
      { at: 1.85, haste: 2.1, look: 'away', free: { ...THERE, at: [1.1, 2.9, 1.75], fingers: [-0.15, 0.95, 0.2] }, tilt: 8, nod: 4, jaw: 0, ...WARM, prop2: 0 },
      { at: 2.5, haste: 1.7, look: 'player', free: GESTURES.offer, nod: 9, prop2: 1 },
      { at: 3, haste: 1.3, free: null, nod: 0, prop2: 0 },
    ],
  },
  loseRound: {
    length: 3.6,
    keys: [
      { at: 0, haste: 2.1, look: 'table', nod: -5, lean: -4, ...OH, jaw: 0.25, prop: 1 },
      { at: 0.5, haste: 1.7, look: 'away', free: MA, shake: { by: [0, 0.08, 0.04], hz: 2.8 }, jaw: 0.14, swing: MURMUR, pucker: 0, browL: -0.1, browR: 0.6, lidL: 0.7, lidR: 0.7, tilt: -8, smileL: 0, smileR: 0, frown: 0.3, prop: 0.3, prop2: 1 },
      { at: 1.6, haste: 1.4, shake: null, swing: null, jaw: 0, free: GESTURES.table, look: 'down', nod: 9, lean: 7, rise: -0.16, browTilt: -0.7, browL: 0.3, browR: 0.3, lidL: 0.3, lidR: 0.3, wag: -0.6, prop: 0, prop2: 0 },
      { at: 2.45, haste: 1.8, look: 'player', nod: -2, lean: 0, rise: 0, tilt: 7, lidL: 0.75, lidR: 0.75, browTilt: -0.2, frown: 0, smileL: 0.3, smileR: 0.6, wag: 0.2, free: GESTURES.offer },
      { at: 3.1, haste: 1.3, free: null },
    ],
  },
  // A roll of drums, and arms wide for all of them; then points at one after the other: yours, yours, and yours
  winMatch: {
    length: 6.4,
    keys: [
      { at: 0, haste: 2.1, look: 'table', both: GESTURES.table, drum: 1, ...OH, jaw: 0.2, lean: 11, rise: -0.1, nod: 2, prop: 1.2, wag: 0.5, shrugL: 0.16, shrugR: 0.16 },
      { at: 0.85, haste: 1.9, look: 'player', both: ALL_OF_US, drum: 0, rise: 0.36, lean: -10, nod: -10, jaw: 0.55, pucker: 0, ...BEAM, lidL: 0.7, lidR: 0.7, prop: 0, wag: 1.2, shrugL: 0, shrugR: 0, fan: [0.3, 0.7, -0.2],
        swing: { sway: [7, 1.3], tilt: [6, 1.3], rise: [0.05, 2.6] } },
      { at: 2.35, haste: 1.9, both: { ...GESTURES.heartLow, elbow: 0.3 }, lean: 13, nod: 10, rise: -0.06, jaw: 0.5, lidL: 0.3, lidR: 0.3, fan: [0, 0, 0], swing: LAUGH },
      { at: 3.2, haste: 2.1, hold: null, free: THERE, look: 'up', swing: null, lean: -4, nod: -3, rise: 0.1, tilt: -8, jaw: 0.25, lidL: 0.75, lidR: 0.75, prop2: 1 },
      { at: 3.7, look: 'away', free: { ...THERE, at: [1.1, 2.9, 1.75], fingers: [-0.15, 0.95, 0.2] }, tilt: 8, prop2: 0 },
      { at: 4.15, free: BEHIND, turn: -6, tilt: -6, prop2: 1 },
      { at: 4.65, haste: 1.8, look: 'player', turn: 0, jaw: 0, ...WARM, free: GESTURES.offer, lean: 7, nod: 11, tilt: 4, prop2: 0 },
      { at: 5.3, haste: 1.6, free: null, lean: 0, nod: -2, tilt: 7 },
    ],
  },
  // One voice after the other falls silent. Then the first one makes a joke
  loseMatch: {
    length: 6,
    keys: [
      { at: 0, haste: 2.1, look: 'table', lean: -8, nod: -5, ...OH, browTilt: -0.6, prop: 1.2 },
      { at: 0.7, haste: 1.6, look: 'away', jaw: 0.1, swing: { turn: [6, 1.5] }, pucker: 0, smileL: 0, smileR: 0, frown: 0.5, both: GESTURES.shrug, shrugL: 0.2, shrugR: 0.2, prop: 0.4 },
      { at: 1.6, haste: 1.2, swing: null, jaw: 0, both: GESTURES.table, look: 'down', lean: 13, nod: 14, rise: -0.32, browL: 0.2, browR: 0.2, lidL: 0.05, lidR: 0.05, shrugL: -0.1, shrugR: -0.1, prop: 0, wag: -1 },
      { at: 3, haste: 2, prop2: 1, lidL: 0.8, browL: 0.8, nod: 8 },
      { at: 3.45, haste: 1.9, look: 'away', lidL: 0.85, lidR: 0.85, lean: 2, nod: -3, rise: 0, browR: 0.6, browTilt: 0, frown: 0, shrugL: 0, shrugR: 0, wag: 0.4, prop2: 0 },
      { at: 3.9, haste: 1.9, hold: null, look: 'player', free: GESTURES.offer, jaw: 0.36, ...BEAM, lidL: 0.72, lidR: 0.72, tilt: 9, wag: 0.8, swing: LAUGH, prop2: 1 },
      { at: 4.6, haste: 1.7, jaw: 0, ...WARM, swing: null, nod: 11, lean: 6, prop2: 0 },
      { at: 5.2, haste: 1.4, nod: 0, lean: 0, free: null },
    ],
  },

  // -- what the moves mean ------------------------------------------------------
  // Tells everybody about it, with the hand
  robbed: {
    length: 3,
    keys: [
      { at: 0, haste: 2.2, look: 'table', ...OH, lean: 9, headOut: 0.12, nod: -4, prop: 0.6 },
      { at: 0.5, haste: 2, look: 'player', free: MA, shake: { by: [0, 0.1, 0.05], hz: 3 }, headOut: 0.04, lean: 3, jaw: 0.16, swing: MURMUR, pucker: 0, smileL: 0, smileR: 0, frown: 0.35, tilt: -9, browL: 0.85, browR: 0.3, browTilt: -0.3, lidL: 0.8, lidR: 0.8 },
      { at: 1.4, haste: 1.9, look: 'away', free: BEHOLD, shake: null, tilt: 8, browR: 0.8, prop: 0, prop2: 1 },
      { at: 2.1, haste: 1.6, look: 'player', swing: null, jaw: 0, free: null, frown: 0.05, smileL: 0.2, smileR: 0.55, tilt: 5, lean: 0, browTilt: 0, browL: 0.4, browR: 0.3, prop2: 0 },
    ],
  },
  // Everybody back there is cheering. "Quiet!" And to you: what can one do
  snatched: [
    {
      length: 2.6,
      keys: [
        { at: 0, haste: 2.1, look: 'table', lean: 5, nod: -4, browL: 0.7, browR: 0.6, lidL: 0.95, lidR: 0.95, prop: 0.7, prop2: 1, wag: 0.9 },
        { at: 0.35, haste: 2, look: 'away', free: HUSH, shake: { by: [0, 0.1, 0], hz: 2.7 }, lean: -2, turn: -8, tilt: 7, pucker: 0.5, prop: 0.3, prop2: 0 },
        { at: 1.15, haste: 1.9, look: 'player', shake: null, free: GESTURES.shrug, turn: 0, tilt: -8, pucker: 0, ...WARM, browL: 0.85, browR: 0.7, shrugL: 0.12, shrugR: 0.18, prop: 0 },
        { at: 1.95, haste: 1.4, free: null, shrugL: 0, shrugR: 0, tilt: 4 },
      ],
    },
    // Thanks the one who saw it, and winks at you
    {
      length: 2.3,
      keys: [
        { at: 0, haste: 2, look: 'up', free: THERE, tilt: -7, nod: -3, ...WARM, browL: 0.7, browR: 0.6, prop2: 1, wag: 0.8 },
        { at: 0.65, haste: 2, look: 'player', free: GESTURES.ring, nod: 5, tilt: 8, prop2: 0 },
        { at: 1.05, haste: 2, lidR: 0, browR: -0.1, squint: 0.4 },
        { at: 1.4, lidR: 0.75, nod: 0 },
        { at: 1.65, haste: 1.3, free: null },
      ],
    },
  ],
  // All of them talk at once; the hand holds them down under the table's edge, and the face says: nothing, nothing
  nervous: {
    length: 3.2,
    keys: [
      { at: 0, haste: 1.8, look: 'table', free: HUSH, shake: { by: [0.03, 0.07, 0], hz: 3 }, shrugL: 0.26, shrugR: 0.26, lean: 8, headOut: 0.1, browL: 0.75, browR: 0.6, browTilt: -0.6, lidL: 1, lidR: 1, smileL: 0, smileR: 0, pucker: 0.3, pupil: 0.8, prop: 1.1, prop2: 1 },
      { at: 0.8, haste: 2.1, look: 'away', tilt: -9, prop2: 0 },
      { at: 1.4, haste: 2, look: 'player', tilt: 7, pucker: 0, smileL: 0.3, smileR: 0.5, nod: -3, prop2: 1 },
      { at: 2.3, haste: 1.5, shake: null, free: null, shrugL: 0.1, shrugR: 0.1, headOut: 0, prop: 0.4, prop2: 0 },
    ],
  },
  // Strokes the mane back
  gloat: {
    length: 2.7,
    keys: [
      { at: 0, haste: 1.8, look: 'player', free: ROUND, nod: -5, tilt: -7, lean: -3, browL: 0.7, browR: 0 },
      { at: 0.25, haste: 1.6, free: COMB },
      { at: 0.7, haste: 1.4, free: COMBED, nod: -9, tilt: -11, lean: -8, smileL: 0.3, smileR: 0.68, lidL: 0.62, lidR: 0.56, lidLow: 0.3, wag: 0.6 },
      { at: 1.5, haste: 1.7, look: 'away', free: ROUND, nod: 4, tilt: 4, prop2: 1 },
      { at: 1.8, free: null },
      { at: 2, look: 'player', nod: -4, prop2: 0 },
    ],
  },
  // "Did you all see that?"
  respect: {
    length: 3,
    keys: [
      { at: 0, haste: 2.1, look: 'table', ...OH, lean: 8, headOut: 0.1, nod: -4 },
      { at: 0.5, haste: 2.1, look: 'away', free: BEHOLD, headOut: 0, lean: 0, tilt: 8, jaw: 0.3, pucker: 0, ...BEAM, lidL: 0.8, lidR: 0.8, wag: 0.8, prop2: 1 },
      { at: 1.15, haste: 1.9, look: 'player', free: GESTURES.ring, shake: { by: [0, 0.09, 0.05], hz: 2.4 }, tilt: -6, prop2: 0 },
      { at: 1.95, haste: 1.6, shake: null, jaw: 0, ...WARM, free: GESTURES.offer, nod: 11, lean: 5, lidL: 0.5, lidR: 0.5 },
      { at: 2.45, haste: 1.5, free: null, nod: 0, lean: 0, lidL: 0.75, lidR: 0.75 },
    ],
  },
};
