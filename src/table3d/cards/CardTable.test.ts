// Taking cards, seen from outside: whatever the speed, and whatever happens
// in between, the cards must end up where the snapshot says.

import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SEATS, type CardValue, type PlayInProgress, type Seat, type Suit, type TableCard, type TableSnapshot } from '../contract';
import type { Stage } from '../stage/Stage';
import type { CollectPlan, PlayCardPlan } from '../characters/Character';
import { CARD_H, CARD_W } from '../space';
import { CardTable } from './CardTable';
import { gatherHand } from './gather';
import { beyondReach, labelByScopa, layoutFor, scopaPose, type SlotGrid, stackY } from './layout';
import { Pose } from './motion';

vi.mock('./cardMeshes', () => ({
  CardMeshes: class {
    constructor(...[, , , coarse]: unknown[]) {
      made.coarse = coarse;
    }
    object = new Object3D();
    setDeck = () => Promise.resolve();
    write = vi.fn((index: number, pose: Pose, look: { face: number; glow: number; mark: number; visible: boolean }) => {
      if (!look.visible) return void drawn.delete(index);
      const along = (x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(pose.quaternion).y;
      const halo = pose.position.y - pose.scale * (Math.abs(along(CARD_W / 2 + GLOW_REACH, 0, 0)) + Math.abs(along(0, CARD_H / 2 + GLOW_REACH, 0)));
      drawn.set(index, { at: pose.position.clone(), scale: pose.scale, up: along(0, 0, 1), face: look.face, glow: look.glow, mark: look.mark, halo });
    });
    flush = vi.fn();
    dispose = vi.fn();
  },
}));

const made = vi.hoisted(() => ({ coarse: null as unknown }));
/** As in cardMeshes.ts. */
const GLOW_REACH = 0.42;
/** `halo`: the height of its lowest edge. */
const drawn = vi.hoisted(() => new Map<number, { at: Vector3; scale: number; up: number; face: number; glow: number; mark: number; halo: number }>());

const card = (id: string): TableCard => {
  const [suit, value] = id.split('-');
  return { id, suit: suit as Suit, value: Number(value) as CardValue };
};

const PLAYED = card('coins-7');
const LYING = ['cups-3', 'swords-4', 'clubs-9'].map(card);
const TAKEN = LYING.slice(0, 2);

const start: TableSnapshot = {
  game: 'scopa', roundKey: 'r1', phase: 'playing', dealStage: null, dealer: 'cpu', turn: 'cpu', deckCount: 30, trump: null,
  hands: { human: [], cpu: [PLAYED] }, handFaceUp: { human: true, cpu: false }, table: LYING, trick: null,
  piles: { human: { cards: [], scopaCards: [] }, cpu: { cards: [], scopaCards: [] } }, play: null,
  selection: { handCardId: null, targetIds: [], chosenIds: [] }, canAct: false, thinking: null,
  scores: { human: 0, cpu: 0 }, targetScore: 11, roundResult: null,
};

const moving = (seat: Seat): TableSnapshot => ({ ...start, play: { seat, card: PLAYED, captured: TAKEN, phase: 'moving' } });
const captured = (seat: Seat, scopa = false): TableSnapshot => ({
  ...start,
  hands: { human: [], cpu: [] },
  table: scopa ? [] : [LYING[2]],
  play: { seat, card: PLAYED, captured: scopa ? LYING : TAKEN, phase: 'capturing' },
  piles: { ...start.piles, [seat]: { cards: [PLAYED, ...(scopa ? LYING : TAKEN)], scopaCards: scopa ? [PLAYED] : [] } },
});

it.each([['low', true], ['medium', true], ['high', false]])('has its cards made of few triangles or of many (%s)', (quality, coarse) => {
  const stage = {
    size: { width: 411, height: 725, aspect: 411 / 725 }, quality, camera: new PerspectiveCamera(),
    canvas: { style: {}, addEventListener: vi.fn(), removeEventListener: vi.fn() },
    renderer: { capabilities: { maxTextureSize: 4096, getMaxAnisotropy: () => 1 } },
    onResize: () => () => {}, toScreen: () => null,
  };
  new CardTable({ stage: stage as unknown as Stage, deck: 'napoletane' });
  expect(made.coarse).toBe(coarse);
});

it('leaves the scopas of the opponent where they are when the bar of the browser goes, with five cards on the table', () => {
  const size = { width: 390, height: 764, aspect: 390 / 764 };
  let resized = () => {};
  const stage = {
    size, quality: 'low', camera: new PerspectiveCamera(),
    canvas: { style: {}, addEventListener: vi.fn(), removeEventListener: vi.fn() },
    renderer: { capabilities: { maxTextureSize: 4096, getMaxAnisotropy: () => 1 } },
    onResize: (then: () => void) => {
      resized = then;
      return () => {};
    },
    toScreen: () => null,
  };
  const table = new CardTable({ stage: stage as unknown as Stage, deck: 'napoletane' });
  const lying = ['cups-3', 'swords-4', 'clubs-9', 'cups-5', 'clubs-1'].map(card), won = card('coins-9');
  const state = (count: number) => ({ ...start, table: lying.slice(0, count), piles: { ...start.piles, cpu: { cards: [won, card('cups-9')], scopaCards: [won] } } });
  for (let count = 0; count <= 5; count++) {
    table.update(state(count));
    for (let i = 0; i < 60; i++) table.tick(1 / 60, count + i / 60);
  }
  Object.assign(size, { height: 844, aspect: 390 / 844 });
  resized();
  for (let i = 0; i < 90; i++) table.tick(1 / 60, 7 + i / 60);
  const { top } = table.getStacks().find((stack) => stack.across)!;
  // Pushed further in only by a card right beside it
  expect(top.x).toBeCloseTo(scopaPose(layoutFor(size.aspect, 'scopa'), 'cpu', 1, 0, won.id).x, 2);
});

/** The second is the phone of the player who asks for all this, the third a longer one. */
describe.each([['wide', 1280, 720], ['tall', 411, 725], ['very tall', 390, 844]])('CardTable takes cards in a %s window', (_, width, height) => {
  const ASPECT = width / height;
  let table: CardTable;
  let time = 0;
  const collect = vi.fn<(plan: CollectPlan) => void>();
  const playCard = vi.fn<(plan: PlayCardPlan) => void>();
  const pile = layoutFor(ASPECT, 'scopa').pile;

  const run = (seconds: number) => {
    for (let left = seconds; left > 0; left -= 1 / 60) table.tick(1 / 60, time += 1 / 60);
  };
  const onPile = (seat: Seat) => [...drawn.values()].filter(({ at }) => Math.hypot(at.x - pile[seat].x, at.z - pile[seat].z) < 0.1 && at.y < 0.1);

  beforeEach(() => {
    drawn.clear();
    vi.clearAllMocks();
    const camera = new PerspectiveCamera(40, ASPECT);
    camera.position.set(0, 7, 11);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    const stage = {
      size: { width, height, aspect: ASPECT }, quality: 'low', camera,
      canvas: { style: {}, addEventListener: vi.fn(), removeEventListener: vi.fn() },
      renderer: { capabilities: { maxTextureSize: 4096, getMaxAnisotropy: () => 1 } },
      onResize: () => () => {}, toScreen: () => null,
    };
    table = new CardTable({ stage: stage as unknown as Stage, deck: 'napoletane' });
    table.setOpponent({ fanAnchor: new Object3D(), pinchAnchor: new Object3D(), playCard, setHandCount: vi.fn(), collect });
    table.update(start);
    run(0.5);
  });

  for (const speed of [0.02, 0.5, 1, 1.6]) {
    for (const seat of ['human', 'cpu'] as const) {
      it(`to the pile of ${seat} at speed ${speed}`, () => {
        table.setSpeed(speed);
        table.update(moving(seat));
        run(0.6 * speed);
        table.update(captured(seat));
        run(2 * speed + 0.5);
        const cards = onPile(seat);
        expect(cards).toHaveLength(3);
        for (const { up } of cards) expect(up).toBeCloseTo(-1, 3);
        expect(table.action).toBeNull();
      });
    }
  }

  it('lifts a glowing card high enough for its halo to stay off the cloth', () => {
    const chosen = { ...start, canAct: true, hands: { human: [PLAYED], cpu: [] } };
    for (const chosenIds of [[], [LYING[0].id]]) {
      table.update({ ...chosen, selection: { handCardId: PLAYED.id, targetIds: LYING.map(({ id }) => id), chosenIds } });
      run(1);
      const glowing = [...drawn.values()].filter(({ glow, up }) => glow > 0.1 && up > 0.9);
      expect(glowing).toHaveLength(LYING.length);
      for (const { halo } of glowing) expect(halo).toBeGreaterThan(0.01);
    }
  });

  describe('shows which cards the other side is about to take, and with which', () => {
    const lit = () => [...drawn.values()].filter(({ mark }) => mark > 0.5);
    const announce = (play: Partial<PlayInProgress> = {}) => table.update({ ...start, play: { seat: 'cpu', card: PLAYED, captured: TAKEN, phase: 'reveal', ...play } });
    /** The cards that are lit, but for the one that is on its way. */
    const targets = () => LYING.filter(({ id }) => {
      const { x, z } = table.spotOf(id)!;
      return lit().some(({ at, up }) => up > 0.99 && Math.hypot(at.x - x, at.z - z) < 0.05);
    });

    for (const speed of [0.5, 1, 1.6]) {
      it(`its own first, the others when that is known, until they are caught, at speed ${speed}`, () => {
        table.setSpeed(speed);
        announce();
        expect(lit()).toHaveLength(0);
        run(0.5 * speed);
        expect(lit()).toHaveLength(1);
        expect(targets()).toEqual([]);
        table.update(moving('cpu'));
        run(0.3 * speed);
        expect(lit()).toHaveLength(3);
        expect(targets()).toEqual(TAKEN);
        run(0.2 * speed);
        expect(targets()).toEqual(TAKEN);
        table.update(captured('cpu'));
        run(2.6 * speed + 0.6);
        expect(lit()).toHaveLength(0);
        expect(onPile('cpu')).toHaveLength(3);
      });
    }

    it('not when it only lays a card down', () => {
      announce({ captured: [] });
      for (let i = 0; i < 12; i++) {
        run(0.1);
        expect(lit()).toHaveLength(0);
      }
    });

    it('not for what the player takes, whose own choice glows already', () => {
      table.update({ ...start, turn: 'human', hands: { human: [PLAYED], cpu: [] } });
      run(0.5);
      table.update({ ...moving('human'), turn: 'human' });
      for (let i = 0; i < 6; i++) {
        run(0.1);
        expect(lit()).toHaveLength(0);
      }
    });

    it('no longer when the move is called off, or everything is dealt anew', () => {
      for (const next of [start, { ...start, roundKey: 'r2' }]) {
        announce();
        run(0.8);
        expect(lit().length).toBeGreaterThan(0);
        table.update(next);
        run(0.8);
        expect(lit()).toHaveLength(0);
      }
    });
  });

  it('is still only when every card lies in its place: not while one is played, taken, or dealt', () => {
    expect(table.isStill).toBe(true);
    /** Whether it is still in any frame of so many seconds. */
    const rests = (seconds: number) => {
      for (let left = seconds; left > 0; left -= 1 / 60) {
        run(1 / 60);
        if (table.isStill) return true;
      }
      return false;
    };
    table.update({ ...moving('cpu'), play: { ...moving('cpu').play!, phase: 'reveal' } });
    expect(rests(1)).toBe(false);
    table.update(captured('cpu'));
    expect(rests(1)).toBe(false);
    run(1.5);
    expect(table.isStill).toBe(true);
    table.update({ ...start, roundKey: 'r2', phase: 'dealing', dealStage: 'table', hands: { human: [], cpu: [] } });
    expect(rests(0.8)).toBe(false);
    run(1);
    expect(table.isStill).toBe(true);
  });

  it('gives the opponent the very movement the cards make', () => {
    table.update(captured('cpu'));
    expect(collect).toHaveBeenCalledTimes(1);
    const { gather, pace, waits, stacks } = collect.mock.calls[0][0];
    expect(pace).toBe(1);
    expect(stacks).toEqual(table.getStacks());
    expect(waits).toBeUndefined();
    expect(gather.seat).toBe('cpu');
    expect(gather.order).toHaveLength(3);
  });

  it('lays the card of a scopa face up beside the pile', () => {
    table.update(captured('cpu', true));
    run(2.6);
    expect(onPile('cpu')).toHaveLength(3);
    const { x, z } = scopaPose(layoutFor(ASPECT, 'scopa'), 'cpu', 3, 0, PLAYED.id);
    const mark = [...drawn.values()].filter(({ at, up }) => up > 0.99 && Math.hypot(at.x - x, at.z - z) < 0.01);
    expect(mark).toHaveLength(1);
    // It lies under what it has taken
    expect(onPile('cpu').filter(({ at }) => at.y > mark[0].at.y)).toHaveLength(LYING.length);
  });

  it('has the opponent push the card of a scopa in from the left of its pile, on phones too', () => {
    table.update(captured('cpu', true));
    const { gather } = collect.mock.lastCall![0];
    const at = (time: number) => gather.card(gather.order[0], time, new Pose()).position;
    const [from, to] = [at(gather.down), at(gather.laid)];
    // The one lies along, the other across
    expect(from.x).toBeLessThan(pile.cpu.x - ((CARD_W + CARD_H) / 2) * pile.cpu.scale);
    expect(from.z).toBeCloseTo(to.z, 2);
    expect(Math.abs(to.z - pile.cpu.z)).toBeLessThan((CARD_H / 4) * pile.cpu.scale);
  });

  it('has the card of a scopa glow while it is held up, and no longer once it lies in the pile', () => {
    table.update(moving('cpu'));
    run(0.6);
    table.update(captured('cpu', true));
    const { gather } = collect.mock.lastCall![0];
    const glow = () => Math.max(...[...drawn.values()].map((card) => card.glow));
    run(gather.down);
    expect(glow()).toBeGreaterThan(0.5);
    run(gather.laid - gather.down + 0.05);
    expect(glow()).toBeLessThan(0.4);
  });

  it('keeps the scopas of the opponent clear of the cards on the table, however many there are', () => {
    // None of them is among many()
    const cards = ['coins-9', 'coins-4', 'coins-5'].map(card);
    const won = { ...start.piles, cpu: { cards, scopaCards: [cards[0]] } };
    table.update({ ...start, table: [], hands: { human: [], cpu: [] }, piles: won });
    run(2);
    const across = () => table.getStacks().find((stack) => stack.across)!;
    const { x, z } = across().top;
    for (const count of [4, 6, 8, 12, 5, 0, 3]) {
      table.update({ ...many(count), roundKey: 'r1', hands: { human: [], cpu: [] }, piles: won });
      run(1);
      const { top, scale } = across();
      for (const { at, up, scale: size } of drawn.values()) {
        if (up < 0.99 || at.y > 0.05 || Math.hypot(at.x - top.x, at.z - top.z) < 0.01) continue;
        const gap = Math.max(Math.abs(at.x - top.x) - (CARD_H * scale + CARD_W * size) / 2, Math.abs(at.z - top.z) - (CARD_W * scale + CARD_H * size) / 2);
        expect(gap, `${count} cards`).toBeGreaterThan(0);
      }
      // On a phone six push it further into the pile, and eight out in front of it, until the table has been cleared; in a wide window only a full second row does
      const tall = height > width;
      if (count === (tall ? 6 : 12)) expect(top.x).toBeGreaterThan(x + 0.1);
      else if (count <= 4 || (count <= 8 && count !== 5 && !tall)) expect(top.x).toBeCloseTo(x, 6);
      if (count === 8 && tall) expect(top.z).toBeGreaterThan(z + 0.5);
      else if (count <= 6 && count !== 5) expect(top.z).toBeCloseTo(z, 1);
    }
  });

  it('tells the coins of a sette bello where the stacks are, and how large', () => {
    table.update(captured('cpu'));
    run(2.6);
    const [deck, human, cpu] = table.getStacks();
    expect(deck.top.y).toBeGreaterThan(cpu.top.y);
    expect(cpu.top.y).toBeGreaterThan(human.top.y);
    expect(human).toMatchObject({ top: { x: pile.human.x, z: pile.human.z }, scale: pile.human.scale });
    expect(cpu).toMatchObject({ top: { x: pile.cpu.x, z: pile.cpu.z }, scale: pile.cpu.scale });
  });

  it('tells them where the cards of the scopas stick out as well, once they lie there', () => {
    table.update(captured('cpu', true));
    run(0.5);
    expect(table.getStacks().some(({ across }) => across)).toBe(false);
    run(3.5);
    const { x, z, scale } = scopaPose(layoutFor(ASPECT, 'scopa'), 'cpu', 0, 0, PLAYED.id);
    const [mark, ...others] = table.getStacks().filter(({ across }) => across);
    expect(others).toHaveLength(0);
    expect(mark).toMatchObject({ top: { x, z }, scale });
  });

  it('shows the numbers of the cards where the layout says', () => {
    table.update({ ...captured('cpu', true), play: null });
    run(2);
    const { deck, pileHuman, pileCpu } = table.getLabelPoints();
    const places = [[deck!, layoutFor(ASPECT, 'scopa').deck.cpu, 30], [pileHuman, pile.human, 0], [pileCpu, pile.cpu, 4]] as const;
    for (const [at, { x, z, scale, label = { x: 0, z: 0 } }, cards] of places) {
      expect(at.x).toBeCloseTo(x + label.x * scale);
      expect(at.z).toBeCloseTo(z + label.z * scale);
      expect(at.y).toBeCloseTo(stackY(cards, scale) + 0.02);
    }
  });

  it('moves the label of the player\'s pile out of the way of a scopa, and back for the next round, and does not jump', () => {
    const labelZ = () => (table.getLabelPoints().pileHuman.z - pile.human.z) / pile.human.scale;
    table.update({ ...captured('human', false), play: null });
    run(2);
    const usual = pile.human.label?.z ?? 0;
    expect(labelZ()).toBeCloseTo(usual);
    table.update({ ...captured('human', true), play: null });
    let [before, most] = [labelZ(), 0];
    for (let i = 0; i < 180; i++) {
      run(1 / 60);
      most = Math.max(most, Math.abs(labelZ() - before));
      before = labelZ();
    }
    const { grids, wide } = layoutFor(ASPECT, 'scopa');
    const cards = captured('human', true).piles.human.cards.length;
    expect(before).toBeCloseTo(labelByScopa(layoutFor(ASPECT, 'scopa'), grids[0], stackY(cards, pile.human.scale) + 0.02, { width, height }, table.pileLabel));
    if (wide) expect(before).toBeCloseTo(usual);
    else expect(before).toBeLessThan(-0.5);
    expect(most).toBeLessThan(0.2);
    table.update({ ...start, roundKey: 'next' });
    run(3);
    expect(labelZ()).toBeCloseTo(usual);
  });

  it('keeps that label clear of the rows that lie there now, and of a pile as high as it is', () => {
    const labelZ = () => (table.getLabelPoints().pileHuman.z - pile.human.z) / pile.human.scale;
    const layout = layoutFor(ASPECT, 'scopa');
    const won = ['coins', 'swords'].flatMap((suit) => Array.from({ length: 10 }, (_, i) => card(`${suit}-${i + 1}`)));
    const label = table.pileLabel = { width: 131, height: 47 };
    // The table fills up card by card
    for (let count = 0; count <= 6; count++) {
      table.update({ ...start, roundKey: 'rows', table: many(count).table, piles: { ...start.piles, human: { cards: won, scopaCards: [won[2]] } } });
      run(0.5);
    }
    run(3);
    const grid = layout.grids.find(({ rows, cols }) => rows * cols >= 6)!;
    const place = (rows: SlotGrid, cards: number) => labelByScopa(layout, rows, stackY(cards, pile.human.scale) + 0.02, { width, height }, label);
    expect(labelZ()).toBeCloseTo(place(grid, won.length));
    if (width !== 411) return;
    expect(Math.abs(labelZ() - place(layout.grids[0], won.length))).toBeGreaterThan(0.3);
    expect(Math.abs(labelZ() - place(grid, 0))).toBeGreaterThan(0.02);
  });

  /** So many cards on the table; those with these numbers have been taken again. */
  const many = (count: number, ...gone: number[]): TableSnapshot => {
    const cards = ['cups', 'swords', 'clubs'].flatMap((suit) => [1, 2, 3, 4, 5, 6].map((value) => card(`${suit}-${value}`))).slice(0, count);
    return { ...start, roundKey: `many ${count}`, table: cards.filter((_, i) => !gone.includes(i)) };
  };
  const reveal = (state: TableSnapshot, taken: TableCard[] = []): TableSnapshot => ({ ...state, play: { seat: 'cpu', card: PLAYED, captured: taken, phase: 'reveal' } });
  /** How the opponent plays its card. */
  const playedAs = (state: TableSnapshot) => {
    table.update(state);
    expect(playCard).toHaveBeenCalledTimes(1);
    return playCard.mock.lastCall![0];
  };

  it.each([['far', 1, 'lay'], ['near', 4, height > width ? 'toss' : 'lay']])('lets the opponent lay a card down, or throw it where no arm gets to (%s row)', (_, gap, manner) => {
    table.update(many(6));
    run(1);
    // On a phone the first three lie in the far row, the others in the near one
    const state = many(6, gap);
    table.update(state);
    run(1);
    expect(playedAs(reveal(state)).manner).toBe(manner);
  });

  it('lets it lay its card down where no scopa of its pile is in the way', () => {
    const cards = ['coins-9', 'coins-4', 'coins-5'].map(card);
    const state = { ...many(2), piles: { ...start.piles, cpu: { cards, scopaCards: [cards[0]] } } };
    table.update(state);
    run(1);
    const mark = table.getStacks().find(({ across }) => across)!;
    // On a phone it would touch the scopa where it usually comes to lie on this one
    const { target: { x, z }, scale = 1 } = playedAs(reveal(state, [state.table[1]]));
    const gap = Math.max(Math.abs(x - mark.top.x) - (CARD_H * mark.scale + CARD_W * scale) / 2, Math.abs(z - mark.top.z) - (CARD_W * mark.scale + CARD_H * scale) / 2);
    expect(gap).toBeGreaterThan(-0.01);
  });

  it('lets it throw its card also on one that lies too far away to be taken', () => {
    const state = many(12);
    table.update(state);
    run(1);
    const near = state.table[10];
    const { at } = [...drawn.values()].filter(({ up }) => up > 0.9).sort((a, b) => b.at.z - a.at.z || a.at.x - b.at.x)[0];
    const { target, scale = 1, manner } = playedAs(reveal(state, [near]));
    // Of two rows it may get to the near one by laying the card further up on the other; of three, that would be on the wrong one
    const { rows } = layoutFor(ASPECT, 'scopa').grids.find((grid) => grid.rows * grid.cols >= 12)!;
    expect(manner).toBe(beyondReach({ z: target.z, scale }) ? 'toss' : 'lay');
    if (rows === 3) expect(manner).toBe('toss');
    if (manner === 'lay') return;
    // On the card itself, not on the one behind it
    expect(at.z - target.z).toBeLessThan(0.5 * CARD_H * scale);
    // And the hand, which is not there, has time to come
    table.update({
      ...captured('cpu'), roundKey: state.roundKey, table: state.table.filter((other) => other !== near),
      play: { seat: 'cpu', card: PLAYED, captured: [near], phase: 'capturing' }, piles: { ...start.piles, cpu: { cards: [PLAYED, near], scopaCards: [] } },
    });
    expect(collect.mock.lastCall![0].gather.start).toBeGreaterThan(0.25);
  });

  it('gives the cards their size back when few are left, but not while some are being taken', () => {
    const lying = () => [...drawn.values()].filter(({ up, at }) => up > 0.99 && at.y < 0.1);
    const largest = () => Math.max(...lying().map(({ scale }) => scale));
    const state = { ...many(12), turn: 'human' as const };
    table.update(state);
    run(1);
    const before = largest();
    const taken = state.table.slice(0, 5);
    const after: TableSnapshot = {
      ...state, table: state.table.slice(5), hands: { human: [], cpu: [] }, piles: { ...start.piles, human: { cards: [PLAYED, ...taken], scopaCards: [] } },
    };
    table.update({ ...after, play: { seat: 'human', card: PLAYED, captured: taken, phase: 'capturing' } });
    run(2.5);
    expect(largest()).toBeCloseTo(before, 3);
    table.update(after);
    run(0.1);
    // On the way they lie at different heights, or they would go through each other
    const heights = [...drawn.values()].filter(({ up, at }) => up > 0.9 && at.y < 0.4).map(({ at }) => at.y.toFixed(3));
    expect(heights).toHaveLength(7);
    if (height > width) expect(new Set(heights).size).toBe(7);
    run(0.9);
    expect(lying()).toHaveLength(7);
    if (height > width) expect(largest()).toBeGreaterThan(1.15 * before);
    else expect(largest()).toBeCloseTo(before, 3);
  });

  it('copes with a new event in the middle of it', () => {
    table.update(captured('human'));
    run(0.7);
    table.update({ ...captured('human'), play: null, hands: { human: [], cpu: [] }, table: [LYING[2], card('cups-9')], deckCount: 29 });
    run(0.2);
    table.update({ ...start, roundKey: 'r2', table: [], hands: { human: [], cpu: [] }, deckCount: 40 });
    run(2);
    expect(onPile('human')).toHaveLength(0);
    expect(table.action).toBeNull();
  });

  it.each([['at instant speed', 0.02, false], ['in a hidden tab', 1, true]])('performs nothing %s', (_, speed, unseen) => {
    table.setSpeed(speed);
    table.update({ ...moving('cpu'), hands: { human: [], cpu: [] } }, unseen);
    table.update(captured('cpu', true), unseen);
    // Not a frame has gone by
    run(1 / 60);
    expect(playCard).not.toHaveBeenCalled();
    expect(collect).not.toHaveBeenCalled();
    expect(onPile('cpu')).toHaveLength(3);
  });

  it.each(SEATS)('shows the faces of the hand of %s while it is open, though no card moves', (seat) => {
    const hands = { human: [card('swords-9')], cpu: [PLAYED] };
    const closed: TableSnapshot = { ...start, roundKey: 'watch', hands, handFaceUp: { human: false, cpu: false } };
    const faces = () => [...drawn.values()].filter(({ face }) => face >= 0).length;
    table.update(closed);
    run(1);
    expect(faces()).toBe(LYING.length);
    table.update({ ...closed, handFaceUp: { ...closed.handFaceUp, [seat]: true } });
    run(1);
    expect(faces()).toBe(LYING.length + 1);
    table.update({ ...closed });
    run(1);
    expect(faces()).toBe(LYING.length);
  });

  it('sends the hand to a trick the opponent has won, before the trick is taken away', () => {
    const [lead, follow] = [card('cups-1'), card('cups-4')];
    const empty = { lead: null, follow: null, winner: null };
    const trick: TableSnapshot = {
      ...start, game: 'briscola', hands: { human: [], cpu: [] }, table: [lead, follow],
      trick: { lead: { seat: 'cpu', card: lead }, follow: { seat: 'human', card: follow }, winner: 'cpu' },
    };
    table.update({ ...trick, trick: { ...trick.trick!, winner: null } });
    table.update(trick);
    run(0.3);
    expect(collect).not.toHaveBeenCalled();
    run(0.5);
    expect(collect).toHaveBeenCalledTimes(1);
    expect(collect.mock.calls[0][0].waits).toBe(true);
    table.update({ ...trick, table: [], trick: empty, piles: { ...start.piles, cpu: { cards: [lead, follow], scopaCards: [] } } });
    expect(collect).toHaveBeenCalledTimes(2);
    // The hand need not go to another card
    const [first, second] = collect.mock.calls.map(([{ gather }]) => gather.hand(gather.start, gatherHand()).card.position);
    expect(second.distanceTo(first)).toBeLessThan(0.01);
  });
});
