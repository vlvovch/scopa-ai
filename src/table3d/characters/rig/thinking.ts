// Pondering: a loop for as long as the figure is choosing its move. Which
// one is a matter of temperament.

import { HANDS, type Clip } from './pose';

const LOOKING = { lidL: 0.55, lidR: 0.62, browL: -0.3, browR: 0.45, lidLow: 0.2 } as const;

export const THINKING = {
  /** Strokes the chin, weighing the cards against the table. */
  chin: {
    length: 5.6,
    keys: [
      { at: 0, haste: 0.9, ...LOOKING, free: HANDS.chin, shake: { by: [0.05, 0.05, 0.02], hz: 1.5 }, look: 'cards', tilt: 7, nod: 3, lean: 3, pucker: 0.35 },
      { at: 1.7, look: 'table', tilt: -4, nod: 0, browL: 0.1, browR: 0.2 },
      { at: 3.2, look: 'up', tilt: 10, pucker: 0.6, shake: null, browL: 0.3, browR: 0.6 },
      { at: 4.3, look: 'cards', pucker: 0.1, smileR: 0.4, browL: -0.3, browR: 0.5, shake: { by: [0.05, 0.05, 0.02], hz: 1.5 } },
    ],
  },
  /** Drums on the table and looks from card to card. */
  drum: {
    length: 5,
    keys: [
      { at: 0, haste: 1, ...LOOKING, free: HANDS.table, drum: 0.8, look: 'cards', lean: 6, tilt: -5 },
      { at: 1.6, look: 'table', headOut: 0.12 },
      { at: 3, drum: 0, look: 'player', lidL: 0.4, lidR: 0.4, tilt: 5, headOut: 0 },
      { at: 3.8, drum: 0.8, look: 'cards', tilt: -5, lidL: 0.55, lidR: 0.62 },
    ],
  },
  /** Scratches the top of the head, none the wiser. */
  scratch: {
    length: 5,
    keys: [
      { at: 0, haste: 1.2, free: { at: [0.75, 1.15, 0.55], frame: 'head', touch: 'tip', fingers: [-0.55, 0.45, -0.7], palm: [-0.4, -0.9, -0.2], shape: 'claw', elbow: 0.8 },
        shake: { by: [0.05, 0.09, 0.05], hz: 4 }, look: 'cards', tilt: -12, browL: 0.6, browR: 0.3, browTilt: -0.4, pucker: 0.4, lidL: 0.85, lidR: 0.8 },
      { at: 1.8, look: 'up', shake: null, jaw: 0.2 },
      { at: 2.6, look: 'table', shake: { by: [0.05, 0.09, 0.05], hz: 4 }, tilt: 8, jaw: 0 },
      { at: 3.9, look: 'cards', tilt: -8 },
    ],
  },
  /** One finger at the temple. */
  temple: {
    length: 6,
    keys: [
      { at: 0, haste: 0.9, free: { at: [0.98, 0.3, 0.85], frame: 'head', touch: 'tip', fingers: [-0.5, 0.75, -0.4], palm: [-0.8, -0.3, -0.5], shape: 'point', elbow: 0.45 },
        look: 'cards', tilt: -8, lidL: 0.55, lidR: 0.55, browL: 0.1, browR: 0.1, shake: { by: [0.05, 0, 0], hz: 1.4 } },
      { at: 2.2, look: 'table', tilt: -4 },
      { at: 3.6, look: 'up', shake: null, lidL: 0.75, lidR: 0.75 },
      { at: 4.8, look: 'cards', tilt: -9, shake: { by: [0.05, 0, 0], hz: 1.4 } },
    ],
  },
  /** Hands still, only the eyes and the head work. */
  still: {
    length: 6,
    keys: [
      { at: 0, haste: 0.8, look: 'cards', tilt: 8, lidL: 0.6, lidR: 0.6, lidLow: 0.15, lean: 3 },
      { at: 2, look: 'table', tilt: -3 },
      { at: 3.7, look: 'up', tilt: 6, nod: -4 },
      { at: 4.8, look: 'cards', nod: 0 },
    ],
  },
} as const satisfies Record<string, Clip>;

export type ThinkingName = keyof typeof THINKING;
