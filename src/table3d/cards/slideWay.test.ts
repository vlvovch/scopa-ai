import { describe, expect, it } from 'vitest';
import { CARD_H, CARD_W } from '../space';
import type { Point } from './gatherPath';
import { slideFrom } from './slideWay';

const row = (count: number, z = 0): Point[] => Array.from({ length: count }, (_, i) => ({ x: (i - (count - 1) / 2) * 1.4, z }));

/** Whether a card pushed from there comes over one of the others on its way. */
const scrapes = (from: Point, to: Point, lying: readonly Point[]) => Array.from({ length: 100 }, (_, i) => i / 100).some((t) => {
  const x = from.x + (to.x - from.x) * t, z = from.z + (to.z - from.z) * t;
  return lying.some((card) => Math.abs(card.x - x) < CARD_W && Math.abs(card.z - z) < CARD_H);
});

describe('slideFrom', () => {
  it('finds a way that touches no card, wherever there is one', () => {
    let found = 0;
    for (const vary of [-1, 0, 0.6]) for (const count of [1, 3, 5]) for (let taken = 0; taken < count; taken++) {
      const cards = row(count);
      const [target] = cards.splice(taken, 1);
      const from = slideFrom(target, cards, 1, vary);
      if (!from) continue;
      found++;
      expect(scrapes(from, target, cards)).toBe(false);
      expect(from.z).toBeLessThanOrEqual(target.z);
    }
    expect(found).toBeGreaterThan(20);
  });

  it('gives up behind another row', () => {
    const target = { x: 0, z: 1.1 };
    expect(slideFrom(target, [...row(5, -1.1), { x: -1.4, z: 1.1 }, { x: 1.4, z: 1.1 }], 1, 0)).toBeNull();
  });

  it('may go over what the card comes to lie on', () => {
    const taken = { x: 0.1, z: -0.4 };
    expect(slideFrom({ x: 0, z: 0 }, [taken], 1, 0)).not.toBeNull();
  });

  it('puts nothing down on a scopa, nor right beside it, and pushes nothing over it', () => {
    const scopa = { x: 2.6, z: -0.5 };
    const apart = (at: Point) => Math.max(Math.abs(at.x - scopa.x), Math.abs(at.z - scopa.z)) - (CARD_W + CARD_H) / 2;
    let other = 0;
    for (const vary of [-1, 0, 0.6, 1]) for (const target of [{ x: 0.9, z: 0.9 }, { x: 2.2, z: 1.15 }, { x: -0.9, z: 0.9 }]) for (const lying of [[], [{ x: target.x - 1.4, z: 0.9 }]]) {
      const from = slideFrom(target, lying, 1, vary, false, false, [scopa]);
      if (JSON.stringify(from) !== JSON.stringify(slideFrom(target, lying, 1, vary))) other++;
      if (!from) continue;
      expect(apart(from)).toBeGreaterThan(0.2);
      for (let t = 0; t < 1; t += 0.01) expect(apart({ x: from.x + (target.x - from.x) * t, z: from.z + (target.z - from.z) * t })).toBeGreaterThan(-0.02);
    }
    expect(other).toBeGreaterThan(5);
  });

  it('keeps out from under the hand that holds the fan', () => {
    const target = { x: 1.4, z: -0.9 };
    /** Whether some part of the way is where that hand rests. */
    const under = (from: Point) => Array.from({ length: 100 }, (_, i) => i / 100)
      .some((t) => from.x + (target.x - from.x) * t > 0.4 && from.z + (target.z - from.z) * t - CARD_H / 2 < -2.55);
    for (const vary of [-1, 0, 1]) {
      expect(under(slideFrom(target, [], 1, vary)!)).toBe(true);
      expect(under(slideFrom(target, [], 1, vary, true)!)).toBe(false);
    }
  });
});
