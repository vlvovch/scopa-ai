import { describe, expect, it } from 'vitest';
import type { Act, Feeling } from '../contract';
import { ACTS as ESPERTO } from './esperto/feelings';
import { CLIPS as FURBO } from './furbo/clips';
import { ACTS as MASCHERA } from './maschera/feelings';
import { FEELINGS } from './rig/feelings';
import { HANDS } from './rig/pose';
import { asList, type Takes } from './rig/Repertoire';
import { ACTS as SCIMMIETTA } from './scimmietta/feelings';

const FIGURES: Array<[string, Partial<Record<Act, Takes>>]> = [['furbo', FURBO], ['scimmietta', SCIMMIETTA], ['esperto', ESPERTO], ['maschera', MASCHERA]];

describe('the figures’ own performances', () => {
  it.each(FIGURES)('%s has one for every feeling', (_, acts) => {
    for (const feeling of Object.keys(FEELINGS) as Feeling[]) expect(acts[feeling], feeling).toBeDefined();
  });

  it.each(FIGURES)('%s keeps the keys in order and inside the length', (_, acts) => {
    for (const [act, takes] of Object.entries(acts)) {
      for (const { keys, length } of asList(takes)) {
        const times = keys.map(({ at }) => at);
        expect(times[0], act).toBe(0);
        expect([...times].sort((a, b) => a - b), act).toEqual(times);
        expect(times[times.length - 1], act).toBeLessThan(length);
      }
    }
  });
});

describe('the shared feelings', () => {
  it('keep the hands off head and chest, which differ from android to android', () => {
    const near = [HANDS.kiss, HANDS.temples, HANDS.face, HANDS.chin, HANDS.cheek, HANDS.heart, HANDS.clap];
    for (const [feeling, takes] of Object.entries(FEELINGS)) {
      for (const { free, hold, both } of asList(takes).flatMap(({ keys }) => [...keys])) {
        for (const hand of [free, hold, both]) {
          if (!hand) continue;
          expect(hand.frame, feeling).not.toBe('head');
          expect(near, feeling).not.toContain(hand);
        }
      }
    }
  });
});
