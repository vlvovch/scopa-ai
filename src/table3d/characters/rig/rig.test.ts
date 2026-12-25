import { Object3D, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Act } from '../../contract';
import { SEATED, bodyBones } from './body';
import { CLIPS } from './clips';
import { Humanoid, type HumanoidSpec } from './Humanoid';
import { armSolution, solveArm } from './ik';
import { asList } from './Repertoire';
import { RigSkeleton } from './skeleton';
import { SpringBank } from './spring';
import { THINKING } from './thinking';

describe('solveArm', () => {
  const shoulder = new Vector3(1, 1.6, 0);
  const down = new Vector3(0, -1, 0);

  it('reaches what is within reach, with segments of the right length', () => {
    const out = armSolution();
    for (const target of [new Vector3(0.4, 0.2, 1.4), new Vector3(1.8, 3, 0.5), new Vector3(1, 1.2, 0.6)]) {
      solveArm(shoulder, target, 1.2, 1.3, down, 1.15, out);
      expect(out.wrist.distanceTo(target)).toBeLessThan(1e-6);
      expect(out.elbow.distanceTo(shoulder)).toBeCloseTo(1.2, 5);
      expect(out.elbow.distanceTo(out.wrist)).toBeCloseTo(1.3, 5);
      expect(out.stretch).toBe(1);
    }
  });

  it('bends the elbow towards the pole', () => {
    const out = armSolution();
    solveArm(shoulder, new Vector3(1, 1.6, 1.5), 1.2, 1.3, down, 1.15, out);
    expect(out.elbow.y).toBeLessThan(1.6);
    solveArm(shoulder, new Vector3(1, 1.6, 1.5), 1.2, 1.3, new Vector3(1, 0, 0), 1.15, out);
    expect(out.elbow.x).toBeGreaterThan(1);
  });

  it('stretches a little, then falls short', () => {
    const out = armSolution();
    solveArm(shoulder, new Vector3(1, 1.6, 9), 1.2, 1.3, down, 1.15, out);
    expect(out.stretch).toBe(1.15);
    expect(out.wrist.distanceTo(shoulder)).toBeCloseTo(2.5 * 1.15, 1);
  });
});

describe('SpringBank', () => {
  it('stays calm with stiff springs and long frames, and arrives', () => {
    const springs = new SpringBank(1);
    springs.frequency.fill(20);
    springs.damping.fill(1);
    springs.target.fill(1);
    for (let i = 0; i < 60; i++) {
      springs.step(1 / 20, 2);
      expect(springs.value[0]).toBeLessThan(1.05);
    }
    expect(springs.value[0]).toBeCloseTo(1, 4);
  });
});

describe('performances', () => {
  it('have their keys in order and inside their length', () => {
    for (const clip of [...Object.values(CLIPS).flatMap(asList), ...Object.values(THINKING)]) {
      const times = clip.keys.map((k) => k.at);
      expect(times[0]).toBe(0);
      expect([...times].sort((a, b) => a - b)).toEqual(times);
      expect(times[times.length - 1]).toBeLessThan(clip.length);
    }
  });
});

describe('Humanoid', () => {
  const SPEC: HumanoidSpec = {
    id: 'furbo',
    plan: { ...SEATED, jaw: [0, -0.3, 0], eye: { at: [0.4, 0.1, 0.7], radius: 0.3 }, brow: [0.4, 0.5, 0.9], ear: { base: [0.7, 0.8, 0], tip: [1, 1.6, 0] } },
    parts: () => [],
    temper: { energy: 1, bounce: 0.5, tempo: 1, curiosity: 1, blinkEvery: 3, headShare: 0.7, restless: 0.6, thinking: 'chin' },
    resting: {},
    jaw: { closed: 5, open: 20 },
    brows: { tilt: 20, rise: 0.15 },
  };
  const make = () => {
    const figure = new Humanoid(SPEC, new RigSkeleton(bodyBones(SPEC.plan)), {}, { quality: 'low' });
    const seat = new Object3D();
    seat.position.set(0, 0, -4.75);
    seat.add(figure.object);
    return figure;
  };
  const run = (figure: Humanoid, seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      figure.update(1 / 60);
      each?.();
    }
  };

  it('stays in one piece through every reaction, with and without cards', () => {
    const figure = make();
    const head = new Vector3(), fan = new Vector3(), before = new Vector3();
    for (const cards of [0, 3]) {
      figure.setHandCount(cards);
      run(figure, 1);
      figure.fanAnchor.getWorldPosition(before);
      const acts = Object.entries(CLIPS).flatMap(([act, takes]) => asList(takes).map((_, take) => [act as Act, take] as const));
      for (const [act, take] of acts) {
        figure.react(act, take);
        run(figure, 1.3, () => {
          figure.headAnchor.getWorldPosition(head);
          expect(head.y).toBeGreaterThan(3);
          expect(head.y).toBeLessThan(6.5);
          figure.fanAnchor.getWorldPosition(fan);
          // Nothing may jump from one frame to the next; an empty hand is thrown up faster than one with cards
          expect(fan.distanceTo(before)).toBeLessThan(cards ? 0.3 : 0.9);
          before.copy(fan);
        });
      }
    }
    figure.dispose();
  }, 20_000);

  it('lays the card exactly on its place, face up, when the time is over', () => {
    const figure = make();
    figure.setHandCount(3);
    run(figure, 1);
    const target = new Vector3(0.8, 0.03, -0.9);
    figure.playCard({ target, yaw: 0.1, slot: 1, manner: 'lay', seed: 0.3, sec: 1.3, taking: true });
    figure.setHandCount(2);
    const card = new Vector3(), last = new Vector3();
    figure.update(1 / 60);
    figure.pinchAnchor.getWorldPosition(last);
    run(figure, 1.31, () => {
      figure.pinchAnchor.getWorldPosition(card);
      expect(card.distanceTo(last)).toBeLessThan(0.45);
      last.copy(card);
    });
    expect(card.distanceTo(target)).toBeLessThan(0.01);
    const face = new Vector3(0, 0, 1).applyQuaternion(figure.pinchAnchor.getWorldQuaternion(new Quaternion()));
    expect(face.y).toBeCloseTo(1, 3);
    figure.dispose();
  });
});
