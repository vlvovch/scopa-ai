// Taking cards: the hand stays on them all the way to the pile. The way is
// the cards' own (cards/gather.ts); here it becomes a wrist, a hand and a
// lean of the body, and the springs take over again once the hand has let go.

import { Quaternion, Vector3 } from 'three';
import { type Gather, gatherHand } from '../../cards/gather';
import { CARD_H } from '../../space';
import type { CollectPlan } from '../Character';
import { smooth } from './CardPlay';
import type { FingerPoseName } from './hand';
import { keepClear, stoop, upright, type Stoop } from './stoop';

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

/** Where on a card of this scale it is held, from its centre towards the top edge (as in CardPlay.ts). */
const grip = (scale: number) => (CARD_H / 2) * scale - 0.16;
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

/** Where the hand touches a card, in its own frame. */
export interface TakingPoints {
  /** Between thumb and index finger, when they pinch. */
  pinch: Vector3;
  /** Under the tips of the outstretched fingers. */
  flat: Vector3;
}

export class CardTake {
  /** It rests on the cards until the next begin(). */
  private waits = false;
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
    const come = gather.start > 0 ? smooth(time / gather.start) : 1;
    if (come < 1) {
      const height = 0.3 * Math.min(1.6, this.fromWrist.distanceTo(this.wrist)) * Math.sin(Math.PI * come);
      this.wrist.lerpVectors(this.fromWrist, this.wrist, come);
      this.wrist.y += height;
      this.hand.slerpQuaternions(this.fromHand, this.hand, come);
    }
    this.shape = now.press < 0.5 ? 'pinch' : now.clasp > 0.4 ? 'clasp' : 'flat';
    keepClear(this.nextWrist, stoop(this.nextWrist, this.shoulder, this.arm, body));
    this.crossing = smooth((this.nextWrist.x + 0.3) / 1.5);
  }

  private place({ card, press, touch: along, side }: ReturnType<typeof gatherHand>, wrist: Vector3, hand: Quaternion): void {
    // Fingers down the card, the palm on it; to hold its edge it turns over with the thumb up
    hand.copy(card.quaternion)
      .multiply(q.setFromAxisAngle(Z, side))
      .multiply(q.setFromAxisAngle(X, HOLD_TILT + (LIE_TILT - HOLD_TILT) * press))
      .multiply(q.setFromAxisAngle(Z, Math.PI))
      .multiply(q.setFromAxisAngle(Y, -Math.PI * press));
    const edge = grip(card.scale);
    wrist.set(0, edge + (along - edge) * press, 0.2 * Math.sin(Math.PI * press)).applyQuaternion(card.quaternion).add(card.position).sub(this.seat);
    wrist.sub(touch.lerpVectors(this.points.pinch, this.points.flat, press).applyQuaternion(hand));
  }
}
