// Furbo's tail when he takes cards: he bends far over the table and is upright
// again in a moment, and the tail comes after him, behind his arm and his back.

import { Euler, Quaternion, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Gather } from '../../cards/gather';
import { Pose } from '../../cards/motion';
import { OPPONENT_SEAT } from '../../space';
import { framingFor } from '../../stage/framing';
import { behind } from '../rig/behind';
import { bodyBones } from '../rig/body';
import { Dangle } from '../rig/Dangle';
import { Humanoid } from '../rig/Humanoid';
import { RigSkeleton, type RigBone } from '../rig/skeleton';
import { TAIL, TAIL_BONES } from './body';
import { PLAN, SPEC } from './furbo';

const HAIR = 0.1;
/** The player's, seat space. */
const EYE = new Vector3(...framingFor(16 / 9).position).sub(OPPONENT_SEAT as Vector3);

function fox(speed = 1) {
  const spec = { ...SPEC, parts: () => [], eyes: undefined, build: undefined, grow: undefined };
  const skeleton = new RigSkeleton(bodyBones(PLAN, spec.extraBones));
  const figure = new Humanoid(spec, skeleton, {}, { quality: 'low', speed });
  figure.object.position.copy(OPPONENT_SEAT);
  figure.object.updateMatrixWorld(true);
  figure.setHandCount(3);
  const run = (seconds: number, each: () => void = () => {}, frame = 1 / 60) => {
    for (let time = 0; time < seconds; time += frame) {
      figure.update(frame);
      each();
    }
  };
  run(1.5);
  const lying = (x: number, z: number) => {
    const pose = new Pose();
    pose.position.set(x, 0.02, z);
    pose.quaternion.setFromEuler(new Euler(-Math.PI / 2, 0, 0));
    return pose;
  };
  const take = () => figure.collect({
    gather: new Gather({
      seat: 'cpu', cards: [-1.4, 0, 1.4].map((x) => lying(x, -0.95)), rest: [0, 1, 2].map(() => lying(4.9, -2.4)),
      others: [], reach: 0.35, sec: 1, relish: 0.3, seed: 0.4,
    }),
    pace: 1 / speed,
  });
  /** The outer tail as balls in a row: its first bones are at his back. */
  const tail = () => {
    const ends = TAIL_BONES.map(({ name, to }) => skeleton.get(name).carry(new Vector3(...to!), new Vector3()));
    return [1, 2, 3, 4].flatMap((i) => [0, 0.25, 0.5, 0.75, 1].map((share) => (
      { at: ends[i].clone().lerp(ends[i + 1], share), r: TAIL[i + 1][3] + (TAIL[i + 2][3] - TAIL[i + 1][3]) * share + HAIR }
    )));
  };
  const way = new Vector3(), off = new Vector3();
  /** How far the tail stands out before a limb of a thickness, as the player sees it (less than 0: it is hidden behind it), and how deep it is in it. */
  const against = (worst: { before: number; inside: number }, a: Vector3, b: Vector3, thick: number) => {
    const balls = tail();
    for (let share = 0.05; share < 1; share += 0.1) {
      const far = way.lerpVectors(a, b, share).sub(EYE).length();
      way.divideScalar(far);
      for (const { at, r } of balls) {
        const along = off.subVectors(at, EYE).dot(way), aside = off.lengthSq() - along * along;
        if (aside < r * r) worst.before = Math.max(worst.before, far - thick - (along - Math.sqrt(r * r - aside)));
        worst.inside = Math.max(worst.inside, r - HAIR + thick - Math.sqrt((far - along) ** 2 + aside));
      }
    }
  };
  const of = (name: string) => skeleton.get(name).position;
  return { figure, skeleton, run, take, tail, against, of };
}

// It fidgets in the same way every time
beforeAll(() => void vi.spyOn(Math, 'random').mockReturnValue(0.5));
afterAll(() => void vi.restoreAllMocks());

describe('the tail', () => {
  it.each([
    ['', 1, 1 / 60, null], [', at fast speed', 2, 1 / 60, null], [', on a slow device', 1, 1 / 20, null],
    // With his arms thrown out
    [' and is happy about it', 1, 1 / 60, 'setteBello'], [' and is happy about it at fast speed', 2, 1 / 60, 'setteBello'],
  ] as const)('stays behind sleeve and waistcoat when he has taken cards%s', (_, speed, frame, act) => {
    const { figure, run, take, against, of } = fox(speed);
    const sleeve = { before: -Infinity, inside: 0 }, trunk = { before: -Infinity, inside: 0 };
    const look = () => {
      against(sleeve, of('upperR'), of('foreR'), 0.3);
      against(sleeve, of('foreR'), of('handR'), 0.2);
      against(trunk, of('hips'), of('neck'), 0.6);
    };
    take();
    run(1.2 / speed, look, frame);
    if (act) figure.react(act);
    run(2, look, frame);
    for (const { before, inside } of [sleeve, trunk]) {
      expect(before).toBeLessThan(0);
      // Hair and cloth give way so much
      expect(inside).toBeLessThan(0.2);
    }
  });

  it('does not fold at its short end', () => {
    const { run, take, skeleton } = fox();
    const [last, own] = ['tail4', 'tail5'].map((name) => skeleton.get(name).rotation);
    take();
    let most = 0;
    run(3, () => void (most = Math.max(most, last.angleTo(own))));
    expect(most).toBeGreaterThan(0.2);
    expect(most).toBeLessThan(1.3);
  });

  it('hangs freely as long as he sits there', () => {
    const { run, tail, skeleton } = fox();
    const arm = { from: skeleton.get('upperR'), to: skeleton.get('foreR'), r: PLAN.armRadius };
    let room = Infinity;
    run(6, () => tail().forEach(({ at, r }) => void (room = Math.min(room, behind([arm], at, r) - at.z))));
    // More than it takes to be held back a little
    expect(room).toBeGreaterThan(0.5);
  });
});

describe('Dangle.keepBack()', () => {
  it('does not throw a tip that swings past the player from one side to the other', () => {
    const bone = fox().skeleton.get('tail4');
    for (const [above, held] of [[0, 0.02], [0.03, 0.02], [0.03, 0.1], [0.1, 0.3], [0.3, 0.3]]) {
      // It follows its pose exactly, and is held back a little all the time
      const end = bone.restPosition.clone().add(new Vector3(0, above, 1)), dangle = new Dangle(bone, end, 1, 1, 0);
      const pose = new Quaternion(), up = new Vector3(0, 1, 0), was = new Vector3(), now = new Vector3();
      let most = 0;
      for (let degree = -90; degree <= 90; degree++) {
        dangle.update(1 / 60, 1, pose.setFromAxisAngle(up, degree * Math.PI / 180));
        dangle.keepBack(dangle.end(now).z + 0.5 - 2 * Math.sqrt(0.5 * held), 1 / 60);
        dangle.end(now).sub(bone.position).normalize();
        if (degree > -90) most = Math.max(most, now.angleTo(was) * 180 / Math.PI);
        was.copy(now);
      }
      expect(most, `${above} above, held back by ${held}`).toBeLessThan(5);
    }
  });
});

describe('behind()', () => {
  const joint = (x: number, y: number, z: number) => ({ position: new Vector3(x, y, z), rotation: new Quaternion() }) as unknown as RigBone;
  const limb = { from: joint(0, 0, 1), to: joint(2, 0, 2), r: 0.3 };

  it('is so far back that two round things do not touch, wherever one looks at the limb', () => {
    for (const x of [0, 0.5, 1, 2]) for (const y of [-0.7, -0.4, 0, 0.3, 0.6]) {
      const z = behind([limb], new Vector3(x, y, 0), 0.5);
      expect(Math.hypot(y, 1 + x / 2 - z)).toBeGreaterThan(0.79);
      expect(z).toBeLessThan(1 + x / 2);
    }
  });

  it('lets go beside it, and asks the foremost obstacle', () => {
    expect(behind([limb], new Vector3(1, 4, 0), 0.5)).toBeGreaterThan(5);
    expect(behind([], new Vector3(), 0.5)).toBe(Infinity);
    const nearer = { from: joint(0, 0, -1), to: joint(2, 0, -1), r: 0.3 };
    expect(behind([limb, nearer], new Vector3(1, 0, 0), 0.5)).toBeCloseTo(-1.8, 5);
  });
});
