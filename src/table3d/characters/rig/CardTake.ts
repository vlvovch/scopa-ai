// Taking cards: the hand stays on them all the way to the pile. The way is
// the cards' own (cards/gather.ts); here it becomes a wrist, a hand and a
// lean of the body, and the springs take over again once the hand has let go.

import { Quaternion, Vector3 } from 'three';
import { type Gather, gatherHand } from '../../cards/gather';
import type { CollectPlan } from '../Character';
import { smooth } from './CardPlay';
import type { FingerPoseName } from './hand';
import { gripPoint } from './playPath';
import { keepClear, stoop, upright, type Stoop } from './stoop';

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

/** The hand against the card, radians: reaching over its edge, and lying on it. */
const HOLD_TILT = 0.91;
const LIE_TILT = 0.24;
/** The body starts early, being slower than the hand. */
const AHEAD = 0.17;
/** Having let go the hand follows through for a moment. */
const FOLLOW = 0.1;
/** It does not wait for ever for what is to come. */
const PATIENCE = 2;

const q = new Quaternion();
const touch = new Vector3();
const rim = new Vector3();

/** Where the hand touches a card, in its own frame. */
export interface TakingPoints {
  /** Between thumb and index finger, when they pinch. */
  pinch: Vector3;
  /** Under the tips of the outstretched fingers, and when they clasp a packet. */
  flat: Vector3;
  clasp: Vector3;
}

export class CardTake {
  /** It rests on the cards until the next begin(). */
  private waits = false;
  /** It has laid down the first card itself, a moment ago. */
  private held = false;
  private gather: Gather | null = null;
  private time = 0;
  private pace = 1;
  private readonly now = gatherHand();
  private readonly soon = gatherHand();
  private readonly fromWrist = new Vector3();
  private readonly fromHand = new Quaternion();
  private readonly nextWrist = new Vector3();
  private readonly nextHand = new Quaternion();
  readonly wrist = new Vector3();
  readonly hand = new Quaternion();
  shape: FingerPoseName = 'flat';
  readonly body: Stoop = upright();
  /** 0..1: how far the playing arm crosses the body, where the other hand holds the cards. */
  crossing = 0;

  /** `shoulder` (at rest) and `seat` place the figure; `arm` is its length. */
  constructor(
    private readonly points: TakingPoints, private readonly shoulder: Vector3, private readonly arm: number, private readonly seat: Vector3,
  ) {}

  get active(): boolean {
    return this.gather !== null;
  }

  /** The hand starts from where it is. */
  begin({ gather, pace, waits }: CollectPlan, wrist: Vector3, hand: Quaternion): void {
    this.gather = gather;
    this.pace = pace;
    this.waits = waits ?? false;
    this.time = 0;
    this.fromWrist.copy(wrist);
    this.fromHand.copy(hand);
    this.place(gather.hand(0, this.now), this.nextWrist, this.nextHand);
    // Called off on the way there, it has not
    this.held = this.now.press < 0.5 && this.nextWrist.distanceTo(wrist) < 0.6;
    // The body is asked for before the next update(): having just played a card it is bent over the table, and stays there
    this.update(0);
  }

  cancel(): void {
    this.gather = null;
    this.crossing = 0;
    Object.assign(this.body, upright());
  }

  update(dt: number): void {
    const { gather, now, soon, body } = this;
    if (!gather) return;
    this.time += dt / this.pace;
    const ends = this.waits ? gather.start + PATIENCE : gather.lets + FOLLOW;
    if (this.time > ends) {
      this.cancel();
      return;
    }
    const last = this.waits ? gather.start : Infinity;
    const time = Math.min(this.time, last);
    gather.hand(time, now);
    gather.hand(Math.min(time + AHEAD, last), soon);
    this.place(now, this.wrist, this.hand);
    this.place(soon, this.nextWrist, this.nextHand);
    // The card it still holds by the edge is where it begins: soon there, it turns over the way it should
    const come = gather.start > 0 ? smooth(time / (gather.start * (this.held ? 0.35 : 1))) : 1;
    if (come < 1) {
      const height = 0.3 * Math.min(1.6, this.fromWrist.distanceTo(this.wrist)) * Math.sin(Math.PI * come);
      this.wrist.lerpVectors(this.fromWrist, this.wrist, come);
      this.wrist.y += height;
      this.hand.slerpQuaternions(this.fromHand, this.hand, come);
    }
    this.shape = now.press < 0.5 ? 'hold' : now.clasp > 0.4 ? 'clasp' : 'flat';
    keepClear(this.nextWrist, stoop(this.nextWrist, this.shoulder, this.arm, body));
    this.crossing = smooth((this.nextWrist.x + 0.3) / 1.5);
  }

  private place({ card, press, clasp, touch: along, side }: ReturnType<typeof gatherHand>, wrist: Vector3, hand: Quaternion): void {
    // Fingers down the card, the palm on it; to hold its edge it turns over with the thumb up
    hand.copy(card.quaternion)
      .multiply(q.setFromAxisAngle(Z, side))
      .multiply(q.setFromAxisAngle(X, HOLD_TILT + (LIE_TILT - HOLD_TILT) * press))
      .multiply(q.setFromAxisAngle(Z, Math.PI))
      .multiply(q.setFromAxisAngle(Y, -Math.PI * press));
    gripPoint(side, card.scale, rim);
    // Back over the edge to get on top of the card, or under it
    const away = Math.sin(Math.PI * press);
    rim.x -= Math.sin(side) * 0.25 * away;
    rim.y += Math.cos(side) * 0.25 * away;
    wrist.set(rim.x * (1 - press), rim.y + (along - rim.y) * press, 0.24 * away).applyQuaternion(card.quaternion).add(card.position).sub(this.seat);
    wrist.sub(touch.lerpVectors(this.points.flat, this.points.clasp, clasp).lerp(this.points.pinch, 1 - press).applyQuaternion(hand));
  }
}
