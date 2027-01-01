// How Gemini behaves: quick and light, with the head in the clouds. The
// finger that draws ideas in the air belongs to thinking and to the scopa,
// so that it goes on meaning something. Everywhere else the hands deal with
// stars: catch one on the open palm, blow it away, put it into the dome,
// turn the whole sky. And there are two in there: now and then a tiny look
// to one side, a nod, and they agree.
//
// What is not here comes from android/clips.ts, where `wag` and `prop` are
// explained. On the visor, prop animates the twinkle, wag brightens the
// stars, prop2 moves a comet across them and prop3 tints the sky.

import type { Act, Mood } from '../../contract';
import { ANDROID_CLIPS, ANDROID_MOODS, touching } from '../android/clips';
import { GESTURES } from '../android/poses';
import type { ChannelValues, Clip, HandPose, Key } from '../rig/pose';
import type { Takes } from '../rig/Repertoire';
import type { Vec3 } from '../sculpt/sdf';

/** The index finger draws at this place beside the head. */
const draw = (at: Vec3): HandPose => ({ at, touch: 'tip', fingers: [-0.08, 0.97, 0.22], palm: [-0.35, -0.2, 0.92], shape: 'point', elbow: 0.22 });
/** Points of a constellation, in the order they are joined. */
const [FIRST, SECOND, THIRD, FOURTH] = ([[1.22, 3.72, 1.75], [1.52, 4.32, 1.55], [1.98, 3.98, 1.6], [1.62, 3.42, 1.85]] as const).map((at) => draw([...at]));
/** The same, small and low, over the cards. */
const COUNTED = [draw([1.05, 2.75, 2.1]), draw([1.35, 2.85, 2.05])] as const;
/** Straight up: there! */
const THERE: HandPose = { ...draw([1.5, 4.85, 1.2]), elbow: 0.4 };

/** The palm turned up beside the chest: something may land on it. */
const palmUp = (at: Vec3): HandPose => ({ at, fingers: [0.3, 0.3, 0.9], palm: [-0.2, 0.95, -0.15], shape: 'relaxed', elbow: 0.12 });
const PALM = palmUp([1.32, 1.85, 1.95]);
/** Held out to the player. */
const GIVEN = palmUp([1.0, 1.75, 2.5]);
/** The arms wide open under the sky, not up in the air: joy that takes everything in. */
const SKY: HandPose = { at: [2.1, 2.62, 1.2], fingers: [0.72, 0.62, 0.32], palm: [-0.3, 0.6, 0.74], shape: 'open', elbow: 0.3 };
/** A star held between thumb and finger. */
const pinched = (at: Vec3): HandPose => ({ at, fingers: [-0.1, 0.98, 0.15], palm: [-0.55, 0, 0.83], shape: 'pinch', elbow: 0.2 });
const PINCHED = pinched([1.28, 3.0, 1.95]);
/** And let go. */
const RELEASED: HandPose = { at: [1.62, 3.5, 1.7], fingers: [0.3, 0.92, 0.25], palm: [-0.1, 0.25, 0.96], shape: 'open', elbow: 0.3 };
const HELLO: HandPose = { at: [1.4, 2.7, 1.75], fingers: [0.1, 1, 0.05], palm: [-0.1, 0, 1], shape: 'open', elbow: 0.12 };

/** Finger tips on the glass above the temple, and off it again. */
const AT_DOME: HandPose = { at: [0.76, 0.74, 0.37], frame: 'head', touch: 'tip', fingers: [-0.86, 0.3, -0.42], palm: [-0.2, -0.85, -0.48], shape: 'purse', elbow: 0.75 };
const BURST: HandPose = { at: [1.75, -0.6, 0.9], frame: 'head', fingers: [0.85, 0.5, 0.15], palm: [-0.25, 0.3, 0.92], shape: 'open', elbow: 0.45 };
/** The flat hand beside the dome, which it turns like a globe. */
const GLOBE: HandPose = { at: [1.06, 0.5, 0.38], frame: 'head', fingers: [-0.2, 0.93, -0.3], palm: [-1, -0.12, -0.2], shape: 'relaxed', elbow: 0.4 };
/** On the way between table and head: round the outside, or the hand crosses the face and the elbow whips up. */
const ROUND: HandPose = { at: [1.8, 2.3, 1.4], fingers: [0.05, 0.95, 0.3], palm: [-0.95, 0, 0.1], shape: 'relaxed', elbow: 0.4 };
/** Finger tips at the lips: oh! */
const LIPS: HandPose = { ...GESTURES.kiss, shape: 'relaxed' };
/** Over the lens: below the face when the head is bowed. */
const ON_LENS: HandPose = { ...GESTURES.heartLow, at: [0.17, 1.2, 0.44] };
// The kit's places at the head, moved to the surface of this one
const CHEEK: HandPose = { ...GESTURES.cheek, at: [0.84, -0.72, 0.72] };
const TEMPLE: HandPose = { ...GESTURES.temple, at: [0.745, 0.43, 0.55] };
const BROW: HandPose = { ...GESTURES.brow, at: [0.36, 0.52, 1.02] };

/** Not wider: over eyes that look down at the table it would be a fright. */
const OH = { lidL: 1, lidR: 1, browL: 1, browR: 1, jaw: 0.38, pucker: 0.35, nod: -6, pupil: 1.15 } as const;
/** With an open mouth; once it closes, GLAD, or the smile becomes a grin. */
const JOY = { smileL: 0.84, smileR: 0.8, squint: 0.7, lidLow: 0.65, frown: 0, browL: 0.4, browR: 0.45, browTilt: -0.15, lidL: 0.82, lidR: 0.82 } as const;
const GLAD = { smileL: 0.6, smileR: 0.52, squint: 0.32, lidLow: 0.36, browL: 0.4, browR: 0.3, jaw: 0 } as const;
/** Looks at what lies on the open palm. */
const AT_PALM = { look: 'down', turn: -13, tilt: -7, nod: 3 } as const satisfies Partial<Key>;

/** "What do you think?" "Yes." The eyes go first, the head follows by a hand's breadth. */
const consult = (at: number, side: 1 | -1): Key[] => [
  { at, haste: 2.6, turn: 15 * side, tilt: 7 * side, nod: 0, [side > 0 ? 'browL' : 'browR']: 0.9 },
  { at: at + 0.42, nod: 9 },
  { at: at + 0.66, nod: 0 },
  { at: at + 0.86, haste: 2.2, turn: 0, tilt: -3 * side },
];

/** Told apart by the way he sits and by the weather in the dome; the mouth is five pixels wide. */
export const GEMINI_MOODS: Partial<Record<Mood, ChannelValues>> = {
  ...ANDROID_MOODS,
  // As if to rise from the chair, and day breaks
  happy: { smileL: 0.38, smileR: 0.36, browL: 0.35, browR: 0.3, tilt: 14, lean: -5, rise: 0.26, nod: 1, lidL: 0.8, lidR: 0.8, wag: 0.7, prop3: 0.85 },
  // Has seen it in the stars: turned away, and a look out of the corner of the eye
  smug: { smileL: 0.42, smileR: -0.06, lidL: 0.48, lidR: 0.56, browL: 0.75, browR: -0.15, lean: -13, rise: 0.08, nod: -3, turn: 20, tilt: -9, pushR: 0.12, wag: 0.4, prop3: 0.3 },
  // Shrinks between the shoulders, and calculates
  worried: { frown: 0.28, smileL: -0.28, smileR: -0.24, browL: 0.6, browR: 0.5, browTilt: -0.8, lidL: 1.02, lidR: 1.02, lidTilt: -0.3, lean: -8, rise: -0.1, headOut: -0.14, nod: 0, turn: 7, tilt: -14, shrugL: 0.34, shrugR: 0.28, wag: -0.3, prop: 0.9 },
  // The lights go out
  sad: { frown: 0.26, smileL: -0.3, smileR: -0.26, browTilt: -0.85, lidL: 0.52, lidR: 0.52, lean: 9, rise: -0.32, nod: 9, turn: -6, tilt: 13, shrugL: -0.14, shrugR: -0.14, wag: -0.95 },
  // Low over the table, looking up from under the brows, and lightning above them
  angry: { frown: 0.42, smileL: -0.32, smileR: -0.28, sneer: 0.1, browL: -0.5, browR: -0.3, browTilt: 0.7, lidTilt: 0.4, lidL: 0.72, lidR: 0.68, lean: 13, headOut: 0.16, nod: 5, turn: 3, tilt: 3, shrugL: 0.22, shrugR: 0.22, wag: 0.3, prop: 0.45, prop3: -1 },
  // Listens to them, one ear up
  focused: { smileL: -0.26, smileR: -0.22, browL: 0.5, browR: -0.15, browTilt: 0.15, lidL: 0.86, lidR: 0.74, lean: 11, headOut: 0.18, nod: 1, turn: -10, tilt: 14, wag: 0.2, prop: 1 },
};

const AWAKE = { lidL: 0.9, lidR: 0.9, smileL: -0.1, smileR: -0.1, pucker: 0 } as const;

export const GEMINI_THINKING: readonly Clip[] = [
  // Catches an idea far above, draws it in the air, and compares it with the cards
  {
    length: 8.4,
    keys: [
      { at: 0, haste: 2.1, look: 'up', free: FIRST, ...AWAKE, lidL: 1, lidR: 1, browL: 0.75, browR: 0.6, lean: -4, nod: 1, tilt: 9, pucker: 0.3, wag: 0.6, prop: 1.1 },
      { at: 0.75, haste: 1.7, free: SECOND },
      { at: 1.2, free: THIRD, tilt: 5 },
      { at: 1.65, free: FOURTH },
      { at: 2.1, free: FIRST, tilt: 10 },
      { at: 2.8, haste: 2.2, look: 'cards', nod: -7, lean: 1, tilt: -5, ...AWAKE, browL: 0.15, browR: 0.5, prop: 0.6 },
      { at: 4.0, haste: 2, look: 'table', free: COUNTED[0], nod: -7, lean: 7, headOut: 0.1, tilt: 6, browL: 0.45, browR: 0.3, prop: 0.95 },
      { at: 4.6, haste: 2.2, free: COUNTED[1] },
      { at: 5.1, free: COUNTED[0] },
      ...consult(5.6, -1),
      { at: 6.75, haste: 2, look: 'cards', free: null, lean: 1, headOut: 0, nod: -6, browL: 0.6, browR: 0.6, smileL: 0.3, smileR: 0.2, wag: 0.9, prop: 0.3 },
    ],
  },
  // Turns the sky with the hand until it stands as he wants it
  {
    length: 7,
    keys: [
      { at: 0, haste: 1.9, look: 'cards', free: ROUND, ...AWAKE, browL: 0.2, browR: 0.55, nod: -5, tilt: -8, lean: 1, wag: 0.6, prop: 1 },
      { at: 0.4, haste: 1.7, free: GLOBE, shake: { by: [0.02, 0.07, 0.13], hz: 0.75 } },
      { at: 1.7, haste: 2.2, look: 'up', lidL: 1, lidR: 1, nod: 1, lean: -4, tilt: 6, pucker: 0.35, browL: 0.7, browR: 0.7, prop: 1.2 },
      { at: 3.1, haste: 2.1, look: 'table', ...AWAKE, nod: -7, lean: 7, headOut: 0.12, tilt: -6, browL: 0.3, browR: 0.5, prop: 0.9 },
      { at: 4.6, shake: null, free: null },
      ...consult(4.7, 1),
      { at: 5.8, haste: 2, look: 'cards', nod: -6, lean: 1, headOut: 0, browL: 0.6, browR: 0.6, prop: 0.35 },
    ],
  },
];

/** When nothing is asked. */
export const GEMINI_HABITS: readonly Clip[] = [
  { length: 1.7, keys: [{ at: 0, lidL: 0.85, lidR: 0.85, prop: 0.5 }, ...consult(0.05, 1), { at: 0.95, haste: 1.8, look: 'player', nod: 1, smileL: 0.45, smileR: 0.35, prop: 0 }] },
  // Something up there; it comes down, and lands on the palm
  {
    length: 4,
    keys: [
      { at: 0, haste: 1.8, look: 'up', nod: 1, lean: -4, tilt: -8, lidL: 0.98, lidR: 0.98, browL: 0.6, browR: 0.7, pucker: 0.2 },
      { at: 0.7, haste: 1.3, free: PALM, prop2: 1 },
      { at: 1.4, haste: 1.5, ...AT_PALM, pucker: 0, smileL: 0.45, smileR: 0.35 },
      { at: 2.7, haste: 1.5, free: null, look: 'player', turn: 0, tilt: 4, nod: 2, lean: 0, prop2: 0 },
    ],
  },
  { length: 1.7, keys: [{ at: 0, lidL: 0.85, lidR: 0.85, prop: 0.5 }, ...consult(0.05, -1), { at: 0.95, haste: 1.8, look: 'cards', nod: -3, prop: 0 }] },
];

export const GEMINI_CLIPS: Partial<Record<Act, Takes>> = {
  oppSetteBello: touching(ANDROID_CLIPS.oppSetteBello, TEMPLE),
  oppBigCapture: touching(ANDROID_CLIPS.oppBigCapture, BROW),
  loseRound: touching(ANDROID_CLIPS.loseRound, BROW),
  // Comes back from the clouds: oh, it's you!
  greet: {
    length: 3.2,
    keys: [
      { at: 0, haste: 2, look: 'up', nod: 1, tilt: -9, lean: -4, lidL: 0.95, lidR: 0.95, browL: 0.5, browR: 0.5, prop: 0.6 },
      { at: 0.5, haste: 2.5, look: 'player', nod: -3, tilt: 0, lean: 4, headOut: 0.1, rise: 0.12, lidL: 1.05, lidR: 1.05, browL: 0.9, browR: 0.9, prop: 0, prop2: 1, wag: 0.6 },
      { at: 0.75, haste: 2, free: HELLO, wave: { degrees: 13, hz: 2.6 }, ...GLAD, lidL: 0.85, lidR: 0.85, tilt: 11, prop3: 0.7, wag: 0.8 },
      { at: 1.75, haste: 1.9, wave: null, nod: 11, tilt: 4, headOut: 0 },
      { at: 2.15, haste: 1.6, nod: 1, free: null, rise: 0, lean: 0, prop2: 0 },
    ],
  },
  // Picks it like a star, and keeps it in the heart
  capture: {
    length: 2,
    keys: [
      { at: 0, haste: 2.1, look: 'table', free: pinched([0.95, 1.45, 2.25]), nod: -5, lean: 6, browL: 0.5, browR: 0.5, prop: 0.6 },
      { at: 0.42, haste: 2, look: 'player', free: GESTURES.heart, lean: -3, nod: 1, rise: 0.1, tilt: 9, ...GLAD, wag: 1, prop: 0 },
      { at: 1.05, haste: 1.5, free: null, nod: 9, rise: 0 },
      { at: 1.45, nod: 2 },
    ],
  },
  // It is written in the stars: one of them falls, he points after it, and opens the arms to all the others
  scopa: {
    length: 4,
    keys: [
      { at: 0, haste: 1.5, look: 'table', ...OH, free: COUNTED[0], lean: 8, headOut: 0.1, prop: 0.6, prop2: 1 },
      { at: 0.4, haste: 1.15, look: 'up', free: THERE, lean: -7, headOut: 0, rise: 0.24, nod: 7, tilt: 7, lidL: 1.1, lidR: 1.1, jaw: 0.55, pucker: 0, smileL: 0.6, smileR: 0.55, prop2: 0, prop3: 0.6, wag: 1 },
      { at: 1.25, haste: 1.6, look: 'player', both: SKY, rise: 0.34, lean: -9, nod: 9, tilt: 0, jaw: 0.75, ...JOY, wag: 1.2, prop: 0.9, prop2: 1, prop3: 1, swing: { sway: [5, 0.75], tilt: [6, 0.75] } },
      { at: 1.9, prop2: 0 },
      { at: 2.55, haste: 1.6, swing: null, both: null, rise: 0.08, lean: 0, ...GLAD, nod: 1, tilt: 10, prop: 0.2, prop2: 1 },
      { at: 3.15, haste: 2.2, nod: 10, prop2: 0 },
      { at: 3.45, haste: 1.5, nod: 2, rise: 0 },
    ],
  },
  // The golden seven is a star: picks it, looks at it, and lets it fly
  setteBello: {
    length: 3,
    keys: [
      { at: 0, haste: 2.2, look: 'table', ...OH, lean: 8, headOut: 0.12, prop: 1.2 },
      { at: 0.5, haste: 2, free: PINCHED, look: 'player', lean: -2, headOut: 0, jaw: 0, pucker: 0.3, nod: -1, tilt: 10, lidL: 0.9, lidR: 0.9, browL: 0.7, browR: 0.6, prop: 0.4, wag: 0.8, prop3: 0.5 },
      { at: 1.25, haste: 2.1, free: RELEASED, pucker: 0, jaw: 0.5, ...JOY, rise: 0.2, lean: -5, nod: 9, prop2: 1, wag: 1.2, prop: 0, prop3: 1 },
      { at: 2.15, haste: 1.5, free: null, ...GLAD, rise: 0, lean: 0, nod: 4, tilt: 5, prop2: 0, prop3: 0.3 },
    ],
  },
  // That blows his mind: finger tips at the dome, and out fly the stars
  oppScopa: {
    length: 3.9,
    keys: [
      { at: 0, haste: 2.4, look: 'table', ...OH, lean: -8, rise: 0.14, browTilt: -0.5, prop: 1.2, shrugL: 0.14, shrugR: 0.14, fan: [0.1, 0.25, -0.2] },
      { at: 0.3, haste: 1.9, free: ROUND },
      { at: 0.58, haste: 1.8, look: 'player', free: AT_DOME, nod: 2, tilt: -6, jaw: 0.2, shrugL: 0, shrugR: 0 },
      { at: 1.15, haste: 2.1, free: BURST, tilt: 7, nod: 5, lean: -4, jaw: 0.5, pucker: 0.5, prop2: 1, prop3: 1, wag: 1 },
      { at: 1.95, haste: 1.4, free: null, ...GLAD, pucker: 0, browTilt: 0, lidL: 0.85, lidR: 0.85, lean: 0, rise: 0, tilt: -8, prop: 0, prop2: 0, wag: 0.5, fan: [0, 0, 0] },
      { at: 2.7, haste: 1.9, nod: 13, lean: 4 },
      { at: 3.2, haste: 1.5, nod: 2, lean: 0 },
    ],
  },
  // Has been elsewhere, and finds that it is still your turn
  impatient: {
    length: 4.7,
    keys: [
      { at: 0, haste: 1.3, look: 'up', free: CHEEK, nod: 2, lean: 6, sway: -4, tilt: -10, lidL: 0.88, lidR: 0.88, browL: 0.45, browR: 0.4, pucker: 0.15, prop3: 0.4 },
      { at: 1.3, prop2: 1 },
      { at: 2.1, haste: 2.2, look: 'player', free: ROUND, ...OH, nod: -1, jaw: 0.12, tilt: 0, sway: 0, lean: 1, prop: 0.7, prop2: 0, prop3: 0 },
      { at: 2.35, haste: 1.9, free: null },
      ...consult(2.55, 1),
      { at: 3.5, haste: 1.8, free: GESTURES.offer, ...GLAD, pucker: 0, lidL: 0.8, lidR: 0.8, tilt: 7, nod: 8, prop: 0 },
      { at: 4.1, haste: 1.3, free: null, nod: 2, lean: 0 },
    ],
  },
  // Shaken like a snow globe, and holds it still
  poked: {
    length: 2.5,
    keys: [
      { at: 0, haste: 2.7, look: 'player', ...OH, lean: -9, headOut: -0.1, rise: 0.1, shrugL: 0.16, shrugR: 0.16, prop: 1.2, wag: 0.5, swing: { tilt: [7, 3.2], turn: [4, 2.7] } },
      { at: 0.45, haste: 1.9, free: ROUND },
      { at: 0.75, haste: 1.7, swing: null, free: GLOBE, lean: 1, headOut: 0, rise: 0, pucker: 0, jaw: 0.3, ...JOY, tilt: -8, nod: 5, prop: 0.5, shrugL: 0.04, shrugR: 0.04 },
      { at: 1.6, haste: 1.4, free: ROUND, ...GLAD, nod: 2, tilt: 4, prop: 0, shrugL: 0, shrugR: 0 },
      { at: 1.9, free: null },
    ],
  },
  winRound: {
    length: 3.3,
    keys: [
      { at: 0, haste: 2, look: 'up', ...OH, nod: 1, prop: 1, prop2: 1 },
      { at: 0.35, haste: 1.6, both: SKY, look: 'player', rise: 0.24, lean: -7, nod: 9, pucker: 0, jaw: 0.6, ...JOY, wag: 1, prop3: 1, swing: { sway: [4, 0.8], tilt: [5, 0.8] } },
      { at: 1.6, haste: 1.7, swing: null, both: null, ...GLAD, rise: 0, lean: 0, tilt: 9, prop: 0, prop2: 0 },
      { at: 2.3, haste: 1.9, nod: 11 },
      { at: 2.7, nod: 2 },
    ],
  },
  // Takes it all in; then one star out of the sky, blown over to the player from the open hand
  winMatch: {
    length: 6,
    keys: [
      { at: 0, haste: 2.1, look: 'player', free: LIPS, ...OH, jaw: 0.3, nod: 1, headOut: 0.08, shrugL: 0.12, shrugR: 0.12, prop: 1.2, wag: 0.6 },
      { at: 0.85, haste: 1.6, look: 'up', both: SKY, rise: 0.36, lean: -8, nod: 8, headOut: 0, shrugL: 0, shrugR: 0, pucker: 0, jaw: 0.8, ...JOY, wag: 1.2, prop: 0.8, prop2: 1, prop3: 1, swing: { sway: [7, 0.7], tilt: [7, 0.7] } },
      { at: 1.4, haste: 1.6, look: 'player', nod: 10, prop2: 0 },
      { at: 1.7, prop2: 1 },
      { at: 2.3, prop2: 0 },
      { at: 2.8, haste: 1.9, swing: null, hold: null, free: pinched([1.4, 3.75, 1.6]), look: 'up', rise: 0.14, lean: -3, tilt: -6, jaw: 0.25, prop: 0.2 },
      { at: 3.4, haste: 1.7, free: PALM, ...AT_PALM, ...GLAD, rise: 0, lean: 2 },
      { at: 4.1, haste: 1.9, look: 'player', free: GIVEN, turn: 0, tilt: 5, nod: 2, lean: 3, headOut: 0.1, smileL: 0.1, smileR: 0.1, pucker: 1, browL: 0.85, browR: 0.8, browTilt: -0.35, lidL: 0.78, lidR: 0.78, prop2: 1 },
      { at: 4.8, haste: 1.7, ...GLAD, browTilt: -0.1, pucker: 0, headOut: 0, lean: 0, tilt: 11, lidL: 0.82, lidR: 0.82, prop2: 0 },
      { at: 5.3, haste: 1.4, free: null },
    ],
  },
  // The sky goes out under his hand. Then one star falls through the dark, and he holds it out
  loseMatch: {
    length: 6,
    keys: [
      { at: 0, haste: 2, look: 'table', ...OH, nod: -3, browTilt: -0.7, lean: -5, prop: 1, wag: -0.3 },
      { at: 0.7, haste: 1.3, look: 'down', free: ON_LENS, jaw: 0, pucker: 0, lean: 3, nod: 13, tilt: 9, rise: -0.28, lidL: 0.28, lidR: 0.28, browL: 0.3, browR: 0.3, frown: 0.4, smileL: -0.2, smileR: -0.2, shrugL: -0.1, shrugR: -0.1, prop: 0, wag: -1 },
      { at: 1.95, prop2: 1 },
      { at: 2.5, haste: 1.6, free: PALM, ...AT_PALM, lean: 1, rise: -0.06, lidL: 0.8, lidR: 0.8, browL: 0.7, browR: 0.7, browTilt: -0.4, frown: 0, smileL: 0.2, smileR: 0.15, shrugL: 0, shrugR: 0, wag: 0 },
      { at: 3.6, haste: 1.8, look: 'player', free: GIVEN, turn: 0, nod: 1, rise: 0, ...GLAD, browTilt: -0.1, lidL: 0.82, lidR: 0.82, tilt: -7, prop2: 0, wag: 0.6, prop3: 0.6 },
      { at: 4.3, haste: 1.8, nod: 13, lean: 6 },
      { at: 5, haste: 1.5, nod: 2, lean: 0, free: null },
    ],
  },
  // The long neck goes after the card. Then the palm is empty, and he blows the last of it away
  robbed: {
    length: 3.4,
    keys: [
      { at: 0, haste: 2.2, look: 'table', free: LIPS, ...OH, nod: -4, lean: 9, headOut: 0.2, prop: 0.8, wag: -0.2 },
      { at: 0.8, haste: 1.6, free: PALM, ...AT_PALM, jaw: 0, lean: -2, headOut: 0, pucker: 0, browTilt: -0.8, browL: 0.5, browR: 0.5, frown: 0.35, smileL: 0, smileR: 0, lidL: 0.7, lidR: 0.7, rise: -0.14, shrugL: 0.2, shrugR: 0.2, wag: -0.8, prop: 0 },
      { at: 1.6, haste: 2, pucker: 1, frown: 0, nod: 5, free: palmUp([1.42, 1.95, 2.15]), prop2: 1 },
      { at: 2.2, haste: 1.8, look: 'player', free: null, turn: 0, pucker: 0, browTilt: -0.3, nod: 3, lean: 0, rise: 0, shrugL: 0, shrugR: 0, tilt: 9, smileL: 0.4, smileR: 0.3, wag: 0, prop2: 0 },
    ],
  },
  // Into the collection with it: picks the card's star from the table and puts it into the dome
  snatched: {
    length: 2.7,
    keys: [
      { at: 0, haste: 2, look: 'table', free: pinched([0.95, 1.45, 2.25]), lean: 6, nod: -4, browL: 0.6, browR: 0.4, lidL: 0.8, lidR: 0.8, smileL: 0.4, smileR: 0.3 },
      { at: 0.5, haste: 1.7, look: 'player', free: AT_DOME, lean: -4, nod: 4, tilt: -8, browL: 0.7, browR: 0.6, smileL: 0.6, smileR: 0.45 },
      { at: 1.15, lidL: 0.35, lidR: 0.35, squint: 0.4, prop2: 1, prop3: 0.7, wag: 0.9 },
      { at: 1.7, haste: 1.6, free: ROUND, lidL: 0.8, lidR: 0.8, squint: 0.2, tilt: 7, lean: 0, prop2: 0 },
      { at: 1.98, haste: 1.5, free: null },
      { at: 2.1, nod: 9 },
      { at: 2.4, nod: 2 },
    ],
  },
};
