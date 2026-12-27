import { describe, expect, it } from 'vitest';
import { seededRandom } from '../characters/sculpt/noise';
import { LINES } from '../director/lines';
import { hasVowel, lipsAt, readLips } from './lips';

const RATE = 24000;
const random = seededRandom(3);
const silence = () => 0;
/** A vowel, roughly: a voice of 160 Hz whose overtones are strongest around the formants given. */
const vowel = (loud: number, ...formants: Array<[hz: number, strength: number]>) => (t: number) => {
  let x = 0;
  for (let n = 1; n <= 24; n++) {
    const f = 160 * n;
    for (const [hz, strength] of formants) x += strength * Math.exp(-(((f - hz) / 130) ** 2)) * Math.sin(2 * Math.PI * f * t);
  }
  return loud * 0.3 * x;
};
const A = (loud: number) => vowel(loud, [800, 1], [1300, 0.5], [2600, 0.2]);
const U = (loud: number) => vowel(loud, [320, 1], [700, 0.1]);
/** Noise without its lower part, as loud as the vowels. */
const hiss = (loud: number) => {
  let before = 0;
  return () => {
    const now = random() * 2 - 1, x = now - before;
    before = now;
    return loud * 0.35 * x;
  };
};
/** One after the other, 0.3 s each. */
const clip = (...sounds: Array<(t: number) => number>) =>
  Float32Array.from({ length: sounds.length * 0.3 * RATE }, (_, i) => sounds[Math.floor(i / (0.3 * RATE))](i / RATE));
/** The mouth in the middle of each of them. */
const mouths = (samples: Float32Array) => {
  const track = readLips(samples, RATE);
  return Array.from({ length: Math.round(samples.length / RATE / 0.3) }, (_, i) => lipsAt(track, 0.15 + 0.3 * i));
};

describe('lips', () => {
  it('open with the loudness of the voice, and shut in the pauses', () => {
    const [loud, pause, quiet] = mouths(clip(A(1), silence, A(0.4)));
    expect(loud.open).toBeGreaterThan(0.8);
    expect(pause.open).toBeLessThan(0.02);
    expect(quiet.open).toBeGreaterThan(0.1);
    expect(quiet.open).toBeLessThan(0.6 * loud.open);
  });

  it('move the same for a voice that was recorded more quietly', () => {
    const [a] = mouths(clip(A(1), silence)), [b] = mouths(clip(A(0.05), silence));
    expect(b.open).toBeCloseTo(a.open, 2);
  });

  it('stay nearly shut for an s, however loud it is', () => {
    const [a, s] = mouths(clip(A(1), hiss(1), A(1)));
    expect(a.open).toBeGreaterThan(0.8);
    expect(s.open).toBeLessThan(0.25);
    expect(s.round).toBe(0);
  });

  it('are round for a u, not for an a', () => {
    const [u, a, pause] = mouths(clip(U(1), A(1), silence));
    expect(u.round).toBeGreaterThan(0.4);
    expect(a.round).toBeLessThan(0.1);
    expect(pause.round).toBe(0);
  });

  it('stay shut for a hum, which sounds like an o, and stir a little', () => {
    const hum = clip(U(1), silence);
    const [open] = mouths(hum), shut = lipsAt(readLips(hum, RATE, true), 0.15);
    expect(shut.open).toBeLessThan(0.3 * open.open);
    expect(shut.open).toBeGreaterThan(0);
    expect(shut.round).toBeLessThan(0.3 * open.round);
  });

  it('open for a word, not for a hum, a tut or a growl', () => {
    expect(['Hmmm…', 'Mm-hm.', 'Mh-mh!', 'Hmpf!', 'Mpf!', 'Grrrr!', 'Ssss!', 'Mmm-mm-mmm…'].filter(hasVowel)).toEqual([]);
    expect(['Ha ha!', 'Fiuu…', 'Phew!', 'È lui.', 'Uh-oh…'].every(hasVowel)).toBe(true);
    const lines = Object.values(LINES).flatMap((books) => Object.values(books).flatMap((book) => Object.values(book).flat()));
    expect(lines.filter((text) => !hasVowel(text))).toEqual([]);
  });

  it('do not move for silence, and are shut before and after the clip', () => {
    const quiet = readLips(new Float32Array(RATE), RATE);
    expect(Math.max(...quiet.open, ...quiet.round)).toBe(0);
    const track = readLips(clip(A(1)), RATE);
    for (const sec of [-1, -0.02, 0.4, 9]) expect(lipsAt(track, sec)).toEqual({ open: 0, round: 0 });
    expect(lipsAt(readLips(new Float32Array(0), RATE), 0).open).toBe(0);
  });
});
