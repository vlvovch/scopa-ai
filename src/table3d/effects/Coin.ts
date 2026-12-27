// The movement of one gold coin: it tumbles through the air, clatters from
// edge to edge, rolls round on its rim lower and lower and comes to lie flat.

import { MathUtils, Quaternion, Vector3 } from 'three';

export const COIN = { radius: 0.34, thickness: 0.055 } as const;

const GRAVITY = -14.4;
/** Share of its speed that an edge keeps when it strikes the table. */
const BOUNCE = 0.4;
const FRICTION = 0.3;
/** With less energy than this left (speed squared) it does not jump any more, but rolls on its rim. */
const LIVELY = 1.1;
/** Nor does it once it has clattered for so long (seconds). */
const PATIENCE = 0.3;
/** Impacts follow each other quickly: several steps a frame. */
const STEP = 1 / 240;

const axis = new Vector3();
const lean = new Quaternion();

export class Coin {
  readonly position = new Vector3();
  readonly turn = new Quaternion();
  size = 1;
  /** The speed with which it struck something for the first time, for the one move() in which it did; else 0. */
  blow = 0;

  private readonly velocity = new Vector3();
  /** How it is turned when the tilt is taken away. */
  private readonly flat = new Quaternion();
  /** The tilt, -PI/2 to PI/2, and the direction of the level axis it tilts around. */
  private tilt = 0;
  private heading = 0;
  private spin = 0;
  /** Which way it rolls on its rim. */
  private sense = 1;
  /** Seconds since it struck something for the first time. */
  private struck = 0;
  /** 0..1 while it rolls on its rim; 1 = it lies. */
  private rolled = -1;
  private rollFrom = 0;
  /** The height it rolls or lies on. */
  private floor = 0;

  /** It has come down for good; others may lie on it. */
  get settled(): boolean {
    return this.rolled >= 0;
  }

  /** The height of its upper face, once it lies. */
  get top(): number {
    return this.position.y + (COIN.thickness / 2) * this.size;
  }

  toss(at: Vector3, random: () => number): void {
    const direction = random() * Math.PI * 2;
    const out = 0.8 + random() * 2.4;
    this.size = 0.8 + random() * 0.4;
    this.position.copy(at);
    this.position.y += 0.2;
    this.velocity.set(Math.cos(direction) * out, 4.2 + random() * 3, Math.sin(direction) * out * 0.8);
    this.flat.setFromAxisAngle(axis.set(0, 1, 0), random() * Math.PI * 2);
    this.heading = random() * Math.PI * 2;
    this.tilt = (random() - 0.5) * Math.PI;
    this.spin = 8 + random() * 14;
    this.sense = random() < 0.5 ? -1 : 1;
    this.struck = 0;
    this.rolled = -1;
  }

  /** `ground`: the height of what lies below; null beside the table. */
  move(dt: number, ground: number | null): void {
    this.blow = 0;
    for (let left = dt; left > 1e-6 && !this.settled; left -= STEP) this.fly(Math.min(STEP, left), ground);
    if (this.settled && ground !== null) this.roll(dt, ground);
    this.turn.copy(this.flat).premultiply(this.lean(this.tilt));
  }

  private lean(angle: number): Quaternion {
    return lean.setFromAxisAngle(axis.set(Math.cos(this.heading), 0, Math.sin(this.heading)), angle);
  }

  /** From its centre down to its lowest point. */
  private reach(): number {
    return this.size * (COIN.radius * Math.abs(Math.sin(this.tilt)) + (COIN.thickness / 2) * Math.cos(this.tilt));
  }

  private fly(dt: number, ground: number | null): void {
    const { velocity, position, size } = this;
    velocity.y += GRAVITY * dt;
    position.addScaledVector(velocity, dt);
    this.tilt += this.spin * dt;
    if (Math.abs(this.tilt) > Math.PI / 2) {
      // Past upright it tilts to the other side, with the other face up
      const half = Math.sign(this.tilt) * Math.PI;
      this.flat.premultiply(this.lean(half));
      this.tilt -= half;
    }
    if (this.struck > 0) this.struck += dt;
    if (ground === null || position.y - this.reach() > ground) return;

    // The blow meets the lowest point of the rim: it throws the coin up and turns it
    position.y = ground + this.reach();
    const arm = size * (COIN.radius * Math.cos(this.tilt) * Math.sign(this.tilt) - (COIN.thickness / 2) * Math.sin(this.tilt));
    const inertia = (size * COIN.radius) ** 2 / 4;
    const speed = velocity.y - this.spin * arm;
    if (speed < 0) {
      const blow = (-(1 + BOUNCE) * speed) / (1 + arm ** 2 / inertia);
      velocity.y += blow;
      this.spin -= (blow * arm) / inertia;
      const slide = Math.hypot(velocity.x, velocity.z);
      const slower = Math.max(0, 1 - (FRICTION * blow) / Math.max(slide, 1e-6));
      velocity.x *= slower;
      velocity.z *= slower;
      if (this.struck === 0) this.blow = -speed;
      this.struck ||= dt;
    }
    if (velocity.y ** 2 + inertia * this.spin ** 2 < LIVELY || this.struck > PATIENCE) {
      this.rolled = 0;
      this.rollFrom = this.tilt;
      this.floor = ground;
    }
  }

  /** The flatter it lies, the faster its point of contact runs round, until it stops all at once. */
  private roll(dt: number, ground: number): void {
    const steep = Math.abs(this.rollFrom);
    this.rolled = Math.min(1, this.rolled + dt / (0.36 + 0.18 * steep));
    this.tilt = this.rollFrom * (1 - this.rolled) ** 0.7;
    if (this.rolled < 1) this.heading += (this.sense * 8 * dt) / Math.sqrt(Math.abs(this.tilt) + 0.08);
    const { position, velocity } = this;
    velocity.multiplyScalar(Math.exp(-7 * dt));
    position.x += velocity.x * dt;
    position.z += velocity.z * dt;
    // What it lies on may be taken away
    this.floor = Math.max(ground, MathUtils.damp(this.floor, ground, 25, dt));
    position.y = this.floor + this.reach();
  }
}
