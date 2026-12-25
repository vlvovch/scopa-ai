// Lasting expressions. Values are for a neutral temperament; a persona's
// own `resting` values are added on top.

import type { Mood } from '../../contract';
import type { ChannelValues } from './pose';

export const MOODS: Record<Mood, ChannelValues> = {
  neutral: { lidL: 0.68, lidR: 0.68 },
  happy: {
    smileL: 0.75, smileR: 0.75, squint: 0.35, lidLow: 0.35, lidL: 0.72, lidR: 0.72, browL: 0.35, browR: 0.35,
    lean: 1, rise: 0.08, wag: 0.8, tilt: 3,
  },
  smug: {
    smileL: 0.35, smileR: 0.85, squint: 0.25, lidLow: 0.25, lidL: 0.46, lidR: 0.46, browL: -0.1, browR: 0.65,
    lean: -7, rise: 0.05, nod: -5, tilt: 5, wag: 0.5,
  },
  worried: {
    frown: 0.45, browL: 0.35, browR: 0.35, browTilt: -0.8, lidTilt: -0.5, lidL: 0.82, lidR: 0.82, lean: 5, rise: -0.05,
    shrugL: 0.08, shrugR: 0.08, earBackL: 16, earBackR: 16, earDrop: 8, wag: 0.1,
  },
  sad: {
    frown: 0.7, browL: 0.15, browR: 0.15, browTilt: -1, lidTilt: -0.8, lidL: 0.48, lidR: 0.48, lean: 7, rise: -0.16,
    shrugL: -0.06, shrugR: -0.06, nod: 8, earBackL: 24, earBackR: 24, earDrop: 22, wag: 0,
  },
  angry: {
    frown: 0.55, sneer: 0.45, browL: -0.5, browR: -0.5, browTilt: 0.9, lidTilt: 0.8, lidL: 0.6, lidR: 0.6, lidLow: 0.3,
    lean: 6, shrugL: 0.08, shrugR: 0.08, headOut: 0.08, earBackL: 34, earBackR: 34, wag: 0.35,
  },
  focused: {
    browL: -0.25, browR: -0.2, browTilt: 0.35, lidTilt: 0.2, lidL: 0.6, lidR: 0.6, lidLow: 0.22, lean: 5, headOut: 0.06, wag: 0.2,
  },
};
