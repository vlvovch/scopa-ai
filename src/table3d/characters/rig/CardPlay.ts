// Playing a card. The card's path is laid out exactly (playPath.ts); the hand
// follows the card, and springs take over again once it has let go. The hand
// holds the card by its upper edge, the thumb on the face; to push it into
// place it turns over and lays two fingertips on it.

import { Quaternion, Vector3 } from 'three';
import { fanPose, type HeldPose, PARTED } from '../../cards/layout';
import type { PlayCardPlan, PlayManner } from '../Character';
import type { FingerPoseName } from './hand';
import { along, clearance, gripPoint, playPath, playTimes, reachSide, TRACKS, type Knot, type PathPlan, type PlayTimes, type Spot } from './playPath';
import { keepClear, stoop, upright, type Stoop } from './stoop';

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};

/** Where the fingertips push a card: from its centre towards the top edge. */
const PUSH = 0.56;
/** The fingertips rest on the card, not in it. */
const SKIN = 0.06;
/**
 * A card that is held out for the player to see glows, and the fingers behind
 * its edge must not come forward through the glow: it is held so much nearer to
 * the thumb than to them.
 */
const BEHIND = 0.035;
/** The hand against the card, radians: reaching over its edge in the fan, and while it pushes. */
const REACH_TILT = 0.45;
const PUSH_TILT = 0.62;
/** The card that is asked for is pushed up out of the fan so far: there thumb and fingers find room above the others. The one in front needs less. */
const RAISE = 0.5;
const RAISE_FRONT = 0.3;
/** It takes the card by its upper corner at least so steeply, and stays above the others. */
const STEEP = -1.35;
/** The part of the reach after which the fingers begin to close: they need a moment. */
const CLOSES = 0.4;
/** The hand comes to it from so far outside, along its own fingers. */
const APPROACH = 0.6;
/** The body starts early, being slower than the hand. */
const AHEAD = 0.15;
/** Without a place to push it from, a card is put down so far short of its own. */
const SHORT = 1.4;

const fromPosition = new Vector3();
const fromRotation = new Quaternion();
const q = new Quaternion();
const unturn = new Quaternion();
const face = new Vector3();
const last = new Vector3();
const touch = new Vector3();
const rim = new Vector3();
const swayed = new Quaternion();
const heldPose: HeldPose = { x: 0, y: 0, z: 0, roll: 0, scale: 1 };

const STOOPING = Object.keys(upright()) as (keyof Stoop)[];

const spot = (): Spot => Object.fromEntries(TRACKS.map((track) => [track, 0])) as Spot;

export type Look = 'cards' | 'player' | 'table';

/** Where the eyes are in each manner, by the moments of the gesture. */
function looks(manner: PlayManner, times: PlayTimes, seed: number): ReadonlyArray<readonly [number, Look]> {
  const { out, laid, release, rest } = times;
  // Now and then a glance across the table afterwards: your turn
  const after: Array<readonly [number, Look]> = seed % 0.1 < 0.045 ? [[rest + 0.02, 'player']] : [];
  switch (manner) {
    case 'lay': return [[0, 'cards'], [out, 'table'], ...after];
    case 'slide': return [[0, 'cards'], [out, 'table'], [rest - (rest - laid) * 0.15, 'player']];
    case 'toss': return [[0, 'cards'], [out, 'table'], [release + 0.06, seed % 0.1 < 0.05 ? 'player' : 'table']];
    case 'snap': return [[0, 'cards'], [out, 'player'], [laid - (laid - out) * 0.32, 'table'], [laid + (release - laid) * 0.2, 'player']];
    // Once the card is out, a look across the table: here, what do you say?
    case 'show': return [[0, 'cards'], [out, 'player'], [out + (laid - out) * 0.62, 'table'], ...after];
  }
}

export interface CardWorkState {
  /** How firmly the hand is tied to `wrist` and `hand`, 0..1. */
  weight: number;
  /** It has let go, and is on its way out of the gesture. */
  gone: boolean;
  /** Units per second it still has then. */
  readonly drift: Vector3;
  readonly wrist: Vector3;
  readonly hand: Quaternion;
  shape: FingerPoseName;
  /** 0 = holds the card by its edge, 1 = fingertips on its face. */
  press: number;
  /** 0..1: how far the other hand holds out the fan for it. */
  offer: number;
  /** 0..1: how far it has set out for the table. */
  reaching: number;
  /** What the body has to do for the hand to get there. */
  readonly body: Stoop;
  /** 0..1: how far the playing arm crosses the body, below the hand with the fan. */
  crossing: number;
  /** Degrees the body adds: leaning towards the table, and the head nodding. */
  lean: number;
  nod: number;
  looking: Look | null;
}

/** Where a hand touches a card, in its own frame. */
export interface HandPoints {
  /** Between thumb and index finger, when they pinch. */
  pinch: Vector3;
  /** The tips of the fingers that push. */
  push: Vector3;
}

/** One card on its way from the fan to the table. */
export class CardPlay {
  time = -1;
  private readonly plan: PathPlan = {
    manner: 'lay', seed: 0, sec: 1, taking: false, target: { x: 0, y: 0, z: 0, yaw: 0 }, shoulder: 0, racked: false, showAt: { x: 0, y: 0, z: 0 }, from: { x: 0, z: 0 },
  };
  private times: PlayTimes = playTimes('lay', 1, false, 0);
  private knots: Knot[] = [];
  private looks: ReadonlyArray<readonly [number, Look]> = [];
  private slot = 0;
  private count = 1;
  private readonly inFan = spot();
  /** The fan as it was when the card was gripped. */
  private readonly gripped = { position: new Vector3(), rotation: new Quaternion() };
  private readonly now = spot();
  private readonly soon = { spot: spot(), card: new Vector3(), cardRotation: new Quaternion(), wrist: new Vector3(), hand: new Quaternion() };
  /** The card's frame, seat space. */
  readonly card = new Vector3();
  readonly cardRotation = new Quaternion();
  /** It lies on the table larger than it was in the fan, and grows on its way there. */
  cardScale = 1;
  private laidScale = 1;
  /** So much higher than on the cloth it is going to lie: on other cards. Its lower edge comes down on them, not between them. */
  private above = 0;
  readonly state: CardWorkState = {
    weight: 0, gone: false, drift: new Vector3(), wrist: new Vector3(), hand: new Quaternion(), shape: 'relaxed', press: 0, offer: 0, reaching: 0, body: upright(), crossing: 0, lean: 0, nod: 0, looking: null,
  };

  /** `body`: shoulder at rest and length of the arm, for a figure with arms, that holds its cards in a hand. */
  constructor(private readonly body?: { shoulder: Vector3; arm: number }) {}

  /** `target` and `showAt` in seat space; `shoulder`: the x of the arm that plays. */
  start(plan: PlayCardPlan, target: Vector3, showAt: Vector3, count: number, shoulder: number): void {
    this.time = 0;
    this.slot = Math.min(plan.slot, count - 1);
    this.count = count;
    const { manner, seed, taking, from } = plan;
    const sec = Math.max(0.02, plan.sec);
    this.laidScale = plan.scale ?? 1;
    this.above = Math.max(0, target.y - clearance(Math.PI / 2, 0, this.laidScale));
    Object.assign(this.plan, { manner, seed, sec, taking, shoulder, racked: !this.body });
    Object.assign(this.plan.target, { x: target.x, y: target.y, z: target.z, yaw: plan.yaw ?? 0 });
    Object.assign(this.plan.showAt, { x: showAt.x, y: showAt.y, z: showAt.z });
    Object.assign(this.plan.from, from
      ? { x: target.x + from.x - plan.target.x, z: target.z + from.z - plan.target.z } : { x: target.x, z: target.z - SHORT });
    this.times = playTimes(manner, sec, taking, seed);
    this.looks = looks(manner, this.times, seed);
    this.knots = [];
    this.state.gone = false;
    this.state.drift.set(0, 0, 0);
  }

  get active(): boolean {
    return this.time >= 0;
  }

  /** Where the wrist would have to be to take the card out of the fan if that were here. Right after start(). */
  grasp(fan: { position: Vector3; rotation: Quaternion }, hand: HandPoints, wrist: Vector3): Vector3 {
    const { inFan, card, cardRotation, times: { grip } } = this;
    this.time = grip;
    this.readFan(fan);
    this.knots = playPath(this.plan, inFan);
    this.placeCard(grip, this.now, card, cardRotation);
    this.placeHand(grip, this.now, card, cardRotation, hand, wrist, this.state.hand);
    this.knots = [];
    this.time = 0;
    return wrist;
  }

  /** The card has not left the hand that holds it yet. */
  get drawing(): boolean {
    return this.active && this.time < this.times.out;
  }

  /** Until when the other cards stand apart (CardTable.ts closes them again). */
  get loose(): number {
    return this.times.out + 0.3;
  }

  cancel(): void {
    this.time = -1;
    const { state } = this;
    state.weight = state.offer = state.reaching = state.crossing = state.press = state.lean = state.nod = 0;
    Object.assign(state.body, upright());
    state.looking = null;
  }

  update(dt: number, fan: { position: Vector3; rotation: Quaternion }, hand: HandPoints): void {
    if (!this.active) return;
    this.time += dt;
    const { state, times, time: t, now } = this;

    if (t < times.grip || this.knots.length === 0) {
      // The place in the fan keeps up with the hand that holds it, and with it the way out
      this.readFan(fan);
      this.knots = playPath(this.plan, this.inFan);
      this.gripped.position.copy(fan.position);
      this.gripped.rotation.copy(fan.rotation);
    }
    this.placeCard(t, now, this.card, this.cardRotation);
    this.stayInFan(t, fan);
    this.cardScale = this.scaleAt(t);

    state.looking = null;
    for (const [from, look] of this.looks) if (t >= from) state.looking = look;
    const over = Math.max(times.rest, times.release);
    if (t >= times.release) {
      this.letGo(dt, t - times.release);
      if (t >= over + 0.3) this.cancel();
      return;
    }
    last.copy(state.wrist);
    state.press = this.placeHand(t, now, this.card, this.cardRotation, hand, state.wrist, state.hand);
    if (dt > 0) state.drift.subVectors(state.wrist, last).divideScalar(dt).clampLength(0, 9);
    state.weight = smooth(t / (times.grip * 0.96));
    state.shape = state.press > 0.4 ? 'push' : t > times.grip * CLOSES ? 'hold' : 'open';
    state.offer = smooth(t / (times.grip * 0.8)) * (1 - smooth((t - times.out) / 0.3));
    state.reaching = smooth((t - times.out) / ((times.laid - times.out) * 0.75));
    state.lean = now.lean;
    state.nod = now.nod;
    this.lean(t, hand);
  }

  /** The body follows from where the hand will be in a moment. */
  private lean(t: number, hand: HandPoints): void {
    const { body, soon, times, state } = this;
    if (!body) return;
    // It may not lean so far ahead that it leaves the card before the hand does
    const then = Math.min(t + AHEAD, times.release);
    this.placeCard(then, soon.spot, soon.card, soon.cardRotation);
    this.placeHand(then, soon.spot, soon.card, soon.cardRotation, hand, soon.wrist, soon.hand);
    keepClear(soon.wrist, stoop(soon.wrist, body.shoulder, body.arm, state.body));
    const share = smooth(t / (times.grip * 0.7));
    for (const part of STOOPING) state.body[part] *= share;
    // Not yet while the hand is up at the fan
    const low = 1 - 0.6 * smooth((soon.wrist.y - 0.9) / 1.1);
    state.crossing = smooth((t - times.out) / 0.16) * smooth((soon.wrist.x + 0.7) / 1.3) * low;
  }

  /** The hand leaves the card, `t` seconds ago: a throw is carried through, otherwise the fingers lift off. Then the springs take it home. */
  private letGo(dt: number, t: number): void {
    const { state, plan: { manner } } = this;
    const thrown = manner === 'toss';
    if (!state.gone) {
      state.gone = true;
      if (!thrown) state.drift.set(0, 1.5, -0.7);
    }
    state.wrist.addScaledVector(state.drift, dt);
    state.drift.multiplyScalar(Math.exp(-11 * dt));
    // The wrist goes on turning the way it has set the card spinning
    if (thrown) state.hand.premultiply(q.setFromAxisAngle(Y, -7 * dt * Math.exp(-11 * t)));
    state.weight = 1 - smooth(t / 0.24);
    state.shape = thrown && t < 0.2 ? 'open' : 'relaxed';
    state.press = state.offer = state.lean = state.nod = state.crossing = 0;
    state.reaching = thrown ? 1 - smooth(t / 0.25) : 0;
  }

  /** The fan sways while the card is drawn: as long as it is between the others it sways along. */
  private stayInFan(t: number, fan: { position: Vector3; rotation: Quaternion }): void {
    const { gripped, times, card } = this;
    const share = this.body && t >= times.grip ? 1 - smooth((t - times.out) / 0.2) : 0;
    if (share === 0) return;
    swayed.copy(fan.rotation).multiply(q.copy(gripped.rotation).invert());
    touch.copy(card).sub(gripped.position).applyQuaternion(swayed).add(fan.position).sub(card);
    card.addScaledVector(touch, share);
    this.cardRotation.premultiply(q.identity().slerp(swayed, share));
  }

  /** Works out the card's spot in the fan. */
  private readFan(fan: { position: Vector3; rotation: Quaternion }): void {
    const { inFan } = this;
    const pose = fanPose(this.slot, this.count, heldPose);
    if (this.body) {
      const up = (this.slot === this.count - 1 ? RAISE_FRONT : RAISE) * smooth(this.time / (this.times.grip * 0.8));
      if (this.count > 1) pose.z -= PARTED * smooth(this.time / (this.times.grip * 0.5));
      pose.x -= Math.sin(pose.roll) * up;
      pose.y += Math.cos(pose.roll) * up;
    }
    fromPosition.set(pose.x, pose.y, pose.z).applyQuaternion(fan.rotation).add(fan.position);
    fromRotation.copy(fan.rotation).multiply(q.setFromAxisAngle(Z, pose.roll)).multiply(q.setFromAxisAngle(Y, Math.PI));
    face.copy(Z).applyQuaternion(fromRotation);
    inFan.x = fromPosition.x;
    inFan.y = fromPosition.y;
    inFan.z = fromPosition.z;
    // It faces its owner; from there it is always turned the same way round, past the hand with the fan
    inFan.turn = Math.atan2(-face.x, -face.z) + Math.PI;
    inFan.pitch = Math.asin(Math.min(1, Math.max(-1, face.y)));
    q.setFromAxisAngle(X, inFan.pitch).multiply(fromRotation.premultiply(unturn.setFromAxisAngle(Y, -inFan.turn)));
    inFan.roll = 2 * Math.atan2(q.z, q.w);
    if (inFan.roll > Math.PI) inFan.roll -= 2 * Math.PI;
    else if (inFan.roll < -Math.PI) inFan.roll += 2 * Math.PI;
    inFan.tilt = REACH_TILT;
    inFan.side = Math.max(this.body ? STEEP : -Infinity, reachSide(inFan, this.plan.shoulder));
  }

  private scaleAt(time: number): number {
    const { times: { out, laid }, laidScale } = this;
    return 1 + (laidScale - 1) * smooth((time - out) / (laid - out));
  }

  private placeCard(time: number, at: Spot, card: Vector3, rotation: Quaternion): void {
    along(this.knots, time, at);
    card.set(at.x, Math.max(at.y, clearance(at.pitch, at.roll, this.scaleAt(time)) + this.above), at.z);
    rotation.setFromAxisAngle(Y, at.turn).multiply(q.setFromAxisAngle(X, -at.pitch)).multiply(q.setFromAxisAngle(Z, at.roll));
  }

  /** Puts the hand on the card; returns how far it has changed over from the edge to the face. */
  private placeHand(
    time: number, { tilt: held, side }: Spot, card: Vector3, cardRotation: Quaternion, points: HandPoints, wrist: Vector3, hand: Quaternion,
  ): number {
    const { times } = this;
    const scale = this.scaleAt(time);
    const press = time > times.press ? smooth((time - times.press) / (times.pressed - times.press)) : 0;
    const tilt = held + (PUSH_TILT - held) * press;
    // Fingers down the card and through its plane, the palm towards them; it turns over with the thumb up
    hand.copy(cardRotation)
      .multiply(q.setFromAxisAngle(Z, side))
      .multiply(q.setFromAxisAngle(X, tilt))
      .multiply(q.setFromAxisAngle(Z, Math.PI))
      .multiply(q.setFromAxisAngle(Y, -Math.PI * press));
    gripPoint(side, scale, rim);
    // It comes from there, and back over the edge to get on top of the card
    const away = APPROACH * (1 - smooth(time / (times.grip * 0.95))) + 0.25 * Math.sin(Math.PI * press);
    rim.x -= Math.sin(side) * away;
    rim.y += Math.cos(side) * away;
    const behind = this.plan.manner === 'show' ? BEHIND : 0;
    wrist.set(rim.x * (1 - press), rim.y + (PUSH * scale - rim.y) * press, SKIN * press - behind * (1 - press) + 0.24 * Math.sin(Math.PI * press));
    wrist.applyQuaternion(cardRotation).add(card);
    wrist.sub(touch.lerpVectors(points.pinch, points.push, press).applyQuaternion(hand));
    return press;
  }
}
