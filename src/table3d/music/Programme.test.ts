import { describe, expect, it } from 'vitest';
import { seededRandom } from '../characters/sculpt/noise';
import { Programme } from './Programme';

const book = (...pages: Array<[name: string, forms: number, weight?: number]>) =>
  pages.flatMap(([name, forms, weight = 1]) => Array.from({ length: forms }, (_, form) => ({ name, form, opens: name === 'A', weight })));

const evening = (pages: ReturnType<typeof book>, seed: number, turns = 200) => {
  const programme = new Programme(pages, seededRandom(seed));
  return Array.from({ length: turns }, () => programme.next());
};

describe('Programme', () => {
  const pages = book(['A', 2], ['B', 3], ['C', 3], ['D', 5]);

  it.each([1, 2, 3])('plays two others before a name comes again, and not the form of it that was heard last (evening %i)', (seed) => {
    const last = new Map<string, number>();
    let before: string[] = [];
    for (const i of evening(pages, seed)) {
      const { name, form } = pages[i];
      expect(before).not.toContain(name);
      expect(form).not.toBe(last.get(name));
      last.set(name, form);
      before = [name, ...before].slice(0, 2);
    }
  });

  it('begins with a page that may be the first, not always with the same', () => {
    const first = Array.from({ length: 30 }, (_, seed) => pages[evening(pages, seed, 1)[0]]);
    expect(first.every(({ opens }) => opens)).toBe(true);
    expect(new Set(first.map(({ form }) => form)).size).toBe(2);
  });

  it('comes back to a page late, and forgets none', () => {
    const played = evening(pages, 5);
    const gaps = played.flatMap((page, i) => {
      const next = played.indexOf(page, i + 1);
      return next < 0 ? [] : [next - i];
    });
    expect(gaps.reduce((a, b) => a + b) / gaps.length).toBeGreaterThan(10);
    expect(Math.max(...gaps)).toBeLessThan(3 * pages.length);
    // In the first quarter of an hour most of the book is heard
    expect(new Set(played.slice(0, 16)).size).toBeGreaterThan(10);
  });

  it.each([1, 2, 3, 4])('plays most of the book before a page comes back (evening %i)', (seed) => {
    const large = book(['A', 5], ['B', 4], ['C', 4], ['D', 3], ['E', 2]);
    const played = evening(large, seed);
    const gaps = played.flatMap((page, i) => {
      const next = played.indexOf(page, i + 1);
      return next < 0 ? [] : [next - i];
    });
    expect(Math.min(...gaps)).toBeGreaterThan(0.65 * large.length);
  });

  it('plays what weighs more more often', () => {
    const uneven = book(['A', 2], ['B', 2, 2], ['C', 2], ['D', 2]);
    const count = (name: string) => evening(uneven, 9, 400).filter((i) => uneven[i].name === name).length;
    expect(count('B')).toBeGreaterThan(1.3 * count('C'));
  });

  it('makes do with a small book', () => {
    expect(evening(book(['A', 1]), 1, 3)).toEqual([0, 0, 0]);
    expect(evening(book(['A', 1], ['B', 1]), 1, 4)).toEqual([0, 1, 0, 1]);
  });
});
