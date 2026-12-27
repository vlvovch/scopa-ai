// What ships as src/table3d/sound/cards.pack: whether every sound is there, and
// begins, ends and loops as the engine takes for granted.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { keyOf, MOST_BYTES, RATE, readKit, SOUND_NAMES, VARIANTS } from '../../src/table3d/sound/kit';

const AGAIN = 'Make the sounds again: scripts/sounds/README.md says how.';
const bytes = new Uint8Array(readFileSync(resolve(__dirname, '../../src/table3d/sound/cards.pack')));
const kit = readKit(bytes.slice().buffer);
const clips = [...kit.variants].flatMap(([key, count]) => Array.from({ length: count }, (_, i) => ({ key, i, ...kit.clip(key, i) })));

const peakOf = (x: Float32Array) => x.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
const energy = (x: Float32Array) => x.reduce((sum, v) => sum + v * v, 0);
const largestStep = (x: Float32Array) => x.reduce((most, v, i) => (i ? Math.max(most, Math.abs(v - x[i - 1])) : most), 0);

describe('the sounds of the cards', () => {
  it('are all there, in enough variants, and small', () => {
    const missing = SOUND_NAMES.filter((name) => (kit.variants.get(keyOf(name, 'cloth')) ?? 0) < VARIANTS[name]);
    expect(missing, AGAIN).toEqual([]);
    expect(kit.made).not.toBe('placeholder');
    expect(bytes.length).toBeLessThanOrEqual(MOST_BYTES);
  });

  describe.each(clips.map((clip) => [`${clip.key} ${clip.i}`, clip] as const))('%s', (_, { key, samples, at }) => {
    const peak = peakOf(samples);

    it('is neither faint nor too loud, and has no DC', () => {
      expect(peak).toBeGreaterThan(0.1);
      expect(peak).toBeLessThan(0.8);
      expect(Math.abs(samples.reduce((sum, v) => sum + v, 0) / samples.length)).toBeLessThan(0.002 * peak);
    });

    if (key.startsWith('rub')) {
      it('loops without a click', () => {
        expect(Math.abs(samples[0] - samples[samples.length - 1])).toBeLessThanOrEqual(largestStep(samples));
      });
      return;
    }

    it('begins and ends in silence', () => {
      expect(Math.abs(samples[0])).toBeLessThan(0.004 * peak);
      expect(Math.abs(samples[samples.length - 1])).toBeLessThan(0.004 * peak);
    });

    // The broom comes nearer
    if (key === 'broom') return;
    it('is heard within three milliseconds', () => {
      expect(samples.findIndex((v) => Math.abs(v) >= peak / 10) / RATE).toBeLessThan(0.003);
    });

    if (key === 'square') {
      it('knows when it is tapped on the table', () => {
        const span = 0.01 * RATE, tap = Math.round(at * RATE);
        expect(energy(samples.subarray(tap, tap + span))).toBeGreaterThan(5 * energy(samples.subarray(tap - span, tap)));
      });
    } else {
      it('touches when it begins', () => expect(at).toBe(0));
    }
  });
});
