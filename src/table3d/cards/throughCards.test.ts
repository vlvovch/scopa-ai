// Hands and cards of the opponent, seen on whole figures at a real card
// table: no finger, palm or forearm goes through a card, and no card of the
// fan through another one. Flesh is its middle line here, a card is a flat
// rectangle, so what is found really is on both sides of the card.

import { Object3D, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CardValue, Suit, TableCard, TableSnapshot } from '../contract';
import { ANDROID_PLAN as CLAUDE } from '../characters/android/plan';
import { PLAN as APPLE } from '../characters/apple/plan';
import type { PlayManner } from '../characters/Character';
import { PLAN as GEMINI } from '../characters/gemini/body';
import { PLAN as MASCHERA } from '../characters/maschera/body';
import { PLAN as OPENROUTER } from '../characters/openrouter/body';
import { type BodyPlan, bodyBones, SEATED } from '../characters/rig/body';
import { Humanoid, type HumanoidSpec } from '../characters/rig/Humanoid';
import { RigSkeleton } from '../characters/rig/skeleton';
import { PLAN as SCIMMIETTA } from '../characters/scimmietta/body';
import { CARD_H, CARD_W, OPPONENT_SEAT } from '../space';
import { framingFor } from '../stage/framing';
import type { Stage } from '../stage/Stage';
import { moveMs, TURN_MS_3D } from '../timing';
import { CardTable } from './CardTable';
import type { Pose } from './motion';

interface Shown {
  at: Vector3;
  turn: Quaternion;
  scale: number;
}
const drawn = vi.hoisted(() => new Map<number, Shown>());

vi.mock('./cardMeshes', () => ({
  CardMeshes: class {
    object = new Object3D();
    setDeck = () => Promise.resolve();
    write = (index: number, pose: Pose, { visible }: { visible: boolean }) => {
      if (visible) drawn.set(index, { at: pose.position.clone(), turn: pose.quaternion.clone(), scale: pose.scale });
      else drawn.delete(index);
    };
    flush = () => {};
    dispose = () => {};
  },
}));

const PLANS = { furbo: SEATED, scimmietta: SCIMMIETTA, maschera: MASCHERA, claude: CLAUDE, gemini: GEMINI, openrouter: OPENROUTER, apple: APPLE };
const MANNERS: PlayManner[] = ['lay', 'slide', 'toss', 'snap', 'show'];
const WINDOWS = { computer: [1280, 720], phone: [411, 725], tablet: [768, 1024] } as const;

const card = (id: string): TableCard => {
  const [suit, value] = id.split('-');
  return { id, suit: suit as Suit, value: Number(value) as CardValue };
};
const HAND = ['swords-6', 'coins-4', 'cups-1'].map(card);
const LYING = ['cups-3', 'swords-3', 'clubs-9'].map(card);
/** A high pile. */
const WON = [
  'cups-8', 'clubs-8', 'coins-6', 'swords-10', 'swords-1', 'clubs-1', 'cups-5', 'coins-5', 'clubs-2', 'coins-2', 'swords-7', 'clubs-7', 'coins-9', 'swords-9',
  'cups-2', 'coins-8', 'swords-8', 'cups-10',
].map(card);

const start: TableSnapshot = {
  game: 'scopa', roundKey: 'r1', phase: 'playing', dealStage: null, dealer: 'cpu', turn: 'cpu', deckCount: 24, trump: null,
  hands: { human: [], cpu: HAND }, handFaceUp: { human: true, cpu: false }, table: LYING, trick: null,
  piles: { human: { cards: [], scopaCards: [] }, cpu: { cards: [], scopaCards: [] } }, play: null,
  selection: { handCardId: null, targetIds: [], chosenIds: [] }, canAct: false, thinking: null,
  scores: { human: 0, cpu: 0 }, targetScore: 11, roundResult: null,
};

function seated(plan: BodyPlan, { manner = 'lay' as PlayManner, cards = HAND, frame = 1 / 60, window = 'computer' as keyof typeof WINDOWS, piles = start.piles } = {}) {
  const [width, height] = WINDOWS[window];
  drawn.clear();
  const spec = { id: 'furbo', plan, parts: () => [], resting: {}, temper: {
    energy: 1, bounce: 0.4, tempo: 1, curiosity: 1, blinkEvery: 3.6, headShare: 0.72, restless: 0.7, thinking: 'chin',
  } } as unknown as HumanoidSpec;
  const skeleton = new RigSkeleton(bodyBones(plan));
  const figure = new Humanoid(spec, skeleton, {} as never, { quality: 'low' });
  figure.object.position.copy(OPPONENT_SEAT);
  figure.object.updateMatrixWorld(true);

  const { position, target, fov } = framingFor(width / height);
  const camera = new PerspectiveCamera(fov, width / height);
  camera.position.fromArray(position);
  camera.lookAt(...target);
  camera.updateMatrixWorld(true);
  const stage = {
    size: { width, height, aspect: width / height }, quality: 'low', camera,
    canvas: { style: {}, addEventListener() {}, removeEventListener() {} },
    renderer: { capabilities: { maxTextureSize: 4096, getMaxAnisotropy: () => 1 } },
    onResize: () => () => {}, toScreen: () => null,
  };
  const table = new CardTable({ stage: stage as unknown as Stage, deck: 'napoletane', manner: () => manner, seed: () => 0.4 });
  table.setOpponent(figure);

  let time = 0, now: TableSnapshot = { ...start, piles, hands: { human: [], cpu: cards } };
  const change = (news: Partial<TableSnapshot>) => table.update(now = { ...now, ...news });
  const run = (seconds: number, each: () => void = () => {}) => {
    for (const end = time + seconds; time < end;) {
      time += frame;
      figure.update(frame);
      table.tick(frame, time);
      each();
    }
  };
  change({});
  run(0.6);
  return { run, change, figure, lines: linesOf(skeleton, plan) };
}

interface Line {
  side?: 'L' | 'R';
  from: Vector3;
  to: Vector3;
}

/** The middle lines of hands and forearms, world space; call the result to have them follow. */
function linesOf(skeleton: RigSkeleton, { hand }: BodyPlan): () => Line[] {
  const lines: Line[] = [];
  const follow: (() => void)[] = [];
  for (const side of ['L', 'R'] as const) {
    const wrist = skeleton.get(`hand${side}`);
    const line = (from: typeof wrist, to: typeof wrist | Vector3) => {
      const one = { side, from: new Vector3(), to: new Vector3() };
      lines.push(one);
      follow.push(() => {
        one.from.copy(from.position).add(OPPONENT_SEAT);
        if (to instanceof Vector3) from.carry(to, one.to).add(OPPONENT_SEAT);
        else one.to.copy(to.position).add(OPPONENT_SEAT);
      });
    };
    line(skeleton.get(`fore${side}`), wrist);
    for (const [name, { radii }] of [...hand.fingers.map((finger, i) => [i, finger] as const), ['T', hand.thumb] as const]) {
      const root = skeleton.get(`${side}${name}a`), last = skeleton.get(`${side}${name}b`);
      // The flesh ends in a ball half its thickness before the bone does
      const tip = new Vector3(...last.def.to!);
      tip.addScaledVector(tip.clone().sub(last.restPosition).normalize(), -0.5 * radii[1]);
      line(wrist, root);
      line(root, last);
      line(last, tip);
    }
  }
  return () => {
    for (const step of follow) step();
    return lines;
  };
}

const a = new Vector3(), b = new Vector3(), back = new Quaternion();

/** How deep a line is in a card: so far from its edge, and so far out on the other side. */
function within({ from, to }: Line, { at, turn, scale }: Shown): number {
  back.copy(turn).invert();
  a.copy(from).sub(at).applyQuaternion(back);
  b.copy(to).sub(at).applyQuaternion(back);
  const depthOfA = Math.abs(a.z);
  if (a.z * b.z >= 0) return 0;
  const { x, y } = a.lerp(b, a.z / (a.z - b.z));
  const inside = Math.min((CARD_W / 2) * scale - Math.abs(x), (CARD_H / 2) * scale - Math.abs(y));
  return Math.min(inside, Math.abs(b.z), depthOfA);
}

/** How deep two cards are in each other: so far the edges of one stand out on both sides of the other. */
function crossed(one: Shown, other: Shown): number {
  if (one.at.distanceTo(other.at) > 2.4) return 0;
  let deep = 0;
  for (const [p, q] of [[one, other], [other, one]]) {
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => (
      new Vector3((x * CARD_W * p.scale) / 2, (y * CARD_H * p.scale) / 2, 0).applyQuaternion(p.turn).add(p.at)
    ));
    corners.forEach((from, i) => {
      deep = Math.max(deep, within({ from, to: corners[(i + 1) % 4] }, q));
    });
  }
  return deep;
}

const lies = ({ turn }: Shown) => Math.abs(a.set(0, 0, 1).applyQuaternion(turn).y) > 0.999;

/** The worst while something is going on: the hand that holds the cards in any card, the one that plays, and card in card. */
class Worst {
  holding = 0;
  playing = 0;
  cards = 0;

  constructor(private readonly lines: () => Line[]) {}

  readonly look = () => {
    const cards = [...drawn.values()], up = cards.filter((card) => !lies(card));
    for (const line of this.lines()) for (const card of cards) {
      const deep = within(line, card);
      if (line.side === 'L') this.holding = Math.max(this.holding, deep);
      else this.playing = Math.max(this.playing, deep);
    }
    for (const card of up) for (const other of cards) if (other !== card) this.cards = Math.max(this.cards, crossed(card, other));
  };

  /** Fingers that touch a card dent it a little; what goes further would be seen. */
  expectClear(when?: string): void {
    expect(this.holding, when).toBeLessThan(0.07);
    expect(this.playing, when).toBeLessThan(0.11);
    expect(this.cards, when).toBeLessThan(0.1);
  }
}

/** The nearest its cards, or one on the way to it, come to the middle of its head; those on the table and its pile do not count. */
function nearest(figure: Humanoid): number {
  const middle = figure.headAnchor.localToWorld(new Vector3(0, -1.75, 0));
  let near = Infinity;
  for (const { at, turn, scale } of drawn.values()) {
    a.copy(middle).sub(at).applyQuaternion(back.copy(turn).invert());
    const x = Math.max(0, Math.abs(a.x) - (CARD_W / 2) * scale), y = Math.max(0, Math.abs(a.y) - (CARD_H / 2) * scale);
    near = Math.min(near, Math.hypot(x, y, a.z));
  }
  return near;
}

// It fidgets in the same way every time
beforeAll(() => void vi.spyOn(Math, 'random').mockReturnValue(0.5));
afterAll(() => void vi.restoreAllMocks());

describe.each(Object.entries(PLANS))('nothing goes through the cards of %s', (_, plan) => {
  it('while it holds them', () => {
    for (const count of [3, 2, 1]) {
      const { run, lines } = seated(plan, { cards: HAND.slice(0, count) });
      const worst = new Worst(lines);
      run(0.5, worst.look);
      expect(worst.holding).toBe(0);
      worst.expectClear();
    }
  });

  it.each(MANNERS)('while it plays one (%s)', (manner) => {
    HAND.forEach((card, slot) => {
      const { run, change, lines } = seated(plan, { manner });
      const worst = new Worst(lines);
      change({ play: { seat: 'cpu', card, captured: [], phase: 'reveal' } });
      run(0.9, worst.look);
      change({ play: { seat: 'cpu', card, captured: [], phase: 'moving' } });
      run(0.6, worst.look);
      change({ play: null, hands: { human: [], cpu: HAND.filter((_, i) => i !== slot) }, table: [...LYING, card] });
      run(0.6, worst.look);
      worst.expectClear();
    });
  });

  it.each(MANNERS)('while it plays one that takes another (%s)', (manner) => {
    LYING.forEach((target, slot) => {
      const { run, change, lines } = seated(plan, { manner });
      const worst = new Worst(lines);
      const play = { seat: 'cpu' as const, card: HAND[slot], captured: [target] };
      change({ play: { ...play, phase: 'reveal' } });
      run(TURN_MS_3D.reveal / 1000, worst.look);
      change({ play: { ...play, phase: 'moving' } });
      run(moveMs() / 1000, worst.look);
      worst.expectClear(`slot ${slot}`);
    });
  });

  it.each([['two cards', 2, 1 / 60], ['all there are', 3, 1 / 60], ['two cards on a slow device', 2, 1 / 20]])('while it takes %s', (_, count, frame) => {
    const { run, change, lines } = seated(plan, { frame });
    const worst = new Worst(lines);
    const [card, ...rest] = HAND, captured = LYING.slice(0, count);
    change({ play: { seat: 'cpu', card, captured, phase: 'reveal' } });
    run(0.9, worst.look);
    change({ play: { seat: 'cpu', card, captured, phase: 'moving' } });
    run(0.6, worst.look);
    change({
      play: { seat: 'cpu', card, captured, phase: 'capturing' }, hands: { human: [], cpu: rest }, table: LYING.slice(count),
      piles: { ...start.piles, cpu: { cards: [card, ...captured], scopaCards: count === LYING.length ? [card] : [] } },
    });
    run(2, worst.look);
    worst.expectClear();
  });

  it.each([
    ['two cards', 2, 'phone'], ['all there are', 3, 'phone'], ['two cards', 2, 'computer'], ['all there are', 3, 'computer'], ['one card', 1, 'tablet'],
  ] as const)(
    'while it takes %s to a pile with scopas that stick out of it (%s taken, on a %s)', (_, count, window) => {
      const pile = { cards: WON, scopaCards: [WON[8], WON[11], WON[14], WON[17]] };
      const { run, change, lines } = seated(plan, { window, piles: { ...start.piles, cpu: pile } });
      const worst = new Worst(lines);
      const [mine, ...rest] = HAND, captured = LYING.slice(0, count);
      change({ play: { seat: 'cpu', card: mine, captured, phase: 'reveal' } });
      run(0.9);
      change({ play: { seat: 'cpu', card: mine, captured, phase: 'moving' } });
      run(0.6);
      change({
        play: { seat: 'cpu', card: mine, captured, phase: 'capturing' }, hands: { human: [], cpu: rest }, table: LYING.slice(count),
        piles: { ...start.piles, cpu: { cards: [...WON, mine, ...captured], scopaCards: [...pile.scopaCards, ...(count === LYING.length ? [mine] : [])] } },
      });
      run(2.4, worst.look);
      worst.expectClear();
      expect(worst.cards).toBeLessThan(0.03);
    },
  );

  it('while it pushes one into its place beside a scopa of its own', () => {
    // It would like to put it down far to its left, where the scopa sticks out
    vi.mocked(Math.random).mockReturnValue(0.95);
    const { run, change, lines } = seated(plan, { manner: 'slide', window: 'phone', piles: { ...start.piles, cpu: { cards: WON, scopaCards: [WON[13]] } } });
    change({ table: [card('clubs-3')] });
    run(1);
    const worst = new Worst(lines);
    change({ play: { seat: 'cpu', card: HAND[1], captured: [], phase: 'reveal' } });
    run(0.6, worst.look);
    change({ play: { seat: 'cpu', card: HAND[1], captured: [], phase: 'moving' } });
    run(0.8, worst.look);
    vi.mocked(Math.random).mockReturnValue(0.5);
    worst.expectClear();
    expect(worst.cards).toBeLessThan(0.03);
  });

  it('when it draws one more and starts to think while the arm still comes home', () => {
    const { run, change, figure, lines } = seated(plan);
    const worst = new Worst(lines);
    const [mine, ...rest] = HAND, captured = LYING.slice(1);
    const play = { seat: 'cpu' as const, card: mine, captured };
    change({ play: { ...play, phase: 'reveal' } });
    run(0.9);
    change({ play: { ...play, phase: 'moving' } });
    run(0.6);
    change({
      play: { ...play, phase: 'capturing' }, hands: { human: [], cpu: rest }, table: LYING.slice(0, 1),
      piles: { ...start.piles, cpu: { cards: [mine, ...captured], scopaCards: [] } },
    });
    run(1.1);
    figure.setThinking(true);
    change({ play: null, hands: { human: [], cpu: [...rest, card('cups-7')] } });
    run(1.5, worst.look);
    expect(worst.playing).toBeLessThan(0.09);
    worst.expectClear();
  });

  it('nor through its head while it bends over the table', () => {
    const { run, change, figure } = seated(plan, { cards: HAND.slice(0, 1) });
    const lying = [...LYING, card('coins-2'), card('cups-8')];
    change({ table: lying });
    run(0.6);
    let near = Infinity;
    const look = () => void (near = Math.min(near, nearest(figure)));
    change({ play: { seat: 'cpu', card: HAND[0], captured: [], phase: 'reveal' } });
    run(0.9);
    change({ play: { seat: 'cpu', card: HAND[0], captured: [], phase: 'moving' } });
    run(0.6, look);
    // The next cards are dealt at once
    change({ play: null, hands: { human: [], cpu: ['cups-5', 'clubs-2', 'swords-9'].map(card) }, table: [...lying, HAND[0]], deckCount: 21 });
    run(1.5, look);
    // Heads are about as large as this, of some only the hair and the hat are larger
    expect(near).toBeGreaterThan(0.6);
  });

  it.each(['phone', 'computer'] as const)('nor through its head when the next cards are dealt after a scopa, while it still bends over its pile (%s)', (window) => {
    const { run, change, figure } = seated(plan, { window, cards: HAND.slice(0, 1) });
    const play = { seat: 'cpu' as const, card: HAND[0], captured: LYING };
    change({ play: { ...play, phase: 'reveal' } });
    run(0.6);
    change({ play: { ...play, phase: 'moving' } });
    run(moveMs() / 1000);
    change({ play: { ...play, phase: 'capturing' }, hands: { human: [], cpu: [] }, table: [], piles: { ...start.piles, cpu: { cards: [HAND[0], ...LYING], scopaCards: [HAND[0]] } } });
    run(1.75);
    let near = Infinity;
    const hands = { human: ['cups-7', 'clubs-1', 'swords-10'].map(card), cpu: ['cups-5', 'clubs-2', 'swords-9'].map(card) };
    change({ play: null, phase: 'dealing', dealStage: 'hands', hands, deckCount: 18 });
    run(1.2, () => void (near = Math.min(near, nearest(figure))));
    expect(near).toBeGreaterThan(0.9);
  });

  it('when it draws one more', () => {
    const { run, change, lines } = seated(plan, { cards: HAND.slice(0, 2) });
    const worst = new Worst(lines);
    change({ hands: { human: [], cpu: HAND }, deckCount: 23 });
    run(1.2, worst.look);
    expect(worst.cards).toBeLessThan(0.02);
    worst.expectClear();
  });
});
