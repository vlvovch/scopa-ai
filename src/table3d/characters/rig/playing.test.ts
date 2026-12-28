// Playing a card, seen on whole figures: the arm must keep clear of the face
// and of the cards that stay in the hand, and the body must not snap.

import { Quaternion, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Gather } from '../../cards/gather';
import { Pose } from '../../cards/motion';
import { CARD_H, CARD_W, OPPONENT_SEAT } from '../../space';
import type { PlayManner } from '../Character';
import { BROW, EAR, EYE, headParts as furbo, JAW } from '../furbo/head';
import { headParts as scimmietta } from '../scimmietta/head';
import { PLAN as SCIMMIETTA } from '../scimmietta/body';
import { compile } from '../sculpt/field';
import { join } from '../sculpt/sdf';
import type { SculptPart } from '../sculpt/sculptor';
import { type BodyPlan, bodyBones, SEATED } from './body';
import { Humanoid, type HumanoidSpec } from './Humanoid';
import { RigSkeleton, type RigBone } from './skeleton';

const MANNERS: PlayManner[] = ['lay', 'slide', 'toss', 'snap', 'show'];
/** World space: far to its right, before it, and far across to its left. */
const TARGETS = [[-3.3, -0.9], [0.2, -0.9], [2.1, -0.9]] as const;
const DT = 1 / 60;

/** What the tests have to see of a figure. */
interface Inside {
  free: { solution: { elbow: Vector3; wrist: Vector3 } };
  spine: { head: RigBone };
  headCentre: Vector3;
  value(channel: string): number;
}

const FACES: Record<string, { plan: BodyPlan; parts: readonly SculptPart[]; names: string[] }> = {
  furbo: { plan: { ...SEATED, eye: EYE, jaw: JAW, brow: BROW, ear: EAR }, parts: furbo(SEATED), names: ['face', 'nose', 'cap'] },
  scimmietta: { plan: SCIMMIETTA, parts: scimmietta(SCIMMIETTA), names: ['face', 'nose'] },
};

function seated(plan: BodyPlan, count: number) {
  const spec = { id: 'furbo', plan, parts: () => [], resting: {}, temper: {
    energy: 1, bounce: 0.55, tempo: 1.05, curiosity: 1, blinkEvery: 3.6, headShare: 0.72, restless: 0.7, thinking: 'chin',
  } } as unknown as HumanoidSpec;
  const figure = new Humanoid(spec, new RigSkeleton(bodyBones(plan)), {} as never, { quality: 'low' });
  figure.object.position.copy(OPPONENT_SEAT);
  figure.object.updateMatrixWorld(true);
  figure.setHandCount(count);
  const run = (seconds: number, each: (time: number) => void = () => {}) => {
    for (let time = 0; time < seconds; time += DT) {
      figure.update(DT);
      each(time);
    }
  };
  run(1.5);
  const play = (manner: PlayManner, [x, z]: readonly [number, number], slot: number, taking = false) => {
    figure.playCard({ target: new Vector3(x, 0.01, z), yaw: 0, slot, manner, seed: 0.4, sec: taking ? 1.45 : 1.2, taking });
    figure.setHandCount(count - 1);
  };
  return { figure, inside: figure as unknown as Inside, run, play };
}

// It fidgets in the same way every time
beforeAll(() => void vi.spyOn(Math, 'random').mockReturnValue(0.5));
afterAll(() => void vi.restoreAllMocks());

describe.each(Object.keys(FACES))('%s plays a card', (name) => {
  const { plan, parts, names } = FACES[name];
  const head = compile(join(...parts.filter((part) => names.includes(part.name)).map(({ shape }) => shape)).node);
  const at = new Vector3();
  const unturn = new Quaternion();

  it.each(MANNERS)('(%s) without its arm in its face', (manner) => {
    for (const target of TARGETS) for (const slot of [0, 2]) for (const taking of [false, true]) {
      const { inside, run, play } = seated(plan, 3);
      play(manner, target, slot, taking);
      let nearest = Infinity;
      run(1.6, () => {
        const { elbow, wrist } = inside.free.solution;
        unturn.copy(inside.spine.head.rotation).invert();
        for (let k = 0; k <= 6; k++) {
          at.lerpVectors(elbow, wrist, k / 6).sub(inside.headCentre).applyQuaternion(unturn);
          nearest = Math.min(nearest, head.at(at.x, at.y, at.z));
        }
      });
      // The forearm is about that thick, and it may brush the fur
      expect(nearest, `to ${target[0]}, slot ${slot}, ${taking ? 'taking' : 'laying'}`).toBeGreaterThan(0.62 * plan.armRadius - 0.06);
    }
  });

  it('and sits up again without haste', () => {
    for (const manner of MANNERS) for (const target of TARGETS) {
      const { inside, run, play } = seated(plan, 3);
      play(manner, target, 1);
      let lean = 0, twist = 0, quickest = 0;
      run(3, (time) => {
        if (time > 1.35) quickest = Math.max(quickest, Math.abs(inside.value('lean') - lean), Math.abs(inside.value('twist') - twist));
        lean = inside.value('lean');
        twist = inside.value('twist');
      });
      expect(quickest).toBeLessThan(180 * DT);
    }
  });

  it('and stays bent over the table when it goes on to take cards there', () => {
    const lying = (x: number) => {
      const pose = new Pose();
      pose.position.set(x, 0.02, -0.9);
      pose.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
      return pose;
    };
    for (const time of [0.9, 1.1, 1.3]) {
      const { figure, inside, run, play } = seated(plan, 3);
      play('lay', TARGETS[2], 1);
      run(time);
      figure.collect({
        gather: new Gather({ seat: 'cpu', cards: [lying(0.9), lying(2.1)], rest: [lying(4.9), lying(4.9)], others: [], reach: 0.35, sec: 1, relish: 0.3, seed: 0.4 }),
        pace: 1,
      });
      const { position } = inside.spine.head, way = [position.clone()];
      run(1.5 * DT, () => way.push(position.clone()));
      // It sets off at once, but not with a hop: one frame like the next
      const [first, second] = [1, 2].map((i) => way[i].clone().sub(way[i - 1]));
      expect(first.distanceTo(second), `${time} s after it began to play`).toBeLessThan(0.03);
    }
  });
});

it.each(MANNERS)('(%s) a card that lies on the table larger than it was in the fan', (manner) => {
  const { figure, run } = seated(FACES.furbo.plan, 3);
  const target = new Vector3(-1.2, 0.015, -0.4);
  figure.playCard({ target, yaw: 0, scale: 1.7, slot: 1, manner, seed: 0.4, sec: 1.2, taking: false });
  const at = new Vector3(), corner = new Vector3(), size = new Vector3(), turned = new Quaternion();
  let lowest = Infinity, before = 1, jump = 0;
  run(1.6, () => {
    figure.pinchAnchor.matrixWorld.decompose(at, turned, size);
    // The last frames of the gesture: the anchor stays where the card lies
    for (const x of [-1, 1]) for (const y of [-1, 1]) {
      lowest = Math.min(lowest, corner.set(x * CARD_W / 2, y * CARD_H / 2, 0).multiplyScalar(size.x).applyQuaternion(turned).add(at).y);
    }
    jump = Math.max(jump, Math.abs(size.x - before));
    before = size.x;
  });
  expect(at.distanceTo(target)).toBeLessThan(0.02);
  expect(size.x).toBeCloseTo(1.7, 3);
  expect(jump).toBeLessThan(0.06);
  expect(lowest).toBeGreaterThan(0);
});

it('the last card stays in the hand that holds it until it is drawn out', () => {
  const paths = [1, 3].map((count) => {
    const { figure, run, play } = seated(FACES.furbo.plan, count);
    play('lay', TARGETS[1], count >> 1);
    const path: Vector3[] = [];
    run(0.38, () => path.push(figure.fanAnchor.getWorldPosition(new Vector3())));
    return path;
  });
  // An empty hand would be a whole unit away by then
  paths[0].forEach((place, i) => expect(place.distanceTo(paths[1][i])).toBeLessThan(0.15));
});
