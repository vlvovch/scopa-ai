// A card on its way into the player's hand: from when on it can be taken, and
// how it comes along.

import { Object3D, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardValue, Suit, TableActions, TableCard, TableSnapshot } from '../contract';
import { framingFor } from '../stage/framing';
import type { Stage } from '../stage/Stage';
import { CardTable } from './CardTable';
import { faceIndex } from './cardTextures';
import type { PointerRay } from './input';
import { handPose, layoutFor } from './layout';
import type { Pose } from './motion';

interface Drawn {
  at: Vector3;
  turn: Quaternion;
  scale: number;
}
const drawn = vi.hoisted(() => new Map<number, Drawn>());

vi.mock('./cardMeshes', () => ({
  CardMeshes: class {
    object = new Object3D();
    setDeck = () => Promise.resolve();
    write = (_: number, pose: Pose, { face }: { face: number }) => {
      if (face >= 0) drawn.set(face, { at: pose.position.clone(), turn: pose.quaternion.clone(), scale: pose.scale });
    };
    flush = vi.fn();
    dispose = vi.fn();
  },
}));

const card = (id: string): TableCard => {
  const [suit, value] = id.split('-');
  return { id, suit: suit as Suit, value: Number(value) as CardValue };
};
const cards = (ids: string) => ids.split(' ').filter(Boolean).map(card);
const hidden = (count: number) => Array.from({ length: count }, (_, i): TableCard => ({ id: `mp-${i}`, suit: 'coins', value: 1, hidden: true }));

const WIDTH = 1280, HEIGHT = 720, ASPECT = WIDTH / HEIGHT, FRAME = 1 / 60;
const NEW = 'cups-9';
const TRUMP = 'swords-2';
const TRICK = cards('clubs-1 clubs-4');
const NO_TRICK = { lead: null, follow: null, winner: null };

/** The human has won the trick, which still lies there; the next card is not drawn yet. */
const won: TableSnapshot = {
  game: 'briscola', roundKey: 'r1', phase: 'playing', dealStage: null, dealer: 'cpu', turn: null, deckCount: 20, trump: card(TRUMP),
  hands: { human: cards('coins-3 cups-5'), cpu: hidden(2) }, handFaceUp: { human: true, cpu: false }, table: TRICK,
  trick: { lead: { seat: 'human', card: TRICK[0] }, follow: { seat: 'cpu', card: TRICK[1] }, winner: 'human' },
  piles: { human: { cards: [], scopaCards: [] }, cpu: { cards: [], scopaCards: [] } }, play: null,
  selection: { handCardId: null, targetIds: [], chosenIds: [] }, canAct: false, thinking: null,
  scores: { human: 0, cpu: 0 }, targetScore: 2, roundResult: null,
};
const taken: TableSnapshot = { ...won, table: [], trick: NO_TRICK, piles: { ...won.piles, human: { cards: TRICK, scopaCards: [] } } };
const draws = (id = NEW): TableSnapshot => ({
  ...taken, deckCount: 18, turn: 'human', canAct: true, hands: { human: [...won.hands.human, card(id)], cpu: hidden(3) },
});

describe('a card on its way into the hand', () => {
  let table: CardTable;
  let time = 0;
  let actions: { [K in keyof TableActions]: ReturnType<typeof vi.fn> };
  const { position, target, fov } = framingFor(ASPECT);
  const camera = new PerspectiveCamera(fov, ASPECT);
  camera.position.fromArray(position);
  camera.lookAt(...target);
  camera.updateMatrixWorld(true);

  /** The pointer on the middle of a place in the hand, or so many window heights above it. */
  const pointer = (slot: number, { count = 3, up = 0, touch = true, game = 'briscola' as TableSnapshot['game'] } = {}): PointerRay => {
    const { x, y, z } = handPose(layoutFor(ASPECT, game), slot, count);
    const at = new Vector3(x, y, z).applyMatrix4(camera.matrixWorld).project(camera);
    at.y += 2 * up;
    const direction = at.clone().unproject(camera).sub(camera.position).normalize();
    return { origin: camera.position.clone(), direction, x: at.x / 2 + 0.5, y: 0.5 - at.y / 2, touch, time: time * 1000 };
  };
  const picked = (slot: number, options?: Parameters<typeof pointer>[1]) => {
    const hit = table.pick(pointer(slot, options));
    return hit?.kind === 'hand' ? hit.id : null;
  };
  const tick = () => table.tick(FRAME, time += FRAME);
  const run = (seconds: number) => {
    for (let left = seconds; left > 1e-6; left -= FRAME) tick();
  };
  const look = (id: string) => drawn.get(faceIndex(card(id)))!;
  /** Cosine between a card's face and the direction to the player's eye. */
  const facing = (id: string) => {
    const { at, turn } = look(id);
    return new Vector3(0, 0, 1).applyQuaternion(turn).dot(camera.position.clone().sub(at).normalize());
  };
  /** Goes on until the new card can be taken. */
  const untilInReach = (id = NEW) => {
    for (let left = 3; left > 0 && picked(2) !== id; left -= FRAME) tick();
  };
  /** The largest step a card makes from one frame to the next. */
  const largestStep = (id: string, seconds: number) => {
    const most = { way: 0, angle: 0, scale: 0 };
    for (let left = seconds; left > 1e-6; left -= FRAME) {
      const before = look(id);
      tick();
      const now = look(id);
      most.way = Math.max(most.way, now.at.distanceTo(before.at));
      most.angle = Math.max(most.angle, now.turn.angleTo(before.turn));
      most.scale = Math.max(most.scale, Math.abs(now.scale - before.scale));
    }
    return most;
  };

  beforeEach(() => {
    drawn.clear();
    const stage = {
      size: { width: WIDTH, height: HEIGHT, aspect: ASPECT }, quality: 'low', camera,
      canvas: { style: {}, addEventListener: vi.fn(), removeEventListener: vi.fn() },
      renderer: { capabilities: { maxTextureSize: 4096, getMaxAnisotropy: () => 1 } },
      onResize: () => () => {},
      toScreen: (world: Vector3) => {
        const at = world.clone().project(camera);
        return { x: (at.x / 2 + 0.5) * WIDTH, y: (0.5 - at.y / 2) * HEIGHT };
      },
    };
    actions = { onHandCardClick: vi.fn(), onHandCardDrop: vi.fn() };
    table = new CardTable({ stage: stage as unknown as Stage, deck: 'napoletane' });
    table.setActions(actions);
    table.update(won);
    run(0.5);
  });

  // Online the trick is carried off and the cards are drawn at the same time
  for (const [way, before] of [['against the computer', taken], ['online', won]] as const) {
    it(`can be taken from when its face is seen on, and not before: ${way}`, () => {
      table.update(before);
      run(0.9);
      table.update(draws());
      const answers: boolean[] = [];
      for (let i = 0; i < 90; i++) {
        tick();
        const inReach = picked(2) === NEW;
        expect(picked(2, { touch: false }) === NEW).toBe(inReach);
        if (inReach) expect(facing(NEW)).toBeGreaterThan(0.5);
        answers.push(inReach);
      }
      const first = answers.indexOf(true);
      // It does not flicker
      expect(answers.slice(first).every(Boolean)).toBe(true);
      const start = way === 'online' ? 0.5 : 0;
      expect(first * FRAME).toBeGreaterThan(start + 0.25);
      expect(first * FRAME).toBeLessThan(start + 0.4);
    });
  }

  it('leaves the trump card under the deck, though its face is seen all the time', () => {
    table.update(taken);
    run(0.9);
    table.update({ ...draws(TRUMP), trump: null, deckCount: 0 });
    tick();
    expect(facing(TRUMP)).toBeGreaterThan(0.5);
    expect(picked(2)).toBeNull();
    run(0.2);
    expect(picked(2)).toBeNull();
    run(0.1);
    expect(picked(2)).toBe(TRUMP);
  });

  it('obeys the same rule as the others: only when the player may act', () => {
    table.update(taken);
    run(0.9);
    table.update({ ...draws(), canAct: false });
    untilInReach();
    const hit = table.pick(pointer(2))!;
    expect([table.canDrag(hit), table.canTap(hit)]).toEqual([false, false]);
    table.update(draws());
    expect([table.canDrag(hit), table.canTap(hit)]).toEqual([true, true]);
  });

  it('comes to the finger without a jump', () => {
    table.update(taken);
    run(0.9);
    table.update(draws());
    untilInReach();
    const seen = facing(NEW);
    expect(seen).toBeLessThan(0.9);
    table.dragStart(table.pick(pointer(2))!, pointer(2));
    table.dragMove(pointer(2, { up: 0.02 }));
    // Held at its place, wherever it still is: this is no throw
    const { way, angle, scale } = largestStep(NEW, 0.5);
    expect(way).toBeLessThan(0.5);
    expect(angle).toBeLessThan(0.3);
    expect(scale).toBeLessThan(0.1);
    expect(facing(NEW)).toBeGreaterThan(0.95);
    table.dragEnd(pointer(2, { up: 0.02 }), false);
    expect(actions.onHandCardDrop).toHaveBeenLastCalledWith(NEW, false);
    run(0.6);
    expect(picked(2)).toBe(NEW);
  });

  it('leaves the table still no longer when it is in the fingers of the player', () => {
    table.update(taken);
    run(0.9);
    table.update(draws());
    run(1.5);
    expect(table.isStill).toBe(true);
    table.dragStart(table.pick(pointer(2))!, pointer(2));
    run(0.5);
    expect(table.isStill).toBe(false);
    table.dragMove(pointer(2, { up: 0.02 }));
    table.dragEnd(pointer(2, { up: 0.02 }), false);
    run(0.5);
    expect(table.isStill).toBe(true);
  });

  it('is not played with the mouse by a slip while it is still over the table', () => {
    table.update(taken);
    run(0.9);
    // The trump card can be taken the earliest
    table.update({ ...draws(TRUMP), trump: null, deckCount: 0 });
    untilInReach(TRUMP);
    table.dragStart(table.pick(pointer(2, { touch: false }))!, pointer(2, { touch: false }));
    table.dragMove(pointer(2, { touch: false, up: 0.01 }));
    tick();
    table.dragEnd(pointer(2, { touch: false, up: 0.01 }), false);
    expect(actions.onHandCardDrop).toHaveBeenLastCalledWith(TRUMP, false);
  });

  it.each([['is played', true], ['goes back into the hand if the opponent has forced a move meanwhile', false]])('%s when it is let go over the table', (_, canAct) => {
    table.update(taken);
    run(0.9);
    table.update(draws());
    run(1.5);
    table.dragStart(table.pick(pointer(2))!, pointer(2));
    table.dragMove(pointer(2, { up: 0.4 }));
    run(0.3);
    table.update({ ...draws(), canAct });
    table.dragEnd(pointer(2, { up: 0.4 }), false);
    expect(actions.onHandCardDrop).toHaveBeenCalledTimes(1);
    expect(actions.onHandCardDrop).toHaveBeenLastCalledWith(NEW, canAct);
  });

  it('goes from the air to the table when it is played, and cannot be played again', () => {
    table.update(taken);
    run(0.9);
    table.update(draws());
    untilInReach();
    table.tap(table.pick(pointer(2))!, false);
    expect(actions.onHandCardClick).toHaveBeenCalledExactlyOnceWith(NEW);
    const led = card(NEW);
    table.update({
      ...draws(), hands: { ...draws().hands, human: won.hands.human }, canAct: false, turn: 'cpu', table: [led],
      trick: { ...NO_TRICK, lead: { seat: 'human', card: led } },
    });
    expect(largestStep(NEW, 0.1).way).toBeLessThan(0.7);
    for (let i = 0; i < 60; i++) {
      for (const slot of [0, 1, 2]) expect(picked(slot)).not.toBe(NEW);
      tick();
    }
    expect(look(NEW).at.y).toBeLessThan(0.1);
  });

  it.each([0.1, 0.2, 0.3, 0.4, 0.46])('moves up without a jump when another card is played %f s after it was drawn', (wait) => {
    table.update(taken);
    run(0.9);
    table.update(draws());
    run(wait);
    const speed = largestStep(NEW, FRAME).way;
    const [led, ...rest] = draws().hands.human;
    table.update({
      ...draws(), hands: { ...draws().hands, human: rest }, canAct: false, turn: 'cpu', table: [led],
      trick: { ...NO_TRICK, lead: { seat: 'human', card: led } },
    });
    expect(largestStep(NEW, FRAME).way).toBeLessThan(speed + 0.05);
    run(0.8);
    expect(picked(1, { count: 2 })).toBe(NEW);
    expect(facing(NEW)).toBeGreaterThan(0.95);
  });

  it('does not twitch when the pointer goes from one card to the next', () => {
    const over = (slot: number, right: number) => {
      const ray = pointer(slot, { count: 2, touch: false });
      ray.x += right;
      table.hover({ kind: 'hand', id: won.hands.human[slot].id }, ray);
    };
    for (const watched of won.hands.human) {
      over(0, 0.02);
      run(0.6);
      over(1, -0.02);
      expect(largestStep(watched.id, 0.1).angle).toBeLessThan(0.1);
    }
  });

  it('holds for every card of a new hand in Scopa', () => {
    const before: TableSnapshot = { ...taken, game: 'scopa', roundKey: 's', trick: null, trump: null, hands: { human: [], cpu: [] }, deckCount: 20 };
    const hand = 'cups-9 coins-3 swords-6';
    table.update(before);
    run(0.5);
    table.update({ ...before, deckCount: 14, turn: 'human', canAct: true, hands: { human: cards(hand), cpu: hidden(3) } });
    const first = [Infinity, Infinity, Infinity];
    hand.split(' ').forEach((id) => drawn.delete(faceIndex(card(id))));
    for (let i = 0; i < 90; i++) {
      tick();
      hand.split(' ').forEach((id, slot) => {
        const inReach = picked(slot, { game: 'scopa' }) === id;
        if (inReach) expect(facing(id)).toBeGreaterThan(0.5);
        if (inReach && first[slot] === Infinity) first[slot] = i;
        else expect(inReach).toBe(first[slot] < Infinity);
      });
    }
    expect([...first].sort((a, b) => a - b)).toEqual(first);
    expect(first[2]).toBeLessThan(90);
  });
});
