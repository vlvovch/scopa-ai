// What the player sees when somebody else takes cards, and in which order: the
// face of the card that is played, then which cards it takes, and only then it
// comes down on them. Whole figures at a real card table, seen with the camera
// of a phone, between 30 and 50 uneven pictures a second.

import { Object3D, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CardValue, Seat, Suit, TableCard, TableSnapshot } from '../contract';
import { ANDROID_PLAN as CLAUDE } from '../characters/android/plan';
import { PLAN as APPLE } from '../characters/apple/plan';
import type { Character, PlayManner } from '../characters/Character';
import { BONES } from '../characters/esperto/plan';
import { Snake } from '../characters/esperto/Snake';
import { PLAN as MASCHERA } from '../characters/maschera/body';
import { PLAN as OPENROUTER } from '../characters/openrouter/body';
import { type BodyPlan, bodyBones, SEATED } from '../characters/rig/body';
import { Humanoid, type HumanoidSpec } from '../characters/rig/Humanoid';
import { RigSkeleton } from '../characters/rig/skeleton';
import { PLAN as SCIMMIETTA } from '../characters/scimmietta/body';
import { CARD_H, CARD_W, OPPONENT_SEAT } from '../space';
import { framingFor } from '../stage/framing';
import type { Stage } from '../stage/Stage';
import { moveMs, playsIn, TURN_MS_3D } from '../timing';
import { CardTable } from './CardTable';
import type { Pose } from './motion';

interface Shown {
  at: Vector3;
  turn: Quaternion;
  scale: number;
  face: number;
  mark: number;
}
const drawn = vi.hoisted(() => new Map<number, Shown>());

vi.mock('./cardMeshes', () => ({
  CardMeshes: class {
    object = new Object3D();
    setDeck = () => Promise.resolve();
    write = (index: number, pose: Pose, { visible, face, mark }: { visible: boolean; face: number; mark: number }) => {
      if (visible) drawn.set(index, { at: pose.position.clone(), turn: pose.quaternion.clone(), scale: pose.scale, face, mark });
      else drawn.delete(index);
    };
    flush = () => {};
    dispose = () => {};
  },
}));

const MANNERS: PlayManner[] = ['lay', 'slide', 'toss', 'snap', 'show'];
/** Null: the snake, which has a tail and no hands. */
const PLANS: Record<string, BodyPlan | null> = {
  furbo: SEATED, scimmietta: SCIMMIETTA, maschera: MASCHERA, claude: CLAUDE, openrouter: OPENROUTER, apple: APPLE, esperto: null,
};
const WIDTH = 411, HEIGHT = 725;
const PICTURES = [0.033, 0.022, 0.028, 0.041, 0.02, 0.033, 0.025, 0.05, 0.02, 0.03];

const card = (id: string): TableCard => {
  const [suit, value] = id.split('-');
  return { id, suit: suit as Suit, value: Number(value) as CardValue };
};
const LYING = ['cups-3', 'swords-3', 'clubs-9', 'coins-2', 'cups-6'].map(card);
const start: TableSnapshot = {
  game: 'scopa', roundKey: 'r1', phase: 'playing', dealStage: null, dealer: 'cpu', turn: 'cpu', deckCount: 24, trump: null,
  hands: { human: ['cups-10', 'cups-9', 'cups-8'].map(card), cpu: ['swords-6', 'coins-4', 'cups-1'].map(card) }, handFaceUp: { human: false, cpu: false }, table: LYING, trick: null,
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

const p = new Vector3(), q = new Vector3(), back = new Quaternion();

/** How far a card is turned to the eye: 1 = straight at it, less than 0 = its back is seen. */
const facing = ({ at, turn }: Shown, eye: Vector3) => p.set(0, 0, 1).applyQuaternion(turn).dot(q.copy(eye).sub(at).normalize());

/** The share of a card that another one hides from the eye. */
function hiddenBy(over: Shown, { at, turn, scale }: Shown, eye: Vector3): number {
  let hidden = 0;
  back.copy(over.turn).invert();
  const from = eye.clone().sub(over.at).applyQuaternion(back);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) {
    p.set(((i + 0.5) / 5 - 0.5) * CARD_W * scale, ((j + 0.5) / 7 - 0.5) * CARD_H * scale, 0).applyQuaternion(turn).add(at).sub(over.at).applyQuaternion(back);
    if (p.z * from.z >= 0) continue;
    p.lerp(from, p.z / (p.z - from.z));
    if (Math.abs(p.x) < (CARD_W / 2) * over.scale && Math.abs(p.y) < (CARD_H / 2) * over.scale) hidden += 1 / 35;
  }
  return hidden;
}

/** Seconds from the choice of the card: when its face can be recognised, when the first card it takes lights up, and when it comes over one of them. */
function watch(figure: Character | null, manner: PlayManner, targets: number[], { speed = 1, seat = 'cpu' as Seat } = {}) {
  drawn.clear();
  const { position, target, fov } = framingFor(WIDTH / HEIGHT);
  const camera = new PerspectiveCamera(fov, WIDTH / HEIGHT);
  camera.position.fromArray(position);
  camera.lookAt(...target);
  camera.updateMatrixWorld(true);
  const stage = {
    size: { width: WIDTH, height: HEIGHT, aspect: WIDTH / HEIGHT }, quality: 'low', camera,
    canvas: { style: {}, addEventListener() {}, removeEventListener() {} },
    renderer: { capabilities: { maxTextureSize: 4096, getMaxAnisotropy: () => 1 } },
    onResize: () => () => {}, toScreen: () => null,
  };
  const table = new CardTable({ stage: stage as unknown as Stage, deck: 'napoletane', manner: () => manner, seed: () => 0.4 });
  if (figure) {
    figure.object.position.copy(OPPONENT_SEAT);
    figure.object.updateMatrixWorld(true);
    table.setOpponent(figure);
  }
  table.setSpeed(speed);

  let time = 0, picture = 0;
  const run = (until: number, look: () => void = () => {}) => {
    while (time < until) {
      const dt = PICTURES[picture++ % PICTURES.length];
      time += dt;
      figure?.update(dt, time);
      table.tick(dt, time);
      look();
    }
  };
  table.update({ ...start, turn: seat });
  run(0.8);

  const played = start.hands[seat][1], captured = targets.map((i) => LYING[i]);
  const { bodies } = table as unknown as { bodies: { index: number; id: string | null }[] };
  const shown = (id: string) => drawn.get(bodies.find((body) => body.id === id)!.index)!;
  const begun = time, eye = camera.position;
  const seen = { known: Infinity, lit: Infinity, over: Infinity };
  const look = () => {
    const mine = shown(played.id), theirs = captured.map(({ id }) => shown(id)), now = time - begun;
    if (mine.face >= 0 && facing(mine, eye) > 0.7) seen.known = Math.min(seen.known, now);
    if (theirs.some(({ mark }) => mark > 0.1)) seen.lit = Math.min(seen.lit, now);
    if (theirs.some((one) => hiddenBy(mine, one, eye) > 0.4)) seen.over = Math.min(seen.over, now);
  };
  const play = { seat, card: played, captured };
  table.update({ ...start, turn: seat, play: { ...play, phase: 'reveal' } });
  run(begun + (speed * TURN_MS_3D.reveal) / 1000, look);
  table.update({ ...start, turn: seat, play: { ...play, phase: 'moving' } });
  const lies = (speed * (TURN_MS_3D.reveal + moveMs())) / 1000;
  run(begun + lies, look);
  return { ...seen, over: Math.min(seen.over, lies) };
}

/** Long enough to know the card, and then long enough to see what it takes, less a picture each. */
function inOrder({ known, lit, over }: ReturnType<typeof watch>, speed = 1): void {
  expect(lit - known).toBeGreaterThan(0.22 * speed);
  expect(over - lit).toBeGreaterThan(0.4 * speed);
}

// It fidgets in the same way every time
beforeAll(() => void vi.spyOn(Math, 'random').mockReturnValue(0.5));
afterAll(() => void vi.restoreAllMocks());

describe('the card first, then what it takes, then the taking', () => {
  describe.each(Object.entries(PLANS))('%s', (_, plan) => {
    it.each(MANNERS)('%s', (manner) => {
      // From the far row, from the near one, and everything there is
      for (const targets of [[0], [4], [0, 1, 2, 3, 4]]) inOrder(watch(sit(plan), manner, targets));
    });
  });

  it.each([0.5, 1.6])('at speed %s', (speed) => {
    for (const manner of MANNERS) inOrder(watch(sit(SEATED), manner, [2], { speed }), speed);
  });

  it.each(['cpu', 'human'] as const)('without a hand, from the seat of %s', (seat) => {
    for (const targets of [[0], [4], [0, 1, 2, 3, 4]]) inOrder(watch(null, 'lay', targets, { seat }));
  });

  it('costs a quarter of a second at most, and nothing if nothing is taken', () => {
    const before: Record<PlayManner, number> = { lay: 600, slide: 750, toss: 600, snap: 600, show: 900 };
    for (const manner of MANNERS) {
      playsIn(manner);
      expect(moveMs()).toBe(before[manner]);
      playsIn(manner, true);
      expect(moveMs() - before[manner]).toBeLessThanOrEqual(250);
    }
  });
});
