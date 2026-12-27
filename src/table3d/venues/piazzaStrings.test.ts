import { Color, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { cordAt } from './kit/festoon';
import { hazeIn, PIAZZA_STRINGS, unrest } from './piazzaStrings';

/** Everything that hangs across the square: its place in the picture (u) and how bright it is. */
const lights = PIAZZA_STRINGS.flatMap((string) => {
  const [start, end] = string.span ?? [0, 1];
  return Array.from({ length: string.count }, (_, k) => {
    const at = cordAt(string, start + ((end - start) * (k + 0.5)) / string.count, new Vector3());
    const { r, g, b } = new Color(string.colors[k % string.colors.length]);
    return { hang: string.hang, u: Math.abs(at.x / at.z), light: string.strength * Math.max(r, g, b) };
  });
});

describe('the lights of the piazza', () => {
  it('are calm behind the opponent and as festive as ever at the sides', () => {
    expect([0, 0.1, 0.32, 0.6].map(unrest)).toEqual([0, 0, 1, 1]);
    for (const hang of ['bulb', 'lantern', 'pennant'] as const) {
      const own = lights.filter((light) => light.hang === hang).sort((a, b) => a.u - b.u);
      const outside = own.filter(({ u }) => u > 0.32);
      expect(outside.length, hang).toBeGreaterThan(0);
      const brightest = Math.max(...outside.map(({ light }) => light));
      for (const { u, light } of own.filter((one) => one.u < 0.12)) expect(light, `${hang} at ${u}`).toBeLessThan(0.55 * brightest);
    }
  });

  it('shine through less haze on an upright phone, which sees nothing of the sides', () => {
    expect(hazeIn(1280 / 720)).toBe(hazeIn(1024 / 768));
    expect(hazeIn(390 / 844)).toBe(hazeIn(768 / 1024));
    expect(hazeIn(390 / 844)).toBeLessThan(hazeIn(1280 / 720) / 2);
  });

  it('hang no paper lantern beside the ears', () => {
    // They end near 0.1
    for (const { hang, u } of lights) if (hang === 'lantern') expect(u).toBeGreaterThan(0.14);
  });
});
