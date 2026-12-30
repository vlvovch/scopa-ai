// What ships in packs/: whether the player can do with it what it takes for
// granted. The packs are made by scripts/music/build.ts.
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PERSONA_IDS } from '../contract';
import { clipBytes } from '../sound/adpcm';
import { AUDIBLE, MOST } from './Band';
import { MOST_BYTES, MOST_TONES, type Page, RATE, readMusic } from './pack';

const AGAIN = 'Make the music again: scripts/music/README.md says how.';
const PACKS = resolve(__dirname, 'packs');
const files = readdirSync(PACKS).filter((file) => file.endsWith('.music'));

it('everybody has music, and nobody else', () => {
  expect(files.sort(), AGAIN).toEqual(PERSONA_IDS.map((id) => `${id}.music`).sort());
});

describe.each(files)('%s', (file) => {
  const bytes = new Uint8Array(readFileSync(resolve(PACKS, file)));
  const { persona, made, parts, manners, tones, pages } = readMusic(bytes.slice().buffer);

  it('is the music it is named after, meant to ship, and small', () => {
    expect(`${persona}.music`).toBe(file);
    expect(made, AGAIN).not.toBe('placeholder');
    expect(tones.reduce((sum, { length }) => sum + clipBytes(length), 0)).toBeLessThanOrEqual(MOST_TONES);
    expect(bytes.length).toBeLessThanOrEqual(MOST_BYTES);
  });

  it('is enough for an evening: seven minutes without the rests, four names with two forms or more, one to begin with', () => {
    expect(pages.reduce((sum, { seconds }) => sum + seconds, 0)).toBeGreaterThan(7 * 60);
    const names = new Set(pages.map(({ name }) => name));
    expect(names.size).toBeGreaterThanOrEqual(4);
    for (const name of names) expect(new Set(pages.filter((page) => page.name === name).map(({ form }) => form)).size, name).toBeGreaterThanOrEqual(2);
    expect(pages.some(({ opens }) => opens)).toBe(true);
  });

  it('leaves air between the pages, and begins none with a silence', () => {
    for (const { notes, rest: [least, most], seconds } of pages) {
      expect(least).toBeGreaterThanOrEqual(0.5);
      expect(most).toBeLessThan(30);
      expect(notes[0].at).toBeLessThan(2);
      expect(notes[notes.length - 1].at).toBeLessThan(seconds);
    }
  });

  it('is music for the background: twelve notes at once at most', () => {
    for (const { name, form, notes } of pages) {
      // Until they are let go, or stopped for another
      const spans = notes.map(({ at, held, stop }) => [at, at + Math.min(held, stop?.at ?? Infinity)]);
      const most = Math.max(...spans.map(([at]) => spans.filter(([from, to]) => from <= at && to > at + 0.01).length));
      expect(most, `${name}${form}`).toBeLessThanOrEqual(12);
    }
  });

  it('is never too much for the player, not even where one page rings into the next', () => {
    /** So many notes of a page the player counts (Band.ts) at that second of it. */
    const ringing = ({ notes }: Page, now: number) => notes.filter(({ at, held, tone, manner, cents, loud, stop }) => {
      const t = now - at, speed = 2 ** (cents / 1200), { loop, tau, half, length } = tones[tone], { release } = manners[manner];
      const second = (half ? RATE / 2 : RATE) * speed;
      if (t < 0 || t >= (stop?.at ?? Infinity) || (!loop && t >= length / second)) return false;
      const dying = loop && tau ? (Math.max(0, t - loop[0] / second) * speed) / tau : 0;
      return loud * Math.exp(-dying - (release ? Math.max(0, t - held) / release : 0)) > AUDIBLE;
    }).length;
    for (const page of pages) {
      const own = page.notes.map(({ at }) => ringing(page, at));
      expect(Math.max(...own), `${page.name}${page.form}`).toBeLessThanOrEqual(MOST);
      for (const before of pages.filter(({ name }) => name !== page.name)) {
        const pause = before.seconds + Math.max(before.rest[0], page.needs);
        const both = page.notes.map(({ at }, i) => own[i] + ringing(before, pause + at));
        expect(Math.max(...both), `${before.name}${before.form} and ${page.name}${page.form}`).toBeLessThanOrEqual(MOST);
      }
    }
  });

  it('ends every page: nothing is cut off when its last bar is over', () => {
    for (const { name, form, notes, seconds } of pages) {
      expect(notes.length, `${name}${form}`).toBeGreaterThan(5);
      expect(Math.max(...notes.map(({ at, held }) => at + held)), `${name}${form}`).toBeLessThan(seconds + 0.5);
    }
  });

  it('uses all that is loaded, and no factor that would overdrive the loudspeaker', () => {
    const played = pages.flatMap(({ notes }) => notes);
    expect(new Set(played.map(({ tone }) => tone)).size).toBe(tones.length);
    expect(new Set(played.map(({ manner }) => manner)).size).toBe(manners.length);
    for (const { gain } of parts) expect(gain).toBeLessThan(4);
  });
});
