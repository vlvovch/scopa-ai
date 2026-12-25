import { describe, expect, it } from 'vitest';
import type { Clip } from './pose';
import { Repertoire } from './Repertoire';

const clip = (length: number): Clip => ({ length, keys: [{ at: 0 }] });
const [a, b, c, quiet] = [1, 2, 3, 4].map(clip);

describe('Repertoire', () => {
  it('never does the same twice in a row, and does everything', () => {
    const repertoire = new Repertoire({ capture: [a, b, c] });
    const done = Array.from({ length: 60 }, () => repertoire.choose('capture'));
    done.forEach((one, i) => expect(one).not.toBe(done[i - 1]));
    expect(new Set(done).size).toBe(3);
  });

  it('prefers what is the figure’s own, and lets a single one take turns with the quiet ones', () => {
    const repertoire = new Repertoire({ capture: a, oppCapture: [b] }, { capture: c, oppCapture: c, scopa: c }, { capture: [quiet], oppCapture: [quiet] });
    expect(repertoire.takes('capture')).toEqual([a, quiet]);
    expect(repertoire.takes('oppCapture')).toEqual([b]);
    expect(repertoire.takes('scopa')).toEqual([c]);
    expect(repertoire.choose('greet')).toBeNull();
  });

  it('repeats the only one there is', () => {
    const repertoire = new Repertoire({ scopa: a });
    expect([repertoire.choose('scopa'), repertoire.choose('scopa')]).toEqual([a, a]);
  });
});
