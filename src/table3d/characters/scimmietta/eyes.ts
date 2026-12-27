// What keeps Scimmietta's big eyes from staring: they never rest on one spot
// for long, the pupils never keep one size, and a blink shuts them altogether.
// The rest is in face/Eyes.ts (the material) and face/Gaze.ts (EyeManner).

import type { EyeManner } from '../face/Gaze';
import type { Humanoid } from '../rig/Humanoid';
import type { RigBone } from '../rig/skeleton';
import { noise3 } from '../sculpt/noise';

/** Where the openings of the lids face, degrees outwards and up; the same as `eyeSpace` in head.ts. */
export const SOCKET = [10, 0] as const;

const MANNER: EyeManner = { splay: 5.5, darts: 1.5, stray: 3.4 };

/** The pupils' answer to what she sees: wide for a face she likes, narrower for lamps. */
const WIDER = { player: 0.08, lamps: -0.12 } as const;

export class LivelyEyes {
  private clock = 0;
  private wider = 0;
  private readonly lids: readonly { low: RigBone; up: RigBone }[];

  constructor(private readonly figure: Humanoid) {
    figure.gaze.manner = MANNER;
    this.lids = ['L', 'R'].map((side) => ({ low: figure.skeleton.get(`lidLow${side}`), up: figure.skeleton.get(`lidUp${side}`) }));
  }

  update(dt: number): void {
    const { figure } = this;
    this.clock += dt;
    const { target, player } = figure.gaze;
    const wanted = target.distanceToSquared(player) < 1 ? WIDER.player : target.y > player.y ? WIDER.lamps : 0;
    // They open slowly and shut faster
    this.wider += (wanted - this.wider) * (1 - Math.exp(-dt * (wanted > this.wider ? 1.6 : 5)));
    // On eyes of this size the strip that a blink usually leaves open is easy to see: the lower lid meets the upper one
    const { blink } = figure.gaze;
    if (blink > 0) for (const { low, up } of this.lids) low.bone.quaternion.slerp(up.bone.quaternion, blink * blink);
    const breath = 0.045 * noise3(this.clock * 0.7, 21, 0, 4);
    figure.eyes!.setPupil(Math.min(1.5, Math.max(0.4, figure.value('pupil') + this.wider + breath)));
  }
}
