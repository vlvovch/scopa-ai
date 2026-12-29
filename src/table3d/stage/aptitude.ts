// Whether 'auto' means low or medium on this phone or tablet. What the browser tells
// is a first guess and no more (quality.ts): of two phones with eight cores one
// takes five times as long for a picture as the other. So the chip itself is asked,
// while the first table is there but still dark (TableEngine.ts): how long it takes
// for a picture at medium.
//
// The answer is kept on this device, and is worth nothing for another chip. What
// happens in a match does not change it: whoever is slow for some seconds because
// of something else shall not have the lower level for that, and up to MAY_TAKE
// medium is the better picture on a hot phone, too.

import { storage } from '../../platform/storage';
import type { QualityLevel } from '../contract';

/** Not one of the settings: it is no choice of the player's. */
const KEY = 'table3d-aptitude-2';
/** Then it is found out anew: the browser or its driver may be another one. */
const DAYS = 30;
const LEVELS: readonly unknown[] = ['low', 'medium'];

export interface Aptitude {
  /** What this was found out about (chip.ts). */
  chip: string;
  /** What 'auto' begins with. */
  level: Exclude<QualityLevel, 'high'>;
  /** What a picture at medium takes the chip, in milliseconds. For 'medium' it is no more than that: the chip was not heard out. */
  ms: number;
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

export function learn(level: Aptitude['level'], ms: number): void {
  found = { chip, level, ms, at: Date.now() };
  try {
    storage.set(KEY, JSON.stringify(found));
  } catch {
    // Found out again with the next visit
  }
}

// -- asking the chip ----------------------------------------------------------

// Whoever changes one of these gives KEY another name: what the old ones said is kept

/**
 * So many milliseconds a picture at medium may take: then the phone draws as many a
 * second as at low, and still does, as sharp as low, once heat has made its chip 1.3
 * times slower. Tried with the governor on made-up phones: with 120 pictures a second
 * that goes up to 12.5, with 60 up to 15 or, if it gets hotter still, 12, with 90 up to 16.
 */
const MAY_TAKE = 12;
/**
 * What is drawn to find out has medium's pixels, samples and glow, but no opponent,
 * and a table made for low has a simpler light, too. So many times longer takes the
 * whole picture of medium with Furbo, who is as much work as any. Tried on an Apple M4
 * that had to draw every picture five times over, and so was about as slow as a phone
 * that can just do it; on one that is slower still the answer is up to 15 % too low.
 */
const WHOLE = { low: 1.8, medium: 1.7 };

let asked = false;

/** Whether the chip is to be asked. Again with every visit if it was too slow: perhaps the page was busy, or the phone was hot. */
export const isOpen = (): boolean => found === null || (found.level === 'low' && !asked);

/** Asks the chip, and remembers the answer if there is one. `draw` draws a table that was `made` for that level as at medium, without the opponent. */
export async function examine(made: Aptitude['level'], draw: () => void, caughtUp: () => Promise<void>, gone: () => boolean): Promise<void> {
  const whole = WHOLE[made];
  const ms = await clock(draw, caughtUp, gone, MAY_TAKE / whole);
  if (ms === null) return;
  asked = true;
  learn(ms * whole <= MAY_TAKE ? 'medium' : 'low', ms * whole);
}

/**
 * Milliseconds: the first picture may take longer; all the others together take no
 * more than `most`. Of a wait only `each` counts: if it was the page that was busy
 * there is time enough left for the chip.
 */
const CLOCK = { first: 600, most: 250, each: 50 };
/** So many in a row tell, and only if they take so long together: the browser is some milliseconds late to say that one is done. */
const RUN = { pictures: 4, ms: 40 };
/** A quick chip is given several at once, about as many as it can do in this time (ms), or it would have to wait for the page. */
const AT_ONCE = { ms: 15, most: 8 };

/**
 * Milliseconds for one picture, on a chip that has no rest. After a rest it takes
 * up to eight times as long, for it runs at a low speed then: so the next picture
 * is always waiting already, and the best run counts. It is over as soon as a run
 * is quick `enough`. Null if that cannot be told: the first picture takes for ever,
 * nobody looks at the page, or the graphics context is `gone`.
 */
async function clock(draw: () => void, caughtUp: () => Promise<void>, gone: () => boolean, enough: number): Promise<number | null> {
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
    let best = Infinity, spent = 0, atOnce = 1, waiting = ask(1);
    for (;;) {
      const next = ask(atOnce);
      await waiting.done;
      if (gone()) return null;
      const last = seen[seen.length - 1], now = { at: performance.now(), pictures: last.pictures + waiting.pictures };
      seen.push(now);
      waiting = next;
      spent += Math.min(CLOCK.each, now.at - last.at);
      const run = seen.filter(({ at, pictures }) => now.at - at >= RUN.ms && now.pictures - pictures >= RUN.pictures).pop();
      if (run) best = Math.min(best, (now.at - run.at) / (now.pictures - run.pictures));
      if (best <= enough || spent >= CLOCK.most) return best;
      atOnce = Math.max(1, Math.min(AT_ONCE.most, Math.floor((AT_ONCE.ms * now.pictures) / (now.at - start.at))));
    }
  } catch {
    return null;
  }
}
