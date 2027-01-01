// How androids behave: one performance for every Reaction, their moods and
// their ways of thinking. createAndroid() takes all of it unless a figure
// brings its own, so a figure only writes what shows its personality
// (claude/clips.ts).
//
// The manner of an android: quick starts and exact stops. The head goes to
// a new place in one short step (`haste` about 2) and stays there; then the
// feeling arrives in the face, a moment later and quite human. Two channels
// belong to the light:
//   wag    the heart in the chest: 0 at rest, 1 flares and sends light along
//          the seams, -1 nearly out
//   prop   the ring at the temple: 0 an even circle, 1 a light racing round
//          it. Something is being worked out, or was not expected.
// A look at the table already lowers the head: with `nod` around -5 the
// player still sees a face, while thinking around -9 and with lids above 0.8:
// lower ones look asleep from the player's chair.
// Hands that touch head or chest come from GESTURES (poses.ts), never from
// HANDS (rig/pose.ts), which are made for another head.

import type { Mood, Reaction } from '../../contract';
import type { ChannelValues, Clip, HandPose } from '../rig/pose';
import { CLAP, GESTURES } from './poses';

/**
 * Over the shared moods (rig/moods.ts): lasting states, so milder than the reactions. At game size a face alone tells
 * hardly more than cheerful or not, so each mood has its own way to sit and its own light.
 */
export const ANDROID_MOODS: Partial<Record<Mood, ChannelValues>> = {
  happy: { smileL: 0.42, smileR: 0.48, browL: 0.25, browR: 0.25, browTilt: -0.2, tilt: 6, lean: -1, rise: 0.12, nod: -2, wag: 0.6 },
  // Leans back, chin up, one brow
  smug: { smileL: 0.14, smileR: 0.52, lidL: 0.6, lidR: 0.6, browL: -0.15, browR: 0.8, lean: -11, nod: -7, tilt: 8, turn: 5, wag: 0.3 },
  // Draws back, shoulders up, wide eyes
  worried: { frown: 0.3, smileL: -0.2, smileR: -0.2, browL: 0.55, browR: 0.55, lidL: 1, lidR: 1, lidTilt: -0.3, lean: -7, headOut: -0.08, nod: -2, tilt: -4, shrugL: 0.2, shrugR: 0.2, wag: -0.3, prop: 0.7 },
  // Sinks, and the heart nearly goes out
  sad: { frown: 0.3, smileL: -0.2, smileR: -0.2, lidL: 0.55, lidR: 0.55, lean: 9, rise: -0.24, nod: 9, tilt: -7, shrugL: -0.1, shrugR: -0.1, wag: -0.85 },
  angry: { frown: 0.4, sneer: 0.15, browTilt: 0.6, lidTilt: 0.4, lean: 7, wag: 0.5 },
  // Leans in, no smile, and the ring at the temple works
  focused: { smileL: -0.25, smileR: -0.25, browTilt: 0.25, lidL: 0.72, lidR: 0.72, lidLow: 0.12, lean: 11, headOut: 0.12, nod: -7, wag: 0.15, prop: 0.85 },
};

/** Palm to the player, beside the head. */
const HELLO: HandPose = { at: [1.55, 3.15, 1.45], fingers: [0.12, 1, 0], palm: [-0.1, 0, 1], shape: 'open', elbow: 0.15 };
/** An open hand presents the table. */
const BEHOLD: HandPose = { at: [1.65, 1.75, 2.05], fingers: [0.55, 0.35, 0.75], palm: [-0.2, 1, 0.3], shape: 'flat', elbow: 0.2 };
/** The two ends of a stroke that sweeps the table clean. */
const SWEEP_FROM: HandPose = { at: [-0.35, 1.0, 2.15], fingers: [-0.55, 0.1, 0.85], palm: [0.55, -0.8, 0], shape: 'flat', elbow: 0.45 };
const SWEEP_TO: HandPose = { at: [2.15, 1.35, 1.75], fingers: [0.75, 0.15, 0.65], palm: [0.5, -0.85, 0], shape: 'flat', elbow: 0.35 };

/** Joy needs an open mouth: as soon as it closes, GLAD, or the smile becomes a grin (clips.test.ts watches it). */
const JOY = { smileL: 0.85, smileR: 0.85, squint: 0.75, lidLow: 0.7, frown: 0, browL: 0.4, browR: 0.4, browTilt: -0.15 } as const;
const GLAD = { smileL: 0.56, smileR: 0.62, squint: 0.35, lidLow: 0.38 } as const;
const WIDE = { lidL: 1.12, lidR: 1.12, browL: 0.95, browR: 0.95 } as const;

/** A clip of the kit for a head of another shape: where the free hand touches the head, it goes to `hand` instead. */
export const touching = (clip: Clip, hand: HandPose): Clip => ({
  ...clip, keys: clip.keys.map((key) => (key.free?.frame === 'head' ? { ...key, free: hand } : key)),
});

export const ANDROID_THINKING = {
  /** Index finger along the cheek; the glance goes from the hand to the table and into the air. */
  muse: {
    length: 7.6,
    keys: [
      { at: 0, haste: 1.4, free: GESTURES.muse, look: 'cards', nod: -8, tilt: 8, lean: 1, lidL: 0.82, lidR: 0.86, browL: 0.05, browR: 0.45, smileL: -0.15, smileR: -0.15, wag: 0.65, prop: 0.45 },
      { at: 1.2, haste: 2.3, turn: 5, tilt: 5 },
      { at: 1.9, haste: 2, look: 'table', turn: 0, lean: 7, nod: -10, headOut: 0.1, tilt: -5, prop: 0.8 },
      { at: 3.6, haste: 1.8, look: 'up', lean: -3, nod: -2, headOut: 0, tilt: 11, pucker: 0.4, browL: 0.4, browR: 0.65, lidL: 0.95, lidR: 0.95, prop: 1 },
      { at: 5.8, haste: 2, look: 'cards', nod: -8, lean: 1, pucker: 0, tilt: 4, browL: 0.65, browR: 0.65, smileL: 0.25, smileR: 0.32, prop: 0.35 },
    ],
  },
  /** One finger on the ring at the temple, which races; the head stays exactly where it is. */
  temple: {
    length: 7,
    keys: [
      { at: 0, haste: 1.6, free: GESTURES.temple, look: 'cards', nod: -8, tilt: -6, lean: 2, lidL: 0.82, lidR: 0.82, browL: 0.1, browR: 0.1, smileL: -0.15, smileR: -0.15, wag: 0.6, prop: 1 },
      { at: 2.3, haste: 2.2, look: 'table', nod: -10, lean: 6, tilt: -2 },
      { at: 4.4, haste: 2.2, look: 'cards', nod: -8, lean: 1, tilt: -8, browR: 0.6 },
    ],
  },
  /** Finger tips under the chin. */
  chin: {
    length: 6.4,
    keys: [
      { at: 0, haste: 1.3, free: GESTURES.chin, look: 'cards', nod: -7, tilt: 7, lean: 2, lidL: 0.8, lidR: 0.84, browL: -0.05, browR: 0.45, smileL: -0.15, smileR: -0.15, wag: 0.6, prop: 0.5 },
      { at: 2.1, haste: 2, look: 'table', nod: -9, tilt: -4, browL: 0.25, prop: 0.8 },
      { at: 4, haste: 1.8, look: 'up', nod: -2, tilt: 9, pucker: 0.35, browR: 0.65, lidL: 0.95, lidR: 0.95, prop: 1 },
    ],
  },
  /** Hands at rest: only the eyes work, and the light. */
  still: {
    length: 6.6,
    keys: [
      { at: 0, haste: 2, look: 'cards', nod: -8, tilt: 5, lean: 2, lidL: 0.82, lidR: 0.82, smileL: -0.15, smileR: -0.15, wag: 0.6, prop: 0.8 },
      { at: 2.2, look: 'table', nod: -10, tilt: -4 },
      { at: 4.6, look: 'cards', nod: -8, tilt: 5, browL: 0.35, browR: 0.35 },
    ],
  },
} as const satisfies Record<string, Clip>;

export const ANDROID_CLIPS: Record<Reaction, Clip> = {
  greet: {
    length: 2.7,
    keys: [
      { at: 0, haste: 2.1, look: 'player', nod: -5, browL: 0.65, browR: 0.65, lidL: 0.95, lidR: 0.95, prop: 0.8, wag: 0.4 },
      { at: 0.18, haste: 1.6, free: HELLO, wave: { degrees: 15, hz: 1.7 }, ...GLAD, browL: 0.45, browR: 0.45, tilt: 7, nod: 0, prop: 0, wag: 0.6 },
      { at: 1.35, haste: 1.5, wave: null, nod: 11 },
      { at: 1.85, free: null, nod: 0, tilt: 3 },
    ],
  },
  // Reads the hand from left to right, and gives nothing away
  pickUpCards: {
    length: 2.4,
    keys: [
      { at: 0, haste: 1.6, look: 'cards', lean: 4, fan: [-0.05, 0.25, -0.05], browL: 0.2, browR: 0.2, lidLow: 0.2, prop: 1, wag: 0.35 },
      { at: 0.45, haste: 2.4, turn: -5, tilt: 4 },
      { at: 0.8, turn: 4, tilt: -3 },
      { at: 1.2, haste: 2, look: 'player', turn: 0, lean: -1, tilt: 5, prop: 0, wag: 0, browR: 0.55, smileL: 0.3, smileR: 0.55 },
      { at: 1.75, fan: [0, 0, 0] },
    ],
  },
  yourTurn: {
    length: 1.5,
    keys: [
      { at: 0, haste: 2, look: 'player', nod: -5, browL: 0.55, browR: 0.55, free: GESTURES.offer },
      { at: 0.24, nod: 9, smileL: 0.5, smileR: 0.5 },
      { at: 0.6, nod: 0, tilt: 5 },
      { at: 1.1, haste: 1.3, free: null },
    ],
  },
  capture: {
    length: 1.8,
    keys: [
      { at: 0, haste: 2, look: 'table', nod: -8, lean: 5, browL: 0.4, browR: 0.4 },
      { at: 0.3, haste: 1.9, look: 'player', free: GESTURES.ring, rise: 0.12, lean: -4, nod: -5, tilt: 7, ...GLAD, browR: 0.6, wag: 0.8 },
      { at: 1.05, haste: 1.3, free: null, rise: 0, nod: 0 },
    ],
  },
  bigCapture: {
    length: 2.4,
    keys: [
      { at: 0, haste: 2, look: 'table', lean: 8, nod: -6, ...WIDE, prop: 1 },
      { at: 0.32, haste: 1.9, look: 'player', free: BEHOLD, rise: 0.2, lean: -7, nod: -8, tilt: 6, jaw: 0.4, ...JOY, lidL: 0.75, lidR: 0.75, fan: [0.1, 0.25, 0], wag: 1, prop: 0 },
      { at: 1.1, haste: 1.6, jaw: 0, ...GLAD, nod: 4, lean: -2 },
      { at: 1.6, haste: 1.2, free: null, rise: 0, nod: 0, fan: [0, 0, 0] },
    ],
  },
  // One stroke of the hand sweeps the table, then the arms go up
  scopa: {
    length: 3.3,
    keys: [
      { at: 0, haste: 2.2, look: 'table', free: SWEEP_FROM, lean: 9, twist: 9, nod: -5, browL: 0.7, browR: 0.7, lidL: 0.95, lidR: 0.95, prop: 1 },
      { at: 0.34, haste: 2.1, free: SWEEP_TO, twist: -13, sway: -5, lean: 3, smileL: 0.7, smileR: 0.7, wag: 0.6 },
      { at: 0.74, haste: 1.8, look: 'player', both: GESTURES.high, wave: { degrees: 10, hz: 2.4 }, twist: 0, sway: 0, rise: 0.3, lean: -10, nod: -11, jaw: 0.75, ...JOY, lidL: 0.8, lidR: 0.8, fan: [0.3, 0.95, -0.2], wag: 1.1, prop: 0 },
      { at: 1.95, haste: 1.6, wave: null, hold: null, free: BEHOLD, rise: 0.1, lean: -3, nod: 5, tilt: 7, jaw: 0, ...GLAD, fan: [0, 0, 0] },
      { at: 2.7, haste: 1.2, free: null, nod: 0, rise: 0 },
    ],
  },
  // A kiss for the finest card of all
  setteBello: {
    length: 2.7,
    keys: [
      { at: 0, haste: 2, look: 'table', free: GESTURES.kiss, ...WIDE, nod: -5, lean: 6, prop: 1, wag: 0.4 },
      { at: 0.42, haste: 1.9, look: 'player', lidL: 0, lidR: 0, lidLow: 0.4, pucker: 0.9, nod: 5, browL: 0.5, browR: 0.5, prop: 0 },
      { at: 0.88, haste: 2.1, free: GESTURES.fling, lidL: 0.85, lidR: 0.85, pucker: 0.2, nod: -9, lean: -6, rise: 0.18, fan: [0.1, 0.2, 0], wag: 1.1 },
      { at: 1.05, jaw: 0.4, pucker: 0, ...JOY },
      { at: 1.85, haste: 1.2, free: null, jaw: 0, ...GLAD, nod: 0, rise: 0, tilt: 6, fan: [0, 0, 0] },
    ],
  },
  noCapture: {
    length: 1.7,
    keys: [
      { at: 0, haste: 2, look: 'table', prop: 0.8 },
      { at: 0.25, haste: 1.9, look: 'player', free: GESTURES.shrug, shrugL: 0.16, shrugR: 0.22, tilt: -9, browL: 0.7, browR: 0.7, smileR: 0.4, pucker: 0.2, prop: 0 },
      { at: 0.95, haste: 1.3, free: null, shrugL: 0, shrugR: 0, pucker: 0, tilt: -2 },
    ],
  },
  oppCapture: {
    length: 1.8,
    keys: [
      { at: 0, haste: 2.1, look: 'table', lean: 6, headOut: 0.08, tilt: -6, browL: 0.35, browR: 0.6, lidL: 0.8, lidR: 0.8, prop: 0.9 },
      { at: 0.65, haste: 1.9, look: 'player', lean: 0, headOut: 0, tilt: 5, nod: 9, smileL: 0.4, smileR: 0.45, prop: 0 },
      { at: 1.05, nod: 0 },
    ],
  },
  oppBigCapture: {
    length: 2.6,
    keys: [
      { at: 0, haste: 2.2, look: 'table', lean: -6, nod: -5, ...WIDE, jaw: 0.35, prop: 1, wag: -0.3 },
      { at: 0.45, haste: 1.7, free: GESTURES.brow, jaw: 0, nod: 9, lean: 4, lidL: 0.35, lidR: 0.35, browTilt: -0.6, browL: 0.5, browR: 0.5, frown: 0.3 },
      { at: 1.4, haste: 1.7, look: 'player', free: null, nod: 0, tilt: 7, lidL: 0.72, lidR: 0.72, frown: 0, smileL: 0.5, smileR: 0.35, prop: 0, wag: 0 },
      { at: 1.9, nod: 7 },
      { at: 2.25, nod: 0 },
    ],
  },
  // The light races, nearly goes out, and comes back with a nod of respect
  oppScopa: {
    length: 3.6,
    keys: [
      { at: 0, haste: 2.3, look: 'table', lean: -11, rise: 0.16, nod: -6, ...WIDE, jaw: 0.6, browTilt: -0.6, pupil: 0.7, prop: 1.2, wag: 0.3, fan: [0.15, 0.3, -0.2] },
      { at: 0.24, both: GESTURES.temples },
      { at: 0.9, haste: 2, look: 'player', turn: 7 },
      { at: 1.15, turn: -7 },
      { at: 1.4, turn: 0 },
      { at: 1.65, haste: 1.3, both: null, look: 'down', nod: 13, lean: 6, rise: -0.16, jaw: 0, lidL: 0.1, lidR: 0.1, browL: 0.3, browR: 0.3, wag: -0.75, prop: 0, pupil: 1, fan: [0, 0, 0] },
      { at: 2.45, haste: 2, look: 'player', nod: 0, lean: 0, rise: 0, lidL: 0.85, lidR: 0.85, browTilt: 0, wag: 0.3, prop: 0.7 },
      { at: 2.8, haste: 1.7, nod: 12, smileL: 0.45, smileR: 0.45, prop: 0 },
      { at: 3.2, nod: 0 },
    ],
  },
  oppSetteBello: {
    length: 2.7,
    keys: [
      { at: 0, haste: 2.2, look: 'table', ...WIDE, jaw: 0.45, nod: -6, lean: 7, headOut: 0.14, prop: 1.1, pupil: 0.75 },
      { at: 0.5, haste: 1.8, free: GESTURES.temple, jaw: 0, nod: 0, lean: 0, headOut: 0, tilt: -8, browL: 0.2, browR: 0.6, lidL: 0.6, lidR: 0.6, frown: 0.25, pupil: 1 },
      { at: 1.25, haste: 1.9, look: 'player', free: GESTURES.offer, tilt: 5, nod: 6, frown: 0, smileL: 0.4, smileR: 0.5, prop: 0 },
      { at: 1.9, haste: 1.2, free: null, nod: 0 },
    ],
  },
  impatient: {
    length: 4,
    keys: [
      { at: 0, haste: 1.2, look: 'player', free: GESTURES.cheek, tilt: -9, sway: -4, lean: 5, lidL: 0.52, lidR: 0.52, browR: 0.4 },
      { at: 1.6, haste: 1.8, free: GESTURES.table, drum: 0.8, look: 'table', tilt: 4, sway: 0, prop: 0.6 },
      { at: 2.7, haste: 1.9, drum: 0, look: 'player', free: GESTURES.offer, nod: 6, browL: 0.5, browR: 0.5, lidL: 0.75, lidR: 0.75, prop: 0 },
      { at: 3.4, haste: 1.2, free: null, nod: 0, lean: 0 },
    ],
  },
  poked: {
    length: 2.4,
    keys: [
      { at: 0, haste: 2.6, look: 'player', lean: -10, rise: 0.12, headOut: -0.1, ...WIDE, jaw: 0.35, pupil: 0.65, shrugL: 0.14, shrugR: 0.14, prop: 1.2, wag: 0.6, fan: [0.2, 0.15, -0.3] },
      { at: 0.55, haste: 1.8, free: GESTURES.scold, wave: { degrees: 13, hz: 2.2 }, lean: 3, rise: 0, headOut: 0.06, tilt: 7, jaw: 0, pupil: 1, lidL: 0.6, lidR: 0.6, lidLow: 0.3, browL: -0.1, browR: 0.6, smileL: 0.3, smileR: 0.6,
        shrugL: 0, shrugR: 0, prop: 0, wag: 0, fan: [0, 0, 0] },
      { at: 1.6, haste: 1.3, wave: null, free: null, headOut: 0 },
    ],
  },
  winRound: {
    length: 3.4,
    keys: [
      { at: 0, haste: 2, look: 'player', lean: 5, nod: 4, browL: 0.8, browR: 0.8, lidL: 0.95, lidR: 0.95, prop: 1 },
      { at: 0.24, haste: 1.8, both: GESTURES.high, rise: 0.24, lean: -8, nod: -9, jaw: 0.6, ...JOY, lidL: 0.75, lidR: 0.75, wag: 1, prop: 0, fan: [0.1, 0.4, 0] },
      { at: 1.15, haste: 1.8, both: GESTURES.clapReady, rise: 0.06, lean: -2, nod: 0, jaw: 0.3 },
      { at: 1.45, haste: 2.4, both: GESTURES.clap, shake: CLAP },
      { at: 2.6, haste: 1.3, shake: null, both: null, jaw: 0, ...GLAD, nod: 7, fan: [0, 0, 0] },
      { at: 3.05, nod: 0 },
    ],
  },
  loseRound: {
    length: 3.4,
    keys: [
      { at: 0, haste: 2, look: 'table', nod: -5, lean: -4, ...WIDE, jaw: 0.25, prop: 1 },
      { at: 0.4, haste: 1.5, free: GESTURES.brow, jaw: 0, nod: 11, lean: 6, rise: -0.14, lidL: 0.12, lidR: 0.12, browL: 0.4, browR: 0.4, browTilt: -0.7, frown: 0.4, wag: -0.6, prop: 0 },
      { at: 1.6, haste: 1.7, look: 'player', free: null, nod: 0, lean: 1, rise: 0, tilt: 6, lidL: 0.7, lidR: 0.7, frown: 0, browTilt: -0.3, smileL: 0.35, smileR: 0.45, wag: 0 },
      { at: 2.3, haste: 1.6, nod: 11 },
      { at: 2.75, nod: 0 },
    ],
  },
  tieRound: {
    length: 2.5,
    keys: [
      { at: 0, haste: 2, look: 'table', browL: 0.4, browR: 0.4, prop: 1 },
      { at: 0.35, haste: 1.9, look: 'player', both: GESTURES.shrug, shrugL: 0.2, shrugR: 0.2, tilt: 9, browL: 0.8, browR: 0.8, smileL: 0.3, smileR: 0.5, prop: 0 },
      { at: 1.05, haste: 2.2, tilt: -7 },
      { at: 1.6, haste: 1.3, both: null, shrugL: 0, shrugR: 0, tilt: 0, smileL: 0.5, smileR: 0.6 },
    ],
  },
  winMatch: {
    length: 5.2,
    keys: [
      { at: 0, haste: 2, look: 'player', lean: 7, nod: 6, ...WIDE, prop: 1.2, wag: 0.5 },
      { at: 0.3, haste: 1.8, both: GESTURES.high, wave: { degrees: 11, hz: 2.4 }, rise: 0.34, lean: -10, nod: -12, jaw: 0.85, ...JOY, lidL: 0.7, lidR: 0.7, wag: 1.2, fan: [0.3, 1.0, -0.2], swing: { sway: [4, 1.2] } },
      { at: 1.8, haste: 1.8, wave: null, swing: null, both: GESTURES.clapReady, rise: 0.1, lean: -3, nod: -2, jaw: 0.4, fan: [0, 0, 0], prop: 0 },
      { at: 2.1, haste: 2.4, both: GESTURES.clap, shake: CLAP },
      { at: 3.3, haste: 1.5, shake: null, free: GESTURES.heart, hold: null, jaw: 0, ...GLAD, rise: 0, lean: 12, nod: 14, lidL: 0.15, lidR: 0.15, wag: 0.8 },
      { at: 4.3, haste: 1.6, free: null, lean: 0, nod: 0, lidL: 0.72, lidR: 0.72, tilt: 5 },
    ],
  },
  // Switches off for a moment; starts again, and is a good loser
  loseMatch: {
    length: 5.4,
    keys: [
      { at: 0, haste: 2.1, look: 'table', lean: -8, nod: -5, ...WIDE, jaw: 0.4, browTilt: -0.6, prop: 1.2 },
      { at: 0.75, haste: 1.4, look: 'down', jaw: 0, lean: 9, nod: 17, rise: -0.26, lidL: 0, lidR: 0, browL: 0.1, browR: 0.1, shrugL: -0.05, shrugR: -0.05, prop: 0, wag: -1 },
      { at: 2.1, haste: 2.2, prop: 1.2, wag: 0.2, lidL: 0.3, lidR: 0.3 },
      { at: 2.5, haste: 2, look: 'player', lean: 0, nod: 0, rise: 0.04, shrugL: 0, shrugR: 0, tilt: 0, lidL: 0.95, lidR: 0.95, browL: 0.6, browR: 0.6, browTilt: 0, wag: 0.5 },
      { at: 3.0, haste: 1.6, prop: 0, tilt: 7, lidL: 0.72, lidR: 0.72, browL: 0.3, browR: 0.3, smileL: 0.52, smileR: 0.58 },
      { at: 3.4, haste: 1.8, free: GESTURES.offer, nod: 12, lean: 5 },
      { at: 4.2, haste: 1.4, nod: 0, lean: 0 },
      { at: 4.6, free: null },
    ],
  },
};
