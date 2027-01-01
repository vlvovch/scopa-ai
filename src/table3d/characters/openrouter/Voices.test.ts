import { expect, it } from 'vitest';
import { FIBRES, Voices } from './Voices';

it('switches once per new caller, fading out at each handoff', () => {
  const voices = new Voices();
  const route = voices.route;
  for (let i = 0; i < FIBRES.length; i++) {
    voices.update(0.1, 1, false);
    expect(route.x).toBe(i);
    expect(route.z).toBeGreaterThan(0);
    voices.update(0.1, 1, true);
    const next = (i + 1) % FIBRES.length;
    expect(route.toArray()).toEqual([next, 0, 0]);
    voices.update(0.1, 1, true);
    expect(route.x).toBe(next);
    expect(route.y).toBeGreaterThan(0);
  }
});

it('thinking sends brighter, faster pulses through every fibre, even without a caller', () => {
  const idle = new Voices(), thinking = new Voices();
  const lit = new Set<number>();
  for (let i = 0; i < 300; i++) {
    idle.update(1 / 60, 0, false);
    thinking.update(1 / 60, 1.1, false);
    if (thinking.route.z > 0.9) lit.add(thinking.route.x);
    expect(idle.route.z).toBeLessThan(0.2);
    expect(thinking.route.z).toBeLessThanOrEqual(1);
  }
  expect(lit.size).toBe(FIBRES.length);
  expect(idle.route.x).toBeLessThan(2);
  thinking.update(0.1, 0, false);
  expect(thinking.route.z).toBeLessThan(0.2);
});
