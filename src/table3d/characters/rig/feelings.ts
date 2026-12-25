// The shared performances for the Feelings: what the last few moves mean to
// a figure (director/plot.ts). All androids use them, so the hands stay away
// from head and chest, whose shape differs from figure to figure, and the
// manner is that of a good sport. The animals and the mask have their own.
//
// The eyes: at 'table' they follow what moves (face/Gaze.ts), which in all
// of these is the card in question. Where a clip says nothing about them the
// director leads them, from the player's hand to the card and back.

import type { Feeling } from '../../contract';
import { HANDS, type HandPose } from './pose';
import type { Takes } from './Repertoire';

/** Out after the card that is leaving. */
const REACH: HandPose = { at: [0.75, 0.62, 2.75], fingers: [-0.12, 0.12, 1], palm: [-0.1, -1, 0.1], shape: 'open', elbow: 0.3 };
/** An empty palm. */
const EMPTY: HandPose = { at: [1.15, 0.85, 2.3], fingers: [0.1, 0.05, 1], palm: [-0.2, 1, 0], shape: 'flat' };
/** The place where it lay, and whoever has it now. */
const THERE: HandPose = { at: [0.6, 0.78, 2.9], fingers: [-0.12, 0, 1], palm: [-0.25, 1, 0.1], shape: 'flat', elbow: 0.3 };
const YOU: HandPose = { at: [1.0, 1.7, 2.6], fingers: [0, 0.3, 1], palm: [-0.25, 1, -0.2], shape: 'open', elbow: 0.3 };
/** Flat over the table, to press all the worry down. */
const PRESS: HandPose = { at: [1.15, 1.35, 2.15], fingers: [-0.25, 0.1, 1], palm: [0, -1, 0.1], shape: 'flat', elbow: 0.45 };
/** Two fingers, nearly touching: by that much. */
const THIS_MUCH: HandPose = { at: [1.05, 2.45, 2.0], fingers: [-0.35, 0.93, 0.1], palm: [-0.5, 0, 0.86], shape: 'pinch', elbow: 0.25 };

const WIDE = { lidL: 1.1, lidR: 1.1, browL: 0.95, browR: 0.95 } as const;
const FALLEN = { browL: 0.35, browR: 0.35, browTilt: -0.85, frown: 0.7, smileL: 0, smileR: 0, lidL: 0.5, lidR: 0.5, lidTilt: -0.5, wag: -0.6 } as const;

export const FEELINGS: Record<Feeling, Takes> = {
  robbed: [
    // The hand goes after it, and comes back empty
    {
      length: 2.8,
      keys: [
        { at: 0, haste: 2, look: 'table', ...WIDE, jaw: 0.4, lean: 9, headOut: 0.12, free: REACH, nod: -4 },
        { at: 0.65, haste: 1.3, free: EMPTY, lean: 2, headOut: 0, jaw: 0, ...FALLEN, nod: -2, rise: -0.16 },
        { at: 1.35, haste: 1.6, look: 'player', nod: -1, tilt: 9, lidL: 0.75, lidR: 0.75 },
        { at: 1.85, haste: 1.2, free: null, rise: 0, smileL: 0.3, smileR: 0.45, frown: 0.1, wag: 0 },
      ],
    },
    // A long look after it, and a sigh
    {
      length: 2.8,
      keys: [
        { at: 0, haste: 2.1, look: 'table', ...WIDE, lean: -6, rise: 0.12, nod: -7, jaw: 0.3, pucker: 0.4 },
        { at: 0.6, haste: 1.1, ...FALLEN, jaw: 0, pucker: 0.6, lean: 5, rise: -0.22, nod: -1, tilt: -9, shrugL: -0.06, shrugR: -0.06 },
        { at: 1.6, haste: 1.6, look: 'player', nod: 2, tilt: 7, rise: -0.04, pucker: 0, lidL: 0.7, lidR: 0.7, shrugL: 0, shrugR: 0 },
        { at: 2.2, haste: 1.2, frown: 0.1, smileR: 0.4, rise: 0 },
      ],
    },
  ],
  robbedAgain: [
    // The head turns slowly from the pile to the player: again?
    {
      length: 3.1,
      keys: [
        { at: 0, haste: 2, look: 'table', ...WIDE, lean: 7, headOut: 0.1, jaw: 0.45, nod: -4 },
        { at: 0.55, haste: 1.5, jaw: 0, lean: -5, headOut: 0, rise: 0.12, browL: -0.1, browR: 0.9, lidL: 0.55, lidR: 0.7, smileL: 0, smileR: 0, frown: 0.45 },
        { at: 0.95, haste: 1.7, look: 'player', both: HANDS.shrug, shrugL: 0.2, shrugR: 0.24, tilt: -10, browL: 0.85, browR: 0.85, lidL: 0.95, lidR: 0.95, jaw: 0.2 },
        { at: 1.8, haste: 1.3, both: null, shrugL: 0, shrugR: 0, jaw: 0, tilt: 5, rise: 0, swing: { turn: [7, 1.4] }, frown: 0.2, smileR: 0.4, lidL: 0.6, lidR: 0.6 },
        { at: 2.7, swing: null },
      ],
    },
    // There it lay; and now you have it. An open hand for the one and for the other
    {
      length: 3,
      keys: [
        { at: 0, haste: 2.1, look: 'table', ...WIDE, lean: 11, headOut: 0.12, jaw: 0.35, free: THERE, nod: -3 },
        { at: 0.8, haste: 1.6, look: 'player', free: YOU, lean: 5, headOut: 0.04, jaw: 0.15, tilt: 9, browL: 0.2, browR: 0.9, lidL: 0.7, lidR: 0.85, smileL: 0, smileR: 0, frown: 0.35 },
        { at: 1.55, haste: 1.3, jaw: 0, nod: 5, tilt: -6, swing: { turn: [6, 1.4] }, lidL: 0.5, lidR: 0.5, frown: 0.1, smileL: 0.25, smileR: 0.5 },
        { at: 2.3, haste: 1.2, free: null, swing: null, nod: 0, lean: 0 },
      ],
    },
  ],
  // To heaven for help; none comes; out go the lights, until one eye opens
  robbedDespair: {
    length: 4.2,
    keys: [
      { at: 0, haste: 2.1, look: 'table', ...WIDE, jaw: 0.6, rise: 0.2, lean: -8, nod: -6, shrugL: 0.15, shrugR: 0.15 },
      { at: 0.5, haste: 1.5, look: 'up', both: { ...HANDS.shrug, at: [1.9, 1.9, 1.6] }, nod: -10, lean: -11, browTilt: -0.8, frown: 0.5, swing: { turn: [5, 1.8] } },
      { at: 1.45, haste: 1.1, swing: null, look: 'down', both: HANDS.table, lean: 15, nod: 13, rise: -0.36, jaw: 0, ...FALLEN, lidL: 0, lidR: 0, shrugL: -0.08, shrugR: -0.08, wag: -1 },
      { at: 2.7, haste: 1.8, look: 'player', nod: 12, lidR: 0.85, browR: 0.8, browTilt: -0.4 },
      { at: 3.4, haste: 1.3, both: null, lean: 0, nod: 0, rise: 0, lidL: 0.7, lidR: 0.7, smileL: 0.3, smileR: 0.4, frown: 0, shrugL: 0, shrugR: 0, wag: 0.2 },
    ],
  },
  // A nod with closed eyes, and the hand says: of course, take it
  resigned: {
    length: 2.1,
    keys: [
      { at: 0, haste: 1.4, look: 'table', nod: 9, lidL: 0.05, lidR: 0.05, rise: -0.1, browL: 0.3, browR: 0.3, browTilt: -0.4, smileL: 0.1, smileR: 0.3 },
      { at: 0.55, haste: 1.4, look: 'player', free: HANDS.offer, nod: 0, tilt: 8, lidL: 0.55, lidR: 0.55, smileR: 0.55 },
      { at: 1.3, haste: 1.1, free: null, rise: 0 },
    ],
  },
  snatched: [
    // An open hand and a little bow: how kind of you
    {
      length: 2,
      keys: [
        { at: 0, haste: 1.8, look: 'player', free: HANDS.offer, browL: 0.8, browR: 0.8, lidL: 0.9, lidR: 0.9, nod: -5, smileL: 0.7, smileR: 0.8, wag: 0.7 },
        { at: 0.4, haste: 1.5, nod: 14, lean: 7, lidL: 0.4, lidR: 0.4, squint: 0.6, smileL: 0.9, smileR: 1 },
        { at: 0.95, nod: -2, lean: 0, tilt: 9, lidL: 0.7, lidR: 0.7, squint: 0.4 },
        { at: 1.4, haste: 1.2, free: null },
      ],
    },
    // Perfetto! And one eye shut
    {
      length: 1.9,
      keys: [
        { at: 0, haste: 1.8, look: 'player', free: HANDS.ring, tilt: 8, lean: 3, smileL: 0.8, smileR: 1, browL: 0.7, browR: 0.7, wag: 0.7 },
        { at: 0.45, haste: 1.9, lidR: 0, browR: -0.1, squint: 0.4, nod: 6 },
        { at: 0.85, lidR: 0.75, nod: 0 },
        { at: 1.2, haste: 1.2, free: null },
      ],
    },
  ],
  nervous: [
    // The shoulders come up, and the fingers will not lie still
    {
      length: 3.2,
      keys: [
        { at: 0, haste: 1.4, free: HANDS.table, drum: 1, shrugL: 0.28, shrugR: 0.28, lean: 11, rise: -0.06, headOut: 0.12, browL: 0.7, browR: 0.7, browTilt: -0.7, lidL: 1, lidR: 1, pucker: 0.45, smileL: 0, smileR: 0, pupil: 0.8 },
        { at: 1.4, haste: 1.7, tilt: -9, headOut: 0.18 },
        { at: 2.2, tilt: 5, drum: 0.6 },
        { at: 2.9, haste: 1, drum: 0 },
      ],
    },
    // Swallows
    {
      length: 2.8,
      keys: [
        { at: 0, haste: 1.3, rise: 0.16, lean: -7, nod: -8, browL: 0.8, browR: 0.8, browTilt: -0.6, lidL: 1.05, lidR: 1.05, frown: 0.4, smileL: 0, smileR: 0, shrugL: 0.2, shrugR: 0.2 },
        { at: 0.9, haste: 2, nod: 9, rise: 0.02, pucker: 0.6 },
        { at: 1.25, nod: -4, rise: 0.08, pucker: 0.1 },
        { at: 1.9, haste: 1.3, tilt: 7 },
      ],
    },
  ],
  // All the air goes out
  relieved: {
    length: 2.2,
    keys: [
      { at: 0, haste: 1.6, look: 'table', free: PRESS, rise: 0.18, shrugL: 0.24, shrugR: 0.24, nod: -8, ...WIDE },
      { at: 0.45, haste: 1.1, look: 'player', free: { ...PRESS, at: [1.15, 0.42, 2.15] }, rise: -0.2, shrugL: -0.08, shrugR: -0.08, nod: 10, lean: 3, lidL: 0, lidR: 0, browL: 0.4, browR: 0.4, browTilt: -0.5, pucker: 0.8, jaw: 0.12 },
      { at: 1.15, haste: 1.5, nod: -2, rise: 0.02, pucker: 0, jaw: 0, lidL: 0.75, lidR: 0.75, browTilt: 0, smileL: 0.7, smileR: 0.8, squint: 0.3, tilt: 7, wag: 0.5 },
      { at: 1.6, haste: 1.2, free: null },
    ],
  },
  // Keeps it to one corner of the mouth, or nearly
  gloat: {
    length: 2,
    keys: [
      { at: 0, haste: 1.4, look: 'table', nod: 4, browR: 0.6 },
      { at: 0.45, haste: 1.3, look: 'player', nod: -8, lean: -5, tilt: 9, rise: 0.08, smileL: 0.35, smileR: 1, lidL: 0.5, lidR: 0.5, lidLow: 0.35, browL: 0, browR: 0.8, wag: 0.5 },
      { at: 1.2, nod: -3 },
    ],
  },
  // Oh! And then a bow: honestly well played
  respect: {
    length: 2.7,
    keys: [
      { at: 0, haste: 2, look: 'table', ...WIDE, lean: 8, headOut: 0.1, pucker: 0.3, jaw: 0.3, nod: -4 },
      { at: 0.55, haste: 1.8, look: 'player', free: HANDS.ring, shake: { by: [0, 0.1, 0.05], hz: 2.2 }, lean: -4, headOut: 0, rise: 0.12, jaw: 0.25, pucker: 0, smileL: 0.95, smileR: 1, squint: 0.55, lidLow: 0.5, lidL: 0.8, lidR: 0.8, tilt: 8, wag: 0.9 },
      { at: 1.35, haste: 1.5, shake: null, free: HANDS.offer, jaw: 0, lean: 9, nod: 13, rise: 0, lidL: 0.4, lidR: 0.4 },
      { at: 1.95, haste: 1.6, lean: 0, nod: 0, lidL: 0.75, lidR: 0.75 },
      { at: 2.2, haste: 1.2, free: null },
    ],
  },
  byAHair: {
    length: 2.6,
    keys: [
      { at: 0, haste: 2, look: 'table', ...WIDE, jaw: 0.35, lean: 8, headOut: 0.12, nod: -4 },
      { at: 0.5, haste: 1.7, look: 'player', free: THIS_MUCH, lean: 4, headOut: 0.05, jaw: 0, lidL: 0.35, lidR: 0.6, squint: 0.4, browL: -0.2, browR: 0.5, frown: 0.4, smileL: 0, smileR: 0, tilt: -8 },
      { at: 1.6, haste: 1.2, free: null, lean: -2, headOut: 0, nod: 7, frown: 0.2, smileR: 0.4, lidL: 0.6, lidR: 0.6 },
      { at: 2.1, nod: 0 },
    ],
  },
};
