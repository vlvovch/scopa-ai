import { describe, expect, it } from 'vitest';
import { Sayings } from './Sayings';

const MINUTE = 60;
/** What is said of `options` when it is asked every minute, for so long. */
const every = (sayings: Sayings, options: string[], minutes: number, rest?: number) =>
  Array.from({ length: minutes }, (_, i) => sayings.choose(options, i * MINUTE, rest));

describe('Sayings', () => {
  it('has said everything once before it says anything again', () => {
    const said = every(new Sayings(), ['a', 'b', 'c', 'd'], 60).filter(Boolean);
    expect(new Set(said.slice(0, 4)).size).toBe(4);
  });

  it('lets a line rest, and longer every time', () => {
    const said = every(new Sayings(), ['mine'], 120);
    const at = said.flatMap((text, i) => (text ? [i] : []));
    expect(at.slice(0, 4)).toEqual([0, 8, 24, 48]);
    // But it does come back, in the longest of evenings
    expect(at).toEqual([0, 8, 24, 48, 78, 108]);
  });

  it('takes the one that was not said for the longest time', () => {
    const sayings = new Sayings();
    const [first, second] = [sayings.choose(['a', 'b'], 0), sayings.choose(['a', 'b'], 1)];
    expect(sayings.choose(['a', 'b'], 60 * MINUTE)).toBe(first);
    expect(sayings.choose(['a', 'b'], 61 * MINUTE)).toBe(second);
  });

  it('always has a word for the great moments, never the same twice in a row', () => {
    const said = every(new Sayings(), ['scopa!', 'scopa, scopa!'], 10, 0);
    expect(said).not.toContain(null);
    said.slice(1).forEach((text, i) => expect(text).not.toBe(said[i]));
    expect(every(new Sayings(), ['scopa!'], 3, 0)).toEqual(['scopa!', 'scopa!', 'scopa!']);
  });

  it('knows a line on whatever occasion it is said', () => {
    const sayings = new Sayings();
    sayings.choose(['still there?'], 0);
    expect(sayings.choose(['still there?', 'take your time'], 1)).toBe('take your time');
    expect(sayings.choose(['still there?', 'take your time'], 2)).toBeNull();
    expect(sayings.choose([], 3)).toBeNull();
  });
});
