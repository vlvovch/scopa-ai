import { describe, expect, it } from 'vitest';
import { encodeClip } from '../sound/adpcm';
import { type MusicToPack, type Page, RATE, readMusic, type Tone, writeMusic } from './pack';
import { doubled } from './tones';

const wave = Float32Array.from({ length: 400 }, (_, i) => 0.7 * Math.sin((2 * Math.PI * i) / 40));
const tone = (more: Partial<Tone> = {}) => ({ length: 400, half: false, loop: [80, 200] as const, tau: 1.2, gain: 0.4, code: encodeClip(wave), ...more });
const page = (name: string, notes: Page['notes']): Page => ({ name, form: 0, opens: true, weight: 1, needs: 0, rest: [2, 5], seconds: 12.5, notes });

const NOTES: Page['notes'] = [
  { at: 0.012, held: 1.5, tone: 0, manner: 0, cents: -204, loud: 0.5, cutoff: 1800 },
  { at: 0.012, held: 0.8, tone: 1, manner: 1, cents: 300, loud: 0.02, cutoff: 21000, stop: { at: 0.091, fade: 0.022 } },
  { at: 21.7315, held: 3, tone: 0, manner: 1, cents: 0, loud: 1, cutoff: 500, bend: [[0, -100], [0.25, 12]], swell: [[0, -8], [1.2, 0], [3, -12.25]] },
];
const music: MusicToPack = {
  persona: 'furbo', made: 'test', echo: 2,
  parts: [{ name: 'guitar', gain: 1.1, wet: 1, motor: null }, { name: 'organ', gain: 0.6, wet: 1.3, motor: [5.3, 0.1] }],
  manners: [{ part: 0, pan: -0.25, attack: 0, release: 0.07 }, { part: 1, pan: 0.3, attack: 0.02, release: null }],
  tones: [tone(), tone({ half: true, loop: null, tau: 0 })],
  pages: [page('A', NOTES), page('B', NOTES.slice(0, 1))],
};
const pack = writeMusic(music);
const data = () => pack.slice().buffer;

describe('a pack of music', () => {
  it('gives back what was put in, as finely as anybody hears', () => {
    const got = readMusic(data());
    expect(got).toMatchObject({ persona: 'furbo', made: 'test', echo: 2, parts: music.parts, manners: music.manners });
    expect(got.tones[0]).toMatchObject({ length: 400, half: false, loop: [80, 200], tau: 1.2, gain: 0.4 });
    expect(got.tones[1]).toMatchObject({ half: true, loop: null, tau: 0 });
    expect(got.pages.map(({ name, form, opens, weight, needs, rest, seconds }) => ({ name, form, opens, weight, needs, rest, seconds })))
      .toEqual(['A', 'B'].map((name) => ({ name, form: 0, opens: true, weight: 1, needs: 0, rest: [2, 5], seconds: 12.5 })));
    const [{ notes }] = got.pages;
    expect(notes).toHaveLength(3);
    notes.forEach((note, i) => {
      const { at, held, loud, cutoff, stop, ...exactly } = NOTES[i];
      expect(note).toMatchObject(exactly);
      expect(note.at).toBeCloseTo(at, 3);
      expect(note.held).toBeCloseTo(held, 3);
      // 0.1 dB, and a fifth of a semitone
      expect(Math.abs(20 * Math.log10(note.loud / loud))).toBeLessThanOrEqual(0.101);
      expect(Math.abs(12 * Math.log2(note.cutoff / cutoff))).toBeLessThan(0.2);
      if (stop) expect(note.stop).toEqual(stop);
    });
  });

  it('does not add up what is rounded: the last note is as punctual as the first', () => {
    const many = Array.from({ length: 900 }, (_, i) => ({ ...NOTES[0], at: i * 0.06271 }));
    const [{ notes }] = readMusic(writeMusic({ ...music, pages: [page('A', many)] }).slice().buffer).pages;
    expect(Math.max(...notes.map(({ at }, i) => Math.abs(at - many[i].at)))).toBeLessThan(0.0003);
  });

  it('refuses a note that does not fit into it, rather than play another one', () => {
    expect(() => writeMusic({ ...music, pages: [page('A', [{ ...NOTES[0], at: 40 }])] })).toThrow(/time between/);
    expect(() => writeMusic({ ...music, pages: [page('A', [{ ...NOTES[0], tone: 256 }])] })).toThrow(/tone/);
  });

  it.each([
    ['a page of the game', new TextEncoder().encode('<!doctype html><html></html>').buffer],
    ['a pack that was cut off', data().slice(0, pack.length - 30)],
    ['nothing', new ArrayBuffer(0)],
    ['a note for an instrument that is not there', writeMusic({ ...music, pages: [page('A', [{ ...NOTES[0], tone: 2 }])] }).slice().buffer],
    ['a page without music', writeMusic({ ...music, pages: [page('A', [])] }).slice().buffer],
    ['a loop that ends after its tone', writeMusic({ ...music, tones: [tone({ loop: [80, 401] }), tone()] }).slice().buffer],
  ])('refuses %s', (_, bytes) => {
    expect(() => readMusic(bytes as ArrayBuffer)).toThrow();
  });
});

describe('a tone at half the rate', () => {
  const PERIOD = 25;
  const at = (i: number) => Math.sin((2 * Math.PI * i) / PERIOD);

  it('has the samples between, and goes round without a seam', () => {
    const half = Float32Array.from({ length: 203 }, (_, i) => at(i));
    const whole = doubled(half, [100, 200]);
    expect(whole).toHaveLength(403);
    // Its beginning is no part of the wave: there is silence before it
    for (let i = 30; i < whole.length; i++) expect(whole[i]).toBeCloseTo(at(i / 2), 2);
  });

  it('may go round from its very beginning', () => {
    const whole = doubled(Float32Array.from({ length: 101 }, (_, i) => at(i)), [0, 100]);
    for (let i = 0; i < whole.length; i++) expect(whole[i]).toBeCloseTo(at(i / 2), 2);
  });

  it('is ready for the RATE of the others', () => expect(RATE).toBe(32000));
});
