import { describe, expect, it } from 'vitest';
import type { Seat, TableSnapshot } from '../contract';
import { CARD_H, CARD_W, OPPONENT_SEAT, TABLE } from '../space';
import { framingFor } from '../stage/framing';
import {
  ARM_ENDS, beyondReach, deckPose, handPose, layoutFor, type LyingPose, pilePose, project, scopaPose, type SlotGrid, stackY, tablePose, type TableLayout,
  TableSlots, takingPose, trickPose, trumpPose,
} from './layout';

const WINDOWS = {
  '16:9': 16 / 9, '4:3': 4 / 3, '9:19.5': 9 / 19.5, '390x844': 390 / 844, '412x727': 412 / 727, '3:4': 3 / 4, '9:10': 0.9, '21:9': 21 / 9, square: 1,
};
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

function tableWith(layout: TableLayout, count: number): { grid: SlotGrid; poses: LyingPose[] } {
  const slots = new TableSlots(layout.grids);
  const ids = DECK.slice(0, count);
  slots.assign(ids);
  return { grid: slots.grid, poses: ids.map((id) => tablePose(slots.grid, slots.slotOf(id)!, id)) };
}

const lay = (layout: TableLayout, count: number): LyingPose[] => tableWith(layout, count).poses;

function expectVisible(layout: TableLayout, pose: LyingPose, slack = 0, beside = slack) {
  for (const [x, z] of corners(pose)) {
    const at = project(layout.view, x, pose.y, z);
    expect(at.x).toBeGreaterThanOrEqual(-beside);
    expect(at.x).toBeLessThanOrEqual(1 + beside);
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

  /** The opponent's free hand rests around x = -1; it lies on the far row there, but not on the upper left corner of a card. */
  it.each(LANDSCAPE)('show their upper left corners beside the opponent\'s hand (%s)', (name) => {
    const layout = layoutFor(WINDOWS[name], 'scopa');
    for (const count of [7, 10, 12]) {
      const poses = lay(layout, count);
      const far = Math.min(...poses.map(({ z }) => z));
      for (const { x, z, scale } of poses) if (z < far + 0.5) expect(Math.abs(x - (CARD_W * scale) / 2 + 1.1)).toBeGreaterThan(0.4);
    }
  });

  it.each(Object.keys(WINDOWS) as (keyof typeof WINDOWS)[])('stay clear of the deck, the piles and the hand (%s)', (name) => {
    const layout = layoutFor(WINDOWS[name], 'scopa');
    const around = SEATS.flatMap((seat) => [deckPose(layout, seat, 0, false), pilePose(layout, seat, 0, 'coins-1')]);
    const hand = handPose(layout, 1, 3);
    const { tan } = layout.view;
    const handTop = 0.5 - (0.5 * (hand.y + (CARD_H * hand.scale) / 2)) / (layout.hand.depth * tan);
    for (let count = 1; count <= 14; count++) {
      const { grid, poses } = tableWith(layout, count);
      const scopas = SEATS.flatMap((seat) => [0, 1, 2, 3].map((nth) => scopaPose(layout, seat, 0, nth, `cups-${nth}`, grid)));
      for (const pose of poses) {
        // After a scopa there are never so many again
        for (const other of count <= 10 ? [...around, ...scopas] : around) expect(overlap(pose, other), `${count} cards`).toBeLessThanOrEqual(0.02);
        for (const [x, z] of corners(pose)) expect(project(layout.view, x, 0, z).y).toBeLessThan(handTop);
      }
    }
  });
});

/** Width and height on the screen, in CSS pixels, of `count` cards on the table: those of the near row, and of the far one. */
function sizesOf(width: number, height: number, count: number): Record<'near' | 'far', { w: number; h: number }> {
  const layout = layoutFor(width / height, 'scopa');
  const sizes = lay(layout, count).sort((a, b) => a.z - b.z).map(({ x, z, scale }) => {
    const at = (u: number, v: number) => project(layout.view, x + (u * CARD_W * scale) / 2, 0, z + (v * CARD_H * scale) / 2);
    return { w: (at(1, 0).x - at(-1, 0).x) * width, h: (at(0, 1).y - at(0, -1).y) * height };
  });
  return { near: sizes[count - 1], far: sizes[0] };
}

describe('cards are easy to read', () => {
  it('on the phone of the player who found them too small', () => {
    for (let count = 1; count <= 8; count++) {
      const { near, far } = sizesOf(412, 727, count);
      const [w, h] = count <= 3 ? [76, 95] : count <= 6 ? [79, 106] : [73, 94];
      expect(near.w, `${count} cards`).toBeGreaterThan(w);
      expect(near.h, `${count} cards`).toBeGreaterThan(h);
      expect(far.w, `${count} cards`).toBeGreaterThan(count <= 6 ? 68 : 64);
      expect(far.h, `${count} cards`).toBeGreaterThan(count <= 6 ? 79 : 73);
    }
    expect(sizesOf(412, 727, 10).near.w).toBeGreaterThan(57);
  });

  /** What they were before (2026-12): width and height with 1, 6, 8, 10 and 14 cards. */
  it.each([
    [360, 560, [45, 48], [45, 48], [39, 40], [39, 40], [39, 40]],
    [360, 640, [49, 54], [46, 48], [46, 48], [46, 48], [42, 44]],
    [412, 727, [56, 61], [52, 55], [52, 55], [52, 55], [48, 50]],
    [390, 844, [64, 70], [61, 64], [61, 64], [61, 64], [44, 47]],
    [430, 932, [70, 77], [67, 71], [67, 71], [67, 71], [48, 51]],
    [768, 1024, [87, 93], [83, 85], [83, 85], [79, 77], [79, 77]],
    [820, 1180, [96, 103], [96, 103], [80, 82], [80, 82], [80, 82]],
    [900, 1000, [90, 94], [86, 85], [86, 85], [86, 85], [82, 78]],
    [1000, 1000, [94, 96], [89, 87], [89, 87], [89, 87], [81, 76]],
    [1024, 768, [83, 79], [83, 79], [79, 71], [79, 71], [76, 69]],
    [844, 390, [45, 41], [45, 41], [41, 35], [41, 35], [41, 35]],
    [1440, 900, [105, 95], [105, 95], [95, 82], [95, 82], [95, 82]],
  ] as [number, number, ...[number, number][]][])('and nowhere smaller than they were; more than eight a little in the far row, more than ten in all (%i x %i)', (width, height, ...before) => {
    [1, 6, 8, 10, 14].forEach((count, i) => {
      const { near, far } = sizesOf(width, height, count);
      const [w, h] = before[i];
      expect(near.w, `${count} cards`).toBeGreaterThan(count <= 10 ? w - 1 : 0.94 * w);
      expect(near.h, `${count} cards`).toBeGreaterThan(h - 1);
      expect(far.w, `${count} cards`).toBeGreaterThan(count <= 8 ? w - 1 : (count <= 10 ? 0.9 : 0.86) * w);
      expect(far.h, `${count} cards`).toBeGreaterThan(count <= 8 ? h - 1 : (count <= 10 ? 0.9 : 0.86) * h);
    });
  });

  it('but never larger than those in the hand, and a little smaller in upright windows', () => {
    for (const aspect of Object.values(WINDOWS)) {
      const layout = layoutFor(aspect, 'scopa');
      const { hand, view } = layout;
      const inHand = (CARD_W * hand.scale) / (2 * hand.depth * view.tan * aspect);
      for (const count of [1, 4, 8]) expect(sizesOf(aspect * 1000, 1000, count).near.w / (aspect * 1000)).toBeLessThan((layout.wide ? 1 : 0.95) * inHand);
    }
  });
});

describe('the cards of one pack', () => {
  const SIZES = [[360, 640], [412, 727], [390, 844], [430, 932], [768, 1024], [1000, 1000], [1024, 768], [844, 390], [1280, 720]] as const;
  type Corner = [x: number, y: number];

  /** Its corners in the window, in CSS pixels, from the one at its top left. */
  const seen = ({ view }: TableLayout, pose: LyingPose, width: number, height: number): Corner[] => corners(pose).map(([x, z]) => {
    const at = project(view, x, pose.y, z);
    return [at.x * width, at.y * height];
  });
  /** Where its left and right edges are, halfway along them. */
  const sides = (at: Corner[]) => [(at[0][0] + at[3][0]) / 2, (at[1][0] + at[2][0]) / 2];
  const widthOf = (at: Corner[]) => sides(at)[1] - sides(at)[0];
  /** How far two of them overlap on the screen, in pixels. */
  const covered = (a: Corner[], b: Corner[]) => {
    let least = Infinity;
    for (const shape of [a, b]) shape.forEach(([x, y], i) => {
      const [u, v] = shape[(i + 1) % 4];
      const length = Math.hypot(u - x, v - y);
      const [m, n] = [a, b].map((points) => points.map((p) => (p[0] * (v - y) - p[1] * (u - x)) / length));
      least = Math.min(least, Math.min(Math.max(...m), Math.max(...n)) - Math.max(Math.min(...m), Math.min(...n)));
    });
    return least;
  };
  const stacksOf = (layout: TableLayout, dealer: Seat, cards = 6) => [
    deckPose(layout, dealer, cards - 1, false), ...SEATS.map((seat) => pilePose(layout, seat, cards - 1, 'cups-4')),
  ];

  it.each(SIZES)('are truly the same size, or nearly so in a stack (%i x %i)', (width, height) => {
    for (const dealer of SEATS) {
      const scopa = layoutFor(width / height, 'scopa');
      for (let count = 1; count <= 8; count++) {
        const [{ scale }, ...others] = lay(scopa, count);
        for (const other of others) expect(other.scale).toBe(scale);
        // Beside the hand in a wide window there is a test of its own
        const stacks = stacksOf(scopa, dealer).filter(({ z }) => !scopa.wide || z !== pilePose(scopa, 'human', 5, 'cups-4').z);
        for (const stack of stacks) expect(Math.abs(stack.scale / scale - 1), `${count} cards of ${scale}, a stack of ${stack.scale}`).toBeLessThan(0.13);
      }
      const briscola = layoutFor(width / height, 'briscola');
      const [{ scale }, other] = SEATS.map((seat) => trickPose(briscola, seat, false, dealer, 'cups-5'));
      expect(other.scale).toBe(scale);
      for (const stack of stacksOf(briscola, dealer)) expect(Math.abs(stack.scale / scale - 1)).toBeLessThan(0.13);
      expect(trumpPose(briscola, dealer).scale).toBe(deckPose(briscola, dealer, 0, true).scale);
    }
  });

  /** The player's own is the nearest card of all: as large as the others it would look larger than any of them. */
  it.each(SIZES)('look no larger in the pile beside the hand than in the hand, and about as wide as in the row next to it (%i x %i)', (width, height) => {
    const layout = layoutFor(width / height, 'scopa');
    const { hand, view } = layout;
    const own = widthOf(seen(layout, pilePose(layout, 'human', 5, 'cups-4'), width, height));
    expect(own).toBeLessThan((CARD_W * hand.scale * width) / (2 * hand.depth * view.tan * view.aspect));
    for (const count of [4, 8]) {
      const rows = lay(layout, count), front = Math.max(...rows.map(({ z }) => z));
      const near = rows.filter(({ z }) => front - z < 0.1).map((pose) => widthOf(seen(layout, pose, width, height)));
      expect(Math.abs(own / near[0] - 1), `${count} cards`).toBeLessThan(0.2);
    }
  });

  /** The eye expects that; and cards that look equally wide seem to be larger ones further back. */
  it.each(SIZES)('look smaller further away, but not much (%i x %i)', (width, height) => {
    const layout = layoutFor(width / height, 'scopa');
    const { grids, pile } = layout;
    const looks = (z: number, scale: number) => widthOf(seen(layout, { x: 0, y: 0, z, yaw: 0, scale, faceUp: true }, width, height));
    for (const { rows, cols, scale, lines } of grids) {
      const widths = lines.map((z) => looks(z, scale));
      widths.slice(1).forEach((near, i) => {
        expect(near / widths[i], `${rows} x ${cols}`).toBeGreaterThan(1.05);
        expect(near / widths[i], `${rows} x ${cols}`).toBeLessThan(1.17);
      });
    }
    const [far, near] = [pile.cpu, pile.human].map(({ z, scale }) => looks(z, scale));
    expect(far / near).toBeGreaterThan(0.68);
    expect(far / near).toBeLessThan(0.9);
    // On a phone each pile looks as wide as the row it lies next to, with up to eight cards
    if (layout.wide) return;
    for (const { rows, cols, scale, lines } of grids.filter(({ rows, cols }) => rows === 2 && cols <= 4)) {
      expect(Math.abs(far / looks(lines[0], scale) - 1), `the far pile, ${rows} x ${cols}`).toBeLessThan(0.1);
      expect(Math.abs(near / looks(lines[1], scale) - 1), `the near pile, ${rows} x ${cols}`).toBeLessThan(0.13);
    }
  });

  /** The one rule for the edge of the window: it may cut a stack of Scopa at the side, but most of it stays in view; nothing else is cut, however high it is. */
  it.each([...SIZES, [820, 1180], [900, 1000]] as [number, number][])('are cut by the window only at the side, only in Scopa and only a little (%i x %i)', (width, height) => {
    for (const game of GAMES) for (const dealer of SEATS) for (const cards of [1, 6, 20, 40]) {
      const layout = layoutFor(width / height, game);
      for (const pose of stacksOf(layout, dealer, cards)) {
        const at = seen(layout, pose, width, height);
        for (const [x, y] of at) {
          if (game === 'briscola' || layout.wide) expect(Math.min(x, width - x), `${game}, ${cards} cards`).toBeGreaterThan(2.5);
          expect(Math.min(y, height - y)).toBeGreaterThan(0);
        }
        const [left, right] = sides(at);
        const shown = Math.min(width, right) - Math.max(0, left);
        expect(shown / (right - left), `${game}, ${cards} cards`).toBeGreaterThan(cards <= 20 ? 0.72 : 0.65);
        expect(shown).toBeGreaterThan(44);
      }
    }
  });

  it.each(SIZES)('do not hide each other, however high the stacks are (%i x %i)', (width, height) => {
    const layout = layoutFor(width / height, 'scopa');
    for (const dealer of SEATS) for (const pose of stacksOf(layout, dealer, 30)) {
      for (let count = 1; count <= 14; count++) {
        for (const card of lay(layout, count)) {
          expect(covered(seen(layout, pose, width, height), seen(layout, card, width, height)), `${count} cards`).toBeLessThan(3);
        }
      }
    }
    const briscola = layoutFor(width / height, 'briscola');
    for (const dealer of SEATS) {
      const [deck, ...piles] = stacksOf(briscola, dealer, 30).map((pose) => seen(briscola, pose, width, height));
      const trick = SEATS.map((seat) => trickPose(briscola, seat, false, dealer, 'cups-5'));
      const others = [...piles, ...trick.map((pose) => seen(briscola, pose, width, height))];
      for (const other of others) expect(covered(deck, other)).toBeLessThan(3);
    }
  });

  it.each(SIZES)('leave some cloth between neighbours in a row (%i x %i)', (width, height) => {
    const { view, grids } = layoutFor(width / height, 'scopa');
    for (const { rows, cols, scale, pitch, lines } of grids) for (const z of lines) {
      const gap = (project(view, pitch - CARD_W * scale, 0, z).x - 0.5) * width;
      expect(gap, `${rows} x ${cols}`).toBeGreaterThan(rows * cols <= 10 ? 2.8 : 1.5);
    }
  });

  it.each(SIZES)('show at a glance which one made a scopa (%i x %i)', (width, height) => {
    const layout = layoutFor(width / height, 'scopa');
    const within = ([x, y]: Corner, shape: Corner[]) => shape.every(([a, b], i) => {
      const [c, d] = shape[(i + 1) % shape.length];
      return (c - a) * (y - b) - (d - b) * (x - a) >= 0;
    });
    const hand = handPose(layout, 0, 3);
    const top = 0.5 - (hand.y + (CARD_H * hand.scale) / 2) / (2 * layout.hand.depth * layout.view.tan);
    const left = 0.5 + (hand.x - (CARD_W * hand.scale) / 2) / (2 * layout.hand.depth * layout.view.tan * layout.view.aspect);
    for (const seat of SEATS) {
      const mark = scopaPose(layout, seat, 5, 0, 'cups-10');
      const [a, b, , d] = seen(layout, mark, width, height);
      const pile = seen(layout, pilePose(layout, seat, 9, 'cups-4'), width, height);
      let shown = 0;
      for (let i = 0; i < 20; i++) for (let k = 0; k < 20; k++) {
        const [u, v] = [(i + 0.5) / 20, (k + 0.5) / 20];
        const at: Corner = [a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v];
        if (at[0] > 0 && at[0] < width && at[1] < height && !within(at, pile) && !(at[0] > left * width && at[1] > top * height)) shown += 1 / 400;
      }
      expect(shown, seat).toBeGreaterThan(layout.wide || seat === 'human' ? 0.28 : 0.23);
    }
  });

  it('show under the last scopa a strip of those before it', () => {
    for (const [width, height] of SIZES) for (const seat of SEATS) {
      const layout = layoutFor(width / height, 'scopa');
      const middle = ([a, , c]: Corner[]) => [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
      const [first, second, third] = [0, 1, 2].map((nth) => middle(seen(layout, scopaPose(layout, seat, 5, nth, 'cups-10'), width, height)));
      for (const [a, b] of [[first, second], [second, third]]) expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(3);
    }
  });

  it.each(SIZES.filter(([width, height]) => width > height))('leave the scopas beside the labels of the piles in view (%i x %i)', (width, height) => {
    const layout = layoutFor(width / height, 'scopa');
    for (const seat of SEATS) {
      const { x, z, scale, label } = layout.pile[seat];
      const at = project(layout.view, x + (label?.x ?? 0) * scale, 0.1, z + (label?.z ?? 0) * scale);
      const card = seen(layout, scopaPose(layout, seat, 5, 0, 'cups-10'), width, height);
      const heights = card.map(([, y]) => y);
      // One line of text, or two on a phone; it may reach over the edge of the card
      const half = height < 500 ? 20 : 13;
      const covers = Math.min(Math.max(...heights), at.y * height + half) - Math.max(Math.min(...heights), at.y * height - half);
      expect(covers / (Math.max(...heights) - Math.min(...heights)), seat).toBeLessThan(0.5);
    }
  });

  it.each(SIZES.filter(([width, height]) => width <= height))('leave room for the labels of the piles (%i x %i)', (width, height) => {
    const layout = layoutFor(width / height, 'scopa');
    // PlaceLabels.tsx, with all there is to say about a pile
    const [w, h] = width <= 700 ? [92, 40] : [170, 26];
    for (const seat of SEATS) {
      const { x, z, scale, label } = layout.pile[seat];
      const at = project(layout.view, x + (label?.x ?? 0) * scale, 0.1, z + (label?.z ?? 0) * scale);
      const left = Math.min(width - 8 - w, Math.max(8, at.x * width - w / 2));
      const top = at.y * height - h / 2;
      const box: Corner[] = [[left, top], [left + w, top], [left + w, top + h], [left, top + h]];
      for (let count = 1; count <= 8; count++) {
        for (const card of lay(layout, count)) expect(covered(box, seen(layout, card, width, height)), `${seat}, ${count} cards`).toBeLessThan(1);
      }
    }
  });
});

describe('the scopas of the opponent in a tall window', () => {
  const TALL = Array.from({ length: 17 }, (_, i) => 360 + 40 * i).flatMap((width) => (
    [640, 700, 727, 800, 844, 900, 932, 1000].filter((height) => height >= width).map((height) => [width, height] as const)
  ));
  const four = (layout: TableLayout, id: string, grid?: SlotGrid) => [0, 1, 2, 3].map((nth) => scopaPose(layout, 'cpu', 0, nth, id, grid));

  it('touch no card on the table, however many lie there', () => {
    for (const [width, height] of TALL) {
      const layout = layoutFor(width / height, 'scopa');
      for (const grid of layout.grids) for (const suit of ['coins', 'cups', 'swords', 'clubs']) {
        const scopas = four(layout, `${suit}-9`, grid);
        for (let place = 0; place < grid.rows * grid.cols; place++) {
          const card = tablePose(grid, { row: Math.floor(place / grid.cols), col: place % grid.cols }, `${suit}-${(place % 10) + 1}`);
          for (const scopa of scopas) expect(overlap(scopa, card), `${width} x ${height}, ${grid.rows} x ${grid.cols}`).toBeLessThan(0);
        }
      }
    }
  });

  it('show whose picture they are: with up to six cards on the table they lie well inside the window, and stay in their place', () => {
    for (const [width, height] of TALL) {
      const layout = layoutFor(width / height, 'scopa');
      const places = [1, 4, 6].map((count) => four(layout, 'cups-9', tableWith(layout, count).grid));
      expect(places[1]).toEqual(places[0]);
      expect(places[2]).toEqual(places[0]);
      places[0].forEach(({ x, y, z, scale }, nth) => {
        const [head, foot] = [-1, 1].map((end) => project(layout.view, x + (end * CARD_H * scale) / 2, y, z).x);
        expect(head).toBeGreaterThan(0.5);
        expect((Math.min(1, foot) - head) / (foot - head), `${width} x ${height}, ${nth + 1}`).toBeGreaterThan(nth < 2 ? 0.6 : 0.5);
      });
    }
  });

  it('show more than half of their picture on phones, under the cards they have taken', () => {
    for (const [width, height] of [[411, 725], [360, 640], [390, 844]]) {
      const layout = layoutFor(width / height, 'scopa');
      const { x, y, z, scale } = scopaPose(layout, 'cpu', 4, 0, 'clubs-9');
      const above = pilePose(layout, 'cpu', 7, 'cups-2');
      const [ex, ey, ez] = layout.view.eye;
      const towardsEye = (above.y - y) / (ey - y);
      let seen = 0, all = 0;
      // Its picture lies inside a white edge; the card lies across
      for (let a = -0.43; a < 0.44; a += 0.02) for (let b = -0.39; b < 0.4; b += 0.02) {
        const px = x + a * CARD_H * scale, pz = z + b * CARD_W * scale;
        const covered = Math.abs(px + (ex - px) * towardsEye - above.x) < (CARD_W * scale) / 2 && Math.abs(pz + (ez - pz) * towardsEye - above.z) < (CARD_H * scale) / 2;
        all++;
        if (!covered && project(layout.view, px, y, pz).x < 1) seen++;
      }
      expect(seen / all, `${width} x ${height}`).toBeGreaterThan(0.54);
    }
  });

  it('lie under the end of the pile, the later ones on top, with an edge of each in view', () => {
    for (const [width, height] of TALL) {
      const layout = layoutFor(width / height, 'scopa');
      const pile = pilePose(layout, 'cpu', 0, 'cups-9');
      const scopas = four(layout, 'cups-9');
      scopas.forEach((scopa, nth) => {
        // With more than an edge of it: the fourth, too, with a seventh of its width
        expect(overlap(scopa, pile)).toBeGreaterThan(0.14 * CARD_W * scopa.scale);
        if (nth > 0) expect((scopa.x - scopas[nth - 1].x) / scopa.scale).toBeGreaterThan(0.05);
      });
    }
  });
});

describe('phones held upright', () => {
  const UPRIGHT = [[360, 640], [412, 727], [390, 844], [430, 932]] as const;

  it.each(UPRIGHT)('leave a line free for "Your turn" and the moves on offer (%i x %i)', (width, height) => {
    const layout = layoutFor(width / height, 'scopa');
    const lowest = Math.max(...lay(layout, 8).flatMap((pose) => corners(pose).map(([x, z]) => project(layout.view, x, 0, z).y)));
    const hand = handPose(layout, 1, 3);
    const top = 0.5 - (hand.y + (CARD_H * hand.scale) / 2) / (2 * layout.hand.depth * layout.view.tan);
    expect((top - lowest) * height).toBeGreaterThan(39);
    // TurnPanel.module.css puts it here
    expect(lowest * height).toBeLessThan(0.754 * height - 16);
    // A button is 44 pixels high: it may touch the edge of a card, but not the win odds that are written on it (HandNotes.module.css)
    expect(top * height).toBeGreaterThan(0.754 * height + 22 - 3);
  });

  it.each(UPRIGHT)('keep the player\'s first scopa out from under "Your turn" (%i x %i)', (width, height) => {
    const layout = layoutFor(width / height, 'scopa');
    const right = Math.max(...corners(scopaPose(layout, 'human', 5, 0, 'cups-10')).map(([x, z]) => project(layout.view, x, 0, z).x));
    // Both have round ends
    expect(right * width).toBeLessThan(width / 2 - 40 + 6);
  });

  it.each(UPRIGHT)('cut off no more than the white edge of the cards in the hand (%i x %i)', (width, height) => {
    const { hand, view } = layoutFor(width / height, 'scopa');
    const bottom = 0.5 - (hand.y - (CARD_H * hand.scale) / 2) / (2 * hand.depth * view.tan);
    const share = (CARD_H * hand.scale) / (2 * hand.depth * view.tan);
    expect((bottom - 1) / share).toBeLessThan(0.04);
  });

  it('show the opponent from the hat to the hands, also when the camera moves in', () => {
    for (const [width, height] of [...UPRIGHT, [768, 1024], [900, 1000]]) {
      const { view } = layoutFor(width / height, 'scopa');
      const hat = project(view, 0, 5.4, OPPONENT_SEAT.z).y;
      expect(hat).toBeGreaterThan(0.01);
      expect(project(view, 0, 0, TABLE.centerZ - TABLE.halfD).y).toBeLessThan(0.42);
      expect(framingFor(width / height).moves).toBeLessThan(1);
    }
    expect(framingFor(1.2).moves).toBe(1);
  });

  it('let the opponent lay its cards on its own side, where it reaches', () => {
    for (const aspect of [412 / 727, 390 / 844]) {
      const slots = new TableSlots(layoutFor(aspect, 'scopa').grids);
      const four = DECK.slice(0, 4);
      slots.assign(four);
      slots.assign([...four, 'cups-9'], 'cpu');
      expect(slots.slotOf('cups-9')!.row).toBe(0);
      slots.assign([...four, 'cups-9', 'cups-8'], 'human');
      expect(slots.slotOf('cups-8')!.row).toBe(1);
      const near = tablePose(slots.grid, slots.slotOf('cups-8')!, 'cups-8');
      const { z, scale } = takingPose(near, 'cpu', 'clubs-1');
      expect(z - (CARD_H / 2) * scale).toBeLessThanOrEqual(ARM_ENDS + 1e-9);
      // What is taken stays in sight, and the card lies on it
      expect(near.z - z).toBeLessThan(0.75 * CARD_H * scale);
    }
  });

  it('let it throw a card to the row that the arm does not get to, and only there', () => {
    for (const [width, height] of [...UPRIGHT, [320, 568], [600, 960], [768, 1024]]) {
      for (const grid of layoutFor(width / height, 'scopa').grids) {
        const thrown = grid.lines.map((_, row) => beyondReach(tablePose(grid, { row, col: 0 }, 'cups-9')));
        // With eight cards and more the near row lies a little further up on some: there the arm just gets to it
        const near = grid.rows > 1 && (grid.cols <= 3 || thrown[grid.rows - 1]);
        expect(thrown, `${width} x ${height}, ${grid.rows} x ${grid.cols}`).toEqual(grid.lines.map((_, row) => near && row === grid.rows - 1));
      }
    }
    // Nearly square windows and wide ones: it gets everywhere
    for (const aspect of [1, 4 / 3, 16 / 9]) {
      for (const grid of layoutFor(aspect, 'scopa').grids.filter(({ small }) => !small)) {
        expect(grid.lines.some((_, row) => beyondReach(tablePose(grid, { row, col: 0 }, 'cups-9')))).toBe(false);
      }
    }
  });

  it('show which card the opponent takes: its own lies on that one more than on any other', () => {
    for (const aspect of [0.42, 0.46, 0.5, 412 / 727, 0.65, 0.75, 0.9, 1, 4 / 3, 16 / 9]) {
      for (const grid of layoutFor(aspect, 'scopa').grids) {
        const places = Array.from({ length: grid.rows * grid.cols }, (_, i) => tablePose(grid, { row: Math.floor(i / grid.cols), col: i % grid.cols }, 'cups-9'));
        for (const target of places) {
          const played = takingPose(target, 'cpu', 'clubs-1');
          // They lie almost straight
          const on = ({ x, z, scale }: LyingPose) => (
            Math.max(0, (CARD_W * (scale + played.scale)) / 2 - Math.abs(x - played.x)) * Math.max(0, (CARD_H * (scale + played.scale)) / 2 - Math.abs(z - played.z))
          );
          const most = Math.max(...places.filter((place) => place !== target).map(on));
          expect(on(target), `${aspect}, ${grid.rows} x ${grid.cols}`).toBeGreaterThan(1.05 * most);
        }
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
        // The window may cut a stack at the side ("the cards of one pack" has the rule)
        expectVisible(layout, pose, 0.02, 0.11);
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
    expect(pilePose(layout, 'human', 9, 'cups-4').y).toBeCloseTo(stackY(9, layout.pile.human.scale));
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

  it('goes past a grid in which a card would lose its place', () => {
    const slots = new TableSlots(layoutFor(412 / 727, 'scopa').grids);
    const three = DECK.slice(0, 3);
    slots.assign(three);
    const before = places(slots, three);
    expect(slots.grid.cols).toBe(3);
    slots.assign([...three, 'cups-9']);
    expect(places(slots, three)).toEqual(before);
    expect([slots.grid.rows, slots.grid.cols]).toEqual([2, 3]);
  });

  it('starts over in the first row once the table has been cleared', () => {
    const slots = new TableSlots(grids);
    slots.assign(DECK.slice(0, 12));
    expect(slots.grid.rows).toBeGreaterThan(1);
    slots.assign([]);
    slots.assign(['cups-1']);
    expect(slots.grid).toBe(grids[0]);
  });

  describe('goes back when the cards had to become small', () => {
    const [width, height] = [412, 727];
    const phone = layoutFor(width / height, 'scopa');
    const ids = DECK.slice(0, 15);
    const widthOf = (slots: TableSlots, id: string) => {
      const { x, z, scale } = tablePose(slots.grid, slots.slotOf(id)!, id);
      return (project(phone.view, x + (CARD_W * scale) / 2, 0, z).x - project(phone.view, x - (CARD_W * scale) / 2, 0, z).x) * width;
    };

    it('to a size at which up to eight are easy to read', () => {
      const slots = new TableSlots(phone.grids);
      slots.assign(ids.slice(0, 11));
      expect(widthOf(slots, ids[4])).toBeLessThan(63);
      const { grid } = slots;
      slots.assign(ids.slice(2, 11));
      slots.relax();
      expect(slots.grid).toBe(grid);
      slots.assign(ids.slice(3, 11));
      slots.relax();
      expect([slots.grid.rows, slots.grid.cols]).toEqual([2, 4]);
      for (const id of ids.slice(3, 11)) expect(widthOf(slots, id)).toBeGreaterThan(64);
    });

    it('and no two cards take the same place, or pass each other', () => {
      let seed = 7;
      const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const shuffled = (list: string[]) => [...list].sort(() => next() - 0.5);
      for (const { grids: tall } of [phone, layoutFor(1, 'scopa'), layoutFor(390 / 844, 'scopa')]) for (let round = 0; round < 300; round++) {
        const slots = new TableSlots(tall);
        const many = shuffled(DECK).slice(0, 9 + Math.floor(next() * 6));
        for (let i = 4; i <= many.length; i++) slots.assign(many.slice(0, i), next() < 0.5 ? 'cpu' : 'human');
        const left = shuffled(many).slice(0, 1 + Math.floor(next() * 8));
        slots.assign(left);
        const before = new Map(left.map((id) => [id, { ...slots.slotOf(id)! }]));
        const { grid, grid: { cols, small } } = slots;
        expect(slots.relax()).toBe(!!small);
        const { rows: rowsNow, cols: colsNow, small: smallNow } = slots.grid;
        expect(smallNow).not.toBe(true);
        if (!small) continue;
        const now = left.map((id) => ({ id, ...slots.slotOf(id)! }));
        expect(new Set(now.map(({ row, col }) => `${row}/${col}`)).size).toBe(left.length);
        const shift = Math.floor((cols - colsNow) / 2);
        const columns = Array.from({ length: colsNow }, (_, col) => left.filter((id) => before.get(id)!.col - shift === col).length);
        const roomForAll = Math.max(...columns) <= rowsNow && columns.reduce((a, b) => a + b) === left.length;
        for (const { id, row, col } of now) {
          expect(row < rowsNow && col < colsNow && row >= 0 && col >= 0).toBe(true);
          const was = before.get(id)!;
          if (roomForAll) expect(col).toBe(was.col - shift);
          for (const other of now) {
            const wasOther = before.get(other.id)!;
            if (wasOther.row === was.row && wasOther.col < was.col) expect(other.col).toBeLessThanOrEqual(col);
            if (other.col === col && wasOther.row < was.row) expect(other.row).toBeLessThan(row);
          }
        }
        // On the way they cover half of each other at most
        const from = left.map((id) => tablePose(grid, before.get(id)!, id));
        const to = left.map((id) => tablePose(slots.grid, slots.slotOf(id)!, id));
        for (let part = 0.1; part < 1; part += 0.1) {
          const way = from.map((pose, i) => ({
            x: pose.x + (to[i].x - pose.x) * part, z: pose.z + (to[i].z - pose.z) * part, scale: pose.scale + (to[i].scale - pose.scale) * part,
          }));
          way.forEach((a, i) => way.slice(0, i).forEach((b) => {
            const size = (a.scale + b.scale) / 2;
            const shared = Math.max(0, CARD_W * size - Math.abs(a.x - b.x)) * Math.max(0, CARD_H * size - Math.abs(a.z - b.z));
            expect(shared / (CARD_W * CARD_H * size * size)).toBeLessThan(0.55);
          }));
        }
      }
    });

    it('but not in a wide window, where they stay as large as the stacks', () => {
      const slots = new TableSlots(grids);
      slots.assign(DECK.slice(0, 10));
      const { grid } = slots;
      slots.assign(DECK.slice(0, 3));
      slots.relax();
      expect(slots.grid).toBe(grid);
    });
  });

  it('finds room for the same cards in another window', () => {
    const slots = new TableSlots(grids);
    const ids = DECK.slice(0, 9);
    slots.assign(ids);
    slots.setGrids(layoutFor(390 / 844, 'scopa').grids);
    expect(ids.every((id) => slots.slotOf(id))).toBe(true);
  });
});
