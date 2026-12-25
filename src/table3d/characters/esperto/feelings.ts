// What the last few moves mean to Esperto (contract.ts, Feeling), and more
// ways of doing what he does all the time. He has seen everything before,
// except this; and even then it is his glasses that lose their composure.

import type { Act } from '../../contract';
import type { HandPose } from '../rig/pose';
import type { Takes } from '../rig/Repertoire';
import { clip, CLIPS, SWAY, TAIL } from './moves';

/** The tail goes after the card, flat along the table, coils around nothing, and brings that before his eyes. */
const REACH: HandPose = { at: [0.25, 0.2, 3.9], fingers: [-0.2, 0.06, 1], palm: [0.2, 1, 0], shape: 'point', elbow: 0.35 };
const CAUGHT: HandPose = { at: [1.85, 3.0, 2.0], fingers: [-0.1, 1, 0.15], palm: [-0.6, 0, 0.8], shape: 'fist', elbow: 0.1 };
/** Up like an exclamation mark; and then it wilts. */
const STIFF: HandPose = { at: [1.75, 3.55, 1.5], fingers: [0, 1, 0.05], palm: [-0.4, 0, 1], shape: 'point', elbow: 0.05 };
const WILTED: HandPose = { at: [1.75, 2.35, 1.85], fingers: [0, 0.8, 0.6], palm: [-0.2, -0.7, 0.7], shape: 'claw', elbow: 0.05 };
/** A judge's hammer. */
const GAVEL_UP: HandPose = { at: [1.65, 2.6, 2.1], fingers: [-0.1, 0.9, 0.4], palm: [0, -0.6, 0.8], shape: 'claw', elbow: 0.25 };
const GAVEL_DOWN: HandPose = { at: [1.0, 0.16, 2.75], fingers: [-0.3, -0.02, 1], palm: [0, -1, 0], shape: 'flat', elbow: 0.45 };
/** Two coils of the tip, nearly touching: by that much. */
const THIS_MUCH: HandPose = { at: [1.5, 2.55, 2.1], fingers: [-0.2, 1, 0.1], palm: [-1, 0, 0.3], shape: 'pinch', elbow: 0.1 };

const AGHAST = { lidL: 1.1, lidR: 1.1, browL: 0.9, browR: 0.9, browTilt: -0.5, smileL: -0.3, smileR: -0.4, pupil: 0.55 } as const;
const GRIEVED = { smileL: -0.3, smileR: -0.42, frown: 0.9, browTilt: -0.9, browL: 0.2, browR: 0.2, lidL: 0.45, lidR: 0.45, lidTilt: -0.6, pupil: 1 } as const;
const CONTENT = { smileL: 0.9, smileR: 1, lidL: 0.42, lidR: 0.42, lidLow: 0.2, browL: 0, browR: 0.6 } as const;

export const ACTS: Partial<Record<Act, Takes>> = {
  ...CLIPS,
  capture: [
    CLIPS.capture,
    // As foreseen: the eyes close for a moment
    clip(2.4,
      { at: 0, haste: 1.2, look: 'table', nod: 7, lean: 3 },
      { at: 0.5, look: 'player', nod: -7, tilt: 6, rise: 0.12, lidL: 0, lidR: 0, lidLow: 0.3, smileL: 0.8, smileR: 0.9 },
      { at: 1.2, lidL: 0.5, lidR: 0.5, nod: 6, browR: 0.6 },
      { at: 1.7, nod: 0 },
    ),
    // Taps twice, like a stamp on a document
    clip(2.2,
      { at: 0, haste: 1.2, look: 'table', free: TAIL.rest, drum: 1, tilt: -6, sway: 3, smileR: 0.9, browR: 0.6 },
      { at: 1.0, look: 'player', tilt: 5, sway: -2, lidL: 0.45, lidR: 0.45 },
      { at: 1.6, drum: 0, free: null },
    ),
  ],
  oppCapture: [
    CLIPS.oppCapture,
    clip(2.2,
      { at: 0, haste: 1.1, look: 'table', tilt: 9, sway: 5, browL: 0.5, browR: 0.1, lidL: 0.55, lidR: 0.5 },
      { at: 0.7, tongue: 1 },
      { at: 1.2, tongue: 0, look: 'player', tilt: -4, sway: -2, browL: 0 },
    ),
    clip(2.1,
      { at: 0, haste: 1, look: 'table', rise: 0.16, nod: -6, lidL: 0.4, lidR: 0.4, frown: 0.25, smileL: 0.1, smileR: 0.1 },
      { at: 0.9, look: 'player', nod: 9, rise: 0 },
      { at: 1.5, nod: 0, frown: 0 },
    ),
  ],
  noCapture: [
    CLIPS.noCapture,
    // Offers it with the tip of the tail
    clip(2,
      { at: 0, haste: 1.2, look: 'table', free: TAIL.offer, nod: 6, lean: 3, browR: 0.5 },
      { at: 0.7, look: 'player', nod: -3, tilt: 7, lidL: 0.5, lidR: 0.5, smileR: 0.8 },
      { at: 1.2, free: null },
    ),
    clip(1.9,
      { at: 0, haste: 1.1, look: 'table', slip: 0.8, nod: 9, browL: 0.4, browR: 0.6 },
      { at: 0.9, look: 'player', nod: 4, tilt: -6 },
      { at: 1.4, slip: 0.3, nod: 0 },
    ),
  ],
  yourTurn: [
    CLIPS.yourTurn,
    clip(1.6, { at: 0, haste: 1.2, look: 'player', browL: 0.7, browR: 0.8, tilt: 7, sway: 3, nod: -3 }, { at: 0.7, tilt: -2, sway: 0, browL: 0, browR: 0.3, nod: 4 }, { at: 1.1, nod: 0 }),
    clip(1.7, { at: 0, haste: 1.1, look: 'player', nod: 9, lidL: 0.3, lidR: 0.3 }, { at: 0.6, nod: -2, lidL: 0.65, lidR: 0.65, tongue: 1 }, { at: 1.1, tongue: 0, nod: 0 }),
  ],
  pickUpCards: [
    CLIPS.pickUpCards,
    // Straightens the glasses first; one does this properly
    clip(3,
      { at: 0, haste: 1.4, look: 'cards', free: TAIL.glasses, slip: 0.9, nod: 7, lean: 3 },
      { at: 0.55, slip: 0, nod: -3, lidL: 0.8, lidR: 0.8 },
      { at: 1.0, haste: 1.1, free: null, sway: 7, tilt: 6, browR: 0.8, browL: 0.4 },
      { at: 1.7, sway: -3, tilt: -5, pupil: 1.15 },
      { at: 2.2, look: 'player', sway: 0, tilt: 3, lidL: 0.45, lidR: 0.45, browL: 0, browR: 0.5, smileL: 0.6, smileR: 0.8, pupil: 1 },
    ),
  ],
  oppBigCapture: [
    CLIPS.oppBigCapture,
    // A long hiss, and the eyes grow narrow
    clip(3,
      { at: 0, haste: 1.8, look: 'table', ...AGHAST, lean: -10, rise: 0.2, slip: 1, nod: -8, hood: 0.5 },
      { at: 0.55, haste: 1.2, look: 'player', lean: 6, rise: -0.05, nod: 7, hood: 0.9, headOut: 0.12, lidL: 0.32, lidR: 0.32, browL: -0.5, browR: -0.4, browTilt: 0.8, sneer: 0.5, tongue: 1, pupil: 0.6 },
      { at: 1.3, tongue: 0 },
      { at: 1.7, haste: 1, hood: 0, headOut: 0, lean: 0, nod: 3, sneer: 0, browTilt: 0, browL: 0, browR: 0.4, lidL: 0.5, lidR: 0.5, pupil: 1, slip: 0.4 },
    ),
  ],
  impatient: [
    CLIPS.impatient,
    // Dozes off, upright, and wakes with a flick of the tongue
    clip(4.6,
      { at: 0, haste: 0.8, look: 'player', lidL: 0.25, lidR: 0.25, sway: 5, tilt: 6 },
      { at: 1.2, lidL: 0, lidR: 0, nod: 13, rise: -0.3, slip: 1, sway: -3 },
      { at: 2.7, haste: 2, lidL: 1, lidR: 1, nod: -6, rise: 0.15, slip: 0.5, browL: 0.7, browR: 0.8, tongue: 1, sway: 0, tilt: 0 },
      { at: 3.2, haste: 1.1, tongue: 0, lidL: 0.6, lidR: 0.6, nod: 0, rise: 0, browL: 0, browR: 0.4 },
    ),
  ],

  // ---- Feelings
  robbed: [
    // The glasses slip; the tail shoots after it, catches nothing, and shows him that
    clip(3.6,
      { at: 0, haste: 2.6, look: 'table', ...AGHAST, slip: 0.8, lean: 9, headOut: 0.2, nod: 3, free: REACH, jaw: 0.25 },
      { at: 0.5, haste: 2, slip: 1.2, free: { ...REACH, shape: 'fist' } },
      { at: 0.72, haste: 1.7, free: CAUGHT, look: 'player', jaw: 0, turn: -24, nod: 5, lean: -2, headOut: 0.05, lidL: 0.8, lidR: 0.8, browL: 0.4, browR: 0.8 },
      { at: 1.3, haste: 2, free: { ...CAUGHT, shape: 'point' }, ...GRIEVED },
      { at: 1.75, haste: 1.2, free: TAIL.limp, look: 'player', turn: 0, nod: 13, rise: -0.45, sway: -3, tilt: -6, lidL: 0.6, lidR: 0.6, lidTilt: 0 },
      { at: 2.8, haste: 1, free: null, slip: 0.3, nod: 0, rise: 0, frown: 0.1 },
    ),
    // The tail stands up like an exclamation mark; then he breathes out, and all of it wilts
    clip(3.5,
      { at: 0, haste: 2.6, look: 'table', ...AGHAST, slip: 1.2, lean: -10, rise: 0.26, nod: -4, hood: 0.4, jaw: 0.3, free: STIFF },
      { at: 0.75, haste: 1, ...GRIEVED, lidL: 0, lidR: 0, jaw: 0, hood: 0, lean: 2, rise: -0.65, nod: 0, tongue: 1, free: WILTED },
      { at: 1.4, haste: 1.4, tongue: 0, free: TAIL.limp },
      { at: 1.9, haste: 1.2, look: 'player', lidL: 0.55, lidR: 0.55, nod: 11, rise: -0.25, browR: 0.6, frown: 0.4 },
      { at: 2.9, haste: 1, free: null, nod: 0, rise: 0, slip: 0.3 },
    ),
  ],
  robbedAgain: [
    // Again, young one? The tail is raised, and so is the hood
    clip(3.8,
      { at: 0, haste: 2, look: 'table', ...AGHAST, slip: 1.2, lean: -13, rise: 0.28, nod: -10, jaw: 0.45, hat: 0.12, hood: 0.4 },
      { at: 0.55, haste: 1.3, look: 'player', hat: 0, free: TAIL.scold, wave: { degrees: 15, hz: 1.4 }, hood: 1, jaw: 0.1, lean: 7, rise: 0.25, nod: 9, headOut: 0.16, lidL: 0.42, lidR: 0.42, browL: -0.5, browR: -0.1, browTilt: 0.7, frown: 0.8, smileL: -0.2, smileR: -0.3, tongue: 1 },
      { at: 1.2, tongue: 0 },
      { at: 2, haste: 1.1, wave: null, free: TAIL.glasses, hood: 0.1, headOut: 0, lean: 0, rise: 0, nod: 2, browTilt: 0, browL: 0, browR: 0.5 },
      { at: 2.7, slip: 0, frown: 0.2 },
      { at: 3.2, free: null, nod: 0 },
    ),
    // Raps the table twice: order in the study!
    clip(3.6,
      { at: 0, haste: 2.2, look: 'table', ...AGHAST, slip: 1.2, lean: -8, rise: 0.2, nod: -6, jaw: 0.2, free: GAVEL_UP },
      { at: 0.4, haste: 2.8, look: 'player', free: GAVEL_DOWN, hood: 0.8, jaw: 0, lean: 6, rise: 0, nod: 9, browL: -0.5, browR: -0.3, browTilt: 0.8, frown: 0.8, lidL: 0.5, lidR: 0.5, pupil: 0.7 },
      { at: 0.75, haste: 2.4, free: { ...GAVEL_UP, at: [1.35, 1.8, 2.4] }, rise: 0.1, nod: 5 },
      { at: 1.0, haste: 2.8, free: GAVEL_DOWN, rise: 0, nod: 11 },
      // A long look over the rim of the glasses
      { at: 1.5, haste: 1.1, lean: 8, headOut: 0.14, nod: 15, hood: 0.5, browL: 0.1, browR: 0.6, browTilt: 0, pupil: 1 },
      { at: 2.7, haste: 1, free: null, hood: 0, headOut: 0, lean: 0, nod: 0, slip: 0.3, frown: 0.2 },
    ),
  ],
  resigned: [
    // By all means. As usual
    clip(2.3,
      { at: 0, haste: 1.2, look: 'table', free: TAIL.offer, nod: 8, lidL: 0.12, lidR: 0.12, browL: 0.1, browR: 0.4, frown: 0.5, smileL: 0, smileR: 0.1, slip: 0.8, rise: -0.15 },
      { at: 0.9, look: 'player', nod: 3, tilt: -7, lidL: 0.42, lidR: 0.42 },
      { at: 1.5, haste: 1, free: null, rise: 0, slip: 0.3 },
    ),
    // Shuts his eyes, and shakes his old head
    clip(2.2,
      { at: 0, haste: 1.1, look: 'table', lidL: 0, lidR: 0, nod: 6, rise: -0.3, frown: 0.4, browTilt: -0.4, smileL: 0, smileR: 0, slip: 0.9, tongue: 1, swing: { turn: [6, 0.9] } },
      { at: 0.6, tongue: 0 },
      { at: 1.4, haste: 1.1, look: 'player', swing: null, lidL: 0.5, lidR: 0.5, browR: 0.5, nod: 0, rise: 0, slip: 0.3 },
    ),
  ],
  // Goes down behind the table with all the dignity left; a hat; two lenses
  robbedDespair: clip(5,
    { at: 0, haste: 2.1, look: 'table', ...AGHAST, slip: 1.2, hat: 0.3, lean: -16, rise: 0.3, nod: -11, jaw: 0.6, hood: 0.6, free: TAIL.high },
    { at: 0.6, haste: 1.05, look: 'player', hat: 0, hood: 0, jaw: 0, free: TAIL.limp, ...GRIEVED, lean: -10, sway: -10, rise: -2.45, nod: 5 },
    { at: 1.9, lidL: 0, lidR: 0 },
    { at: 2.6, haste: 1.3, lidL: 0.75, lidR: 0.75, browL: 0.5, browR: 0.5 },
    { at: 3.2, haste: 0.95, lean: 0, sway: 0, rise: -0.35, nod: 8, free: TAIL.glasses, lidL: 0.5, lidR: 0.5, frown: 0.4 },
    { at: 4, slip: 0, nod: 0, rise: 0 },
    { at: 4.4, free: null, frown: 0.1, browTilt: 0 },
  ),
  snatched: [
    // Touches the hat: too kind
    clip(2.6,
      { at: 0, haste: 1.7, look: 'player', free: TAIL.hat, ...CONTENT, rise: 0.12 },
      { at: 0.45, haste: 1.3, hat: 0.5, nod: 15, lean: 5, rise: -0.1, lidL: 0.25, lidR: 0.25, tilt: 5 },
      { at: 1.2, haste: 1.1, hat: 0, nod: -2, lean: 0, rise: 0.05, lidL: 0.5, lidR: 0.5 },
      { at: 1.8, free: null },
    ),
    // Tastes it: delicious
    clip(2.5,
      { at: 0, haste: 1.4, look: 'player', ...CONTENT, free: TAIL.flourish, rise: 0.28, hood: 0.5, nod: -7, lean: -5, swing: SWAY },
      { at: 0.4, tongue: 1, lidL: 0.1, lidR: 0.1, lidLow: 0.4 },
      { at: 1.1, tongue: 0, lidL: 0.45, lidR: 0.45, browR: 0.8 },
      { at: 1.7, free: null, hood: 0.1, swing: null, rise: 0.08 },
    ),
  ],
  nervous: [
    // Quite still. Only the tongue is not
    clip(3.4,
      { at: 0, haste: 1.3, rise: -0.25, lean: 6, headOut: 0.12, nod: 3, slip: 0.7, lidL: 0.95, lidR: 0.95, browL: 0.6, browR: 0.6, browTilt: -0.6, smileL: -0.1, smileR: -0.2, frown: 0.4, pupil: 0.5, hood: -0.1, free: TAIL.rest, drum: 1 },
      { at: 0.5, tongue: 1 }, { at: 0.85, tongue: 0 }, { at: 1.4, tongue: 1, tilt: -6 }, { at: 1.75, tongue: 0 }, { at: 2.3, tongue: 1, tilt: 4 }, { at: 2.6, tongue: 0 },
      { at: 3, haste: 1, drum: 0, free: null },
    ),
    // Straightens glasses that were straight
    clip(3.2,
      { at: 0, haste: 1.4, free: TAIL.glasses, nod: 6, rise: -0.15, browL: 0.6, browR: 0.6, browTilt: -0.6, lidL: 0.9, lidR: 0.9, smileL: -0.1, smileR: -0.2, frown: 0.35, pupil: 0.6 },
      { at: 0.7, slip: 0, nod: -2 }, { at: 1.3, slip: 0.8, nod: 5, sway: 4 }, { at: 1.8, slip: 0, nod: -2 },
      { at: 2.5, haste: 1, free: null, sway: 0, nod: 0 },
    ),
  ],
  relieved: clip(2.8,
    { at: 0, haste: 1.4, look: 'table', rise: 0.2, nod: -6, lidL: 0.95, lidR: 0.95, browL: 0.7, browR: 0.7 },
    { at: 0.55, haste: 1, look: 'player', rise: -0.45, nod: 8, lidL: 0, lidR: 0, lidLow: 0.3, tongue: 1, smileL: 0.5, smileR: 0.6, browL: 0.1, browR: 0.1, slip: 0.6 },
    { at: 1.2, tongue: 0 },
    { at: 1.7, haste: 1.1, rise: 0.05, nod: -2, lidL: 0.5, lidR: 0.5, slip: 0.2, browR: 0.5, smileL: 0.7, smileR: 0.9 },
  ),
  gloat: clip(2.9,
    { at: 0, haste: 1.3, look: 'player', ...CONTENT, lidL: 0.34, lidR: 0.34, rise: 0.3, hood: 0.7, lean: 4, headOut: 0.1, nod: 5, swing: SWAY },
    { at: 0.6, tongue: 1 },
    { at: 1.2, tongue: 0, browR: 0.9 },
    { at: 2.1, haste: 1, swing: null, hood: 0.1, rise: 0.08, headOut: 0, nod: 0, lean: 0 },
  ),
  // The old head goes down, slowly and all the way
  respect: clip(3.4,
    { at: 0, haste: 1.8, look: 'table', ...AGHAST, slip: 0.9, lean: 7, headOut: 0.14, nod: 3 },
    { at: 0.65, haste: 1.2, look: 'player', pupil: 1, slip: 0.4, lean: -3, headOut: 0, rise: 0.2, nod: -6, lidL: 0.7, lidR: 0.7, browTilt: 0, browL: 0.5, browR: 0.5, smileL: 0.4, smileR: 0.6 },
    { at: 1.15, haste: 1.05, free: TAIL.offer, nod: 27, lean: 10, rise: -0.4, lidL: 0, lidR: 0, browL: 0.1, browR: 0.1 },
    { at: 2.2, haste: 1.1, nod: 0, lean: 0, rise: 0, lidL: 0.6, lidR: 0.6 },
    { at: 2.7, free: null },
  ),
  byAHair: clip(3,
    { at: 0, haste: 1.8, look: 'table', ...AGHAST, slip: 1.1, lean: 9, headOut: 0.16, nod: 4 },
    { at: 0.6, haste: 1.3, look: 'player', free: THIS_MUCH, pupil: 1, lean: 0, headOut: 0, nod: 9, tilt: -9, lidL: 0.3, lidR: 0.65, browL: -0.3, browR: 0.7, browTilt: 0, frown: 0.6, smileL: -0.1, smileR: -0.2 },
    { at: 1.8, haste: 1, free: null, slip: 0.3, nod: 0, tilt: 3, lidL: 0.5, lidR: 0.5, frown: 0.1 },
  ),
};
