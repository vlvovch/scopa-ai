// OpenRouter: the one put together from many. Shells of different colours
// over an open frame, a mane of light-guiding cables, and six voices that
// talk all the time.

import { createAndroid, type AndroidSpec } from '../android/android';
import type { CharacterFactory } from '../Character';
import { Habit } from '../rig/Habit';
import { BODY, LIGHT, openParts, PLAN, SEAMS } from './body';
import { ASIDES, CLIPS, COMPLAINTS, MOODS, THINKING } from './clips';
import { FACE, HEAD, PANEL } from './head';
import { Mane } from './Mane';
import { BONE, PETROL_FACE } from './palette';
import { inlayPanel } from './panel';
import { Voices } from './Voices';

const SPEC: AndroidSpec = {
  id: 'openrouter',
  plan: { ...PLAN, ...HEAD.plan },
  temper: { energy: 1.1, bounce: 0.16, tempo: 1.08, curiosity: 1.5, blinkEvery: 3, headShare: 0.6, restless: 0.8, breath: 0.5, thinking: THINKING },
  resting: { smileL: 0.2, smileR: 0.46, browL: 0.05, browR: 0.22, tilt: 3, nod: -3 },
  clips: CLIPS,
  moods: MOODS,
  look: BODY,
  light: LIGHT,
  seams: SEAMS,
  head: (plan) => [...HEAD.parts(plan), ...openParts(plan)],
  jaw: HEAD.jaw,
  face: ({ figure }) => {
    const face = HEAD.face(figure);
    inlayPanel(face.shell.material, figure.meshes.face.geometry, figure.meshes.head.geometry, figure.spec.plan.head, {
      mask: PANEL, surface: PETROL_FACE, brow: { color: BONE.color, metal: 0 }, lids: PETROL_FACE.lids, seam: 0.0065,
    });
    return face;
  },
  heart: { rate: 0.4, depth: 0.35 },
  works: (android) => {
    const { figure } = android;
    const voices = new Voices(android);
    const mane = new Mane(figure, FACE, voices.lights);
    const asides = new Habit(figure, ASIDES, 6.5, 41);
    const complaints = new Habit(figure, COMPLAINTS, 4.5, 7);
    return {
      update: (dt, time) => {
        const busy = Math.min(1, Math.max(0, figure.value('prop')));
        (figure.value('prop3') > 0.5 ? complaints : asides).update(dt);
        voices.update(dt, busy);
        mane.update(dt, time, busy);
      },
      dispose: () => mane.dispose(),
    };
  },
};

export const create: CharacterFactory = (options) => createAndroid(SPEC, options);
