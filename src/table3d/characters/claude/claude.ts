import { createAndroid } from '../android/android';
import { ceramic } from '../ceramic/ceramic';
import type { CharacterFactory } from '../Character';
import { CLAUDE_CLIPS, CLAUDE_MOODS, PONDER } from './clips';

export const SPEC = ceramic('claude', {
  temper: { energy: 0.9, bounce: 0.1, tempo: 0.95, curiosity: 0.9, blinkEvery: 4.2, headShare: 0.62, restless: 0.5, breath: 0.4, thinking: PONDER },
  resting: { smileL: 0.24, smileR: 0.34, browL: 0.05, browR: 0.12, tilt: -8, nod: -2 },
  clips: CLAUDE_CLIPS,
  moods: CLAUDE_MOODS,
  heart: { rate: 0.24, depth: 0.45, rest: 0.54 },
});

export const create: CharacterFactory = (options) => createAndroid(SPEC, options);
