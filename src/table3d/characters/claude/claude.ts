// Claude: the kind one. Warm ivory shells with copper seams, a soft face,
// amber eyes, and an ember in the chest that breathes while he thinks.

import { createAndroid, type AndroidSpec } from '../android/android';
import { ANDROID_PLAN } from '../android/plan';
import type { CharacterFactory } from '../Character';
import { BODY, LIGHT, SEAMS } from './body';
import { CLAUDE_CLIPS, CLAUDE_MOODS, PONDER } from './clips';
import { HEAD } from './head';

const SPEC: AndroidSpec = {
  id: 'claude',
  plan: { ...ANDROID_PLAN, ...HEAD.plan },
  temper: { energy: 0.9, bounce: 0.1, tempo: 0.95, curiosity: 0.9, blinkEvery: 4.2, headShare: 0.62, restless: 0.5, breath: 0.4, thinking: PONDER },
  resting: { smileL: 0.24, smileR: 0.34, browL: 0.05, browR: 0.12, tilt: 2, nod: -3 },
  clips: CLAUDE_CLIPS,
  moods: CLAUDE_MOODS,
  look: BODY,
  light: LIGHT,
  seams: SEAMS,
  head: HEAD.parts,
  jaw: HEAD.jaw,
  face: ({ figure }) => HEAD.face(figure),
  heart: { rate: 0.24, depth: 0.45 },
};

export const create: CharacterFactory = (options) => createAndroid(SPEC, options);
