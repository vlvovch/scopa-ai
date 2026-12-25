// Plays a Clip: each frame it writes the pose the keys up to now add up to.

import type { Glance } from '../face/Gaze';
import type { Vec3 } from '../sculpt/sdf';
import { CHANNEL_COUNT, channelIndex, CHANNELS, type Channel, type Clip, type HandPose } from './pose';

/** The combined pose of all layers in one frame. */
export class Pose {
  readonly channels = new Float64Array(CHANNEL_COUNT);
  readonly swingAmount = new Float64Array(CHANNEL_COUNT);
  readonly swingRate = new Float64Array(CHANNEL_COUNT);
  /** null = resting. */
  free: HandPose | null = null;
  hold: HandPose | null = null;
  fan: Vec3 = ZERO;
  fanTurn: Vec3 = ZERO;
  look: Glance | null = null;
  shake: { by: Vec3; hz: number } | null = null;
  wave: { degrees: number; hz: number } | null = null;
  haste = 1;
  drum = 0;
  /** Whether the shaking and waving is for both hands. */
  both = false;

  reset(base: Float64Array): void {
    this.channels.set(base);
    this.swingAmount.fill(0);
    this.free = this.hold = null;
    this.fan = this.fanTurn = ZERO;
    this.look = null;
    this.shake = this.wave = null;
    this.haste = 1;
    this.drum = 0;
    this.both = false;
  }
}

const ZERO: Vec3 = [0, 0, 0];

/** Channels that grow and shrink with a persona's energy. */
const BODILY = new Set<Channel>([
  'lean', 'sway', 'twist', 'rise', 'shrugL', 'shrugR', 'pushL', 'pushR', 'nod', 'turn', 'tilt', 'headOut',
]);

const isChannel = (key: string): key is Channel => key in channelIndex;

export class ClipPlayer {
  private clip: Clip | null = null;
  time = 0;
  private loop = false;

  play(clip: Clip, loop = false): void {
    this.clip = clip;
    this.time = 0;
    this.loop = loop;
  }

  stop(): void {
    this.clip = null;
  }

  get active(): boolean {
    return this.clip !== null;
  }

  /** Moves on by dt and writes over what is in `pose`. */
  apply(dt: number, pose: Pose, energy: number): void {
    const { clip } = this;
    if (!clip) return;
    this.time += dt;
    if (this.time >= clip.length) {
      if (!this.loop) {
        this.clip = null;
        return;
      }
      this.time %= clip.length;
    }
    for (const key of clip.keys) {
      if (key.at > this.time) break;
      for (const name in key) {
        if (isChannel(name)) pose.channels[channelIndex[name]] = key[name]! * (BODILY.has(name) ? energy : 1);
      }
      if (key.haste !== undefined) pose.haste = key.haste;
      if (key.free !== undefined) pose.free = key.free;
      if (key.hold !== undefined) pose.hold = key.hold;
      if (key.both !== undefined) {
        pose.free = pose.hold = key.both;
        pose.both = key.both !== null;
      }
      if (key.fan) pose.fan = key.fan;
      if (key.fanTurn) pose.fanTurn = key.fanTurn;
      if (key.look !== undefined) pose.look = key.look;
      if (key.shake !== undefined) pose.shake = key.shake;
      if (key.wave !== undefined) pose.wave = key.wave;
      if (key.drum !== undefined) pose.drum = key.drum;
      if (key.swing !== undefined) {
        pose.swingAmount.fill(0);
        for (let i = 0; i < CHANNEL_COUNT; i++) {
          const swing = key.swing?.[CHANNELS[i]];
          if (!swing) continue;
          pose.swingAmount[i] = swing[0];
          pose.swingRate[i] = swing[1];
        }
      }
    }
  }
}
