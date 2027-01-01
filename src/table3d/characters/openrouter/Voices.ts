import { MathUtils, Vector3 } from 'three';

// Paired lines for each of the three branches on the chest, front to back.
export const FIBRES = [0x50f2ea, 0xffad56, 0xb483ff, 0x4edada, 0xffbe78, 0xbd91ff] as const;

export class Voices {
  /** Cable index, progress from the temple to the switch, and brightness. */
  readonly route = new Vector3();
  private called = false;

  /** Thinking speeds up the exchange. A glance to a new caller transfers it immediately. */
  update(dt: number, activity: number, call: boolean): void {
    const busy = MathUtils.clamp(activity, 0, 1);
    const r = this.route;
    r.y += dt * (0.36 + busy * 1.04);
    if (call && !this.called) r.y = 1;
    this.called = call;
    if (r.y >= 1) {
      r.x = (r.x + Math.floor(r.y)) % FIBRES.length;
      r.y %= 1;
    }
    // Fade the handoff at both ends so no light jumps between cables.
    r.z = (0.13 + 0.87 * busy) * Math.min(1, r.y * 12, (1 - r.y) * 12);
  }
}
