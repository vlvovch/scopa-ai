import { describe, expect, it } from 'vitest';
import { CARD_T } from '../../space';
import type { PlayManner } from '../Character';
import { along, clearance, playPath, playTimes, TRACKS, type PathPlan, type Spot } from './playPath';

const MANNERS: PlayManner[] = ['lay', 'slide', 'toss', 'snap', 'show'];
const SEEDS = [0, 0.13, 0.4, 0.77, 0.999];
/** The ends of the table, seat space: far left, middle, far right, and near its own edge. */
const TARGETS = [[-3.4, 3.9, 0.05], [0, 3.9, -0.03], [3.2, 3.9, 0.08], [0.6, 3, -0.3]] as const;
const FAN: Spot = { x: 1.4, y: 1.5, z: 1.7, turn: 3, pitch: 0.15, roll: 0.1, tilt: 0.9, side: 0, lean: 0, nod: 0 };

const plan = (manner: PlayManner, seed: number, [x, z, yaw]: readonly [number, number, number], taking = false, sec = 1.2): PathPlan => ({
  manner, seed, sec, taking, shoulder: -1.1, racked: false, target: { x, y: CARD_T, z, yaw }, showAt: { x: -0.85, y: 1.6, z: 2.15 }, from: { x: 0.4 * x, z: z - 1.6 },
});
const nowhere = () => ({ ...FAN });

describe.each(MANNERS)('%s', (manner) => {
  it('ends exactly in its place, face up', () => {
    for (const seed of SEEDS) for (const target of TARGETS) for (const taking of [false, true]) {
      const p = plan(manner, seed, target, taking);
      const end = along(playPath(p, FAN), playTimes(manner, p.sec, taking, seed).rest, nowhere());
      expect(end.x).toBeCloseTo(target[0], 6);
      expect(end.y).toBeCloseTo(CARD_T, 6);
      expect(end.z).toBeCloseTo(target[1], 6);
      expect(end.turn).toBeCloseTo(target[2], 6);
      expect(end.pitch).toBeCloseTo(Math.PI / 2, 6);
      expect(end.roll).toBeCloseTo(0, 6);
    }
  });

  it('moves without a jump, and never sinks deep into the cloth', () => {
    for (const seed of SEEDS) for (const target of TARGETS) for (const taking of [false, true]) {
      const p = plan(manner, seed, target, taking, taking ? 1.45 : 1.2);
      const knots = playPath(p, FAN);
      const at = nowhere(), before = nowhere();
      let leap = 0, sunk = 0;
      for (let t = 0; t <= playTimes(manner, p.sec, taking, seed).rest; t += 1 / 240) {
        along(knots, t, at);
        if (!TRACKS.every((track) => Number.isFinite(at[track]))) leap = Infinity;
        leap = Math.max(leap, Math.hypot(at.x - before.x, at.y - before.y, at.z - before.z));
        sunk = Math.max(sunk, clearance(at.pitch, at.roll) - at.y);
        Object.assign(before, at);
      }
      // A card that is smacked down is the fastest of all
      expect(leap).toBeLessThan(manner === 'snap' ? 0.2 : 0.12);
      // That much whoever follows the path makes up for (CardPlay.placeCard)
      expect(sunk).toBeLessThan(0.3);
    }
  });

  it('has its moments in order, and is down in time', () => {
    for (const taking of [false, true]) for (const seed of SEEDS) {
      const { grip, out, laid, rest, press, pressed, release } = playTimes(manner, 1.2, taking, seed);
      expect(0 < grip && grip < out && out < laid && laid <= rest).toBe(true);
      expect(press).toBeLessThanOrEqual(pressed);
      expect(release).toBeGreaterThan(out);
      expect(laid).toBeLessThanOrEqual(1.2);
      if (taking) expect(Math.max(rest, release)).toBeLessThanOrEqual(1.2 + 1e-9);
    }
  });

  it('is never quite the same twice, but the same for the same seed', () => {
    const middle = (seed: number) => along(playPath(plan(manner, seed, TARGETS[1]), FAN), 0.75 * playTimes(manner, 1.2, false, seed).laid, nowhere());
    expect(middle(0.2)).toEqual(middle(0.2));
    expect(Math.hypot(middle(0.2).x - middle(0.7).x, middle(0.2).y - middle(0.7).y)).toBeGreaterThan(0.01);
  });

  it('stands any speed', () => {
    for (const sec of [0.02, 0.6, 2]) {
      const end = along(playPath(plan(manner, 0.5, TARGETS[1], false, sec), FAN), 99, nowhere());
      expect(end.x).toBeCloseTo(0, 6);
    }
  });
});

it('does not begin alike every time', () => {
  const grips = MANNERS.map((manner) => playTimes(manner, 1.2, false, 0.4).grip);
  expect(Math.max(...grips)).toBeGreaterThan(1.4 * Math.min(...grips));
  const paces = Array.from({ length: 40 }, (_, i) => playTimes('lay', 1.2, false, i / 40).grip);
  expect(Math.max(...paces)).toBeGreaterThan(1.25 * Math.min(...paces));
});

it('keeps the back of a card to the player until it is smacked down', () => {
  for (const seed of SEEDS) for (const target of TARGETS) {
    const { laid } = playTimes('snap', 1.2, false, seed);
    const knots = playPath(plan('snap', seed, target), FAN);
    for (let t = 0; t < laid * 0.72; t += 0.02) expect(Math.cos(along(knots, t, nowhere()).turn)).toBeLessThan(-0.7);
  }
});

it('turns the card over by the same side in every manner', () => {
  for (const manner of MANNERS) {
    const knots = playPath(plan(manner, 0.4, TARGETS[0]), FAN);
    const at = nowhere();
    const halfway = along(knots, playTimes(manner, 1.2, false, 0.4).laid * 0.62, at).turn;
    expect(halfway).toBeGreaterThan(-0.4);
    expect(halfway).toBeLessThan(FAN.turn);
  }
});
