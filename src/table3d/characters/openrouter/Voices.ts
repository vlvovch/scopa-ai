// The voices it is made of: six lamps round the lens, one for each. While
// nothing happens they speak one after the other; the pose channel `prop2`
// going up calls the next one at once. When the whole figure is glad all of
// them light up, when it is beaten they go out. Under the collar bone the
// lines blink that carry them.

import { Color } from 'three';
import type { Android } from '../android/android';
import { STATUS_COUNT, VOICES } from './body';

/** Seconds a voice speaks before the next one wakes: uneven, as in a conversation. */
const TURNS = [2.6, 1.7, 3.4, 2.1, 2.9, 1.5];
/** Lengths of light and dark on each line, seconds. */
const RHYTHM = [[0.9, 0.25], [0.3, 0.5], [1.7, 0.2], [0.16, 0.22], [0.6, 0.9]] as const;

export class Voices {
  private readonly lamps = VOICES.map((hex) => ({ color: new Color(hex), shown: new Color(0), level: 0.55 }));
  /** The light of each of them, for whatever else they shine in. */
  readonly lights: readonly Color[] = this.lamps.map((lamp) => lamp.shown);
  private readonly status: number[] = new Array<number>(STATUS_COUNT).fill(0);
  private speaking = 0;
  private left = TURNS[0];
  private called = false;
  /** Runs faster than the figure's own clock when there is much to say. */
  private clock = 0;

  constructor(private readonly android: Android) {
    const { uniforms } = android.light;
    uniforms.voiceLight = { value: this.lights };
    uniforms.statusLight = { value: this.status };
  }

  /** `busy`: 0..1, how hard they are at work. */
  update(dt: number, busy: number): void {
    const { figure } = this.android;
    const mood = Math.max(-1, figure.value('wag'));
    const call = figure.value('prop2') > 0.5;
    this.left -= dt * (1 + 5 * busy);
    if (this.left <= 0 || (call && !this.called)) {
      this.speaking = (this.speaking + 1) % this.lamps.length;
      this.left = TURNS[this.speaking];
    }
    this.called = call;
    const quick = 1 - Math.exp(-14 * dt), slow = 1 - Math.exp(-3.5 * dt);
    const awake = 1 + 0.9 * Math.min(0, mood);
    for (let i = 0; i < this.lamps.length; i++) {
      const lamp = this.lamps[i];
      const wanted = awake * (i === this.speaking ? 4 + busy : 0.55 + 1.8 * Math.max(0, mood - 0.3));
      lamp.level += (wanted - lamp.level) * (wanted > lamp.level ? quick : slow);
      lamp.shown.copy(lamp.color).multiplyScalar(lamp.level);
    }
    this.clock += dt * (1 + busy);
    for (let i = 0; i < this.status.length; i++) {
      const [on, off] = RHYTHM[i];
      const lit = (this.clock + i * 0.7) % (on + off) < on ? 1 : 0.12;
      this.status[i] += (lit * awake - this.status[i]) * quick;
    }
  }
}
