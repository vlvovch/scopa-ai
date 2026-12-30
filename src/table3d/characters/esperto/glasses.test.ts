// His glasses hang far out before his face, where the tail draws the cards up
// and carries them past: neither may go through them, nor they through the
// cards in the stand or the table. And he makes room for them without a jerk.

import { BufferGeometry, Euler, MeshBasicMaterial, Quaternion, SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Gather } from '../../cards/gather';
import { fanPose, layoutFor, type LyingPose, pilePose, tablePose } from '../../cards/layout';
import { Pose } from '../../cards/motion';
import { CARD_H, CARD_W, CHARACTER, OPPONENT_SEAT } from '../../space';
import type { Act, Mood } from '../../contract';
import type { PlayManner } from '../Character';
import { RigSkeleton } from '../rig/skeleton';
import { BONES, GLASSES, TAIL_AT } from './plan';
import { Snake } from './Snake';
import { tailRadius } from './tubes';

const DT = 1 / 60;
const FLAT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

function lying({ x, y, z, scale }: LyingPose): Pose {
  const pose = new Pose();
  pose.position.set(x, y, z);
  pose.quaternion.copy(FLAT);
  pose.scale = scale;
  return pose;
}

function sit(mood: Mood) {
  const skeleton = new RigSkeleton(BONES);
  const snake = new Snake(skeleton, [new SkinnedMesh(new BufferGeometry(), new MeshBasicMaterial())], [], { quality: 'low' });
  snake.object.position.copy(OPPONENT_SEAT);
  snake.setHandCount(3);
  snake.setMood(mood);
  const glasses = skeleton.get('glasses').bone, tail = TAIL_AT.map((_, i) => skeleton.get(`tail${i}`).position);
  const rims = [1, -1].flatMap((side) => Array.from({ length: 12 }, (_, i) => {
    const angle = (i / 6) * Math.PI;
    return new Vector3(side * GLASSES.apart + GLASSES.ring * Math.cos(angle), GLASSES.ring * Math.sin(angle), 0);
  }));
  const now = rims.map(() => new Vector3()), along = new Vector3(), from = new Vector3(), turn = new Quaternion();
  /** How far they have been in each of these, at most. */
  const deep = { tail: 0, card: 0, stand: 0, table: 0 };
  /** The most his head turned (degrees) and moved from one picture to the next, and how far back it went (degrees). */
  const most = { turn: 0, shift: 0, back: 0 };
  const head = skeleton.get('head').bone, was = new Quaternion(), stood = new Vector3(), euler = new Euler();
  /** So far they stick out of a card on its other side. */
  const through = (at: Vector3, rotation: Quaternion, scale: number) => {
    let before = 0, behind = 0;
    for (const rim of now) {
      from.subVectors(rim, at).applyQuaternion(turn.copy(rotation).invert());
      if (Math.abs(from.x) > (CARD_W / 2) * scale || Math.abs(from.y) > (CARD_H / 2) * scale) continue;
      before = Math.max(before, from.z);
      behind = Math.max(behind, -from.z);
    }
    return Math.min(before, behind);
  };
  const inStand = [0, 1, 2].map((slot) => {
    const { x, y, z, roll } = fanPose(slot, 3), { position, quaternion } = snake.fanAnchor;
    return { at: new Vector3(x, y, z).applyQuaternion(quaternion).add(position), turn: quaternion.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), roll)) };
  });
  let started = false;
  const run = (seconds: number) => {
    for (let frame = 0; frame < seconds / DT; frame++) {
      const plays = snake.pinchAnchor.position.clone();
      was.copy(head.quaternion);
      stood.copy(head.position);
      snake.update(DT);
      // The first picture finds him where he sits
      if (started) {
        most.turn = Math.max(most.turn, (was.angleTo(head.quaternion) * 180) / Math.PI);
        most.shift = Math.max(most.shift, stood.distanceTo(head.position));
        most.back = Math.max(most.back, (euler.setFromQuaternion(head.quaternion, 'YXZ').x * -180) / Math.PI);
      }
      started = true;
      if (frame % 2 > 0) continue;
      now.forEach((rim, i) => rim.copy(rims[i]).applyMatrix4(glasses.matrixWorld).sub(snake.object.position));
      for (const rim of now) {
        if (rim.z > CHARACTER.tableEdgeZ) deep.table = Math.max(deep.table, -rim.y);
        for (let i = 1; i < 30; i++) {
          along.subVectors(tail[i + 1], tail[i]);
          const share = Math.min(1, Math.max(0, from.subVectors(rim, tail[i]).dot(along) / along.lengthSq()));
          const radius = tailRadius(TAIL_AT[i] + share * (TAIL_AT[i + 1] - TAIL_AT[i]));
          deep.tail = Math.max(deep.tail, radius - from.addScaledVector(along, -share).length());
        }
      }
      const { position, quaternion, scale } = snake.pinchAnchor;
      // It only moves while he plays
      if (!plays.equals(position)) deep.card = Math.max(deep.card, through(position, quaternion, scale.x));
      for (const { at, turn: rotation } of inStand) deep.stand = Math.max(deep.stand, through(at, rotation, 1));
    }
  };
  return { snake, deep, most, run };
}

/** Thinks, and plays each of his cards to the first and the last place of a grid, once taking what lies there. */
function plays(aspect: number, manner: PlayManner, mood: Mood) {
  const { snake, deep, most, run } = sit(mood);
  const layout = layoutFor(aspect, 'scopa'), { grids } = layout, grid = grids[grids.length - 1];
  const ends = [{ row: 0, col: 0 }, { row: grid.rows - 1, col: grid.cols - 1 }];
  ends.forEach((end, taking) => [0, 1, 2].forEach((slot) => {
    snake.setThinking(true);
    run(0.8);
    snake.setThinking(false);
    // The last one too: then nothing in the stand is in his way any more, from one picture to the next
    snake.setHandCount(2 - slot);
    const place = tablePose(grid, end, 'coins-7'), { x, y, z, scale } = place;
    snake.playCard({ target: new Vector3(x, y, z), scale, slot, manner, seed: 0.3 * slot + 0.2, sec: 1.4, taking: taking > 0 });
    if (taking === 0) {
      run(1.9);
      if (slot === 2) snake.setHandCount(3);
      return;
    }
    run(1.4);
    const cards = [place, tablePose(grid, { row: 0, col: 1 }, 'cups-2')].map(lying);
    const gather = new Gather({
      seat: 'cpu', reach: 0.13, sec: 1.2, relish: 0.4, seed: 0.4, others: [], first: 0, held: true, cards, rest: cards.map((_, i) => lying(pilePose(layout, 'cpu', i, `${i}`))),
    });
    snake.collect({ gather, pace: 1 });
    run(gather.lets + 0.6);
    if (slot === 2) snake.setHandCount(3);
  }));
  run(1);
  return { ...deep, ...most };
}

describe.each([['phone', 412 / 727], ['wide', 16 / 9]])('Esperto\'s glasses at a %s table', (_, aspect) => {
  it.each(['lay', 'slide', 'toss', 'snap', 'show'] as const)('stay clear of the tail and the card it plays (%s)', (manner) => {
    // Upright, and as low as he sits for long
    for (const mood of ['neutral', 'sad'] as const) {
      const { tail, card, stand, turn, shift, back } = plays(aspect, manner, mood);
      // Once they were in the middle of the tail, up to 0.4 deep, and right across the card
      expect(tail).toBeLessThan(0.12);
      expect(card).toBeLessThan(0.06);
      expect(stand).toBeLessThan(0.05);
      // Without the springs of `room` it is 12 to 25
      expect(turn).toBeLessThan(3);
      expect(shift).toBeLessThan(0.12);
      // When he is sad his chin stays down as he looks up from the table: the springs must not throw it up, 21 to 25 that was
      if (mood === 'sad') expect(back).toBeLessThan(10);
    }
  });
});

it.each([['pickUpCards', 0], ['oppScopa', 0], ['noCapture', 2], ['loseRound', 0], ['loseMatch', 0], ['respect', 0]] as const)(
  'stay above the table and the cards in the stand, whatever happens (%s %i)', (act: Act, take) => {
    for (const mood of ['neutral', 'sad'] as const) {
      const { snake, deep, run } = sit(mood);
      run(1);
      snake.react(act, take);
      run(6);
      expect(deep.table).toBe(0);
      expect(deep.stand).toBeLessThan(0.05);
    }
  },
);
