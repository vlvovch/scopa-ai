// A card that takes others comes to rest on them and stays there until they
// are gathered, whoever plays it and however: the game takes the cards by its
// own clock, and the one that is played may still be coming down then, or lie
// there for a while. Whole figures at a real card table.

import { Object3D, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CardValue, Seat, Suit, TableCard, TableSnapshot } from '../contract';
import type { Character, PlayManner } from '../characters/Character';
import { BONES } from '../characters/esperto/plan';
import { Snake } from '../characters/esperto/Snake';
import { type BodyPlan, bodyBones, SEATED } from '../characters/rig/body';
import { Humanoid, type HumanoidSpec } from '../characters/rig/Humanoid';
import { RigSkeleton } from '../characters/rig/skeleton';
import { PLAN as SCIMMIETTA } from '../characters/scimmietta/body';
import { CARD_H, CARD_T, CARD_W, OPPONENT_SEAT } from '../space';
import { framingFor } from '../stage/framing';
import type { Stage } from '../stage/Stage';
import { moveMs, TURN_MS_3D } from '../timing';
import { CardTable } from './CardTable';
import type { PointerRay } from './input';
import type { Pose } from './motion';

interface Shown {
  at: Vector3;
  turn: Quaternion;
  scale: number;
  glow: number;
}
const drawn = vi.hoisted(() => new Map<number, Shown>());

vi.mock('./cardMeshes', () => ({
  CardMeshes: class {
    object = new Object3D();
    setDeck = () => Promise.resolve();
    write = (index: number, pose: Pose, { visible, glow, mark }: { visible: boolean; glow: number; mark: number }) => {
      if (visible) drawn.set(index, { at: pose.position.clone(), turn: pose.quaternion.clone(), scale: pose.scale, glow: Math.max(glow, mark) });
      else drawn.delete(index);
    };
    flush = () => {};
    dispose = () => {};
  },
}));

const MANNERS: PlayManner[] = ['lay', 'slide', 'toss', 'snap', 'show'];
/** Null: the snake, which has a tail and no hands. */
const PLANS: Record<string, BodyPlan | null> = { furbo: SEATED, scimmietta: SCIMMIETTA, esperto: null };
const WINDOWS = { wide: [1280, 720], tall: [411, 725] } as const;
const RATES = [60, 45, 30];
const SPEEDS = [0.5, 1, 1.6];
/** Seconds by which the game takes the cards too late for the picture; less than 0: too early, for one that comes late loses time. */
const LATE = [0, -0.017, -0.033, -0.06, -0.1, -0.2, 0.03, 0.1];
/** One to four of the cards on the table, in one row and in both. */
const TAKEN = [[0], [4], [2], [0, 1], [1, 4], [0, 2, 4], [0, 1, 2, 3]];

const card = (id: string): TableCard => {
  const [suit, value] = id.split('-');
  return { id, suit: suit as Suit, value: Number(value) as CardValue };
};
const LYING = ['cups-3', 'swords-3', 'clubs-9', 'coins-2', 'cups-6'].map(card);
const start: TableSnapshot = {
  game: 'scopa', roundKey: 'r1', phase: 'playing', dealStage: null, dealer: 'cpu', turn: 'cpu', deckCount: 24, trump: null,
  hands: { human: ['cups-10', 'cups-9', 'cups-8'].map(card), cpu: ['swords-6', 'coins-4', 'cups-1'].map(card) }, handFaceUp: { human: true, cpu: false }, table: LYING, trick: null,
  piles: { human: { cards: [], scopaCards: [] }, cpu: { cards: [], scopaCards: [] } }, play: null,
  selection: { handCardId: null, targetIds: [], chosenIds: [] }, canAct: false, thinking: null,
  scores: { human: 0, cpu: 0 }, targetScore: 11, roundResult: null,
};

function sit(plan: BodyPlan | null): Character {
  const skeleton = new RigSkeleton(plan ? bodyBones(plan) : BONES);
  if (!plan) return new Snake(skeleton, [], [], { quality: 'low' });
  const spec = { id: 'furbo', plan, parts: () => [], resting: {}, temper: {
    energy: 1, bounce: 0.4, tempo: 1, curiosity: 1, blinkEvery: 3.6, headShare: 0.72, restless: 0.7, thinking: 'chin',
  } };
  return new Humanoid(spec as unknown as HumanoidSpec, skeleton, {} as never, { quality: 'low' });
}

const p = new Vector3(), back = new Quaternion();

/** How far one card stands out on the face of another that it touches or lies near to, in the frame of that one; less than 0: it is behind it. */
function inFrontOf({ at, turn, scale }: Shown, one: Shown): number {
  let most = -Infinity;
  back.copy(turn).invert();
  for (let i = 0; i <= 6; i++) for (let j = 0; j <= 10; j++) {
    p.set((i / 6 - 0.5) * CARD_W * one.scale, (j / 10 - 0.5) * CARD_H * one.scale, 0).applyQuaternion(one.turn).add(one.at).sub(at).applyQuaternion(back);
    if (Math.abs(p.x) < (CARD_W / 2) * scale && Math.abs(p.y) < (CARD_H / 2) * scale && Math.abs(p.z) < 1) most = Math.max(most, p.z);
  }
  return most;
}

/**
 * How the player's card gets there: `tap`: the taken ones were chosen, and are raised; `drag`: let go above the first of
 * them; `keys`: the focus is on it; `watch`: a bot plays for the player; `online`, `late`: the server says which ones it
 * takes when the card is on its way, or lies already.
 */
type Way = 'tap' | 'drag' | 'keys' | 'watch' | 'online' | 'late';

interface Case {
  taken: readonly number[];
  late?: number;
  speed?: number;
  rate?: number;
  window?: keyof typeof WINDOWS;
  plan?: BodyPlan | null;
  manner?: PlayManner;
  seed?: number;
  /** The player's card, not the opponent's. */
  way?: Way;
}

/** A card is played and takes others. `front`: how far one of these came out on its face; `glow`: the least light on them until they are taken; `hop`: the most it rose in one picture while the hand came to it, until that draws it away. */
function take({ taken, late = 0, speed = 1, rate = 60, window = 'wide', plan = SEATED, manner = 'lay', seed = 0.4, way }: Case) {
  drawn.clear();
  const [width, height] = WINDOWS[window];
  const { position, target, fov } = framingFor(width / height);
  const camera = new PerspectiveCamera(fov, width / height);
  camera.position.fromArray(position);
  camera.lookAt(...target);
  camera.updateMatrixWorld(true);
  const inWindow = (at: Vector3) => {
    const { x, y } = at.clone().project(camera);
    return { x: x / 2 + 0.5, y: 0.5 - y / 2 };
  };
  const stage = {
    size: { width, height, aspect: width / height }, quality: 'low', camera,
    canvas: { style: {}, addEventListener() {}, removeEventListener() {} },
    renderer: { capabilities: { maxTextureSize: 4096, getMaxAnisotropy: () => 1 } },
    onResize: () => () => {},
    toScreen: (at: Vector3) => ({ x: inWindow(at).x * width, y: inWindow(at).y * height }),
  };
  const table = new CardTable({ stage: stage as unknown as Stage, deck: 'napoletane', manner: () => manner, seed: () => seed });
  const figure = sit(plan);
  figure.object.position.copy(OPPONENT_SEAT);
  figure.object.updateMatrixWorld(true);
  let time = 0, taking = false, gathered = false, before = Infinity, drawnAt = Infinity;
  const collect = figure.collect.bind(figure);
  figure.collect = (plan) => {
    drawnAt = time + plan.gather.start * plan.pace;
    collect(plan);
  };
  table.setOpponent(figure);
  table.setActions({ onHandCardDrop() {} });
  table.setSpeed(speed);

  const seat: Seat = way ? 'human' : 'cpu';
  const played = start.hands[seat][1], captured = taken.map((i) => LYING[i]), ids = captured.map(({ id }) => id);
  const seen = { front: -Infinity, glow: 1, hop: 0 };
  const { bodies } = table as unknown as { bodies: { index: number; id: string | null }[] };
  const shown = ({ id }: TableCard) => drawn.get(bodies.find((body) => body.id === id)!.index)!;
  const look = () => {
    const mine = shown(played), up = p.set(0, 0, 1).applyQuaternion(mine.turn).y;
    // On its way out of the hand, and when the packet is turned over
    if (up < 0.9) gathered ||= taking;
    if (up < 0.9 || gathered) return;
    for (const one of captured) seen.front = Math.max(seen.front, inFrontOf(mine, shown(one)));
    if (!taking) seen.glow = Math.min(seen.glow, ...captured.map((one) => shown(one).glow));
    else if (time < drawnAt) seen.hop = Math.max(seen.hop, mine.at.y - before);
    before = mine.at.y;
  };
  const run = (seconds: number, each = () => {}) => {
    for (let left = Math.round(seconds * rate); left > 0; left--) {
      figure.update(1 / rate, time += 1 / rate);
      table.tick(1 / rate, time);
      each();
    }
  };

  let now: TableSnapshot = { ...start, turn: seat };
  const change = (news: Partial<TableSnapshot>) => table.update(now = { ...now, ...news });
  const goes = (phase: 'reveal' | 'moving', which = captured) => change({ play: { seat, card: played, captured: which, phase } });
  const choose = (chosenIds: string[]) => change({ canAct: true, selection: { handCardId: played.id, targetIds: LYING.map(({ id }) => id), chosenIds } });
  change({});
  run(0.5);
  let sec = TURN_MS_3D.playerMove / 1000;
  if (way === 'drag') {
    const from = inWindow(shown(played).at), to = inWindow(shown(captured[0]).at);
    const ray = (share: number): PointerRay => {
      const x = from.x + (to.x - from.x) * share, y = from.y + (to.y - from.y) * share;
      const direction = new Vector3(x * 2 - 1, 1 - y * 2, 0.5).unproject(camera).sub(camera.position).normalize();
      return { origin: camera.position.clone(), direction, x, y, touch: window === 'tall', time: time * 1000 };
    };
    change({ canAct: true });
    table.dragStart({ kind: 'hand', id: played.id }, ray(0));
    choose([]);
    for (let i = 1; i <= 10; i++) {
      table.dragMove(ray(i / 10));
      run(0.05);
    }
    table.dragEnd(ray(1), false);
  } else if (way && way !== 'watch') {
    choose(ids);
    if (way === 'keys') table.setHover(ids[0]);
    run(0.5);
  }
  if (way === 'online' || way === 'late') {
    goes('moving', []);
    run(way === 'late' ? 0.7 : 0.12, look);
  }
  if (!way || way === 'watch') {
    goes('reveal');
    run(speed * TURN_MS_3D.reveal / 1000, look);
    sec = moveMs() / 1000;
  }
  goes('moving');
  run(speed * sec + late, look);
  taking = true;
  change({
    play: { seat, card: played, captured, phase: 'capturing' }, selection: start.selection, canAct: false, turn: null,
    hands: { ...start.hands, [seat]: start.hands[seat].filter((one) => one !== played) }, table: LYING.filter((one) => !captured.includes(one)),
    piles: { ...start.piles, [seat]: { cards: [played, ...captured], scopaCards: [] } },
  });
  run(0.7 * speed, look);
  return seen;
}

/** All rates, speeds and numbers of cards with each other, or every so manieth of them; the rest in turns. */
function* cases(every = 1): Generator<Case> {
  let i = 0;
  for (const rate of RATES) for (const speed of SPEEDS) for (const taken of TAKEN) {
    if (i % every === 0) yield { rate, speed, taken, late: LATE[i % LATE.length], seed: (i * 0.37) % 1, window: i % 2 ? 'wide' : 'tall' };
    i++;
  }
}

/** On the others, and not in them: at least half the thickness of a card above. */
const LIES_ON = -CARD_T / 2;

// It fidgets in the same way every time
beforeAll(() => void vi.spyOn(Math, 'random').mockReturnValue(0.5));
afterAll(() => void vi.restoreAllMocks());

describe('a card lies on those it takes, never under them', () => {
  describe.each(Object.entries(PLANS))('%s', (_, plan) => {
    it.each(MANNERS)('%s', (manner) => {
      for (const one of cases(plan === SEATED ? 1 : 4)) {
        const { front, hop } = take({ ...one, plan, manner });
        expect(front, JSON.stringify(one)).toBeLessThan(LIES_ON);
        // It comes to rest there, and does not bounce
        expect(hop, JSON.stringify(one)).toBeLessThan(0.02);
      }
    });
  });

  it.each(['tap', 'drag', 'keys', 'watch', 'online', 'late'] as const)('the player\'s own: %s', (way) => {
    for (const one of cases(2)) expect(take({ ...one, way }).front, JSON.stringify(one)).toBeLessThan(LIES_ON);
  });

  it('while the chosen ones keep their light', () => {
    for (const rate of RATES) for (const taken of TAKEN) expect(take({ taken, rate, way: 'tap' }).glow).toBeGreaterThan(0.9);
  });

  it('whatever the moment at which they are taken', () => {
    for (const manner of ['lay', 'show'] as const) for (let late = -0.15; late < 0.05; late += 1 / 120) {
      expect(take({ taken: [0], manner, late }).front, `${manner} ${late.toFixed(3)}`).toBeLessThan(LIES_ON);
    }
  });
});
