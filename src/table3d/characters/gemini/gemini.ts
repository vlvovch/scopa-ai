import { createAndroid } from '../android/android';
import { ceramic } from '../ceramic/ceramic';
import type { CharacterFactory } from '../Character';
import { GEMINI_CLIPS, GEMINI_HABITS, GEMINI_MOODS, GEMINI_THINKING } from './clips';

export const SPEC = ceramic('gemini', {
  temper: { energy: 1, bounce: 0.14, tempo: 1.12, curiosity: 1.3, blinkEvery: 3.4, headShare: 0.58, restless: 0.7, breath: 0.35, thinking: GEMINI_THINKING },
  clips: GEMINI_CLIPS,
  moods: GEMINI_MOODS,
  resting: { smileL: 0.32, smileR: 0.24, browL: 0.28, browR: 0.22, tilt: 9, nod: 2, lidL: 0.12, lidR: 0.12 },
  restingHands: { free: { at: [1.12, 0.18, 1.71], fingers: [-0.42, -0.07, 1], palm: [0, -1, 0], shape: 'flat', elbow: 0.14 } },
  heart: { rate: 0.3, depth: 0.25, rest: 0.54 },
}, { clips: GEMINI_HABITS, every: 11, seed: 29 });

export const create: CharacterFactory = (options) => createAndroid(SPEC, options);
