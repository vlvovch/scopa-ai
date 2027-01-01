import { createAndroid } from '../android/android';
import { ceramic } from '../ceramic/ceramic';
import type { CharacterFactory } from '../Character';
import { GPT_CLIPS, GPT_HABITS, GPT_MOODS, GPT_THINKING, PLACED, PLACED_BOTH } from './clips';

export const SPEC = ceramic('gpt', {
  temper: { energy: 0.9, bounce: 0.04, tempo: 1.02, curiosity: 0.7, blinkEvery: 4.2, headShare: 0.58, restless: 0.36, breath: 0.52, thinking: GPT_THINKING },
  resting: { browL: 0.18, browR: 0.1, lidL: 0.04, lidR: 0.02, rise: 0.06, tilt: -11, twist: -5, turn: -6, nod: -1, sway: -2 },
  restingHands: { empty: PLACED_BOTH, free: PLACED },
  clips: GPT_CLIPS,
  moods: GPT_MOODS,
  heart: { rate: 0.2, depth: 0.3, rest: 0.54 },
}, { clips: GPT_HABITS, every: 14, seed: 41 });

export const create: CharacterFactory = (options) => createAndroid(SPEC, options);
