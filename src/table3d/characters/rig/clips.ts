// The performances every seated figure knows, at least one per Reaction. They
// are written for a middling temperament: `energy`, `bounce` and `tempo`
// scale them per persona, and a persona can replace any of them with its own
// (HumanoidSpec.clips). What happens all the time has several that take turns
// (Repertoire.ts). The Feelings are in feelings.ts.
//
// How to write one: big shape first. The body and the arms have to tell the
// story within half a second, the face follows. Give a wind-up key before a
// strong move, change `haste` for sudden and for tired moves, and let the
// last key be something that can melt into the resting pose.

import type { Act, Reaction } from '../../contract';
import { FEELINGS } from './feelings';
import { HANDS, type Clip } from './pose';
import type { Takes } from './Repertoire';

const LAUGH = { rise: [0.05, 4.6], jaw: [0.18, 4.6], shrugL: [0.05, 4.6], shrugR: [0.05, 4.6] } as const;

/**
 * Small ones for what happens all the time, told by head, shoulders and brows
 * alone, so that they suit every figure and never get in the way of a hand.
 */
export const QUIET: Partial<Record<Act, readonly Clip[]>> = {
  capture: [
    // There. Two little nods to itself
    {
      length: 1.7,
      keys: [
        { at: 0, haste: 1.4, look: 'table', nod: 6, lean: 5, browL: 0.4, browR: 0.4 },
        { at: 0.35, nod: -4 },
        { at: 0.6, nod: 9, smileL: 0.7, smileR: 0.8, squint: 0.4, lidLow: 0.35, wag: 0.8 },
        { at: 0.85, haste: 1.2, look: 'player', nod: -5, lean: -3, tilt: 8, rise: 0.08, browR: 0.6 },
      ],
    },
  ],
  oppCapture: [
    // Hm. A slow nod: not bad
    {
      length: 1.9,
      keys: [
        { at: 0, haste: 1.1, look: 'table', lean: 3, tilt: 6, browL: 0.1, browR: 0.6, lidL: 0.6, lidR: 0.6, pucker: 0.45 },
        { at: 0.75, look: 'player', nod: 10, tilt: 2 },
        { at: 1.15, nod: -1, pucker: 0.2 },
      ],
    },
    // Lifts its chin and looks along the table at what is left
    {
      length: 1.8,
      keys: [
        { at: 0, haste: 1.2, look: 'table', nod: -8, rise: 0.08, lean: -3, browL: 0.5, browR: 0.5, lidL: 0.5, lidR: 0.5, frown: 0.25 },
        { at: 0.9, haste: 1, tilt: -7, nod: -2, rise: 0 },
      ],
    },
  ],
  noCapture: [
    // Looks at the card, then at the player: well?
    {
      length: 1.6,
      keys: [
        { at: 0, haste: 1.2, look: 'table', nod: 4, lean: 3, browL: 0.2, browR: 0.2 },
        { at: 0.6, haste: 1.5, look: 'player', nod: -3, tilt: 9, browL: 0.7, browR: 0.7 },
        { at: 1.1, tilt: 3, browL: 0.2, browR: 0.3 },
      ],
    },
  ],
  yourTurn: [
    // Brows only
    {
      length: 1.1,
      keys: [
        { at: 0, look: 'player', haste: 1.5, browL: 0.85, browR: 0.85, lidL: 0.85, lidR: 0.85, tilt: -6, nod: -3 },
        { at: 0.45, browL: 0.1, browR: 0.3, nod: 3, tilt: -2 },
      ],
    },
    // The chin points at the cards on the table
    {
      length: 1.3,
      keys: [
        { at: 0, look: 'player', haste: 1.4, nod: -10, browL: 0.4, browR: 0.6 },
        { at: 0.35, look: 'table', nod: 9, lean: 4 },
        { at: 0.8, look: 'player', nod: 0, lean: 0, tilt: 5 },
      ],
    },
  ],
  oppBigCapture: [
    // Leans back, lets the air out, shakes its head
    {
      length: 2.6,
      keys: [
        { at: 0, haste: 1.6, look: 'table', lean: 8, headOut: 0.12, browL: 0.9, browR: 0.9, lidL: 1.05, lidR: 1.05, jaw: 0.3 },
        { at: 0.6, haste: 1.1, lean: -11, headOut: 0, rise: 0.1, nod: -7, puff: 0.9, jaw: 0, lidL: 0.4, lidR: 0.4 },
        { at: 1.15, puff: 0, pucker: 0.9, rise: -0.14, lean: -5, nod: 6, frown: 0.5, browTilt: -0.4, swing: { turn: [8, 1.3] } },
        { at: 2.1, swing: null, look: 'player', pucker: 0, nod: 2 },
      ],
    },
  ],
  impatient: [
    // Leans in: is anybody there?
    {
      length: 3,
      keys: [
        { at: 0, haste: 1, look: 'up', sway: 5, tilt: 9, pucker: 0.5, lidL: 0.55, lidR: 0.55 },
        { at: 1.1, haste: 1.3, look: 'player', sway: 0, tilt: -8, lean: 10, headOut: 0.14, pucker: 0, browL: 0.8, browR: 0.8, lidL: 0.8, lidR: 0.8 },
        { at: 2.2, haste: 1, lean: 0, headOut: 0, tilt: 3, browL: 0.2, browR: 0.3 },
      ],
    },
  ],
};

const REACTIONS: Record<Reaction, Clip> = {
  greet: {
    length: 2.3,
    keys: [
      { at: 0, haste: 1.3, look: 'player', browL: 0.7, browR: 0.7, lidL: 0.95, lidR: 0.95, rise: 0.12 },
      { at: 0.08, free: HANDS.wave, wave: { degrees: 24, hz: 2.3 }, smileL: 1, smileR: 1, jaw: 0.35, tilt: 9, lean: 4, sway: 3, wag: 1 },
      { at: 1.45, wave: null, nod: 12, jaw: 0, squint: 0.5, lidL: 0.6, lidR: 0.6, haste: 1 },
      { at: 1.8, free: null, nod: 0, tilt: 3 },
    ],
  },
  pickUpCards: {
    length: 2.4,
    keys: [
      { at: 0, haste: 1.2, look: 'cards', lean: 5, headOut: 0.08, browL: 0.3, browR: 0.3, fan: [-0.1, 0.35, -0.1] },
      { at: 0.7, haste: 1.5, browL: 0.9, browR: 0.9, lidL: 1.05, lidR: 1.05, rise: 0.14, wag: 0.7 },
      // Caught: back to a face that gives nothing away
      { at: 1.15, look: 'player', haste: 1.3, browL: 0, browR: 0.6, lidL: 0.5, lidR: 0.5, lidLow: 0.3, smileL: 0.5, smileR: 0.9, lean: -4, headOut: 0, tilt: 7, rise: 0.05 },
      { at: 1.9, fan: [0, 0, 0] },
    ],
  },
  yourTurn: {
    length: 1.3,
    keys: [
      { at: 0, look: 'player', haste: 1.2, nod: -7, browL: 0.6, browR: 0.6 },
      { at: 0.18, nod: 13, free: HANDS.offer },
      { at: 0.55, nod: 0, tilt: 5 },
      { at: 0.95, free: null },
    ],
  },
  capture: {
    length: 1.8,
    keys: [
      { at: 0, haste: 1.5, look: 'table', rise: -0.1, nod: 8, lean: 5, squint: 0.4, free: HANDS.fistLow },
      { at: 0.2, haste: 1.7, smileL: 1, smileR: 1.1, jaw: 0.25, rise: 0.16, nod: -10, lean: -7, lidLow: 0.5, lidL: 0.5, lidR: 0.5, browR: 0.7, wag: 1,
        look: 'player', free: { ...HANDS.fistLow, at: [1.25, 2.1, 1.5] }, swing: { sway: [5, 2.4], shrugL: [0.12, 2.4], shrugR: [-0.12, 2.4] } },
      { at: 0.75, haste: 1.1, tilt: 8, jaw: 0 },
      { at: 1.2, free: null },
      { at: 1.4, swing: null, nod: 0 },
    ],
  },
  bigCapture: {
    length: 2.3,
    keys: [
      { at: 0, haste: 1.5, rise: -0.1, lean: 7, lidL: 1, lidR: 1, browL: 0.8, browR: 0.8, look: 'table' },
      { at: 0.14, free: HANDS.fistUp, rise: 0.22, lean: -9, nod: -10, jaw: 0.75, smileL: 1, smileR: 1, fan: [0.15, 0.4, 0], wag: 1 },
      { at: 0.55, haste: 2, free: HANDS.fistLow, rise: -0.04, lean: 4, nod: 6, jaw: 0.3, squint: 0.8, lidL: 0.2, lidR: 0.2, sneer: 0.3 },
      { at: 0.95, haste: 1.2, look: 'player', lean: -7, rise: 0.12, nod: -6, tilt: 8, lidL: 0.6, lidR: 0.6, lidLow: 0.5, jaw: 0.15, browR: 0.8, browL: 0,
        fan: [0, 0, 0], swing: LAUGH },
      { at: 1.7, swing: null, jaw: 0, free: null },
    ],
  },
  scopa: {
    length: 3,
    keys: [
      { at: 0, haste: 1.7, rise: -0.16, lean: 9, nod: 10, browL: 1, browR: 1, lidL: 1.1, lidR: 1.1, look: 'player' },
      { at: 0.15, both: HANDS.up, wave: { degrees: 14, hz: 3.2 }, rise: 0.34, lean: -13, nod: -15, jaw: 1, smileL: 1.1, smileR: 1.1, squint: 0.5,
        fan: [0.35, 1.25, -0.2], wag: 1, swing: { sway: [5, 1.6], rise: [0.07, 3.2] } },
      { at: 1.25, haste: 2, both: HANDS.fistUp, wave: null, lidL: 0.12, lidR: 0.12, lidLow: 0.7, squint: 1, fan: [0.2, 0.7, 0],
        shake: { by: [0, 0.16, 0], hz: 4 }, swing: { sway: [4, 2], ...LAUGH } },
      { at: 2.05, haste: 1.1, shake: null, both: null, lidL: 0.62, lidR: 0.62, browL: 0.1, browR: 0.8, jaw: 0.25, lean: -9, rise: 0.12, nod: -7, tilt: 9, fan: [0, 0, 0] },
      { at: 2.6, swing: null, jaw: 0 },
    ],
  },
  setteBello: {
    length: 2.7,
    keys: [
      { at: 0, haste: 1.8, look: 'table', free: HANDS.kiss, lidL: 1.1, lidR: 1.1, browL: 1, browR: 1, jaw: 0.35, lean: 6 },
      { at: 0.32, haste: 1.6, look: 'player', lidL: 0, lidR: 0, lidLow: 0.5, jaw: 0, pucker: 1, nod: 7, rise: 0.05 },
      { at: 0.95, haste: 2.1, free: HANDS.fling, nod: -12, lean: -8, rise: 0.24, pucker: 0.6, sway: -5, wag: 1, fan: [0.1, 0.25, 0] },
      { at: 1.08, lidL: 0.9, lidR: 0.9, pucker: 0, jaw: 0.6, smileL: 1.1, smileR: 1.1, squint: 0.4, browL: 0.8, browR: 0.8 },
      { at: 1.8, haste: 1, free: null, jaw: 0.1, nod: -3, tilt: 7, lidL: 0.6, lidR: 0.6, lean: -5, sway: 0, fan: [0, 0, 0] },
    ],
  },
  noCapture: {
    length: 1.5,
    keys: [
      { at: 0, haste: 1.3, look: 'table' },
      { at: 0.08, free: HANDS.shrug, shrugL: 0.24, shrugR: 0.3, tilt: -11, browL: 0.8, browR: 0.8, frown: 0.45, lidL: 0.55, lidR: 0.55, look: 'player' },
      { at: 0.85, haste: 0.9, free: null, shrugL: 0, shrugR: 0, frown: 0.2, tilt: -3 },
    ],
  },
  oppCapture: {
    length: 1.7,
    keys: [
      { at: 0, haste: 1.1, look: 'table', lean: 5, headOut: 0.1, browL: -0.4, browR: 0.7, lidL: 0.45, lidR: 0.6, lidLow: 0.35, frown: 0.35 },
      { at: 0.65, look: 'player', tilt: -7, nod: 5, sneer: 0.3 },
      { at: 1.15, lean: 0, headOut: 0, swing: { nod: [4, 1.7] } },
    ],
  },
  oppBigCapture: {
    length: 2.3,
    keys: [
      { at: 0, haste: 1.8, look: 'table', lean: -10, rise: 0.12, nod: -14, jaw: 0.7, lidL: 1.1, lidR: 1.1, browL: 0.9, browR: 0.9, browTilt: -0.7, earBackL: 30, earBackR: 30 },
      { at: 0.4, haste: 1.5, free: HANDS.face, lidL: 0, lidR: 0, jaw: 0.25, frown: 0.9, nod: 15, lean: 7, rise: -0.14 },
      { at: 1.45, haste: 0.9, free: null, lidL: 0.4, lidR: 0.4, jaw: 0, nod: 9, look: 'table', swing: { turn: [6, 1.5] } },
      { at: 1.95, swing: null, look: 'player', sneer: 0.3 },
    ],
  },
  oppScopa: {
    length: 3.2,
    keys: [
      { at: 0, haste: 2, look: 'table', lean: -15, rise: 0.24, nod: -10, jaw: 0.95, lidL: 1.15, lidR: 1.15, browL: 1, browR: 1, browTilt: -0.8, pupil: 0.6,
        shrugL: 0.2, shrugR: 0.2, fan: [0.2, 0.5, -0.3] },
      { at: 0.2, both: HANDS.temples, earBackL: 35, earBackR: 35 },
      { at: 0.75, look: 'player', swing: { turn: [9, 2.6] }, frown: 0.8 },
      { at: 1.6, haste: 1.1, swing: null, both: HANDS.face, lean: 13, rise: -0.3, nod: 24, jaw: 0.1, lidL: 0, lidR: 0, shrugL: -0.05, shrugR: -0.05,
        browTilt: -1, earDrop: 25, fan: [0, -0.08, 0], pupil: 1 },
      { at: 2.65, haste: 0.8, both: null, lidL: 0.4, lidR: 0.4, lidTilt: -0.7, nod: 10, lean: 6, rise: -0.12 },
    ],
  },
  oppSetteBello: {
    length: 2.6,
    keys: [
      { at: 0, haste: 1.8, look: 'table', lidL: 1.15, lidR: 1.15, browL: 1, browR: 1, jaw: 0.8, headOut: 0.2, lean: 10, pupil: 0.65 },
      { at: 0.35, haste: 1.5, look: 'player', free: HANDS.purse, shake: { by: [0, 0.3, 0.06], hz: 2.7 }, browTilt: 0.7, browL: -0.2, browR: 0.3, jaw: 0.35,
        frown: 0.8, lidL: 0.85, lidR: 0.85, swing: { jaw: [0.25, 5.4], nod: [5, 2.7] }, pupil: 1, earBackL: 28, earBackR: 28 },
      { at: 1.6, haste: 1, shake: null, swing: null, free: null, jaw: 0, lean: -4, headOut: 0, turn: 12, look: 'away', lidL: 0.45, lidR: 0.45, frown: 0.9 },
      { at: 2.3, turn: 0 },
    ],
  },
  impatient: {
    length: 3.6,
    keys: [
      { at: 0, haste: 1.1, free: HANDS.cheek, tilt: -11, sway: -5, lean: 6, look: 'up', puff: 0.8, pucker: 0.3, browL: 0.2, browR: 0.6, lidL: 0.55, lidR: 0.55 },
      { at: 1.1, look: 'player', puff: 0, lidL: 0.35, lidR: 0.35 },
      { at: 1.8, free: HANDS.table, drum: 1, tilt: 7, sway: 0, browR: 0.8, browL: -0.1, lidL: 0.5, lidR: 0.5 },
      { at: 3.1, drum: 0, free: null, tilt: 0, lean: 0 },
    ],
  },
  poked: {
    length: 2,
    keys: [
      { at: 0, haste: 2.2, look: 'player', lean: -13, rise: 0.16, headOut: -0.15, lidL: 1.15, lidR: 1.15, browL: 1, browR: 1, jaw: 0.45, pupil: 0.6,
        shrugL: 0.2, shrugR: 0.2, earBackL: 38, earBackR: 38, fan: [0.25, 0.2, -0.35] },
      { at: 0.5, haste: 1.3, free: HANDS.scold, wave: { degrees: 20, hz: 2.6 }, lean: 5, rise: 0, headOut: 0.12, lidL: 0.45, lidR: 0.55, lidLow: 0.35, browL: -0.5, browR: 0.6,
        jaw: 0, smileR: 0.8, smileL: 0.2, pupil: 1, shrugL: 0, shrugR: 0, earBackL: 0, earBackR: 0, tilt: 8, fan: [0, 0, 0], swing: { turn: [5, 2.6] } },
      { at: 1.5, wave: null, swing: null, free: null, headOut: 0 },
    ],
  },
  winRound: {
    length: 3.2,
    keys: [
      { at: 0, haste: 1.6, look: 'player', rise: -0.1, lean: 6, browL: 0.9, browR: 0.9 },
      { at: 0.14, both: HANDS.fistUp, rise: 0.26, lean: -10, nod: -12, jaw: 0.85, smileL: 1.1, smileR: 1.1, squint: 0.7, lidL: 0.3, lidR: 0.3, lidLow: 0.6, wag: 1,
        shake: { by: [0, 0.2, 0], hz: 3 }, fan: [0.15, 0.5, 0], swing: { sway: [6, 1.5] } },
      { at: 1.3, shake: null, haste: 1.4, both: { ...HANDS.clap, at: [0.42, 1.75, 1.95] }, swing: LAUGH, nod: -6, lean: -5 },
      { at: 1.5, haste: 2.4, both: HANDS.clap, shake: { by: [0.24, 0, 0], hz: 3.4 } },
      { at: 2.6, haste: 1, shake: null, swing: null, both: null, jaw: 0.1, lidL: 0.6, lidR: 0.6, tilt: 7, fan: [0, 0, 0] },
    ],
  },
  loseRound: {
    length: 3.2,
    keys: [
      { at: 0, haste: 1.4, look: 'table', nod: -9, lean: -6, jaw: 0.45, browL: 0.7, browR: 0.7, browTilt: -0.8, lidL: 0.95, lidR: 0.95 },
      { at: 0.4, haste: 1.2, both: HANDS.face, lean: 11, rise: -0.26, nod: 12, jaw: 0, frown: 1, lidL: 0, lidR: 0, earBackL: 25, earBackR: 25, earDrop: 22, wag: 0 },
      { at: 1.7, haste: 0.8, hold: null, free: HANDS.cheek, tilt: -12, sway: -5, nod: 8, lidL: 0.4, lidR: 0.4, lidTilt: -0.8, puff: 0.5, look: 'table' },
      { at: 2.4, puff: 0, look: 'player', pucker: 0.4 },
    ],
  },
  tieRound: {
    length: 2.4,
    keys: [
      { at: 0, haste: 1.3, look: 'table', browL: 0.5, browR: 0.5 },
      { at: 0.1, both: HANDS.shrug, shrugL: 0.3, shrugR: 0.3, tilt: 12, frown: 0.45, browL: 0.9, browR: 0.9, look: 'player', lidL: 0.6, lidR: 0.6 },
      { at: 1.2, tilt: -8, shrugL: 0.12, shrugR: 0.12 },
      { at: 1.7, both: null, shrugL: 0, shrugR: 0, tilt: 0, frown: 0, smileL: 0.3, smileR: 0.6 },
    ],
  },
  winMatch: {
    length: 5,
    keys: [
      { at: 0, haste: 1.7, rise: -0.2, lean: 10, nod: 12, browL: 1, browR: 1, lidL: 1.1, lidR: 1.1, look: 'player' },
      { at: 0.16, both: HANDS.up, wave: { degrees: 16, hz: 3 }, rise: 0.42, lean: -13, nod: -16, jaw: 1, smileL: 1.2, smileR: 1.2, squint: 0.8, lidL: 0.25, lidR: 0.25,
        lidLow: 0.7, wag: 1, fan: [0.35, 1.25, -0.2], swing: { sway: [7, 1.5], rise: [0.1, 3] } },
      { at: 1.7, haste: 2, wave: null, both: HANDS.fistUp, shake: { by: [0, 0.22, 0], hz: 3 }, fan: [0.2, 0.7, 0] },
      { at: 2.8, haste: 1.4, shake: null, both: HANDS.up, wave: { degrees: 16, hz: 3 } },
      { at: 3.7, haste: 1.1, wave: null, swing: null, both: HANDS.heart, lean: 16, nod: 20, jaw: 0, lidL: 0, lidR: 0, rise: 0, fan: [0, 0, 0] },
      { at: 4.5, both: null, lean: -6, nod: -5, lidL: 0.6, lidR: 0.6, tilt: 7 },
    ],
  },
  loseMatch: {
    length: 5,
    keys: [
      { at: 0, haste: 1.8, look: 'table', lean: -14, rise: 0.2, nod: -10, jaw: 0.9, lidL: 1.1, lidR: 1.1, browL: 1, browR: 1, browTilt: -0.9 },
      { at: 0.2, both: HANDS.temples, swing: { turn: [9, 2.2] }, earBackL: 35, earBackR: 35, wag: 0 },
      { at: 1.3, haste: 0.9, swing: null, both: HANDS.face, lean: 17, rise: -0.36, nod: 28, jaw: 0, frown: 1, lidL: 0, lidR: 0, earDrop: 28 },
      { at: 3.3, haste: 0.8, look: 'player', both: null, lean: 4, rise: -0.1, nod: 4, lidL: 0.45, lidR: 0.45, lidTilt: -0.7 },
      { at: 3.9, nod: 14, smileL: 0.35, smileR: 0.35, frown: 0.2, lidL: 0.3, lidR: 0.3 },
      { at: 4.5, nod: 2 },
    ],
  },
};

/** Reads the cards one after the other, and hides them at the player's glance. */
const COUNT_CARDS: Clip = {
  length: 2.5,
  keys: [
    { at: 0, haste: 1.4, look: 'cards', nod: 3, tilt: 6, turn: -5, browL: 0.2, browR: 0.5, lidL: 0.6, lidR: 0.6, fan: [0, 0.2, -0.05] },
    { at: 0.5, turn: 0, tilt: 0 },
    { at: 0.9, turn: 6, tilt: -5, pucker: 0.3 },
    { at: 1.4, haste: 1.8, look: 'player', turn: 0, tilt: 5, pucker: 0, browL: 0.8, browR: 0.8, lidL: 0.9, lidR: 0.9, fan: [-0.25, 0.15, -0.4], fanTurn: [14, 0, 0], lean: -4 },
    { at: 2.0, haste: 1.1, browL: 0, browR: 0.4, fan: [0, 0, 0], fanTurn: [0, 0, 0], lean: 0 },
  ],
};

const both = (reaction: Reaction): readonly Clip[] => [REACTIONS[reaction], ...(QUIET[reaction] ?? [])];

export const CLIPS: Record<Act, Takes> = {
  ...REACTIONS,
  ...FEELINGS,
  capture: both('capture'),
  oppCapture: both('oppCapture'),
  noCapture: both('noCapture'),
  yourTurn: both('yourTurn'),
  oppBigCapture: both('oppBigCapture'),
  impatient: both('impatient'),
  pickUpCards: [REACTIONS.pickUpCards, COUNT_CARDS],
};
