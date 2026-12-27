import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeClip, encodeClip } from './adpcm';
import { type Clip, keyOf, MOST_BYTES, RATE, readKit, SOUND_NAMES, VARIANTS, writeKit } from './kit';

/** Something like a card: a crack that is there at once, and dies away. */
const tick = (length: number, seed: number): Float32Array => {
  let s = seed;
  return Float32Array.from({ length }, (_, i) => {
    s = (s * 16807) % 2147483647;
    return 0.85 * ((s / 2147483647) * 2 - 1) * Math.exp((-6 * i) / length);
  });
};
const decoded = (samples: Float32Array) => {
  const out = new Float32Array(samples.length);
  decodeClip(encodeClip(samples), out);
  return out;
};
const energy = (x: Float32Array) => x.reduce((sum, v) => sum + v * v, 0);

describe('a clip in the pack', () => {
  it('sounds as before, and begins at the very same moment', () => {
    const samples = tick(4410, 7);
    const out = decoded(samples);
    const noise = out.map((v, i) => v - samples[i]);
    // White noise is the hardest there is: whatever is duller comes out cleaner
    expect(10 * Math.log10(energy(samples) / energy(noise))).toBeGreaterThan(15);
    // The first millisecond has to be as strong as it was, or the card lands softly
    const first = (x: Float32Array) => energy(x.subarray(0, RATE / 1000));
    expect(first(out) / first(samples)).toBeGreaterThan(0.8);
  });

  it('keeps a loop without a seam', () => {
    const wave = Float32Array.from({ length: 4410 }, (_, i) => 0.6 * Math.sin((2 * Math.PI * 40 * i) / 4410));
    const out = decoded(wave);
    const step = Math.max(...wave.map((v, i) => Math.abs(v - wave[Math.max(0, i - 1)])));
    expect(Math.abs(out[0] - out[out.length - 1])).toBeLessThan(2 * step);
  });
});

describe('the pack', () => {
  const sounds: Record<string, Clip[]> = {
    flick: [{ samples: tick(300, 3), at: 0 }, { samples: tick(301, 5), at: 0 }],
    [keyOf('land', 'cloth')]: [{ samples: tick(900, 9), at: 0 }],
    square: [{ samples: tick(2000, 11), at: 0.02 }],
  };
  const pack = writeKit('test', sounds);
  const data = () => pack.slice().buffer;

  it('gives back what was put in', () => {
    const kit = readKit(data());
    expect(kit.made).toBe('test');
    expect([...kit.variants]).toEqual([['flick', 2], ['land.cloth', 1], ['square', 1]]);
    expect(kit.clip('flick', 1).samples).toHaveLength(301);
    expect(kit.clip('flick', 1).samples).toEqual(decoded(sounds.flick[1].samples));
    expect(kit.clip('square', 0).at).toBe(0.02);
  });

  it.each([
    ['a page of the game', new TextEncoder().encode('<!doctype html><html></html>').buffer],
    ['a pack that was cut off', data().slice(0, pack.length - 400)],
    ['nothing', new ArrayBuffer(0)],
  ])('refuses %s', (_, bytes) => {
    expect(() => readKit(bytes as ArrayBuffer)).toThrow();
  });
});

// If this fails after a change of the sounds: scripts/sounds/build.ts makes the pack again
describe('cards.pack', () => {
  const file = readFileSync(new URL('./cards.pack', import.meta.url));
  const kit = readKit(new Uint8Array(file).buffer);

  it('is small', () => {
    expect(file.length).toBeLessThan(MOST_BYTES);
  });

  it.each(SOUND_NAMES)('has enough different sounds for %s, and they begin at once', (name) => {
    const key = keyOf(name, 'cloth');
    expect(kit.variants.get(key)).toBeGreaterThanOrEqual(VARIANTS[name]);
    for (let i = 0; i < kit.variants.get(key)!; i++) {
      const { samples, at } = kit.clip(key, i);
      const peak = samples.reduce((most, x) => Math.max(most, Math.abs(x)), 0);
      expect(peak).toBeGreaterThan(0.1);
      expect(peak).toBeLessThanOrEqual(1);
      // The broom swells, and the pack is squared a few times before the tap that counts
      if (name !== 'broom') expect(samples.findIndex((x) => Math.abs(x) > 0.1 * peak) / RATE).toBeLessThan(0.003);
      expect(at > 0).toBe(name === 'square');
      // Nothing breaks off with a click, unless it goes round
      if (name !== 'rub') expect(Math.abs(samples[samples.length - 1])).toBeLessThan(0.002);
    }
  });
});
