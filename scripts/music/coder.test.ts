import { describe, expect, it } from 'vitest';
import { clipBytes, decodeClip, encodeClip } from '../../src/table3d/sound/adpcm';
import { encodeTone } from './coder';

const RATE = 16000;
/** Something like a string: partials that die away one after the other. */
const string = Float32Array.from({ length: 6000 }, (_, i) => {
  let x = 0;
  for (let n = 1; n <= 12; n++) x += (Math.sin((2 * Math.PI * 196 * n * i) / RATE + n) / n) * Math.exp((-i / RATE) * (1 + 1.5 * n));
  return 0.35 * Math.min(1, i / 20) * x;
});
const heard = (code: Uint8Array) => {
  const out = new Float32Array(string.length);
  decodeClip(code, out);
  return out;
};
/** Energy of what is above some 3 kHz: the ear hears noise there first, and the note covers it least. */
const bright = (x: Float32Array) => x.reduce((sum, v, i) => sum + (i > 1 ? (v - 2 * x[i - 1] + x[i - 2]) ** 2 : 0), 0);

describe('encodeTone', () => {
  const code = encodeTone(string);
  const off = (out: Float32Array) => out.map((v, i) => v - string[i]);

  it('writes what the game can read', () => {
    expect(code).toHaveLength(clipBytes(string.length));
    const out = heard(code);
    expect(10 * Math.log10(string.reduce((sum, v) => sum + v * v, 0) / off(out).reduce((sum, v) => sum + v * v, 0))).toBeGreaterThan(25);
  });

  it('leaves less noise in the heights than the coder of the card sounds', () => {
    expect(10 * Math.log10(bright(off(heard(encodeClip(string)))) / bright(off(heard(code))))).toBeGreaterThan(3);
  });
});
