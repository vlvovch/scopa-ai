// Gemini: the dreamer. A pearl face under a cranium of midnight-blue glass
// in which a small night sky turns; one blue eye, one violet, and two lights
// in the chest that circle one another. Quick, light, curious.

import type { QualityLevel } from '../../contract';
import { createAndroid, type AndroidSpec } from '../android/android';
import { coreSeat } from '../android/body';
import type { CharacterFactory } from '../Character';
import { Habit } from '../rig/Habit';
import { BODY, LENS_RING, LIGHT, PEARL_SHEEN, PLAN, SEAMS } from './body';
import { GEMINI_CLIPS, GEMINI_HABITS, GEMINI_MOODS, GEMINI_THINKING } from './clips';
import { Dome } from './Dome';
import { ABOVE, CHEEKS, CRANIUM, HEAD, SOFT_FOLDS } from './head';
import { Twins } from './Twins';
import { silverWire } from './Wire';

const spec = (quality: QualityLevel): AndroidSpec => ({
  id: 'gemini',
  plan: { ...PLAN, ...HEAD.plan },
  temper: { energy: 1, bounce: 0.14, tempo: 1.12, curiosity: 1.3, blinkEvery: 3.4, headShare: 0.58, restless: 0.7, breath: 0.35, thinking: GEMINI_THINKING },
  clips: GEMINI_CLIPS,
  moods: GEMINI_MOODS,
  resting: { smileL: 0.32, smileR: 0.24, browL: 0.28, browR: 0.22, tilt: -4, nod: 5, lidL: 0.12, lidR: 0.12 },
  look: BODY,
  light: LIGHT,
  seams: SEAMS,
  head: (plan) => [...HEAD.parts(plan), LENS_RING],
  jaw: HEAD.jaw,
  face: ({ figure }) => {
    const face = HEAD.face(figure);
    const { material } = face.shell;
    const drawn = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      drawn.call(material, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace('#include <alphamap_fragment>', `#include <alphamap_fragment>\n{\n${PEARL_SHEEN}\n${SOFT_FOLDS}\n}`);
    };
    material.customProgramCacheKey = () => 'table3d-android-head-pearl';
    return face;
  },
  heart: { rate: 0.3, depth: 0.25 },
  works: ({ figure }) => {
    const dome = new Dome(figure, figure.meshes.dome, quality === 'low');
    const wire = silverWire(CRANIUM, CHEEKS, ABOVE);
    figure.addToHead(wire);
    const habit = new Habit(figure, GEMINI_HABITS, 11, 29);
    const twins = new Twins(figure, coreSeat(PLAN, BODY));
    return {
      update: (dt, time) => {
        dome.update(dt, time);
        twins.update(dt);
        habit.update(dt);
      },
      dispose: () => {
        dome.dispose();
        wire.geometry.dispose();
        wire.material.dispose();
        twins.dispose();
      },
    };
  },
});

export const create: CharacterFactory = (options) => createAndroid(spec(options.quality), options);
