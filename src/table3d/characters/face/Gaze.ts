// Where a figure looks. The eyes jump to a new target, the head follows
// later and only part of the way; without anything to look at, the glance
// wanders between the own cards, the table and the player. Blinks included.

import { Euler, Quaternion, Vector3 } from 'three';
import { seededRandom } from '../sculpt/noise';
import { SpringBank } from '../rig/spring';

export interface GazeTemper {
  /** Glances per second when idle. */
  curiosity: number;
  /** Seconds between blinks, roughly. */
  blinkEvery: number;
  /** Share of a turn the head takes over from the eyes. */
  headShare: number;
}

/** Only the camera is farther away than this (seat space). */
const CAMERA_FROM = 11;
const EYE_YAW = 0.52;
const EYE_UP = 0.36;
const EYE_DOWN = 0.5;

const local = new Vector3();
const inverse = new Quaternion();
const euler = new Euler(0, 0, 0, 'YXZ');

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export type Glance = 'player' | 'cards' | 'table' | 'away' | 'up' | 'down';

export class Gaze {
  /** Rotation of each eyeball in the head. */
  readonly left = new Quaternion();
  readonly right = new Quaternion();
  /** How far the lids are shut by a blink, 0..1. */
  blink = 0;
  /** Vertical turn of the eyes, radians (up is positive): the lids go along. */
  pitch = 0;

  /** The point looked at, seat space. */
  readonly target = new Vector3(0, 8.4, 17);
  /** The player's eyes: where the camera was last seen. */
  readonly player = new Vector3(0, 8.4, 17);
  private readonly wanted = new Vector3(0, 8.4, 17);
  private readonly told = new Vector3();
  private isTold = false;
  private readonly random: () => number;
  private nextGlance = 0.8;
  private nextBlink = 1.4;
  private blinkTime = Infinity;
  private nextTremor = 0;
  private readonly tremor = new Vector3();
  private onPlayer = true;
  private lastGlance: Glance | null = null;

  // Per eye yaw and pitch; then head yaw and pitch
  private readonly eyes = new SpringBank(4);
  private readonly headTurn = new SpringBank(2);

  constructor(private readonly temper: GazeTemper, seed: number, private readonly eyeOffset: Vector3 | null) {
    this.random = seededRandom(seed);
    this.eyes.frequency.fill(9);
    this.eyes.damping.fill(1);
    this.headTurn.frequency.fill(1.15);
    this.headTurn.damping.fill(0.85);
  }

  /** null: look around freely again. */
  lookAt(target: Vector3 | null): void {
    this.isTold = target !== null;
    if (!target) return;
    this.told.copy(target);
    if (target.z > CAMERA_FROM) this.player.copy(target);
  }

  get headYaw(): number {
    return this.headTurn.value[0];
  }
  /** Positive looks down. */
  get headPitch(): number {
    return this.headTurn.value[1];
  }

  private choose(glance: Glance, cards: Vector3): void {
    const r = this.random;
    switch (glance) {
      case 'player': this.wanted.copy(this.player); break;
      case 'cards': this.wanted.copy(cards); break;
      case 'table': this.wanted.set((r() - 0.5) * 5, 0, 3.6 + r() * 2.2); break;
      case 'away': this.wanted.set(r() < 0.5 ? -9 : 9, 3 + r() * 3, 9); break;
      case 'up': this.wanted.set((r() - 0.5) * 6, 13, 9); break;
      case 'down': this.wanted.set(0.2, 0, 2.6); break;
    }
  }

  /**
   * `cards`: the faces of the own fan, or null. `glance` overrides everything
   * for a moment (a reaction, a gesture). `from` is the centre of the head.
   */
  update(dt: number, haste: number, cards: Vector3 | null, glance: Glance | null, from: Vector3): void {
    const r = this.random;
    this.nextGlance -= dt * haste;
    if (glance) {
      if (glance === 'cards' && !cards) glance = 'down';
      // On the table, what it has been told to watch comes first
      if (glance === 'table' && this.isTold && this.told.z <= CAMERA_FROM) this.wanted.copy(this.told);
      else if (glance !== 'table' && glance !== 'away' && glance !== 'up') this.choose(glance, cards ?? this.player);
      else if (this.nextGlance <= 0 || glance !== this.lastGlance) {
        this.choose(glance, this.player);
        this.nextGlance = 0.7 + r() * 0.9;
      }
      this.onPlayer = glance === 'player';
    } else if (this.isTold) {
      this.wanted.copy(this.told);
      this.onPlayer = true;
    } else if (this.nextGlance <= 0) {
      const roll = r();
      this.onPlayer = !this.onPlayer && roll < 0.6;
      if (this.onPlayer) this.choose('player', this.player);
      else if (cards && roll > 0.45) this.choose('cards', cards);
      else this.choose(roll > 0.12 ? 'table' : 'away', this.player);
      this.nextGlance = (this.onPlayer ? 1.3 : 0.7) + (r() * 2) / this.temper.curiosity;
    }

    this.lastGlance = glance;

    if (this.wanted.distanceTo(this.target) > 4 && r() < 0.35 && this.blinkTime > 0.6) this.blinkTime = 0;
    this.target.copy(this.wanted);

    // The head: late, soft, and not the whole way
    local.subVectors(this.target, from);
    const flat = Math.hypot(local.x, local.z);
    const { headShare } = this.temper;
    // Not far to the side for something near, and down only a little: the
    // player should see a face, not an ear or the top of a hat
    const most = flat < 4 ? 0.42 : 0.75;
    this.headTurn.target[0] = clamp(Math.atan2(local.x, local.z) * headShare, -most, most);
    this.headTurn.target[1] = clamp(-Math.atan2(local.y, flat) * headShare, -0.42, 0.24);
    this.headTurn.step(dt, haste);

    // Eyes are never quite still
    this.nextTremor -= dt;
    if (this.nextTremor <= 0) {
      this.nextTremor = 0.35 + r() * 1.1;
      this.tremor.set((r() - 0.5) * 0.05, (r() - 0.5) * 0.035, 0);
    }

    this.nextBlink -= dt;
    if (this.nextBlink <= 0) {
      this.blinkTime = 0;
      // Now and then twice in a row
      this.nextBlink = r() < 0.18 ? 0.28 : this.temper.blinkEvery * (0.5 + r());
    }
    this.blinkTime += dt;
    const t = this.blinkTime;
    this.blink = t < 0.07 ? t / 0.07 : t < 0.1 ? 1 : t < 0.25 ? 1 - (t - 0.1) / 0.15 : 0;
  }

  /** Aims the eyeballs. `head` is the finished orientation of the head. */
  aim(dt: number, haste: number, head: Quaternion, headCentre: Vector3): void {
    if (!this.eyeOffset) return;
    inverse.copy(head).invert();
    const { target } = this.eyes;
    for (let side = 0; side < 2; side++) {
      local.subVectors(this.target, headCentre).applyQuaternion(inverse);
      local.x -= side === 0 ? this.eyeOffset.x : -this.eyeOffset.x;
      local.y -= this.eyeOffset.y;
      local.z -= this.eyeOffset.z;
      // Very near targets would cross the eyes
      const flat = Math.max(1.6, Math.hypot(local.x, local.z));
      target[side * 2] = clamp(Math.atan2(local.x, Math.max(1.6, local.z)), -EYE_YAW, EYE_YAW) + this.tremor.x;
      target[side * 2 + 1] = clamp(Math.atan2(local.y, flat), -EYE_DOWN, EYE_UP) + this.tremor.y;
    }
    this.eyes.step(dt, haste);
    const v = this.eyes.value;
    this.left.setFromEuler(euler.set(-v[1], v[0], 0));
    this.right.setFromEuler(euler.set(-v[3], v[2], 0));
    this.pitch = (v[1] + v[3]) / 2;
  }
}
