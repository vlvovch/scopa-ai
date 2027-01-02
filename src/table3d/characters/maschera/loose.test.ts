// Rialto's cape and tricorn during gestures and card play.

import { Line3, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { OPPONENT_SEAT } from '../../space';
import { QUALITY } from '../../stage/quality';
import { bodyBones } from '../rig/body';
import { Humanoid, type HumanoidSpec } from '../rig/Humanoid';
import { RigSkeleton } from '../rig/skeleton';
import { runJob } from '../sculpt/job';
import { toJob } from '../sculpt/sculptor';
import { runAtOnce } from '../sculpt/slices';
import { bodyParts, capeBones, PLAN } from './body';
import { HANDS_AT_REST } from './clips';
import { ACTS } from './feelings';
import { hatBones } from './hat';
import { Loose } from './loose';

const DT = 1 / 60;

function guest() {
  const spec = {
    id: 'maschera', plan: PLAN, parts: () => [], resting: {}, restingHands: HANDS_AT_REST, clips: ACTS, temper: {
      energy: 1, bounce: 0.3, tempo: 0.9, curiosity: 0.6, blinkEvery: 4.2, headShare: 0.85, restless: 0.5, thinking: 'chin',
    },
  } as unknown as HumanoidSpec;
  const skeleton = new RigSkeleton([...bodyBones(PLAN), ...hatBones(PLAN), ...capeBones()]);
  const figure = new Humanoid(spec, skeleton, {} as never, { quality: 'low' });
  figure.object.position.copy(OPPONENT_SEAT);
  figure.object.updateMatrixWorld(true);
  figure.setHandCount(3);
  const loose = new Loose(figure);
  const step = () => {
    figure.update(DT);
    loose.update(DT);
    figure.object.updateMatrixWorld(true);
  };
  const hat = skeleton.get('hat'), head = skeleton.get('head');
  const worn = new Vector3(), at = new Vector3();
  /** How far the hat is from its place on the head, the furthest in so many seconds. */
  const strays = (seconds: number) => {
    let furthest = 0;
    for (let time = 0; time < seconds; time += DT) {
      step();
      head.bone.localToWorld(worn.copy(hat.offset));
      furthest = Math.max(furthest, hat.bone.getWorldPosition(at).distanceTo(worn));
    }
    return furthest;
  };
  const play = () => {
    figure.playCard({ target: new Vector3(0.2, 0.01, -0.9), yaw: 0, slot: 1, manner: 'lay', seed: 0.4, sec: 1.2, taking: false });
    figure.setHandCount(2);
  };
  return { figure, step, strays, play };
}

// It fidgets in the same way every time
beforeAll(() => void vi.spyOn(Math, 'random').mockReturnValue(0.5));
afterAll(() => void vi.restoreAllMocks());

it('keeps both sleeves clear of the cape and its trim as the elbow draws back to slide a card', () => {
  const { figure, strays, step } = guest();
  const { skeleton } = figure;
  const parts = bodyParts();
  const cape = parts.filter(p => p.name === 'cape' || p.name === 'capeGold')
    .map(p => runAtOnce(runJob(toJob(p, parts, { skeleton, ...QUALITY.low }))));
  expect(cape).toHaveLength(2);
  const arms = ['L', 'R'].flatMap(side => {
    const elbow = skeleton.get(`fore${side}`).position;
    return [new Line3(skeleton.get(`upper${side}`).position, elbow), new Line3(elbow, skeleton.get(`hand${side}`).position)];
  });
  strays(1);
  figure.playCard({ target: new Vector3(-1.9, 0.01, -1.55), yaw: 0, slot: 0, manner: 'slide', seed: 0.37, sec: 1.2, taking: false });
  figure.setHandCount(2);
  // Pose the actual cloth vertices with their skin weights in seat space.
  const rest = new Vector3(), at = new Vector3(), point = new Vector3();
  let clearance = Infinity;
  for (let frame = 0; frame < 120; frame++) {
    step();
    for (const { positions, skinWeight, skinIndex } of cape) {
      for (let i = 0; i < positions.length / 3; i++) {
        rest.fromArray(positions, i * 3);
        at.set(0, 0, 0);
        for (let j = i * 4; j < i * 4 + 4 && skinWeight![j] > 0; j++) {
          at.addScaledVector(skeleton.bones[skinIndex![j]].carry(rest, point), skinWeight![j]);
        }
        for (const arm of arms) clearance = Math.min(clearance, arm.closestPointToPoint(at, true, point).distanceTo(at));
      }
    }
  }
  expect(clearance).toBeGreaterThan(0.42); // radius of the widest part of the cuff
});

it('smiles and waves hello with the hat on, then relaxes', () => {
  const { figure, strays } = guest();
  const hand = figure.skeleton.get('handR');
  strays(1);
  figure.react('greet');
  expect(strays(1)).toBeLessThan(0.01);
  expect(hand.position.y).toBeGreaterThan(2);
  expect(figure.value('smileL')).toBeGreaterThan(0.45);
  expect(figure.value('smileR')).toBeGreaterThan(0.45);
  expect(strays(3.5)).toBeLessThan(0.01);
  expect(hand.position.y).toBeLessThan(1.5);
  expect(figure.value('smileL')).toBeLessThan(0.05);
  expect(figure.value('smileR')).toBeLessThan(0.05);
});

describe('the hat', () => {
  it('comes off for a scopa of the other player, and goes back', () => {
    const { figure, strays } = guest();
    expect(strays(1)).toBeLessThan(0.01);
    figure.react('oppScopa');
    expect(strays(2.2)).toBeGreaterThan(1);
    strays(1.6);
    expect(strays(1)).toBeLessThan(0.01);
  });

  it.each([1.5, 2, 2.4])('is back on the head when a card is played %s s into the salute', (seconds) => {
    const { figure, strays, play } = guest();
    strays(1);
    figure.react('oppScopa');
    const lifted = strays(seconds);
    play();
    // On its way back, in an arc to a head that leans aside, it goes little further than it was
    expect(strays(0.45)).toBeLessThan(lifted + 0.5);
    expect(strays(4)).toBeLessThan(0.01);
  });

  it('stays on when the salute begins while a card is played', () => {
    const { figure, strays, play } = guest();
    strays(1);
    play();
    figure.react('oppScopa');
    expect(strays(4)).toBeLessThan(0.01);
  });
});
