// The tail at work, seen on the whole snake: wherever the cards lie, it stays
// on top of the table and of the stacks all along, never leaps, and nobody
// sees where it ends.

import { Box3, Euler, Matrix4, MeshBasicMaterial, Object3D, SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Gather } from '../../cards/gather';
import { deckPose, fanPose, layoutFor, type LyingPose, pilePose, scopaPose, tablePose, trickPose } from '../../cards/layout';
import { Pose } from '../../cards/motion';
import { CARD_H, CARD_W, CHARACTER, OPPONENT_SEAT } from '../../space';
import type { PlayManner } from '../Character';
import { RigSkeleton } from '../rig/skeleton';
import { BONES, TAIL_AT } from './plan';
import { Snake } from './Snake';
import { TailSweep } from './TailSweep';
import { snakeTubes } from './tubes';

const DT = 1 / 60;
/** The edge is rounded off so far; behind it the tail goes down. */
const RIM = CHARACTER.tableEdgeZ + 0.14;
const SHAPES = { phone: 412 / 727, wide: 16 / 9 };

function lying({ x, y, z, yaw, scale }: LyingPose): Pose {
  const pose = new Pose();
  pose.position.set(x, y, z);
  pose.quaternion.setFromEuler(new Euler(-Math.PI / 2, yaw, 0, 'YXZ'));
  pose.scale = scale;
  return pose;
}

/** The room of a stack with this card on top. */
function under({ x, y, z, scale }: LyingPose): Box3 {
  const w = (CARD_W / 2) * scale, h = (CARD_H / 2) * scale;
  return new Box3(new Vector3(x - w, 0, z - h), new Vector3(x + w, y, z + h));
}

function sit() {
  const skeleton = new RigSkeleton(BONES);
  const mesh = new SkinnedMesh(snakeTubes(skeleton), new MeshBasicMaterial());
  mesh.bind(skeleton.skeleton, new Matrix4());
  const snake = new Snake(skeleton, [mesh], [], { quality: 'low' });
  snake.object.position.copy(OPPONENT_SEAT);
  snake.setHandCount(3);
  return { skeleton, mesh, snake };
}

/**
 * Plays a card onto the first of these and takes them all: the lowest place of the tail over the table,
 * the highest of its cut end, and how deep it gets into the stacks.
 */
function takes(aspect: number, game: 'scopa' | 'briscola', places: LyingPose[], tops: LyingPose[] = [], manner: PlayManner = 'lay') {
  const { skeleton, mesh, snake } = sit();
  const stacks = tops.map(under);
  const { position, skinIndex } = mesh.geometry.attributes;
  const [first, last] = [skeleton.indexOf('tail0'), skeleton.indexOf(`tail${TAIL_AT.length - 1}`)];
  const end = -TAIL_AT[TAIL_AT.length - 2] + 1e-3;
  const skin: number[] = [], stump: number[] = [];
  for (let v = 0; v < position.count; v++) {
    if (skinIndex.getX(v) < first || skinIndex.getX(v) > last) continue;
    if (position.getY(v) < end) stump.push(v);
    else if (v % 7 === 0) skin.push(v);
  }
  let lowest = Infinity, stumpY = -Infinity, inStacks = 0;
  const at = new Vector3();
  const run = (seconds: number) => {
    for (let frame = 0; frame < seconds / DT; frame++) {
      snake.update(DT);
      if (frame % 3 > 0) continue;
      for (const v of skin) {
        if (mesh.getVertexPosition(v, at).z <= RIM) continue;
        lowest = Math.min(lowest, at.y);
        at.add(snake.object.position);
        for (const stack of stacks) if (stack.containsPoint(at)) inStacks = Math.max(inStacks, stack.max.y - at.y);
      }
      for (const v of stump) stumpY = Math.max(stumpY, mesh.getVertexPosition(v, at).y);
    }
  };
  run(0.5);
  const [{ x, y, z, scale }] = places;
  snake.playCard({ target: new Vector3(x, y, z), scale, slot: 1, manner, seed: 0.4, sec: 1.45, taking: true });
  run(1.45);
  const layout = layoutFor(aspect, game);
  const gather = new Gather({
    seat: 'cpu', reach: 0.13, sec: 1.2, relish: 0.4, seed: 0.4, others: [], first: 0, held: true,
    cards: places.map(lying), rest: places.map((_, i) => lying(pilePose(layout, 'cpu', i, `${i}`))),
  });
  snake.collect({ gather, pace: 1, stacks: tops.map(({ x, y, z, scale }) => ({ top: new Vector3(x, y, z), scale })) });
  run(gather.lets + 0.5);
  return { lowest, stumpY, inStacks };
}

describe.each(Object.entries(SHAPES))('Esperto\'s tail on a %s table', (_, aspect) => {
  const { grids } = layoutFor(aspect, 'scopa');

  it.each(grids.map((grid) => [`${grid.rows} x ${grid.cols}`, grid] as const))('takes from the near row of %s', (_, grid) => {
    for (const col of [0, grid.cols >> 1, grid.cols - 1]) {
      const { lowest, stumpY } = takes(aspect, 'scopa', [tablePose(grid, { row: grid.rows - 1, col }, 'coins-7')]);
      expect(lowest).toBeGreaterThan(0);
      expect(stumpY).toBeLessThan(-0.6);
    }
  });

  it.each(['slide', 'toss', 'snap', 'show'] as const)('takes with another manner (%s)', (manner) => {
    const grid = grids[grids.length - 1];
    for (const row of [0, grid.rows - 1]) for (const col of [0, grid.cols - 1]) {
      const { lowest, stumpY } = takes(aspect, 'scopa', [tablePose(grid, { row, col }, 'coins-7')], [], manner);
      expect(lowest).toBeGreaterThan(0);
      expect(stumpY).toBeLessThan(-0.6);
    }
  });

  it.each(['human', 'cpu'] as const)('takes a trick when %s deals', (dealer) => {
    const layout = layoutFor(aspect, 'briscola');
    const { lowest, stumpY, inStacks } = takes(
      aspect, 'briscola', [trickPose(layout, 'cpu', true, dealer, 'coins-4'), trickPose(layout, 'human', false, dealer, 'clubs-3')],
      [deckPose(layout, dealer, 32, true), pilePose(layout, 'cpu', 7, 'cups-2')],
    );
    expect(lowest).toBeGreaterThan(0);
    expect(stumpY).toBeLessThan(-0.6);
    // Straight through the back of the deck it would be 0.6
    expect(inStacks).toBeLessThan(0.1);
  });
});

it.each(Object.entries(SHAPES))('pushes the card of a scopa under the others with the end of its tail on it, and goes home before the cards in the holder (%s)', (_, aspect) => {
  const { skeleton, mesh, snake } = sit();
  const layout = layoutFor(aspect, 'scopa');
  const show = new Pose();
  show.position.set(0.4, 1.32, -1.1);
  const taken = [0, 1].map((col) => lying(tablePose(layout.grids[1], { row: 0, col }, `cups-${col + 1}`)));
  const gather = new Gather({
    seat: 'cpu', reach: 0.13, sec: 1.2, relish: 0.4, seed: 0.4, others: [], first: 0, held: true, show,
    cards: [taken[0], ...taken], rest: [lying(scopaPose(layout, 'cpu', 5, 0, 'coins-7')), ...[6, 7].map((i) => lying(pilePose(layout, 'cpu', i, `${i}`)))],
  });
  snake.update(DT);
  snake.collect({ gather, pace: 1 });
  const pile = under(pilePose(layout, 'cpu', 7, '7')), at = new Vector3(), card = new Pose();
  const { position, skinIndex } = mesh.geometry.attributes, tail = skeleton.indexOf('tail0');
  const skin = Array.from({ length: position.count }, (_, v) => v).filter((v) => skinIndex.getX(v) >= tail && skinIndex.getX(v) < tail + TAIL_AT.length && v % 3 === 0);
  // Two are left in the holder
  const held = [0, 1].map((slot) => {
    const { x, y, z, roll } = fanPose(slot, 2), one = new Object3D();
    one.position.set(x, y, z);
    one.rotation.z = roll;
    snake.fanAnchor.add(one);
    one.updateWorldMatrix(true, false);
    return one.matrixWorld.clone().invert();
  });
  const seen = new Vector3();
  let inPile = 0, touches = Infinity, inHand = 0;
  for (let time = DT; time < gather.laid + 0.8; time += DT) {
    snake.update(DT);
    if (time < gather.down) continue;
    const pushes = time > gather.down + 0.06 && time < gather.lets;
    gather.card(0, time, card);
    let nearest = Infinity;
    for (const v of skin) {
      mesh.getVertexPosition(v, at).add(snake.object.position);
      if (pile.containsPoint(at)) inPile = Math.max(inPile, pile.max.y - at.y);
      for (const card of held) {
        seen.copy(at).applyMatrix4(card);
        if (Math.abs(seen.x) < CARD_W / 2 && Math.abs(seen.y) < CARD_H / 2) inHand = Math.max(inHand, -seen.z);
      }
      nearest = Math.min(nearest, at.distanceTo(card.position));
    }
    if (pushes) touches = Math.min(touches, (CARD_H / 2) * card.scale - nearest);
  }
  expect(inPile).toBeLessThan(0.01);
  // Straight home it would come 0.5 out behind them
  expect(inHand).toBe(0);
  // All the time some way in from the edge
  expect(touches).toBeGreaterThan(0.05);
});

/** The largest step the tail takes from one frame to the next, from the first call on. */
function strides({ skeleton, snake }: ReturnType<typeof sit>) {
  const bones = Array.from({ length: 16 }, (_, i) => skeleton.get(`tail${i}`));
  let last: Vector3[] | null = null, step = 0;
  return (seconds: number) => {
    for (let frame = 0; frame < seconds / DT; frame++) {
      snake.update(DT);
      const now = bones.map(({ position }) => position.clone());
      last?.forEach((before, i) => {
        step = Math.max(step, before.distanceTo(now[i]));
      });
      last = now;
    }
    return step;
  };
}

it('goes quickly from one hold to the next, but does not leap', () => {
  const seat = sit();
  const { snake } = seat;
  const run = strides(seat);
  run(0.5);
  snake.react('greet', 0);
  run(0.9);
  const { x, y, z, scale } = trickPose(layoutFor(SHAPES.phone, 'briscola'), 'cpu', true, 'human', 'coins-4');
  const play = () => snake.playCard({ target: new Vector3(x, y, z), scale, slot: 1, manner: 'lay', seed: 0.4, sec: 1.2, taking: false });
  // From the hat to a card, and from a card on the table to the next in the fan
  play();
  run(1.2);
  play();
  expect(run(0.3)).toBeLessThan(1.2);
});

it.each(['setteBello', 'greet'] as const)('goes straight from the cards to what "%s" has it do, without a leap', (act) => {
  const seat = sit();
  const { snake } = seat;
  const layout = layoutFor(SHAPES.phone, 'briscola');
  const gather = new Gather({
    seat: 'cpu', reach: 0.13, sec: 1.2, relish: 0.4, seed: 0.4, others: [], first: 0, held: true,
    cards: [lying(trickPose(layout, 'human', false, 'human', 'clubs-3'))], rest: [lying(pilePose(layout, 'cpu', 0, 'cups-2'))],
  });
  snake.collect({ gather, pace: 1 });
  strides(seat)(gather.lets - 0.6);
  snake.react(act, 0);
  strides(seat)(0.5);
  expect(strides(seat)(0.6)).toBeLessThan(1.1);
});

it('lies around the player\'s side of the packet, whichever way that goes', () => {
  const layout = layoutFor(SHAPES.phone, 'scopa');
  const grid = layout.grids[1];
  const at = (row: number, col: number) => lying(tablePose(grid, { row, col }, 'coins-7'));
  // First to the left, then away, then to the right: the middle of the tail stays on the near side
  const cards = [at(1, 1), at(1, 0), at(0, 0), at(0, 1)];
  const gather = new Gather({
    seat: 'cpu', reach: 0.13, sec: 1.2, relish: 0.4, seed: 0.4, others: [], first: 0, held: true,
    cards, rest: cards.map((_, i) => lying(pilePose(layout, 'cpu', i, `${i}`))),
  });
  const sweep = new TailSweep(new Vector3().copy(OPPONENT_SEAT));
  const loop = Array.from({ length: 5 }, () => new Vector3());
  sweep.begin({ gather, pace: 1 });
  for (let time = DT; time < gather.leaves; time += DT) {
    sweep.update(DT);
    sweep.loop(loop);
    if (time < gather.start) continue;
    expect(loop[2].z).toBeGreaterThan(sweep.at.z);
  }
});
