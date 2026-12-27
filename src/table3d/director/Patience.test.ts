import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PERSONA_IDS } from '../contract';
import { Patience } from './Patience';
import { PERSONAS } from './personas';

const STEP = 0.1;

/** The player lets so many seconds go by: when it nudged them, and how. */
function sit(patience: Patience, seconds: number) {
  const nudges: Array<[number, string]> = [];
  for (let at = STEP; at <= seconds; at += STEP) {
    patience.pass(STEP);
    if (patience.overdue >= 0) nudges.push([at, patience.nudge()]);
  }
  return nudges;
}
const seated = (seconds = 10, remarks = 3) => {
  const patience = new Patience();
  patience.cast(seconds, remarks);
  return patience;
};

describe('Patience', () => {
  beforeEach(() => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('speaks up a few times, with growing pauses, and then only sighs', () => {
    const nudges = sit(seated(), 300);
    expect(nudges.map(([, how]) => how).slice(0, 5)).toEqual(['first', 'again', 'again', 'silent', 'silent']);
    const pauses = nudges.map(([at], i) => at - (nudges[i - 1]?.[0] ?? 0));
    expect(pauses[0]).toBeCloseTo(10, 0);
    for (let i = 1; i < 4; i++) expect(pauses[i]).toBeGreaterThan(pauses[i - 1] + 5);
    // And that for as long as nobody comes back
    expect(nudges.length).toBeGreaterThan(6);
    expect(nudges.length).toBeLessThan(10);
  });

  it('is no clockwork', () => {
    vi.restoreAllMocks();
    const first = Array.from({ length: 200 }, () => sit(seated(), 13)[0][0]);
    expect(Math.min(...first)).toBeGreaterThan(8.4);
    expect(Math.max(...first)).toBeLessThan(11.7);
    expect(Math.max(...first) - Math.min(...first)).toBeGreaterThan(2);
  });

  it('waits a while longer once the player has done something, and not less than it would have', () => {
    const patience = seated();
    sit(patience, 8);
    patience.stir();
    expect(sit(patience, 4.8)).toEqual([]);
    expect(sit(patience, 0.5)).toHaveLength(1);
    // At the beginning of a pause it changes nothing
    patience.turn();
    patience.cast(10, 3);
    sit(patience, 2);
    patience.stir();
    expect(sit(patience, 7.8)).toEqual([]);
    expect(sit(patience, 0.5)).toHaveLength(1);
  });

  it('never runs out with a real person', () => {
    const patience = seated(Infinity);
    patience.stir();
    patience.turn();
    expect(sit(patience, 600)).toEqual([]);
  });

  /** How long it waits in each of the next turns; the player plays at once. */
  const waits = (patience: Patience, turns: number) => Array.from({ length: turns }, () => {
    patience.turn();
    const wait = -patience.overdue;
    patience.pass(0.01);
    return wait;
  });

  it('leaves the player in peace in the turns after a remark, and comes back to its old self slowly', () => {
    const patience = seated();
    expect(sit(patience, 10.2)).toHaveLength(1);
    const next = waits(patience, 12);
    expect(next[0]).toBeGreaterThan(50);
    next.slice(1).forEach((seconds, i) => expect(seconds).toBeLessThan(next[i]));
    expect(next[3]).toBeGreaterThan(12);
    expect(next[11]).toBeLessThan(10.5);
  });

  it('gets to know the player: only a turn that is long for them is long', () => {
    const patience = seated();
    const play = (seconds: number) => {
      patience.turn();
      return sit(patience, seconds).length;
    };
    // The first time it cannot know
    expect(play(30)).toBeGreaterThan(0);
    for (let i = 0; i < 12; i++) expect(play(30)).toBe(0);
    expect(play(70)).toBe(1);
    // One long turn does not make a slow player, nor does a walk to the door
    const brisk = seated();
    for (let i = 0; i < 10; i++) waits(brisk, 1);
    brisk.pass(3600);
    expect(waits(brisk, 1)[0]).toBeLessThan(60);
    expect(waits(brisk, 12)[11]).toBeLessThan(10.5);
  });

  it('begins like the first time only twice', () => {
    const patience = seated();
    const first = () => {
      for (let i = 0; i < 20; i++) patience.turn();
      patience.pass(500);
      return patience.nudge();
    };
    expect(Array.from({ length: 5 }, first)).toEqual(['first', 'first', 'any', 'any', 'any']);
    patience.cast(10, 3);
    expect(first()).toBe('first');
  });

  it.each(PERSONA_IDS.filter((id) => id !== 'maschera'))('does not wear in the course of a match (%s)', (id) => {
    vi.restoreAllMocks();
    const { patience: seconds } = PERSONAS[id];
    expect(seconds).toBeGreaterThanOrEqual(9);
    expect(seconds).toBeLessThanOrEqual(18);
    /** Share of 400 turns with a remark; most take about `usual` seconds, now and then one takes three times as long. */
    const told = (usual: number) => {
      const patience = seated(seconds);
      const turns = Array.from({ length: 400 }, () => {
        patience.turn();
        return sit(patience, usual * (Math.random() < 0.1 ? 3 : 0.6 + Math.random() * 0.8)).length > 0;
      });
      return turns.filter(Boolean).length / turns.length;
    };
    for (const usual of [seconds, 2 * seconds, 4 * seconds]) {
      expect(told(usual)).toBeGreaterThan(0.02);
      expect(told(usual)).toBeLessThan(0.15);
    }
    // Whoever plays briskly never hears of it
    expect(told(0.25 * seconds)).toBe(0);
  });
});
