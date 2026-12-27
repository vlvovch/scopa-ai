// The hat of La Maschera: in the hand for a greeting, never while that hand
// is busy with the cards.

import { Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { OPPONENT_SEAT } from '../../space';
import { bodyBones } from '../rig/body';
import { Humanoid, type HumanoidSpec } from '../rig/Humanoid';
import { RigSkeleton } from '../rig/skeleton';
import { capeBones, PLAN } from './body';
import { ACTS } from './feelings';
import { hatBones } from './hat';
import { Loose } from './loose';

const DT = 1 / 60;

function guest() {
  const spec = {
    id: 'maschera', plan: PLAN, parts: () => [], resting: {}, clips: ACTS, temper: {
      energy: 1, bounce: 0.3, tempo: 0.9, curiosity: 0.6, blinkEvery: 4.2, headShare: 0.85, restless: 0.5, thinking: 'chin',
    },
  } as unknown as HumanoidSpec;
  const skeleton = new RigSkeleton([...bodyBones(PLAN), ...hatBones(PLAN), ...capeBones()]);
  const figure = new Humanoid(spec, skeleton, {} as never, { quality: 'low' });
  figure.object.position.copy(OPPONENT_SEAT);
  figure.object.updateMatrixWorld(true);
  figure.setHandCount(3);
  const loose = new Loose(figure);
  const hat = skeleton.get('hat'), head = skeleton.get('head');
  const worn = new Vector3(), at = new Vector3();
  /** How far the hat is from its place on the head, the furthest in so many seconds. */
  const strays = (seconds: number) => {
    let furthest = 0;
    for (let time = 0; time < seconds; time += DT) {
      figure.update(DT);
      loose.update(DT);
      figure.object.updateMatrixWorld(true);
      head.bone.localToWorld(worn.copy(hat.offset));
      furthest = Math.max(furthest, hat.bone.getWorldPosition(at).distanceTo(worn));
    }
    return furthest;
  };
  const play = () => {
    figure.playCard({ target: new Vector3(0.2, 0.01, -0.9), yaw: 0, slot: 1, manner: 'lay', seed: 0.4, sec: 1.2, taking: false });
    figure.setHandCount(2);
  };
  return { figure, strays, play };
}

// It fidgets in the same way every time
beforeAll(() => void vi.spyOn(Math, 'random').mockReturnValue(0.5));
afterAll(() => void vi.restoreAllMocks());

describe('the hat', () => {
  it('comes off for a scopa of the other player, and goes back', () => {
    const { figure, strays } = guest();
    expect(strays(1)).toBeLessThan(0.01);
    figure.react('oppScopa');
    expect(strays(2.2)).toBeGreaterThan(1);
    strays(1.6);
    expect(strays(1)).toBeLessThan(0.01);
  });

  it.each([1.5, 2, 2.4])('is back on the head when a card is played %s s into the greeting', (seconds) => {
    const { figure, strays, play } = guest();
    strays(1);
    figure.react('oppScopa');
    const lifted = strays(seconds);
    play();
    // On its way back, in an arc to a head that leans aside, it goes little further than it was
    expect(strays(0.45)).toBeLessThan(lifted + 0.5);
    expect(strays(4)).toBeLessThan(0.01);
  });

  it('stays on when the greeting begins while a card is played', () => {
    const { figure, strays, play } = guest();
    strays(1);
    play();
    figure.react('oppScopa');
    expect(strays(4)).toBeLessThan(0.01);
  });
});
