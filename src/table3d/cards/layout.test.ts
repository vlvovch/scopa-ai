import { describe, expect, it } from 'vitest';
import type { TableSnapshot } from '../contract';
import { CARD_H, CARD_W, TABLE } from '../space';
import {
  deckPose, handPose, layoutFor, type LyingPose, pilePose, project, scopaPose, stackY, tablePose, type TableLayout, TableSlots,
  trickPose, trumpPose,
} from './layout';

const WINDOWS = { '16:9': 16 / 9, '4:3': 4 / 3, '9:19.5': 9 / 19.5, '390x844': 390 / 844, '21:9': 21 / 9, square: 1 };
const LANDSCAPE = ['16:9', '4:3', '21:9'] as const;
const GAMES: TableSnapshot['game'][] = ['scopa', 'briscola'];
const SEATS = ['human', 'cpu'] as const;
const DECK = ['coins', 'cups', 'swords', 'clubs'].flatMap((suit) => Array.from({ length: 10 }, (_, i) => `${suit}-${i + 1}`));

type Point = [number, number];

function corners({ x, z, yaw, scale }: LyingPose): Point[] {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as Point[]).map(([u, v]) => {
    const a = (u * CARD_W * scale) / 2;
    const b = (v * CARD_H * scale) / 2;
    return [x + a * cos + b * sin, z - a * sin + b * cos];
  });
}

/** How far two cards overlap (separating axes); negative = there is a gap. */
function overlap(a: LyingPose, b: LyingPose): number {
  const [p, q] = [corners(a), corners(b)];
  let least = Infinity;
  for (const yaw of [a.yaw, b.yaw]) {
    for (const [ax, az] of [[Math.cos(yaw), -Math.sin(yaw)], [Math.sin(yaw), Math.cos(yaw)]]) {
      const along = (points: Point[]) => points.map(([x, z]) => x * ax + z * az);
      const [m, n] = [along(p), along(q)];
      least = Math.min(least, Math.min(Math.max(...m), Math.max(...n)) - Math.max(Math.min(...m), Math.min(...n)));
    }
  }
  return least;
}

function lay(layout: TableLayout, count: number): LyingPose[] {
  const slots = new TableSlots(layout.grids);
  const ids = DECK.slice(0, count);
  slots.assign(ids);
  return ids.map((id) => tablePose(slots.grid, slots.slotOf(id)!, id));
}

function expectVisible(layout: TableLayout, pose: LyingPose, slack = 0) {
  for (const [x, z] of corners(pose)) {
    const at = project(layout.view, x, pose.y, z);
    expect(at.x).toBeGreaterThanOrEqual(-slack);
    expect(at.x).toBeLessThanOrEqual(1 + slack);
    expect(at.y).toBeGreaterThanOrEqual(0);
    expect(at.y).toBeLessThanOrEqual(1 + slack);
  }
}

describe('cards on the table', () => {
  it.each(Object.keys(WINDOWS) as (keyof typeof WINDOWS)[])('never overlap and stay in view, 1 to 14 cards (%s)', (name) => {
    const layout = layoutFor(WINDOWS[name], 'scopa');
    for (let count = 1; count <= 14; count++) {
      const poses = lay(layout, count);
      poses.forEach((pose, i) => {
        expectVisible(layout, pose);
        for (const other of poses.slice(i + 1)) expect(overlap(pose, other)).toBeLessThanOrEqual(0.02);
      });
    }
  });

  it.each(LANDSCAPE)('keep their full size up to 6 cards and shrink only a little up to 10 (%s)', (name) => {
    const layout = layoutFor(WINDOWS[name], 'scopa');
    expect(lay(layout, 6)[0].scale).toBeGreaterThan(0.85);
    expect(lay(layout, 10)[0].scale).toBeGreaterThan(0.75);
  });

  it.each(Object.keys(WINDOWS) as (keyof typeof WINDOWS)[])('stay clear of the deck, the piles and the hand (%s)', (name) => {
    const layout = layoutFor(WINDOWS[name], 'scopa');
    const around = SEATS.flatMap((seat) => [deckPose(layout, seat, 0, false), pilePose(layout, seat, 0, 'coins-1')]);
    const hand = handPose(layout, 1, 3);
    const { tan } = layout.view;
    const handTop = 0.5 - (0.5 * (hand.y + (CARD_H * hand.scale) / 2)) / (layout.hand.depth * tan);
    for (const count of [4, 10, 14]) {
      for (const pose of lay(layout, count)) {
        for (const other of around) expect(overlap(pose, other)).toBeLessThanOrEqual(0.05);
        for (const [x, z] of corners(pose)) expect(project(layout.view, x, 0, z).y).toBeLessThan(handTop);
      }
    }
  });
});

describe('deck, piles and trick', () => {
  it.each(Object.keys(WINDOWS) as (keyof typeof WINDOWS)[])('are on the table and in view (%s)', (name) => {
    for (const game of GAMES) {
      const layout = layoutFor(WINDOWS[name], game);
      const poses = SEATS.flatMap((seat) => [
        deckPose(layout, seat, 39, true),
        pilePose(layout, seat, 20, 'cups-4'),
        ...(game === 'briscola' ? [trumpPose(layout, seat), trickPose(layout, seat, false, 'human', 'cups-5')] : []),
      ]);
      for (const pose of poses) {
        expectVisible(layout, pose, 0.02);
        for (const [x, z] of corners(pose)) {
          expect(Math.abs(x)).toBeLessThan(TABLE.halfW);
          expect(Math.abs(z - TABLE.centerZ)).toBeLessThan(TABLE.halfD);
        }
      }
    }
  });

  it.each(Object.keys(WINDOWS) as (keyof typeof WINDOWS)[])('do not get in each other\'s way (%s)', (name) => {
    for (const game of GAMES) {
      const layout = layoutFor(WINDOWS[name], game);
      const piles = SEATS.map((seat) => pilePose(layout, seat, 0, 'swords-2'));
      expect(overlap(piles[0], piles[1])).toBeLessThan(0);
      for (const dealer of SEATS) {
        const deck = deckPose(layout, dealer, 0, false);
        for (const pile of piles) expect(overlap(deck, pile)).toBeLessThan(0);
        if (game === 'scopa') continue;
        const trump = trumpPose(layout, dealer);
        for (const pile of piles) expect(overlap(trump, pile)).toBeLessThan(0);
        for (const seat of SEATS) expect(overlap(trump, trickPose(layout, seat, false, dealer, 'cups-5'))).toBeLessThan(0.12);
      }
    }
  });

  it('shows more than half of the trump, and most of the first card of a trick', () => {
    const layout = layoutFor(16 / 9, 'briscola');
    expect(overlap(trumpPose(layout, 'cpu'), deckPose(layout, 'cpu', 0, true))).toBeLessThan(CARD_H * 0.5);
    const [lead, follow] = [trickPose(layout, 'cpu', false, 'cpu', 'cups-5'), trickPose(layout, 'human', true, 'cpu', 'cups-6')];
    expect(overlap(lead, follow)).toBeGreaterThan(0);
    expect(overlap(lead, follow)).toBeLessThan(CARD_W * 0.5);
    expect(follow.y).toBeGreaterThan(lead.y);
  });

  it('grow with the number of cards; the cards of a scopa stick out of the pile', () => {
    const layout = layoutFor(16 / 9, 'scopa');
    expect(pilePose(layout, 'human', 9, 'cups-4').y).toBeCloseTo(stackY(9));
    for (const seat of SEATS) {
      const pile = pilePose(layout, seat, 0, 'cups-4');
      const mark = scopaPose(layout, seat, 1, 0, 'cups-5');
      expect(mark.faceUp).toBe(true);
      expect(Math.abs(mark.x - pile.x)).toBeGreaterThan(0.5);
    }
  });
});

describe('the hand', () => {
  it.each(Object.keys(WINDOWS) as (keyof typeof WINDOWS)[])('is large, centred and inside the window (%s)', (name) => {
    const layout = layoutFor(WINDOWS[name], 'scopa');
    const { tan, aspect } = layout.view;
    const halfH = layout.hand.depth * tan;
    const poses = [0, 1, 2].map((slot) => handPose(layout, slot, 3));
    expect(poses[1].x).toBeCloseTo(0);
    expect(Math.abs(poses[0].x) + (CARD_W * poses[0].scale) / 2).toBeLessThan(halfH * aspect);
    const height = (CARD_H * poses[1].scale) / (2 * halfH);
    expect(height).toBeGreaterThan(aspect < 0.7 ? 0.2 : 0.22);
    // Cut off at the bottom a little at most
    expect((poses[1].y - (CARD_H * poses[1].scale) / 2) / (2 * halfH)).toBeGreaterThan(-0.56);
  });
});

describe('TableSlots', () => {
  const grids = layoutFor(16 / 9, 'scopa').grids;
  const places = (slots: TableSlots, ids: string[]) => ids.map((id) => ({ ...slots.slotOf(id)! }));

  it('keeps every card where it is when others leave or arrive', () => {
    const slots = new TableSlots(grids);
    const four = DECK.slice(0, 4);
    slots.assign(four);
    const [a, b, c, d] = places(slots, four);
    slots.assign([four[0], four[3]]);
    expect(places(slots, [four[0], four[3]])).toEqual([a, d]);
    slots.assign([four[0], four[3], DECK[10], DECK[11]]);
    expect(places(slots, [four[0], four[3]])).toEqual([a, d]);
    // The newcomers fill the gaps
    expect(places(slots, [DECK[10], DECK[11]])).toEqual(expect.arrayContaining([b, c]));
  });

  it('never gives a place twice, and nobody changes places when the table grows', () => {
    const slots = new TableSlots(grids);
    for (let count = 1; count <= 14; count++) {
      const ids = DECK.slice(0, count);
      const before = places(slots, ids.slice(0, -1));
      slots.assign(ids);
      expect(places(slots, ids.slice(0, -1))).toEqual(before);
      expect(new Set(places(slots, ids).map(({ row, col }) => `${row}/${col}`)).size).toBe(count);
    }
  });

  it('starts over in the first row once the table has been cleared', () => {
    const slots = new TableSlots(grids);
    slots.assign(DECK.slice(0, 12));
    expect(slots.grid.rows).toBeGreaterThan(1);
    slots.assign([]);
    slots.assign(['cups-1']);
    expect(slots.grid).toBe(grids[0]);
  });

  it('finds room for the same cards in another window', () => {
    const slots = new TableSlots(grids);
    const ids = DECK.slice(0, 9);
    slots.assign(ids);
    slots.setGrids(layoutFor(390 / 844, 'scopa').grids);
    expect(ids.every((id) => slots.slotOf(id))).toBe(true);
  });
});
