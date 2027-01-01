// Relay, the switchboard operator. Each cable carries one of the six voices.
import { createAndroid, type AndroidSpec } from '../android/android';
import { ceramic } from '../ceramic/ceramic';
import type { CharacterFactory } from '../Character';
import { Habit } from '../rig/Habit';
import { ASIDES, CLIPS, COMPLAINTS, MOODS, THINKING } from './clips';
import { Mane } from './Mane';
import { Voices } from './Voices';

export const SPEC: AndroidSpec = {
  ...ceramic('openrouter', {
    temper: { energy: 1.1, bounce: 0.16, tempo: 1.08, curiosity: 1.5, blinkEvery: 3, headShare: 0.6, restless: 0.8, breath: 0.5, thinking: THINKING },
    resting: { smileL: 0.2, smileR: 0.46, browL: 0.05, browR: 0.22, tilt: 3, nod: -3 },
    restingHands: { free: { at: [1.14, 0.18, 1.76], fingers: [-0.4, -0.09, 1], palm: [0, -1, 0], shape: 'flat', elbow: 0.15 } },
    clips: CLIPS,
    moods: MOODS,
    heart: { rate: 0.4, depth: 0.35, rest: 0.54 },
  }),
  works: ({ figure, light }) => {
    const voices = new Voices();
    light.uniforms.route = { value: voices.route };
    const mane = new Mane(figure, voices.route);
    const asides = new Habit(figure, ASIDES, 6.5, 41);
    const complaints = new Habit(figure, COMPLAINTS, 4.5, 7);
    return {
      update: (dt) => {
        (figure.value('prop3') > 0.5 ? complaints : asides).update(dt);
        voices.update(dt, figure.value('prop'), figure.value('prop2') > 0.5);
        mane.update(dt);
      },
      dispose: () => mane.dispose(),
    };
  },
};

export const create: CharacterFactory = (options) => createAndroid(SPEC, options);
