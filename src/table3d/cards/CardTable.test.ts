// Taking cards, seen from outside: whatever the speed, and whatever happens
// in between, the cards must end up where the snapshot says.

import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SEATS, type CardValue, type Seat, type Suit, type TableCard, type TableSnapshot } from '../contract';
import type { Stage } from '../stage/Stage';
import type { CollectPlan } from '../characters/Character';
import { CardTable } from './CardTable';
import { gatherHand } from './gather';
import { layoutFor } from './layout';
import type { Pose } from './motion';

vi.mock('./cardMeshes', () => ({
  CardMeshes: class {
    object = new Object3D();
    setDeck = () => Promise.resolve();
    write = vi.fn((index: number, pose: Pose, look: { face: number; visible: boolean }) => {
      if (look.visible) drawn.set(index, { at: pose.position.clone(), up: new Vector3(0, 0, 1).applyQuaternion(pose.quaternion).y, face: look.face });
      else drawn.delete(index);
    });
    flush = vi.fn();
    dispose = vi.fn();
  },
}));

const drawn = vi.hoisted(() => new Map<number, { at: Vector3; up: number; face: number }>());

const ASPECT = 16 / 9;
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

describe('CardTable takes cards', () => {
  let table: CardTable;
  let time = 0;
  const collect = vi.fn<(plan: CollectPlan) => void>();
  const playCard = vi.fn();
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
      size: { width: 1280, height: 720, aspect: ASPECT }, quality: 'low', camera,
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

  it('gives the opponent the very movement the cards make', () => {
    table.update(captured('cpu'));
    expect(collect).toHaveBeenCalledTimes(1);
    const { gather, pace, waits } = collect.mock.calls[0][0];
    expect(pace).toBe(1);
    expect(waits).toBeUndefined();
    expect(gather.seat).toBe('cpu');
    expect(gather.order).toHaveLength(3);
  });

  it('lays the card of a scopa face up beside the pile', () => {
    table.update(captured('cpu', true));
    run(2.6);
    expect(onPile('cpu')).toHaveLength(3);
    const mark = [...drawn.values()].filter(({ at, up }) => up > 0.99 && Math.abs(at.x - pile.cpu.x) > 0.4 && Math.abs(at.x - pile.cpu.x) < 1);
    expect(mark).toHaveLength(1);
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
