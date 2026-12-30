// Taking cards: one movement for the cards and for the hand that takes them.
//
// A hand lies on the first card and draws it over the cloth, past the others,
// which come along underneath one after the other; near the pile the thumb
// lifts the packet's edge, the wrist turns it face down and lets it drop. All
// of it is laid out at the start (the way: gatherPath.ts) and can be asked for
// any moment: CardTable.ts moves the cards by it, and the opponent gets the
// same object to put a hand on them (rig/CardTake.ts, esperto/Snake.ts), so
// that the two can never come apart. World space; seconds at normal speed.

import { Quaternion, Vector3 } from 'three';
import type { Seat } from '../contract';
import { CARD_H, CARD_T, CARD_W, OPPONENT_SEAT } from '../space';
import { between, seeded } from '../venues/kit/random';
import { type Point, Progress, sweepOrder, Way } from './gatherPath';
import { stackY } from './layout';
import { carry, clamp01, overhang, Pose, smooth } from './motion';

export interface GatherPlan {
  seat: Seat;
  /** Where the cards lie, and where on the pile each of them ends. */
  cards: readonly Pose[];
  rest: readonly Pose[];
  /** The card the hand lies on: the one just played, if there is one; else one on top of the others, or the farthest. */
  first?: number;
  /** The first card has only just been laid down: the hand still holds its edge. */
  held?: boolean;
  /** Cards that stay on the table; the packet is lifted over them. */
  others: readonly Point[];
  /** The cards of earlier scopas, across the pile: the packet passes over them too, and over the pile. */
  across?: readonly Pose[];
  /** Until the hand lies on the first card. */
  reach: number;
  /** From then on until the packet lies on the pile, at most. */
  sec: number;
  /** 0 = in passing .. 1 = with relish. */
  relish: number;
  /** Any number: no two are quite the same. */
  seed: number;
  /** A scopa: the first card is held up here before it is tucked in under the others, across the pile. */
  show?: Pose | null;
}

/** Where a hand is, told by the card it lies on or holds. */
export interface GatherHand {
  /** The frame of that card (+y towards its top, which points at the opponent; +z out of its face). */
  readonly card: Pose;
  /** 1 = flat on its face, 0 = holding it by the upper edge. */
  press: number;
  /** How far the fingertips are from the card's centre, towards the upper edge. */
  touch: number;
  /** The fingers' turn about the card's normal, away from straight down the card. */
  side: number;
  /** 1 = the thumb is under the edge. */
  clasp: number;
  /** 1 = it lies on the outer end of a scopa's card, and pushes that in under the others. */
  pushes: number;
  /** False once it has let go. */
  holds: boolean;
}

export const gatherHand = (): GatherHand => ({ card: new Pose(), press: 1, touch: 0, side: 0, clasp: 0, pushes: 0, holds: false });

/** The opponent draws nothing further back: the hand with the cards rests there. (For the middle of a card of scale 1.) */
const EDGE: Record<Seat, number> = { cpu: -1.95, human: 3.3 };
/** How far to its own left the opponent can draw the packet; the arm nobody sees has no limit. */
const REACH: Record<Seat, number> = { cpu: 3, human: Infinity };
/** The wrist begins to turn this long before the packet leaves the table. */
const WIND = 0.13;
/** The part of the flight during which the hand turns the packet: past its edge, so that it can only fall the right way. */
const LETS = 0.46;
/** The turn runs ahead of the flight, and the packet falls flat. */
const AHEAD = 1.3;
/** A card in the hand drags on for so many seconds when it leaves the others. */
const DRAG = 0.07;
/** The lowest card in a packet stays so far above what is under it. */
const AIR = 0.008;
/** Height at which the packet passes over cards that stay. */
const HOVER = 0.2;
/** From so far away it rises over the pile and what sticks out of it. */
const CLIMB = 1.2;
/** Beside a card that is no further away, nothing rises steeply enough. */
const NEXT_TO = 0.05;
/** Seconds it takes to hold up the card of a scopa: up, there, and down beside the pile. */
const RISE = 0.32;
const LINGER = 0.2;
const LAY = 0.26;
/** And to push it in under the others: to set off, and for each unit of the way. */
const TUCK = { least: 0.18, each: 0.07 } as const;
/** Pushed, a card lies under the fingertips at its outer end; they keep so far away from the pile, for scale 1. */
const TIPS = 0.84;
const FINGERS = 0.16;
/** So far from the pile a card is laid down beside it: past its crooked edges, for scale 1. */
const BESIDE = 0.13;
/** One that lies further from the middle of the pile than this sticks out over its end. */
const OVER_THE_END = 0.7;
/** So far it moves away from the others, the way its face looks, before it turns back. */
const SLIPS = 1.1;

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const FLAT = new Quaternion().setFromAxisAngle(X, -Math.PI / 2);

const q = new Quaternion();
const v = new Vector3();
const spot: Point = { x: 0, z: 0 };
const other = new Pose();

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const pointOf = ({ position: { x, z }, scale }: Pose): Point => ({ x, z, scale });

/** Turn of a lying card about the vertical axis. */
const yawOf = ({ quaternion }: Pose): number => {
  v.copy(Y).applyQuaternion(quaternion);
  return Math.atan2(-v.x, -v.z);
};

/** The card to lay the played one on, so that it need not go back for any. */
export const firstToTake = (cards: readonly Point[], pile: Point): number => sweepOrder(cards, pile)[0];

/** The card that lies on others, if there is one: nothing can be drawn out from under it. */
function onTop(cards: readonly Pose[]): number | undefined {
  const heights = cards.map(({ position }) => position.y);
  const highest = Math.max(...heights);
  return highest - Math.min(...heights) > CARD_T ? heights.indexOf(highest) : undefined;
}

/** What becomes of one card in the packet. */
interface Rider {
  /** 0 = on top, directly under the hand. */
  rank: number;
  /** When the packet comes over it, and when it goes along. */
  touched: number;
  caught: number;
  /** Not quite in line with the first card, until they are squared up. */
  x: number;
  y: number;
  turn: number;
  /** How far it is at first from what lies at the pile. */
  from: number[];
}

/** Something that lies at the pile already. */
interface Lying {
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
  /** Height at which the middle of a card lies on it. */
  y: number;
}

export class Gather {
  /** The cards by the order in which they are picked up. */
  readonly order: readonly number[];
  readonly seat: Seat;
  /** The hand lies on the cards / they leave the table / they lie on the pile. */
  readonly start: number;
  readonly leaves: number;
  readonly lands: number;
  /** A scopa's card is taken up / lies beside the pile / has been pushed in under the others. */
  readonly shows: number;
  readonly down: number;
  readonly laid: number;
  /** The hand lets go, of a scopa's card if there is one. */
  lets: number;

  /** The packet begins to turn over. */
  private readonly turns: number;
  private readonly plan: GatherPlan;
  private readonly way: Way;
  private readonly going: Progress;
  private readonly riders: Rider[];
  /** How much of the way (in equal steps) leads over cards that stay, 0..1. */
  private readonly hover: Float64Array;
  private readonly lift: number;
  private readonly turnsOver: 1 | -1;
  private readonly yaw: { from: number; to: number };
  /** Of the cards on the pile, which may be smaller there. */
  private readonly pileScale: number;
  /** The first card lies a little higher than cards in a packet do. */
  private readonly above: number = 0;
  /** Height of the lowest place on the pile. */
  private readonly pileY: number;
  private readonly lying: readonly Lying[];
  /** Where a scopa's card is laid down before it is pushed in. */
  private readonly beside: Point;
  /** How far the packet, or a card, reaches to either side of its middle: reachOut(). */
  private halfX = 0;
  private halfZ = 0;
  /** Whether the packet was lifted over what lies at the pile when it was last asked for. */
  private raised = false;
  /** The first card is not part of the packet that goes to the pile. */
  private readonly apart: boolean;

  constructor(plan: GatherPlan) {
    this.plan = plan;
    const { cards, rest, seat, reach, relish } = plan;
    this.seat = seat;
    this.apart = !!plan.show && cards.length > 1;
    const random = seeded(Math.floor(plan.seed * 4294967296));
    const owner = seat === 'cpu' ? -1 : 1;
    const places = cards.map(pointOf);
    const goal = rest[this.apart ? cards.findIndex((_, i) => i !== plan.first) : 0];
    const pile = pointOf(goal);
    this.order = sweepOrder(places, pile, plan.first ?? onTop(cards));
    const edge = EDGE[seat] - owner * (cards[this.order[0]].scale - 1) * (CARD_H / 2);
    this.way = new Way({ cards: this.order.map((i) => places[i]), pile, side: owner, edge, reach: REACH[seat] });

    const pace = mix(12.5, 8.5, relish) * between(random, 0.92, 1.08);
    const drag = 0.15 + this.way.exit / pace + 0.05 * (cards.length - 1) * (1 + relish);
    const drop = mix(0.4, 0.48, relish);
    const fit = Math.min(1, plan.sec / (drag + drop));
    this.start = reach;
    this.leaves = reach + drag * fit;
    this.lands = this.leaves + drop * fit;
    this.turns = this.leaves - WIND * fit;
    const tips = mix(this.turns, this.lands, LETS);
    // The others are tipped onto the pile, the upper card stays in the hand
    this.shows = tips;
    const last = rest[this.order[0]];
    this.beside = this.besidePile(last, pile);
    this.down = this.apart ? this.shows + RISE + LINGER + LAY : this.lands;
    this.laid = this.apart ? this.down + TUCK.least + TUCK.each * Math.hypot(last.position.x - this.beside.x, last.position.z - this.beside.z) : this.lands;
    this.lets = this.apart ? this.laid : tips;
    this.lift = mix(0.8, 1, relish) * between(random, 0.9, 1.1);

    // Every card costs a moment, and a little speed
    const { stops, exit, length } = this.way;
    const effort = stops.map((stop, i) => stop + 0.4 * i);
    const all = exit + 0.4 * stops.length;
    const beats = stops.map((stop, i) => ({
      at: this.start + (this.leaves - this.start) * (effort[i] / all), value: stop, flow: i === 0 ? 0 : mix(0.85, 0.6, relish),
    }));
    this.going = new Progress([...beats, { at: this.leaves, value: exit, flow: 0.9 }, { at: this.lands, value: length, flow: 0.35 }]);

    this.riders = cards.map(() => ({ rank: 0, touched: 0, caught: 0, x: 0, y: 0, turn: 0, from: [] }));
    this.order.forEach((card, rank) => {
      const rider = this.riders[card];
      rider.rank = rank;
      rider.caught = rank === 0 ? this.start : beats[rank].at - 0.05 * fit;
      rider.touched = rank === 0 ? -Infinity : this.touches(places[card], cards[card].scale, rider.caught);
      if (rank === 0) return;
      // A card caught off its middle keeps something of that
      this.way.point(stops[rank], spot);
      rider.x = 0.2 * clamp(places[card].x - spot.x, -0.5, 0.5) + between(random, -0.09, 0.09);
      rider.y = -0.2 * clamp(places[card].z - spot.z, -0.9, 0.9) + between(random, -0.1, 0.1);
      rider.turn = between(random, -0.1, 0.1);
    });

    this.hover = this.clearance(cards[this.order[0]].scale);
    // The wrist turns the way a right hand turns
    this.turnsOver = seat === 'cpu' ? -1 : 1;
    this.yaw = { from: yawOf(cards[this.order[0]]), to: yawOf(goal) };
    this.pileScale = goal.scale;
    this.pileY = Math.min(...rest.filter((_, i) => !(this.apart && i === plan.first)).map((pose) => pose.position.y));
    this.lying = this.liesThere(goal);
    cards.forEach((card, i) => {
      this.reachOut(0, card);
      this.riders[i].from = this.lying.map((lying) => this.awayFrom(lying, card.position));
    });
    this.above = cards[this.order[0]].position.y - this.packet(this.start, other, true).position.y;
    // Where the outer end goes under the others, too, the card slides the last bit by itself
    while (this.apart && this.lets > this.down && this.fingersUnder(this.lets, pile)) this.lets -= 0.01;
  }

  /**
   * Where the card of a scopa has room beside the pile, to be pushed in from
   * there. If it will stick out over the end of the pile, it comes from there;
   * else from the side its owner's hand is on, where it sticks out.
   */
  private besidePile({ position: { x, z }, scale }: Pose, pile: Point): Point {
    const room = ((CARD_W + CARD_H) / 2 + BESIDE) * scale;
    const beyond = z - pile.z;
    if (Math.abs(beyond) > OVER_THE_END * scale) return { x, z: pile.z + Math.sign(beyond) * room };
    return { x: pile.x + (this.seat === 'cpu' ? -room : room), z };
  }

  /** Whether the fingertips that push the card of a scopa would get under the others. */
  private fingersUnder(time: number, pile: Point): boolean {
    const { position, quaternion, scale } = this.shown(time, other);
    v.set(0, TIPS * scale, 0).applyQuaternion(quaternion).add(position);
    return Math.abs(v.x - pile.x) < (CARD_W / 2 + FINGERS) * scale && Math.abs(v.z - pile.z) < (CARD_H / 2 + FINGERS) * scale;
  }

  /** The pile, and the scopas that stick out of it: crosswise, so their length is their width. */
  private liesThere({ position: { x, z }, scale }: Pose): Lying[] {
    const { plan: { across = [] }, pileY } = this;
    const [halfW, halfH] = [(CARD_W / 2) * scale, (CARD_H / 2) * scale];
    return [
      { x, z, halfX: halfW, halfZ: halfH, y: pileY },
      ...across.map(({ position }) => ({ x: position.x, z: position.z, halfX: halfH, halfZ: halfW, y: Math.min(pileY, position.y + CARD_T * scale) })),
    ];
  }

  /** When the packet comes over a card that lies on its way. */
  private touches(card: Point, scale: number, until: number): number {
    for (let i = 0; i <= 40; i++) {
      const time = mix(this.start, until, i / 40);
      this.way.point(this.going.value(time), spot);
      if (Math.abs(spot.x - card.x) < CARD_W * scale && Math.abs(spot.z - card.z) < CARD_H * scale) return i === 0 ? -Infinity : time;
    }
    return until;
  }

  private clearance(scale: number): Float64Array {
    const { way, plan: { others } } = this;
    const steps = 40;
    const over = Array.from({ length: steps + 1 }, (_, i) => {
      way.point((way.length * i) / steps, spot);
      return others.some(({ x, z }) => Math.abs(spot.x - x) < (CARD_W + 0.05) * scale && Math.abs(spot.z - z) < (CARD_H + 0.05) * scale);
    });
    // Up in good time, and gently down again
    const reach = Math.ceil((0.7 * steps) / Math.max(0.7, way.length));
    return Float64Array.from(over, (_, i) => {
      let nearest = Infinity;
      over.forEach((yes, k) => {
        if (yes) nearest = Math.min(nearest, Math.abs(k - i));
      });
      return smooth(1 - nearest / (reach + 1));
    });
  }

  private hovers(distance: number): number {
    const { hover, way } = this;
    const at = clamp01(distance / way.length) * (hover.length - 1);
    const i = Math.min(hover.length - 2, Math.floor(at));
    // It rises as it sets off, not on the spot
    return HOVER * mix(hover[i], hover[i + 1], at - i) * smooth(distance / 0.4);
  }

  /** Direction from the shoulder of the arm that draws: what lies under the hand turns with it. */
  private armAt({ x, z }: Point): number {
    const own = this.seat === 'cpu' ? 1 : -1;
    const ahead = this.seat === 'cpu' ? z - OPPONENT_SEAT.z - 0.4 : 7.5 - z;
    return clamp(0.72 * Math.atan2(own * x + 0.7, Math.max(0.6, ahead)), -0.55, 0.95);
  }

  /** 0..1: how far the packet has got from the table to the pile. */
  private flight(time: number): number {
    return clamp01((time - this.turns) / (this.lands - this.turns));
  }

  /** The frame of the packet: that of its top card, which the hand lies on. `flat` = as if it were never turned over. */
  private packet(time: number, out: Pose, flat = false): Pose {
    const { yaw, turnsOver } = this;
    const distance = this.going.value(time);
    this.way.point(0, spot);
    const armBefore = this.armAt(spot);
    this.way.point(distance, spot);
    const dragged = yaw.from + 0.6 * (this.armAt(spot) - armBefore);
    const u = flat ? 0 : this.flight(time);
    const over = smooth(Math.min(1, u * AHEAD));
    out.quaternion.setFromAxisAngle(Y, mix(dragged, yaw.to, smooth(u))).multiply(FLAT);
    if (over > 0) out.quaternion.multiply(q.setFromAxisAngle(Y, turnsOver * Math.PI * over));

    let below = 0;
    for (const { rank, touched } of this.riders) if (rank > 0) below += smooth((time - touched + 0.08) / 0.07);
    const { cards } = this.plan;
    out.scale = mix(cards[this.order[0]].scale, this.pileScale, smooth(u));
    const low = stackY(below, out.scale) + this.hovers(distance) + this.above * (1 - smooth((time - this.start) / 0.15));
    let y = low;
    if (u > 0) {
      const top = this.pileY - (this.apart ? CARD_T : 0);
      y = mix(low, top, smooth(u)) + this.lift * Math.sin(Math.PI * Math.pow(u, 0.88));
      y = Math.max(y, mix(low, top, smooth((u - 0.45) / 0.4)) + overhang(out.quaternion, out.scale), AIR + this.hangs(time, out));
    }
    out.position.set(spot.x, y, spot.z);
    this.reachOut(this.looseness(time), out);
    // The card of a scopa stays in the hand; those over it lie down where it was
    const passes = this.passes(out, low, this.hangs(time, out) - (this.apart ? CARD_T * smooth(u) : 0), this.riders[this.order[0]], time);
    this.raised = passes > low + 0.03;
    out.position.y = Math.max(y, passes);
    out.bend = 0.05 * Math.sin(Math.PI * u) * (over < 0.5 ? 1 : -1);
    out.held = 0;
    return out;
  }

  /** `loose`: how much its cards stick out to the sides, 0 for the card itself. */
  private reachOut(loose: number, { quaternion, scale }: Pose): void {
    v.set(1, 0, 0).applyQuaternion(quaternion);
    const { x: ax, z: az } = v;
    v.set(0, 1, 0).applyQuaternion(quaternion);
    let [across, along] = [CARD_W / 2, CARD_H / 2];
    for (const { x, y } of this.riders) {
      across = Math.max(across, CARD_W / 2 + loose * Math.abs(x));
      along = Math.max(along, CARD_H / 2 + loose * Math.abs(y));
    }
    this.halfX = scale * (Math.abs(ax) * across + Math.abs(v.x) * along);
    this.halfZ = scale * (Math.abs(az) * across + Math.abs(v.z) * along);
  }

  private awayFrom({ x, z, halfX, halfZ }: Lying, at: Point): number {
    return Math.max(Math.abs(at.x - x) - halfX - this.halfX, Math.abs(at.z - z) - halfZ - this.halfZ);
  }

  /**
   * How high a card has to be for it, and what is `hangs` below its middle, to
   * pass over the pile and its scopas; `low` without them. The nearer it was
   * when it was caught, the steeper it rises. reachOut() comes first.
   */
  private passes({ position }: Pose, low: number, hangs: number, { from, caught }: Rider, time: number): number {
    const since = time - caught;
    let height = low;
    this.lying.forEach((lying, i) => {
      const climbs = smooth(1 - this.awayFrom(lying, position) / clamp(from[i], NEXT_TO, CLIMB)) * (from[i] < NEXT_TO ? smooth(since / 0.15) : 1);
      height = Math.max(height, mix(low, lying.y + hangs, climbs));
    });
    return height;
  }

  /** The same for one card by itself. */
  private keepAbove(out: Pose, rider: Rider, time: number): void {
    this.reachOut(0, out);
    out.position.y = this.passes(out, out.position.y, overhang(out.quaternion, out.scale), rider, time);
  }

  /** How far the lowest corner of the whole packet is below the centre of its upper card. */
  private hangs(time: number, { quaternion, scale }: Pose): number {
    const loose = this.looseness(time);
    v.set(1, 0, 0).applyQuaternion(quaternion);
    const { y: x } = v;
    v.set(0, 1, 0).applyQuaternion(quaternion);
    const { y } = v;
    v.set(0, 0, 1).applyQuaternion(quaternion);
    let most = 0;
    for (const { rank, x: across, y: along, turn } of this.riders) {
      const a = turn * loose, cos = Math.cos(a), sin = Math.sin(a);
      const corner = 0.5 * scale * (Math.abs(x * cos + y * sin) * CARD_W + Math.abs(y * cos - x * sin) * CARD_H);
      most = Math.max(most, corner + rank * CARD_T * v.y - loose * (across * x + along * y));
    }
    return most;
  }

  /** 1 = the cards lie as they were caught .. 0.2 = squared up, more or less. */
  private looseness(time: number): number {
    return mix(1, 0.2, smooth((time - this.leaves + 0.14) / 0.2));
  }

  /** The card of a scopa on its way through the light. */
  private shown(time: number, out: Pose): Pose {
    const { plan: { rest, show }, shows, down, laid, beside } = this;
    const up = clamp01((time - shows) / RISE);
    const falls = down - LAY;
    if (time < falls) {
      // Turned over with the others, which lie on its back by now: out from under them first, then up and back
      this.packet(shows + DRAG * (1 - Math.exp(-(time - shows) / DRAG)), out);
      v.set(0, 0, SLIPS * Math.sin(Math.PI * Math.pow(up, 0.6))).applyQuaternion(out.quaternion);
      v.y /= 2;
      const k = carry(Math.pow(up, 0.65));
      out.position.lerp(show!.position, k).add(v);
      out.quaternion.slerp(show!.quaternion, smooth((up - 0.2) / 0.8));
      this.keepAbove(out, this.riders[this.order[0]], time);
      // Held out a little further: look
      const offer = smooth((time - shows - RISE) / LINGER);
      out.position.y += 0.07 * offer;
      out.position.z += 0.05 * offer;
      out.scale = mix(out.scale, show!.scale, k);
      out.held = show!.held * k;
      out.bend = mix(out.bend, show!.bend, k);
      return out;
    }
    const goal = rest[this.order[0]];
    const u = clamp01((time - falls) / LAY);
    out.copy(show!);
    out.position.y += 0.07;
    out.position.z += 0.05;
    // Clear of the hand with the fan, and down with a slap beside the pile, as high as it will lie in it
    const across = smooth(Math.pow(u, 0.85));
    out.position.x = mix(out.position.x, beside.x, across);
    out.position.z = mix(out.position.z, beside.z, across);
    out.position.y = mix(out.position.y, goal.position.y, Math.pow(u, 1.15));
    out.quaternion.slerp(goal.quaternion, smooth(u * 1.35));
    out.scale = mix(out.scale, goal.scale, across);
    out.position.y = Math.max(out.position.y, goal.position.y - 0.004 + overhang(out.quaternion, out.scale) * (1 - u * u * u));
    out.held = show!.held * (1 - across);
    out.bend = show!.bend * (1 - across);
    // Then flat along the table, under the cards it has taken and over all that was there before
    const pushed = smooth((time - down) / (laid - down));
    out.position.x += (goal.position.x - beside.x) * pushed;
    out.position.z += (goal.position.z - beside.z) * pushed;
    return out;
  }

  /** When the packet picks a card up; the first one is under the hand from the start. */
  caughtAt(card: number): number {
    return this.riders[card].caught;
  }

  /** Whether the cards are being drawn over the cloth, and not over others that stay; or the card of a scopa is pushed in. */
  rubs(time: number): boolean {
    if (this.apart && time >= this.down && time < this.laid) return true;
    if (time < this.start || time >= this.leaves || this.hovers(this.going.value(time)) >= 0.03) return false;
    this.packet(time, other);
    return !this.raised;
  }

  /** Until when a card is on its way. */
  endOf(card: number): number {
    return this.apart && card === this.order[0] ? this.laid : this.lands;
  }

  /** Where a card is at this moment. */
  card(card: number, time: number, out: Pose): Pose {
    const { plan: { cards, rest }, lands, leaves } = this;
    const rider = this.riders[card];
    const { rank } = rider;
    if (this.apart && rank === 0 && time >= this.shows) return this.shown(time, out);
    const from = cards[card];
    if (time <= rider.caught) return out.copy(from);

    this.packet(time, out);
    if (rank > 0) {
      const loose = this.looseness(time);
      v.set(rider.x * loose, rider.y * loose, -rank * CARD_T).applyQuaternion(out.quaternion);
      out.position.add(v);
      out.quaternion.multiply(q.setFromAxisAngle(Z, rider.turn * loose));
    }
    // The others are pulled along rather than snatched up
    const grabbed = smooth((time - rider.caught) / Math.min(0.17, (leaves - rider.caught) * 0.9 + 0.02));
    if (rank > 0 && grabbed < 1) {
      out.position.lerpVectors(from.position, v.copy(out.position), grabbed);
      out.quaternion.copy(q.copy(from.quaternion).slerp(out.quaternion, grabbed));
      out.scale = mix(from.scale, out.scale, grabbed);
      // One that has lain beside the pile does not go through it either
      this.keepAbove(out, rider, time);
    }
    // Each finds its own place on the pile
    const home = smooth((time - lands + 0.12) / 0.12);
    if (home > 0) {
      out.position.lerp(rest[card].position, home);
      out.quaternion.slerp(rest[card].quaternion, home);
    }
    return out;
  }

  /** Where the opponent's hand is at this moment. */
  hand(time: number, out: GatherHand): GatherHand {
    const { plan: { held }, start, turns, shows, down, lets } = this;
    const showing = this.apart && time >= shows;
    out.holds = time < lets;
    // Having let go it swings on for a moment; having pushed a card in, it stops
    const at = out.holds ? time : showing ? lets : lets + DRAG * (1 - Math.exp(-(time - lets) / DRAG));
    if (showing) this.shown(at, out.card);
    else this.packet(at, out.card);
    // It drops the card of a scopa the last bit, and comes down on its outer end to push it
    out.pushes = showing ? smooth((time - down + 0.12) / 0.16) : 0;
    out.press = showing ? 1 - smooth((time - shows - 0.08) / 0.18) + out.pushes : held ? smooth(time / Math.max(0.01, start)) : 1;
    out.clasp = showing ? 0 : smooth((at - turns + 0.12) / 0.12);
    const { position } = out.card;
    // Far away only the fingertips get there
    out.touch = (showing ? TIPS : clamp(0.3 + 0.28 * (Math.hypot(position.x + 0.6, position.z - OPPONENT_SEAT.z) - 3.4), 0.36, 0.84)) * out.card.scale;
    this.way.point(Math.min(this.going.value(at), this.way.exit), spot);
    this.packet(at, other, true);
    out.side = (this.armAt(spot) - yawOf(other)) * (showing ? 1 - smooth((time - shows) / 0.2) : 1);
    // Halfway between the arm and the card
    if (out.pushes > 0) out.side += 0.5 * out.pushes * (this.armAt(position) - yawOf(out.card));
    return out;
  }
}
