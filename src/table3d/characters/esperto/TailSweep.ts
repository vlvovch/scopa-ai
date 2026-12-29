// Taking cards with a tail: its end lies in a loop behind the packet and
// draws it over the cloth; at the pile the loop rises under the packet's edge
// and tips it over. A scopa's card is hooked by its upper edge and held up;
// then the tail lies flat on that end of it and pushes it in.
// The way is the cards' own (cards/gather.ts).

import { Vector3 } from 'three';
import { type Gather, gatherHand } from '../../cards/gather';
import { CARD_H, CARD_W } from '../../space';
import type { CollectPlan } from '../Character';
import { smooth } from '../rig/CardPlay';
import { ARC_POINTS } from './Tail';
import { tailRadius } from './tubes';

/**
 * The loop from the tip on, around the middle of the packet: against the way
 * it goes, and towards the player's side of it; in halves of the packet's own
 * extent there, plus the thickness of the tail. No longer than it has to be:
 * the farther from the tip, the thicker is the tail that lies across the
 * other cards, and hides them.
 */
const LOOP: readonly (readonly [behind: number, side: number])[] = [[-0.1, 1.08], [0.5, 1], [0.98, 0.5], [1.06, -0.1], [1, -0.8]];
/** Distances from the tip of these places, for the tail's thickness there. */
const ALONG = [0.05, 0.5, 1.1, 1.75, 2.5] as const;

/**
 * It comes from his right (the player's left) and lies around the player's side
 * of the packet: so it can go straight away from the player or to the right.
 * Turned any further, as angles in the plane of the table, it would lie across itself.
 */
const TURNS = { least: -1.9, most: 0.35 } as const;

/** It does not wait for ever for what is to come. */
const PATIENCE = 2;

const across = new Vector3();
const long = new Vector3();
const wide = new Vector3();

export class TailSweep {
  private gather: Gather | null = null;
  private time = 0;
  private pace = 1;
  private waits = false;
  private there = false;
  private readonly now = gatherHand();
  private readonly next = gatherHand();
  /** The way the packet goes at the moment. */
  private readonly heading = new Vector3(1, 0, 0);
  /** Where it all is, seat space: for the body, which follows. */
  readonly at = new Vector3();
  /** How firmly the tail's end is tied to its place, 0..1. */
  weight = 0;
  /** 0 = lies around the packet, 1 = has only a card (`card`), by its upper end: hooked over the edge, or lying on it as far in as `touch`. */
  single = 0;
  hooked = 0;
  readonly card = this.now.card;

  constructor(private readonly seat: Vector3) {}

  get active(): boolean {
    return this.gather !== null;
  }

  begin({ gather, pace, waits }: CollectPlan): void {
    // Where it waited for this it need not come again
    this.there = this.gather !== null && this.waits;
    this.time = 0;
    this.gather = gather;
    this.pace = pace;
    this.waits = waits ?? false;
  }

  cancel(): void {
    this.gather = null;
    this.weight = this.single = this.hooked = 0;
  }

  update(dt: number): void {
    const { gather, now, next, heading } = this;
    if (!gather) return;
    this.time += dt / this.pace;
    if (this.time > (this.waits ? gather.start + PATIENCE : gather.lets)) {
      this.cancel();
      return;
    }
    const time = this.waits ? Math.min(this.time, gather.start) : this.time;
    gather.hand(time, now);
    gather.hand(Math.max(time, gather.start) + 0.06, next);
    across.subVectors(next.card.position, now.card.position).setY(0);
    if (across.lengthSq() > 1e-4) heading.lerp(embracing(across), Math.min(1, dt * 14)).normalize();
    this.at.copy(next.card.position).sub(this.seat);
    this.weight = this.there || gather.start <= 0 ? 1 : smooth(time / gather.start);
    this.hooked = 1 - now.press;
    this.single = this.hooked + now.pushes;
  }

  get touch(): number {
    return this.now.touch;
  }

  /** The places of the tail's end around the packet, seat space, from the tip on. */
  loop(out: readonly Vector3[]): void {
    const { heading, now: { card, clasp }, seat } = this;
    long.set(0, (CARD_H / 2) * card.scale, 0).applyQuaternion(card.quaternion);
    wide.set((CARD_W / 2) * card.scale, 0, 0).applyQuaternion(card.quaternion);
    // To the right of the way, seen from above: the player's side
    across.set(-heading.z, 0, heading.x);
    const behind = extent(heading), beside = extent(across);
    for (let i = 0; i < ARC_POINTS; i++) {
      const [b, s] = LOOP[i];
      const thick = tailRadius(ALONG[i]);
      out[i].copy(card.position).sub(seat)
        .addScaledVector(heading, -b * (behind + thick))
        .addScaledVector(across, s * (beside + thick));
      // Under the edge that goes up
      out[i].y = thick + 0.01 + clasp * Math.max(0, b) * Math.max(0, card.position.y - 0.1);
    }
  }
}

/** The nearest direction to this one in which the tail can lie around the packet; of length 1. */
function embracing(way: Vector3): Vector3 {
  const { least, most } = TURNS;
  const angle = Math.atan2(way.z, way.x);
  const behind = (least + most) / 2 + Math.PI;
  const held = angle > behind ? least : Math.min(most, Math.max(least, angle));
  return way.set(Math.cos(held), 0, Math.sin(held));
}

/** How far a card reaches from its middle in a horizontal direction. */
const extent = (direction: Vector3): number => Math.abs(direction.dot(long)) + Math.abs(direction.dot(wide));
