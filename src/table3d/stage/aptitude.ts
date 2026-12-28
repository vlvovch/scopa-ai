// Which level 'auto' means on this device. What the browser tells is a first
// guess and no more (quality.ts): of two phones with eight cores one takes five
// times as long for a picture as the other. So two others are asked:
//
// - the chip itself, while the first table is there but still dark
//   (TableEngine.ts): how long it takes for a picture at medium;
// - the match, which has the last word: the governor may have had to do without
//   so much that a table made for a lower level would have looked better.
//
// The answer is kept on this device, and is worth nothing for another chip.

import { storage } from '../../platform/storage';
import type { QualityLevel } from '../contract';

/** Not one of the settings: it is no choice of the player's. */
const KEY = 'table3d-aptitude';
/** Then all is found out anew: a hot day, a power saver, a browser that was slow shall not count for ever. */
const DAYS = 30;
const LEVELS: readonly unknown[] = ['low', 'medium', 'high'];

export interface Aptitude {
  /** What this was found out about (chip.ts). */
  chip: string;
  /** What 'auto' begins with. */
  level: QualityLevel;
  /** What a picture at medium takes the chip, in milliseconds; null if a match has shown it. */
  ms: number | null;
  /** Milliseconds since 1970. */
  at: number;
}

let chip = '';
let found: Aptitude | null = null;

function read(name: string): Aptitude | null {
  try {
    const kept = JSON.parse(storage.get(KEY) ?? 'null') as Aptitude | null;
    const fits = kept?.chip === name && LEVELS.includes(kept.level) && Math.abs(Date.now() - kept.at) < DAYS * 86_400_000;
    return fits ? kept : null;
  } catch {
    return null;
  }
}

/** The chip that is going to draw: from now on `known` is about this one. */
export function meet(name: string): void {
  // Where nothing can be kept, it is known at least as long as the page is open
  if (found?.chip !== name) found = read(name);
  chip = name;
}

export const known = (): Aptitude | null => found;

export function learn(level: QualityLevel, ms: number | null = null): void {
  found = { chip, level, ms, at: Date.now() };
  try {
    storage.set(KEY, JSON.stringify(found));
  } catch {
    // Found out again with the next visit
  }
}

// -- asking the chip ----------------------------------------------------------

/**
 * So many milliseconds a picture at medium may take: for a device whose table was
 * made for low, to get a better one, and for one that has medium already, to keep
 * it. Tried with the governor on made-up phones: up to 22 it draws 45 to 60 sharp
 * pictures a second, from 32 on it draws fewer pixels than low, or only 30 a second.
 * In between a device keeps what it was taken for.
 */
const MAY_TAKE = { low: 22, medium: 32 };
/**
 * What is drawn to find out has medium's pixels, samples and glow, but no opponent,
 * and a table made for low has fewer triangles and a simpler light, too. So many
 * times longer takes the whole picture of medium: 1.6 to 2 times and 1.3 to 1.5
 * times on an Apple M4, by the opponent.
 */
const WHOLE = { low: 1.8, medium: 1.4 };

let asked = false;

/** Whether the chip is to be asked. Again with every visit if it was too slow: perhaps the page was busy, or the phone was hot. */
export const isOpen = (): boolean => found === null || (found.level === 'low' && found.ms !== null && !asked);

/** Asks the chip, and remembers the answer if there is one. `draw` draws a table that was `made` for that level as at medium, without the opponent. */
export async function examine(made: keyof typeof MAY_TAKE, draw: () => void, caughtUp: () => Promise<void>, gone: () => boolean): Promise<void> {
  const whole = WHOLE[made], most = MAY_TAKE[made];
  const ms = await clock(draw, caughtUp, gone, most / whole);
  if (ms === null) return;
  asked = true;
  learn(ms * whole <= most ? 'medium' : 'low', ms * whole);
}

/** Milliseconds: for all of it at most, after the first picture, which may take longer; and two in a row that take more than `slow` are enough. */
const CLOCK = { first: 600, most: 250, slow: 100 };
/** So many in a row tell, and only if they take so long together: the browser is some milliseconds late to say that one is done. */
const RUN = { pictures: 4, ms: 40 };
/** A quick chip is given several at once, about as many as it can do in this time (ms), or it would have to wait for the page. */
const AT_ONCE = { ms: 15, most: 8 };

/**
 * Milliseconds for one picture, on a chip that has no rest. After a rest it takes
 * up to eight times as long, for it runs at a low speed then: so the next picture
 * is always waiting already, and the best run counts. It is over as soon as a run
 * is quick `enough`. Null if that cannot be told: too few pictures, nobody looks
 * at the page, or the graphics context is `gone`.
 */
export async function clock(draw: () => void, caughtUp: () => Promise<void>, gone: () => boolean, enough: number): Promise<number | null> {
  const ask = (pictures: number) => {
    for (let i = 0; i < pictures; i++) draw();
    const done = caughtUp();
    // Whoever has stopped waiting does not want to hear of it any more
    done.catch(() => undefined);
    return { pictures, done };
  };
  try {
    const begun = performance.now();
    // Textures, and what the driver makes for a new target, come with the first, which does not count
    await ask(1).done;
    const seen = [{ at: performance.now(), pictures: 0 }], [start] = seen;
    if (gone() || start.at - begun > CLOCK.first) return null;
    let best = Infinity, each = 1, waiting = ask(1);
    for (;;) {
      const next = ask(each);
      await waiting.done;
      if (gone()) return null;
      const [before, last] = seen.slice(-2), now = { at: performance.now(), pictures: seen[seen.length - 1].pictures + waiting.pictures };
      seen.push(now);
      waiting = next;
      // One alone may be late because the page was busy
      if (last && Math.min(now.at - last.at, last.at - before.at) > CLOCK.slow) return (now.at - before.at) / (now.pictures - before.pictures);
      const run = seen.filter(({ at, pictures }) => now.at - at >= RUN.ms && now.pictures - pictures >= RUN.pictures).pop();
      if (run) best = Math.min(best, (now.at - run.at) / (now.pictures - run.pictures));
      if (best <= enough || now.at - start.at > CLOCK.most) return best < Infinity ? best : null;
      each = Math.max(1, Math.min(AT_ONCE.most, Math.floor((AT_ONCE.ms * now.pictures) / (now.at - start.at))));
    }
  } catch {
    return null;
  }
}
