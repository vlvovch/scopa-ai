import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Musing } from './Musing';

const STEP = 0.1;
const TALKATIVE = 0.5;
/** Seconds before the first remark of a turn, and between it and the second, with every pause as long as meant. */
const FIRST = 15;
const SECOND = 37.5;

const seated = (talkative = TALKATIVE) => {
  const musing = new Musing();
  musing.cast(talkative);
  return musing;
};
/** One of its turns, `seconds` of thinking long: when it said something. */
function turn(musing: Musing, seconds: number) {
  const remarks: number[] = [];
  musing.turn();
  for (let at = STEP; at <= seconds; at += STEP) {
    musing.pass(STEP);
    if (!musing.isDue) continue;
    remarks.push(at);
    musing.done();
  }
  return remarks;
}
/** Goes on until a turn in which it has something to say. */
function talkingTurn(musing: Musing, seconds: number) {
  for (let i = 0; i < 20; i++) {
    const remarks = turn(musing, seconds);
    if (remarks.length) return remarks;
  }
  throw new Error('never says a word');
}

describe('Musing', () => {
  beforeEach(() => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('says a word after a long pause, one more after a longer one, and that is all', () => {
    const remarks = talkingTurn(seated(), 600);
    expect(remarks).toHaveLength(2);
    expect(remarks[0]).toBeCloseTo(FIRST, 0);
    expect(remarks[1] - remarks[0]).toBeCloseTo(SECOND, 0);
  });

  it('never talks to itself while it only thinks for a few seconds', () => {
    vi.restoreAllMocks();
    for (const talkative of [0.3, 0.75]) {
      const musing = seated(talkative);
      for (let i = 0; i < 300; i++) expect(turn(musing, 8)).toEqual([]);
    }
  });

  it('passes most turns in silence, and never talks in two running', () => {
    vi.restoreAllMocks();
    const musing = seated();
    const talks = Array.from({ length: 300 }, () => turn(musing, 60).length > 0);
    expect(talks.some((talk, i) => talk && talks[i + 1])).toBe(false);
    expect(talks[0]).toBe(false);
    const share = talks.filter(Boolean).length / talks.length;
    expect(share).toBeGreaterThan(0.08);
    expect(share).toBeLessThan(0.25);
  });

  it('becomes quieter in the course of a match', () => {
    const musing = seated();
    const talks = Array.from({ length: 60 }, (_, i) => (turn(musing, 60).length ? i : -1)).filter((i) => i >= 0);
    const silences = talks.slice(1).map((at, i) => at - talks[i] - 1);
    silences.slice(1).forEach((n, i) => expect(n).toBeGreaterThanOrEqual(silences[i]));
    // Three, and one more every second time or so
    expect(silences[0]).toBe(4);
    expect(silences[silences.length - 1]).toBeGreaterThanOrEqual(8);
  });

  it('waits for its moment: held up, it speaks later and not at once', () => {
    const musing = seated();
    while (!musing.isDue) {
      musing.turn();
      musing.pass(FIRST + 1);
    }
    musing.hold(2);
    expect(musing.isDue).toBe(false);
    musing.pass(2.1);
    expect(musing.isDue).toBe(true);
  });

  it('never puts words in the mouth of a real person', () => {
    const musing = seated(0);
    for (let i = 0; i < 30; i++) expect(turn(musing, 300)).toEqual([]);
  });
});
