// The mouth of a figure that is speaking. With a recorded voice it follows the
// sound (Lips); without one the figure makes up syllables of its own, and this
// only keeps the time.

import type { Lips } from '../Character';
import type { Pose } from './ClipPlayer';
import { channelIndex, type ChannelValues, type Channel } from './pose';

/** The springs of jaw and lips. */
export const MOUTH_SPRING = { frequency: 6.5, damping: 0.8 };
/** Seconds such a spring comes after what it follows: 2 * damping / (2π * frequency). Lips are ahead of the sound by this. */
export const MOUTH_LAG = MOUTH_SPRING.damping / (Math.PI * MOUTH_SPRING.frequency);

/** How quickly speech takes the mouth over from a reaction and gives it back, per second. */
const TAKE_OVER = 9;
/** What every "ha" does with a body that laughs, units and degrees as in pose.ts. */
const SHAKE: ChannelValues = { rise: 0.085, shrugL: 0.09, shrugR: 0.09, nod: -3.2 };
/** How closely the body follows the voice there, per second: a little later than the mouth. */
const SHAKING = 22;
/** Nobody laughs with a straight face, whatever the act looks like. */
const GRIN: ChannelValues = { smileL: 0.9, smileR: 0.9, lidLow: 0.45, squint: 0.45 };

/** Lips that never come to an end (the sound was suspended) are left alone after this many seconds more. */
const PATIENCE = 1.5;

export class Talk {
  /** 0..1: how much of the face the talking has. */
  fade = 0;
  private left = 0;
  private lips: Lips | null = null;
  /** Set as long as a voice has the mouth, and until it has given it back. */
  private mouth: { open: number; round: number } | null = null;
  /** A voice was heard since the last act began. */
  private spoken = false;
  private laughing = false;
  /** 0..1: how far a "ha" has lifted the body. */
  private lift = 0;

  /** Another act begins, with a mouth of its own. */
  turn(): void {
    this.spoken = false;
  }

  /** The newest line counts: there is only one voice at a time. */
  begin(sec: number, lips?: Lips, laughing = false): void {
    this.left = lips ? sec + PATIENCE : sec;
    this.lips = lips ?? null;
    this.spoken = lips !== undefined;
    this.laughing = laughing && lips !== undefined;
    if (lips) this.mouth ??= { open: 0, round: 0 };
  }

  get active(): boolean {
    return this.left > 0;
  }

  /** The mouth follows a recorded voice. */
  get voiced(): boolean {
    return this.mouth !== null;
  }

  /** Real seconds: the sound does not run faster because the figure does. */
  update(dt: number): void {
    this.left = Math.max(0, this.left - dt);
    const lifted = this.laughing && this.mouth ? this.mouth.open * this.fade : 0;
    this.lift += (lifted - this.lift) * (1 - Math.exp(-SHAKING * dt));
    if (!this.mouth) {
      this.fade = Math.min(1, this.left * 5);
      return;
    }
    const heard = this.left > 0 ? this.lips?.now() ?? null : null;
    if (this.lips && !heard) this.left = 0;
    this.mouth = heard ?? { open: 0, round: 0 };
    const goal = heard ? 1 : 0;
    this.fade += Math.max(-dt * TAKE_OVER, Math.min(dt * TAKE_OVER, goal - this.fade));
    if (heard || this.fade > 0) return;
    this.lips = this.mouth = null;
  }

  /**
   * The voice leads the jaw, whatever a reaction does with it: that only makes
   * the vowels wider, so that the mouth still shuts between them. `jaw` and
   * `pucker`: how much this figure makes of it.
   */
  lead(pose: Pose, jaw: number, pucker: number): void {
    if (!this.mouth) return;
    const { channels: c, swingAmount } = pose;
    const { open, round } = this.mouth;
    const wide = Math.max(0, c[channelIndex.jaw]);
    const mix = (channel: number, goal: number) => {
      c[channel] += (goal - c[channel]) * this.fade;
      // Laughter would shake it open again
      swingAmount[channel] *= 1 - this.fade;
    };
    mix(channelIndex.jaw, open * jaw * (1 + 0.5 * wide));
    mix(channelIndex.pucker, round * pucker);
    if (!this.laughing) return;
    // The laughter of the act keeps a time of its own: the voice sets it now (shake)
    for (const channel in SHAKE) swingAmount[channelIndex[channel as Channel]] *= 1 - this.fade;
    for (const channel in GRIN) {
      const i = channelIndex[channel as Channel];
      c[i] += Math.max(0, GRIN[channel as Channel]! - c[i]) * this.fade;
    }
    c[channelIndex.frown] *= 1 - this.fade;
  }

  /** Laughter goes through the body: added to what rides on top of the springs, which are too slow for it. */
  shake(swung: Float64Array): void {
    if (this.lift < 1e-3) return;
    for (const channel in SHAKE) swung[channelIndex[channel as Channel]] += SHAKE[channel as Channel]! * this.lift;
  }

  /**
   * After the last word the jaw no longer shakes, whatever the act does with
   * it: laughing or babbling on without a sound looks like a voice gone missing.
   */
  rest({ swingAmount }: Pose): void {
    if (this.spoken) swingAmount[channelIndex.jaw] = 0;
  }
}
