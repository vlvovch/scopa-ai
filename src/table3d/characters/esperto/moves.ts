// How Esperto behaves: his moods, his way of pondering and one performance
// per Reaction. He is never in a hurry, so the big shapes are few and long:
// up and wide (menace, triumph), back with the glasses slipping (surprise),
// down behind the table edge (defeat), a slow sway (content).
//
// `free` is the tip of the tail (Tail.ts). For a snake `rise` goes much
// further than for a figure with a chair: +0.5 is as tall as the picture
// allows, -2.6 leaves only hat and glasses above the table (and he sinks to
// his right, clear of his cards).
//
// The Feelings, and more performances for what happens all the time, are in
// feelings.ts.

import type { Mood, Reaction } from '../../contract';
import type { Channel, ChannelValues, Clip, HandPose, Key } from '../rig/pose';

/** Tricks of his own, on the spare channels. All 0..1. */
export const TRICKS = {
  /** The hat comes off the head. */
  hat: 'prop',
  /** The neck spreads. */
  hood: 'prop2',
  /** The glasses slide down the snout. */
  slip: 'prop3',
  /** The tongue is out, and flickers. */
  tongue: 'prop4',
} as const satisfies Record<string, Channel>;

type Tricks = Partial<Record<keyof typeof TRICKS, number>>;

function own(values: ChannelValues & Tricks): ChannelValues {
  const { hat, hood, slip, tongue, ...rest } = values;
  const out: ChannelValues = rest;
  if (hat !== undefined) out[TRICKS.hat] = hat;
  if (hood !== undefined) out[TRICKS.hood] = hood;
  if (slip !== undefined) out[TRICKS.slip] = slip;
  if (tongue !== undefined) out[TRICKS.tongue] = tongue;
  return out;
}

export const clip = (length: number, ...keys: (Key & Tricks)[]): Clip => ({ length, keys: keys.map((key) => own(key) as Key) });

export const TAIL = {
  /** At ease on the table. */
  rest: { at: [1.25, 0.1, 2.2], fingers: [-0.8, 0, 0.6], palm: [0.1, 1, 0.1], shape: 'relaxed', elbow: 0.4 },
  /** These two take hold of the thing itself (Snake.ts). */
  hat: { at: [1.2, 0.9, 0.35], frame: 'head', touch: 'tip', fingers: [-0.7, 0.5, -0.2], palm: [-0.6, -0.8, 0], shape: 'pinch', elbow: 0.3 },
  glasses: { at: [0.1, 0.1, 1.45], frame: 'head', touch: 'tip', fingers: [-0.8, 0.5, -0.2], palm: [0, 0.2, -1], shape: 'open', elbow: 0.1 },
  offer: { at: [0.95, 0.75, 2.75], fingers: [-0.3, 0.25, 1], palm: [0.2, 1, -0.2], shape: 'open', elbow: 0.25 },
  shrug: { at: [2.1, 1.75, 1.9], fingers: [0.75, 0.6, 0.35], palm: [0.6, -0.4, 0.4], shape: 'claw', elbow: 0.1 },
  /** Raised, the end curled like a crozier. */
  flourish: { at: [2.05, 3.0, 1.1], fingers: [-0.1, 1, 0.1], palm: [-1, 0, 0.35], shape: 'ring', elbow: 0.1 },
  high: { at: [2.0, 4.3, 0.9], fingers: [0.15, 1, 0.1], palm: [-1, 0, 0.2], shape: 'claw', elbow: 0.1 },
  scold: { at: [1.5, 2.6, 2.0], fingers: [0, 1, 0.12], palm: [0.2, 0, 1], shape: 'point', elbow: 0.1 },
  /** Along the cards in the stand. */
  cards: { at: [-1.05, 2.35, 2.0], fingers: [-1, 0.15, -0.25], palm: [-0.2, -1, -0.2], shape: 'relaxed', elbow: 0.5 },
  limp: { at: [1.5, 0.08, 1.9], fingers: [-0.9, 0, 0.2], palm: [0.3, 0.2, 1], shape: 'open', elbow: -0.15 },
} as const satisfies Record<string, HandPose>;

export const RESTING: ChannelValues = own({
  smileL: 0.3, smileR: 0.42, lidL: -0.04, lidR: -0.04, lidLow: 0.08, browL: -0.05, browR: 0.12, tilt: 2, slip: 0.3,
});

export const MOODS: Record<Mood, ChannelValues> = {
  neutral: { lidL: 0.68, lidR: 0.68 },
  happy: { smileL: 0.75, smileR: 0.75, squint: 0.45, lidLow: 0.35, lidL: 0.62, lidR: 0.62, browL: 0.25, browR: 0.3, rise: 0.08, tilt: 3 },
  smug: own({ smileL: 0.5, smileR: 0.75, lidLow: 0.2, lidL: 0.46, lidR: 0.46, browL: -0.05, browR: 0.6, lean: -4, rise: 0.12, nod: -4, tilt: 5, hood: 0.35 }),
  worried: own({ frown: 0.35, browL: 0.3, browR: 0.3, browTilt: -0.7, lidTilt: -0.4, lidL: 0.8, lidR: 0.8, lean: 2, rise: -0.15, slip: 0.35 }),
  sad: own({ frown: 0.7, browL: 0.1, browR: 0.1, browTilt: -1, lidTilt: -0.7, lidL: 0.46, lidR: 0.46, lean: 3, rise: -0.55, nod: 7, slip: 0.6 }),
  angry: own({ smileL: -0.3, smileR: -0.4, frown: 0.7, sneer: 0.7, browL: -0.7, browR: -0.8, browTilt: 1.1, lidTilt: 1.1, lidL: 0.52, lidR: 0.52, lidLow: 0.3, lean: 6, hood: 0.8, headOut: 0.15, nod: 4, slip: 0.2, pupil: 0.5 }),
  focused: { browL: -0.25, browR: -0.15, browTilt: 0.3, lidTilt: 0.2, lidL: 0.58, lidR: 0.58, lidLow: 0.2, lean: 4, headOut: 0.06 },
};

/** Weighs the cards, then closes his eyes and tastes the air, the tail tapping slowly. */
export const PONDER: Clip = clip(8.4,
  { at: 0, haste: 0.8, look: 'cards', free: TAIL.rest, drum: 1, lidL: 0.6, lidR: 0.6, browL: -0.2, browR: 0.3, sway: 4, tilt: 6, nod: 2 },
  { at: 2.2, look: 'table', sway: -3, tilt: -3, lean: 4 },
  { at: 4, look: 'player', lean: 0, lidL: 0, lidR: 0, lidLow: 0.3, nod: -7, rise: 0.14, sway: -5, tilt: -5, drum: 0, browL: 0.25, browR: 0.25 },
  { at: 4.5, tongue: 1 },
  { at: 5.5, tongue: 0, sway: 5, tilt: 5 },
  { at: 6.4, look: 'cards', lidL: 0.62, lidR: 0.62, lidLow: 0.1, nod: 0, rise: 0, drum: 1, browR: 0.5, browL: -0.2 },
);

export const SWAY = { sway: [6, 0.55], tilt: [-4, 0.55] } as const;

export const CLIPS: Record<Reaction, Clip> = {
  greet: clip(3,
    { at: 0, haste: 1.7, look: 'player', free: TAIL.hat, browL: 0.5, browR: 0.6, rise: 0.15, smileL: 0.8, smileR: 0.8 },
    { at: 0.42, haste: 1.25, hat: 1, nod: 20, lean: 7, rise: -0.25, lidL: 0.3, lidR: 0.3, tilt: 4 },
    // The hat starts down before the head comes up to meet it
    { at: 1.3, haste: 1.1, hat: 0 },
    { at: 1.5, nod: 0, lean: 0, rise: 0.05, lidL: 0.7, lidR: 0.7 },
    { at: 2.2, free: null, browR: 0.6, browL: 0, tilt: 5 },
  ),
  pickUpCards: clip(3,
    { at: 0, haste: 1.1, look: 'cards', free: TAIL.cards, sway: 9, tilt: 7, lean: 3, browL: 0.3, browR: 0.5, lidL: 0.75, lidR: 0.75 },
    { at: 1.1, tongue: 1, browR: 0.8, browL: 0.7, rise: 0.12 },
    { at: 1.6, tongue: 0, haste: 1, free: null, look: 'player', sway: -2, lean: -2, tilt: -4, lidL: 0.45, lidR: 0.45, smileL: 0.7, smileR: 0.9, browL: 0 },
  ),
  yourTurn: clip(1.8,
    { at: 0, haste: 1.3, look: 'player', free: TAIL.offer, nod: -5, browL: 0.5, browR: 0.5, tilt: -4 },
    { at: 0.3, nod: 14, lidL: 0.4, lidR: 0.4 },
    { at: 0.8, nod: 0, lidL: 0.65, lidR: 0.65, tilt: 4 },
    { at: 1.2, free: null },
  ),
  capture: clip(2.4,
    { at: 0, haste: 1.4, look: 'table', nod: 6, lean: 3 },
    { at: 0.18, haste: 1.2, look: 'player', rise: 0.28, hood: 0.45, nod: -6, lean: -5, smileL: 0.9, smileR: 1, lidL: 0.42, lidR: 0.42, browR: 0.6, swing: SWAY },
    { at: 0.6, tongue: 1 },
    { at: 1.15, tongue: 0, hood: 0.15 },
    { at: 1.9, swing: null, rise: 0.1 },
  ),
  bigCapture: clip(3,
    { at: 0, haste: 1.6, look: 'table', rise: -0.15, lidL: 0.95, lidR: 0.95, browL: 0.7, browR: 0.7 },
    { at: 0.15, haste: 1.4, rise: 0.4, hood: 0.85, lean: -7, nod: -8, free: TAIL.flourish, smileL: 1, smileR: 1.1, jaw: 0.3, look: 'player' },
    { at: 0.7, tongue: 1, lidL: 0.4, lidR: 0.4, jaw: 0.05, browR: 0.8, browL: 0, swing: SWAY },
    { at: 1.5, tongue: 0, haste: 1 },
    { at: 2.1, free: null, hood: 0.2, rise: 0.15 },
    { at: 2.5, swing: null },
  ),
  scopa: clip(3.8,
    { at: 0, haste: 1.8, look: 'player', rise: -0.3, nod: 9, lean: 5, lidL: 1.05, lidR: 1.05, browL: 0.9, browR: 0.9 },
    { at: 0.16, haste: 1.7, rise: 0.46, hood: 1.15, lean: -9, nod: -12, jaw: 0.95, smileL: 1, smileR: 1, free: TAIL.high, slip: 0 },
    { at: 0.5, tongue: 1, wave: { degrees: 16, hz: 1.1 } },
    { at: 1.35, haste: 1, jaw: 0, tongue: 0, nod: 7, lidL: 0.36, lidR: 0.36, lidLow: 0.3, browL: 0, browR: 0.8, rise: 0.4, swing: SWAY, slip: 0.4 },
    { at: 2.6, wave: null, free: null, hood: 0.3, rise: 0.15, nod: 0 },
    { at: 3.3, swing: null },
  ),
  setteBello: clip(3.2,
    { at: 0, haste: 1.7, look: 'table', lean: 9, headOut: 0.15, nod: 8, slip: 0.8, lidL: 1.05, lidR: 1.05, browL: 0.9, browR: 0.9, free: TAIL.glasses },
    { at: 0.6, haste: 1.4, slip: 0, nod: -2 },
    { at: 1.0, look: 'player', lean: -6, rise: 0.35, hood: 0.4, nod: -9, free: TAIL.flourish, lidL: 0, lidR: 0, lidLow: 0.5, smileL: 1.1, smileR: 1.1, squint: 0.5, swing: SWAY },
    { at: 1.4, tongue: 1 },
    { at: 2.0, tongue: 0, haste: 1, lidL: 0.5, lidR: 0.5 },
    { at: 2.4, free: null, rise: 0.1, hood: 0.1, swing: null },
  ),
  noCapture: clip(2,
    { at: 0, haste: 1.3, look: 'table' },
    { at: 0.1, free: TAIL.shrug, tilt: -11, sway: -5, browL: 0.7, browR: 0.9, lidL: 0.45, lidR: 0.45, frown: 0.35, smileL: 0, smileR: 0, look: 'player', nod: 3 },
    { at: 1.1, haste: 0.9, free: null, tilt: 3, sway: 0, frown: 0, browL: 0 },
  ),
  oppCapture: clip(2.2,
    { at: 0, haste: 1.1, look: 'table', lean: 5, nod: 6, slip: 0.7, browL: -0.3, browR: 0.6, lidL: 0.55, lidR: 0.6, frown: 0.3 },
    // Over the rim of the glasses
    { at: 0.7, look: 'player', nod: 13, tilt: -5, browL: 0.3, browR: 0.6, lidL: 0.7, lidR: 0.7 },
    { at: 1.6, haste: 0.9, nod: 2, lean: 0, slip: 0.2 },
  ),
  oppBigCapture: clip(3.4,
    { at: 0, haste: 1.9, look: 'table', lean: -13, rise: 0.25, nod: -10, slip: 1, jaw: 0.35, lidL: 1.1, lidR: 1.1, browL: 0.9, browR: 0.9, browTilt: -0.5, smileL: -0.3, smileR: -0.3, frown: 0.8, hat: 0.12 },
    // Well played: hats off
    { at: 0.6, haste: 1.4, look: 'player', free: TAIL.hat, jaw: 0, hat: 0, lidL: 0.7, lidR: 0.7, browTilt: 0, lean: 0 },
    { at: 1.15, haste: 1.2, hat: 0.85, nod: 17, lean: 5, rise: -0.25, lidL: 0.35, lidR: 0.35, smileL: 0.3, smileR: 0.5, frown: 0 },
    { at: 2.05, hat: 0, nod: 0, lean: 0, rise: 0, slip: 0.4 },
    { at: 2.5, free: null },
  ),
  oppScopa: clip(4.2,
    { at: 0, haste: 2.1, look: 'table', lean: -18, rise: 0.08, nod: -12, slip: 1.2, hat: 0.2, hood: 0.5, jaw: 0.6, lidL: 1.15, lidR: 1.15, browL: 1, browR: 1, browTilt: -0.8,
      pupil: 0.55, smileL: -0.3, smileR: -0.3, frown: 0.8, free: TAIL.shrug },
    { at: 0.7, look: 'player', hat: 0, swing: { turn: [5, 1.6] } },
    { at: 1.2, haste: 1.1, swing: null, free: TAIL.limp, lean: -9, sway: -7, rise: -1.75, hood: 0, nod: 9, jaw: 0, frown: 0.9, lidL: 0.35, lidR: 0.35, lidTilt: -0.6, browTilt: -1, pupil: 1 },
    { at: 2.7, haste: 0.9, look: 'player', lean: 0, sway: 0, rise: -0.4, nod: 4, free: TAIL.glasses, lidL: 0.6, lidR: 0.6 },
    { at: 3.4, slip: 0, nod: 0, frown: 0.3, browTilt: 0, rise: 0 },
    { at: 3.8, free: null },
  ),
  oppSetteBello: clip(3.6,
    { at: 0, haste: 2, look: 'table', lean: -14, rise: 0.3, nod: -9, slip: 1.2, jaw: 0.5, lidL: 1.15, lidR: 1.15, browL: 1, browR: 1, browTilt: -0.6, pupil: 0.6, smileL: -0.3, smileR: -0.3, frown: 0.8 },
    { at: 0.5, haste: 1.3, look: 'player', free: TAIL.scold, wave: { degrees: 18, hz: 1.7 }, lean: 6, rise: 0.1, nod: 6, jaw: 0.1, hood: 0.6, lidL: 0.55, lidR: 0.55, browL: -0.5,
      browR: -0.2, browTilt: 0.6, frown: 0.7, tongue: 1, pupil: 1 },
    { at: 1.2, tongue: 0 },
    { at: 1.7, haste: 1.1, wave: null, free: TAIL.glasses, hood: 0, nod: 2, lean: 0 },
    { at: 2.4, slip: 0, lidL: 0.5, lidR: 0.5, browTilt: 0 },
    { at: 2.9, free: null, frown: 0.3 },
  ),
  impatient: clip(4.4,
    { at: 0, haste: 0.9, look: 'up', sway: -6, tilt: -8, lidL: 0.5, lidR: 0.5, browR: 0.5, drum: 1, free: TAIL.rest },
    { at: 1.4, look: 'player', nod: 14, slip: 0.9, sway: 3, tilt: 4, lean: 5, browL: 0.4, browR: 0.6, lidL: 0.6, lidR: 0.6 },
    { at: 2.2, tongue: 1 },
    { at: 2.8, tongue: 0 },
    { at: 3.5, drum: 0, free: null, nod: 0, lean: 0, slip: 0.2 },
  ),
  poked: clip(3,
    { at: 0, haste: 2.4, look: 'player', lean: -10, rise: 0.36, hood: 1.1, jaw: 0.7, lidL: 1.1, lidR: 1.1, browL: -0.4, browR: -0.4, browTilt: 0.7, slip: 0.8, hat: 0.12, pupil: 0.6, sneer: 0.6,
      free: TAIL.flourish },
    { at: 0.18, tongue: 1 },
    { at: 0.8, haste: 1.2, tongue: 0, jaw: 0, hood: 0.2, rise: 0.1, lean: 0, hat: 0, pupil: 1, sneer: 0, browTilt: 0, browL: 0, browR: 0.7, lidL: 0.5, lidR: 0.5, free: TAIL.glasses },
    { at: 1.6, slip: 0, nod: -4 },
    { at: 2.1, free: null, nod: 0, tilt: 6 },
  ),
  winRound: clip(4,
    { at: 0, haste: 1.5, look: 'player', rise: -0.2, nod: 6, browL: 0.7, browR: 0.7 },
    { at: 0.18, haste: 1.3, rise: 0.42, hood: 1, lean: -8, nod: -9, free: TAIL.flourish, smileL: 1.1, smileR: 1.1, squint: 0.4, lidL: 0.3, lidR: 0.3, lidLow: 0.4,
      wave: { degrees: 18, hz: 0.8 }, swing: { sway: [9, 0.6], tilt: [-7, 0.6] } },
    { at: 1.2, tongue: 1 },
    { at: 2, tongue: 0 },
    { at: 3, haste: 1, wave: null, swing: null, free: null, hood: 0.2, rise: 0.12, nod: 0, lidL: 0.55, lidR: 0.55 },
  ),
  loseRound: clip(4.4,
    { at: 0, haste: 1.6, look: 'table', lean: -10, rise: 0.1, slip: 1.1, browL: 0.7, browR: 0.7, browTilt: -0.8, lidL: 1, lidR: 1, smileL: -0.3, smileR: -0.3, frown: 0.8, hat: 0.08 },
    { at: 0.35, haste: 1.15, hat: 0, free: TAIL.limp, lean: -11, sway: -11, rise: -2.5, nod: 4, frown: 0.9, lidL: 0.55, lidR: 0.55, lidTilt: -0.7, browTilt: -1 },
    { at: 1.7, look: 'away' },
    { at: 2.3, look: 'player' },
    { at: 3, haste: 0.9, lean: 0, sway: 0, rise: -0.3, nod: 9, lidL: 0.45, lidR: 0.45, slip: 0.5, smileL: 0.3, smileR: 0.4, frown: 0.2 },
    { at: 3.8, nod: 0, rise: 0, free: null, browTilt: 0 },
  ),
  tieRound: clip(2.8,
    { at: 0, haste: 1.2, look: 'table', browL: 0.5, browR: 0.5 },
    { at: 0.1, look: 'player', free: TAIL.shrug, tilt: 12, sway: 7, browL: 0.8, browR: 0.8, lidL: 0.55, lidR: 0.55 },
    { at: 1, tilt: -10, sway: -6 },
    { at: 1.8, free: null, tilt: 2, sway: 0, nod: 9, browL: 0, browR: 0.4, smileL: 0.6, smileR: 0.7 },
    { at: 2.3, nod: 0 },
  ),
  winMatch: clip(6,
    { at: 0, haste: 1.7, look: 'player', rise: -0.4, nod: 10, lean: 5, browL: 0.9, browR: 0.9, lidL: 1, lidR: 1 },
    { at: 0.2, haste: 1.5, rise: 0.46, hood: 1.25, lean: -9, nod: -13, jaw: 0.9, free: TAIL.high, smileL: 1.1, smileR: 1.1, wave: { degrees: 18, hz: 0.9 }, slip: 0 },
    { at: 0.6, tongue: 1 },
    { at: 1.4, jaw: 0.1, tongue: 0, lidL: 0.25, lidR: 0.25, lidLow: 0.5, squint: 0.5, nod: -6, swing: { sway: [10, 0.6], tilt: [-8, 0.6] } },
    { at: 3, haste: 1.4, wave: null, swing: null, hood: 0.2, rise: 0.2, free: TAIL.hat, nod: 0, lidL: 0.6, lidR: 0.6 },
    { at: 3.6, haste: 1.1, hat: 0.95, nod: 24, lean: 9, rise: -0.35, lidL: 0.15, lidR: 0.15 },
    { at: 4.6, hat: 0 },
    { at: 4.8, nod: 0, lean: 0, rise: 0.1, lidL: 0.55, lidR: 0.55 },
    { at: 5.5, free: null },
  ),
  loseMatch: clip(6,
    { at: 0, haste: 2, look: 'table', lean: -16, rise: 0.08, nod: -10, slip: 1.2, hat: 0.2, jaw: 0.5, lidL: 1.1, lidR: 1.1, browL: 1, browR: 1, browTilt: -0.9, pupil: 0.6, smileL: -0.3, smileR: -0.3, frown: 0.8 },
    { at: 0.6, haste: 1, hat: 0, free: TAIL.limp, lean: -11, sway: -11, rise: -2.6, nod: 6, jaw: 0, frown: 1, lidL: 0.4, lidR: 0.4, lidTilt: -0.8, pupil: 1, look: 'table' },
    { at: 2.2, look: 'player', lidL: 0.6, lidR: 0.6 },
    // A good loser
    { at: 2.9, haste: 1, rise: -0.45, lean: 0, sway: 0, nod: 4, free: TAIL.hat, frown: 0.2, browTilt: -0.4, smileL: 0.3, smileR: 0.4 },
    { at: 3.8, hat: 1, nod: 20, lean: 6, rise: -0.6, lidL: 0.25, lidR: 0.25 },
    { at: 4.9, nod: 0, lean: 0, rise: -0.1, hat: 0, lidL: 0.6, lidR: 0.6, browTilt: 0 },
    { at: 5.5, free: null },
  ),
};
