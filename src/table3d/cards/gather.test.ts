import { Euler, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SEATS, type Seat } from '../contract';
import { CARD_H, CARD_T, CARD_W } from '../space';
import { firstToTake, Gather, gatherHand, type GatherPlan } from './gather';
import { type Point, Progress, sweepOrder, Way } from './gatherPath';
import { layoutFor, type LyingPose, pilePose, scopaPose, tablePose, takingPose } from './layout';
import { overhang, Pose } from './motion';

const WINDOWS = { wide: 16 / 9, square: 1, tall: 390 / 844 };
const FLAT = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, 0));
const TURNED = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);

function lying({ x, y, z, yaw, scale, faceUp }: LyingPose): Pose {
  const pose = new Pose();
  pose.position.set(x, y, z);
  pose.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), yaw).multiply(FLAT);
  if (!faceUp) pose.quaternion.multiply(TURNED);
  pose.scale = scale;
  return pose;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** A capture: `taken` of the `count` cards on the table of a window, and the card played for them. */
function capture(aspect: number, seat: Seat, count: number, taken: readonly number[], more: Partial<GatherPlan> = {}): GatherPlan {
  const layout = layoutFor(aspect, 'scopa');
  const grid = layout.grids.find(({ rows, cols }) => rows * cols >= count) ?? layout.grids[layout.grids.length - 1];
  const all = Array.from({ length: count }, (_, i) => tablePose(grid, { row: Math.floor(i / grid.cols), col: i % grid.cols }, `cups-${i}`));
  const captured = taken.map((i) => all[i]);
  const played = takingPose(captured[firstToTake(captured, layout.pile[seat])], seat, 'coins-7');
  const cards = [played, ...captured].map(lying);
  return {
    seat, cards, first: 0, held: true, reach: 0.13, sec: 1.2, relish: 0.3, seed: 0.4,
    rest: cards.map((_, i) => lying(pilePose(layout, seat, 6 + i, `swords-${i}`))),
    others: all.filter((_, i) => !taken.includes(i)),
    ...more,
  };
}

/** One card alone, neighbours, the ends of the table, and everything. */
const CAPTURES: [count: number, taken: number[]][] = [
  [1, [0]], [4, [0]], [4, [3]], [5, [1, 2]], [5, [0, 4]], [8, [7]], [8, [0, 5, 7]], [8, [0, 1, 2, 3, 4, 5, 6, 7]], [10, [2, 4, 6, 9]],
];

const everywhere = (check: (plan: GatherPlan) => void) => {
  for (const aspect of Object.values(WINDOWS)) {
    for (const seat of SEATS) for (const [count, taken] of CAPTURES) check(capture(aspect, seat, count, taken));
  }
};

describe('sweepOrder', () => {
  const row: Point[] = [2, -3, 0.5, -1].map((x) => ({ x, z: 0 }));

  it('begins with the farthest card and ends near the pile', () => {
    expect(sweepOrder(row, { x: 5, z: -1 })).toEqual([1, 3, 2, 0]);
    expect(sweepOrder(row, { x: -5, z: 2 })).toEqual([0, 2, 3, 1]);
  });

  it('leads with the card that was played', () => {
    expect(sweepOrder(row, { x: 5, z: -1 }, 2)[0]).toBe(2);
  });

  it('takes every card once, however many there are', () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ x: (i % 5) - 2, z: Math.floor(i / 5) * 2 }));
    expect([...sweepOrder(many, { x: 5, z: 0 })].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe('Way', () => {
  it('passes over every card and ends on the pile', () => {
    const cards = [{ x: -3, z: 0 }, { x: -1, z: 2 }, { x: 2, z: 0.2 }];
    const pile = { x: 5, z: -2.4 };
    const way = new Way({ cards, pile, side: -1, edge: -1.95 });
    const at = { x: 0, z: 0 };
    way.stops.forEach((stop, i) => {
      way.point(stop, at);
      expect(Math.abs(at.x - cards[i].x)).toBeLessThan(CARD_W / 2);
      expect(Math.abs(at.z - cards[i].z)).toBeLessThan(CARD_H / 2);
    });
    expect(way.stops[2]).toBeLessThan(way.exit);
    expect(way.exit).toBeLessThan(way.length);
    expect(distance(way.point(way.length, at), pile)).toBeLessThan(1e-6);
  });
});

describe('Progress', () => {
  it('meets its beats and never goes back', () => {
    const beats = [{ at: 0, value: 0, flow: 0 }, { at: 0.5, value: 0.2, flow: 0.6 }, { at: 0.6, value: 3, flow: 1 }, { at: 1.4, value: 3.4, flow: 0.4 }];
    const progress = new Progress(beats);
    for (const { at, value } of beats) expect(progress.value(at)).toBeCloseTo(value, 6);
    for (let t = 0; t < 1.5; t += 0.01) expect(progress.value(t + 0.01)).toBeGreaterThanOrEqual(progress.value(t) - 1e-9);
  });
});

describe('Gather', () => {
  const pose = new Pose();
  const before = new Pose();

  it('takes every card from its place on the table to its place on the pile', () => {
    everywhere((plan) => {
      const gather = new Gather(plan);
      plan.cards.forEach((card, i) => {
        gather.card(i, 0, pose);
        expect(pose.position.distanceTo(card.position)).toBeLessThan(1e-6);
        gather.card(i, gather.endOf(i), pose);
        expect(pose.position.distanceTo(plan.rest[i].position)).toBeLessThan(1e-6);
        expect(pose.quaternion.angleTo(plan.rest[i].quaternion)).toBeLessThan(1e-3);
        expect(pose.scale).toBeCloseTo(plan.rest[i].scale, 6);
      });
    });
  });

  it('is done in time', () => {
    everywhere((plan) => {
      const { start, leaves, lands } = new Gather(plan);
      expect(start).toBe(plan.reach);
      expect(leaves).toBeGreaterThan(start);
      expect(lands).toBeLessThanOrEqual(plan.reach + plan.sec + 1e-9);
    });
  });

  it('moves without jumps, and never through the table', () => {
    const dt = 1 / 240;
    let step = 0;
    let turn = 0;
    let lowest = Infinity;
    everywhere((plan) => {
      const gather = new Gather(plan);
      plan.cards.forEach((_, i) => {
        gather.card(i, 0, before);
        for (let t = dt; t <= gather.endOf(i) + dt; t += dt) {
          gather.card(i, t, pose);
          step = Math.max(step, pose.position.distanceTo(before.position));
          turn = Math.max(turn, pose.quaternion.angleTo(before.quaternion));
          lowest = Math.min(lowest, pose.position.y);
          before.copy(pose);
        }
      });
    });
    expect(step).toBeLessThan(0.16);
    expect(turn).toBeLessThan(0.16);
    expect(lowest).toBeGreaterThan(0);
  });

  it('passes above the cards that stay', () => {
    everywhere((plan) => {
      const gather = new Gather(plan);
      const lowest = gather.order[gather.order.length - 1];
      for (let t = gather.start; t < gather.leaves - 0.15; t += 0.02) {
        gather.card(lowest, t, pose);
        const moved = distance(pose.position, plan.cards[lowest].position) > 0.05;
        const over = plan.others.some(({ x, z }) => Math.abs(pose.position.x - x) < 0.8 * CARD_W && Math.abs(pose.position.z - z) < 0.8 * CARD_H);
        if (moved && over) expect(pose.position.y).toBeGreaterThan(CARD_T);
      }
    });
  });

  it('keeps the hand on the card it leads with until it lets go', () => {
    const hand = gatherHand();
    everywhere((plan) => {
      const gather = new Gather(plan);
      for (let t = gather.start; t < gather.lets; t += 0.03) {
        gather.card(gather.order[0], t, pose);
        gather.hand(t, hand);
        expect(hand.card.position.distanceTo(pose.position)).toBeLessThan(0.02);
        expect(hand.card.quaternion.angleTo(pose.quaternion)).toBeLessThan(0.02);
      }
    });
  });

  it('does not let go before the packet can only fall the right way', () => {
    everywhere((plan) => {
      const gather = new Gather(plan);
      gather.card(gather.order[0], gather.lets, pose);
      // 180 degrees face down, 90 on its edge
      const turned = new Vector3(0, 0, 1).applyQuaternion(pose.quaternion).angleTo(new Vector3(0, 1, 0)) / Math.PI;
      expect(turned).toBeGreaterThan(0.6);
    });
  });

  it('turns the packet over as one piece, above the table', () => {
    const next = new Pose();
    const normal = new Vector3();
    everywhere((plan) => {
      const gather = new Gather(plan);
      for (let t = gather.leaves + 0.03; t < gather.lands - 0.12; t += 0.01) {
        gather.order.forEach((card, rank) => {
          gather.card(card, t, pose);
          expect(pose.position.y).toBeGreaterThan(overhang(pose.quaternion, pose.scale) + 0.006);
          if (rank === 0) return;
          gather.card(gather.order[rank - 1], t, next);
          normal.set(0, 0, 1).applyQuaternion(pose.quaternion);
          expect(next.position.sub(pose.position).dot(normal)).toBeGreaterThan(CARD_T - 1e-6);
        });
      }
    });
  });

  it('holds up the card of a scopa and lays it across the pile', () => {
    for (const aspect of Object.values(WINDOWS)) {
      const show = lying({ x: -1.6, y: 2.1, z: -2.1, yaw: 0, scale: 1, faceUp: true });
      show.quaternion.identity();
      const plan = capture(aspect, 'cpu', 3, [0, 1, 2], { show });
      const across = lying(scopaPose(layoutFor(aspect, 'scopa'), 'cpu', 6, 0, 'coins-7'));
      const gather = new Gather({ ...plan, rest: [across, ...plan.rest.slice(1)] });
      expect(gather.laid).toBeGreaterThan(gather.lands);
      expect(gather.lets).toBeLessThan(gather.laid);
      let highest = 0;
      for (let t = 0; t < gather.laid; t += 0.01) highest = Math.max(highest, gather.card(0, t, pose).position.y);
      expect(highest).toBeGreaterThan(2.1);
      gather.card(0, gather.laid, pose);
      expect(pose.position.distanceTo(across.position)).toBeLessThan(0.02);
      expect(pose.quaternion.angleTo(across.quaternion)).toBeLessThan(1e-3);
    }
  });

  it('leads with a card that lies on another one', () => {
    const plan = capture(WINDOWS.wide, 'cpu', 2, [0, 1]);
    const under = lying({ x: 0, y: 0.01, z: 0, yaw: 0, scale: 1, faceUp: true });
    const over = lying({ x: 0.5, y: 0.01 + 2 * CARD_T, z: 0.8, yaw: 0, scale: 1, faceUp: true });
    const gather = new Gather({ ...plan, first: undefined, cards: [under, over], rest: plan.rest.slice(0, 2) });
    expect(gather.order[0]).toBe(1);
  });

  it('survives having no time at all', () => {
    const plan = capture(WINDOWS.wide, 'human', 4, [1, 2], { sec: 0, reach: 0 });
    const gather = new Gather(plan);
    plan.cards.forEach((_, i) => {
      gather.card(i, 0.01, pose);
      expect(pose.position.distanceTo(plan.rest[i].position)).toBeLessThan(1e-6);
    });
  });
});
