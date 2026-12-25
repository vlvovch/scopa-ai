import { describe, expect, it } from 'vitest';
import type { TableEvent } from '../contract';
import { Fortune, moodOf } from './Fortune';
import { PERSONAS } from './personas';
import { Restraint } from './Restraint';

const turn: TableEvent = { type: 'turn', seat: 'human' };
const capture = (seat: 'human' | 'cpu'): TableEvent => ({ type: 'capture', seat, cards: [], value: 0.5 });

describe('Fortune', () => {
  it('sours with every bad move in a row, and recovers', () => {
    const fortune = new Fortune();
    const steps = Array.from({ length: 4 }, () => {
      const before = fortune.value;
      fortune.read([capture('human')], 0.8);
      return before - fortune.value;
    });
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(fortune.value).toBeLessThan(-0.4);
    for (let i = 0; i < 12; i++) fortune.read([turn], 0.8);
    expect(fortune.value).toBeCloseTo(0, 1);
  });

  it('stays within its limits and is mostly forgiven in a new round', () => {
    const fortune = new Fortune();
    for (let i = 0; i < 30; i++) fortune.read([{ type: 'scopa', seat: 'cpu' }], 0.9);
    expect(fortune.value).toBe(1);
    fortune.ease();
    expect(fortune.value).toBeLessThan(0.5);
  });
});

describe('moodOf', () => {
  it('shows more the stronger the feeling, and ends in what suits the persona', () => {
    const { sensitivity, temper } = PERSONAS.furbo;
    expect(moodOf(0, 0, sensitivity, temper).mood).toBe('neutral');
    const uneasy = moodOf(0, -0.25, sensitivity, temper);
    const sour = moodOf(-0.3, -0.9, sensitivity, temper);
    expect(uneasy.mood).toBe('worried');
    expect(uneasy.strength).toBeLessThan(1);
    expect(sour.mood).toBe(temper.losing);
    expect(moodOf(0.3, 0.9, sensitivity, temper).mood).toBe(temper.winning);
  });
});

describe('Restraint', () => {
  it('always shows the first, then leaves some out, but never two in a row for long', () => {
    const restraint = new Restraint();
    expect(restraint.allows('oppCapture', 0)).toBe(true);
    expect(restraint.allows('oppCapture', 0.3)).toBe(false);
    expect(restraint.allows('oppCapture', 0.3)).toBe(true);
  });

  it('never holds back what matters', () => {
    const restraint = new Restraint();
    for (let i = 0; i < 5; i++) for (const act of ['scopa', 'robbedDespair', 'oppSetteBello'] as const) expect(restraint.allows(act, 0)).toBe(true);
  });

  it('shows most robberies, for they are what hurts', () => {
    const restraint = new Restraint();
    let seed = 5;
    const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const shown = Array.from({ length: 400 }, () => restraint.allows('robbed', roll())).filter(Boolean).length / 400;
    expect(shown).toBeGreaterThan(0.7);
    expect(shown).toBeLessThan(0.9);
  });
});
