// Small things a figure does when nothing is asked of it: straightens its
// cards, watches a lamp. They come at uneven intervals, one after the other.

import type { Humanoid } from './Humanoid';
import type { Clip } from './pose';
import { seededRandom } from '../sculpt/noise';

export class Habit {
  private readonly random: () => number;
  private wait: number;
  private next = 0;

  /** `every`: seconds of doing nothing in between, on average. */
  constructor(private readonly figure: Humanoid, private readonly clips: readonly Clip[], private readonly every: number, seed: number) {
    this.random = seededRandom(seed);
    this.wait = every * 0.8;
  }

  update(dt: number): void {
    if (!this.figure.idle) {
      this.wait = Math.max(this.wait, this.every * 0.4);
      return;
    }
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = this.every * (0.6 + 0.8 * this.random());
    this.figure.perform(this.clips[this.next++ % this.clips.length]);
  }
}
