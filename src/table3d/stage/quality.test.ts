import { afterEach, describe, expect, it, vi } from 'vitest';
import { learn, meet } from './aptitude';
import { hairLevel, isInDoubt, levelFor, NOTHING, pixelRatios, QUALITY, type Saving } from './quality';

const saves = (saving: Partial<Saving>): Saving => ({ ...NOTHING, ...saving });

describe('levelFor', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** A page on a device that nobody knows yet. */
  const visit = (touch: boolean, navigator: { hardwareConcurrency?: number; deviceMemory?: number; vendor?: string }) => {
    vi.stubGlobal('navigator', navigator);
    vi.stubGlobal('matchMedia', () => ({ matches: touch }));
    ['another chip', 'a chip'].forEach(meet);
  };
  const pixel7 = { hardwareConcurrency: 8, deviceMemory: 8, vendor: 'Google Inc.' };
  const firefox = { hardwareConcurrency: 8, vendor: '' };
  const iPhone = { hardwareConcurrency: 4, vendor: 'Apple Computer, Inc.' };

  it('begins low on a phone of any kind but Apple\'s, and asks the chip of both whether that is right', () => {
    for (const [device, level] of [[pixel7, 'low'], [firefox, 'low'], [iPhone, 'medium']] as const) {
      visit(true, device);
      expect([levelFor('auto'), isInDoubt()]).toEqual([level, true]);
    }
    // More than low it is never going to have
    visit(true, { hardwareConcurrency: 4, deviceMemory: 3, vendor: 'Google Inc.' });
    expect([levelFor('auto'), isInDoubt()]).toEqual(['low', false]);
  });

  it('believes a computer what it says, and asks nothing', () => {
    for (const [cores, level] of [[10, 'high'], [8, 'high'], [6, 'medium'], [4, 'medium']] as const) {
      visit(false, { hardwareConcurrency: cores });
      expect([levelFor('auto'), isInDoubt()]).toEqual([level, false]);
    }
  });

  it('goes by what was learnt about the chip, and only with \'auto\'', () => {
    visit(true, pixel7);
    learn('medium', 12);
    expect([levelFor('auto'), isInDoubt()]).toEqual(['medium', false]);
    learn('low', 43);
    expect(levelFor('auto')).toBe('low');
    for (const level of ['low', 'medium', 'high'] as const) expect(levelFor(level)).toBe(level);
  });

  it('takes nothing from a laptop because of what it has said as a tablet', () => {
    const laptop = { hardwareConcurrency: 12, deviceMemory: 8, vendor: 'Google Inc.' };
    visit(true, laptop);
    learn('medium', 12);
    expect(levelFor('auto')).toBe('medium');
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    expect([levelFor('auto'), isInDoubt()]).toEqual(['high', false]);
  });
});

describe('QUALITY', () => {
  const { low, medium, high } = QUALITY;

  it('spares medium what hardly anybody sees, and high nothing', () => {
    expect(medium).toMatchObject({ samples: 2, packed: true, shadowMapSize: 1024, light: 'less', bloom: true });
    expect(high).toMatchObject({ samples: 4, packed: false, shadowMapSize: 4096, light: 'full', bloom: true, trim: null });
    // Finer than low all the same
    expect(medium.trim!.error).toBeLessThan(low.trim!.error);
    expect(medium.detail).toBeGreaterThan(low.detail);
  });

  it('has the small shadow map wherever its short filter is: in a larger one that shows steps', () => {
    for (const { light, shadowMapSize } of [low, medium, high]) expect(shadowMapSize <= 1024).toBe(light !== 'full');
  });

  it('knows of extras to do without wherever there is a glow, and only there', () => {
    for (const { bloom, extras } of [low, medium, high]) expect(extras > 0).toBe(bloom);
  });
});

describe('pixelRatios', () => {
  const phone = (level: 'low' | 'medium' | 'high', pixels: Saving['pixels'] = 0) => pixelRatios(level, saves({ pixels }), 412, 727, 2.625);

  it('draws a phone\'s cards sharp in every tier', () => {
    expect(phone('high')).toEqual({ drawn: 2.625, shown: 2.625 });
    expect(phone('medium').drawn).toBe(2);
    expect(phone('low').drawn).toBeCloseTo(1.75);
  });

  it('never goes below what the cards can be read with', () => {
    for (const [width, height, device, sharp, least] of [
      [412, 727, 2.625, 1.74, 1.49], [360, 640, 3.5, 1.99, 1.7], [390, 664, 3, 1.99, 1.6], [375, 550, 2, 1.99, 1.8],
    ]) {
      expect(pixelRatios('medium', saves({ pixels: 1 }), width, height, device).drawn).toBeGreaterThan(sharp);
      expect(pixelRatios('medium', saves({ pixels: 2 }), width, height, device).drawn).toBeGreaterThan(least);
    }
  });

  it('goes from medium on a phone to the pixels of low first, and no further than that at once', () => {
    for (const [width, height, device] of [[412, 727, 2.625], [411, 725, 2.63]]) {
      const drawn = (level: 'low' | 'medium', pixels: Saving['pixels']) => pixelRatios(level, saves({ pixels }), width, height, device).drawn;
      expect(Math.abs(drawn('medium', 1) / drawn('low', 0) - 1), `${width} x ${height}`).toBeLessThan(0.01);
      expect(drawn('medium', 2)).toBeLessThan(drawn('low', 0));
    }
  });

  it('keeps large windows at the ratio of their tier', () => {
    expect(pixelRatios('high', NOTHING, 1440, 900, 2).drawn).toBe(2);
    expect(pixelRatios('medium', NOTHING, 1440, 900, 2).drawn).toBe(1.75);
    expect(pixelRatios('low', NOTHING, 1440, 900, 2).drawn).toBe(1.25);
    expect(pixelRatios('high', NOTHING, 1920, 1080, 1)).toEqual({ drawn: 1, shown: 1 });
  });

  it('gives the canvas the screen\'s own pixels, whatever is drawn, unless that are too many', () => {
    for (const pixels of [0, 1, 2] as const) expect(phone('low', pixels).shown).toBe(2.625);
    const large = pixelRatios('low', NOTHING, 3840, 2160, 2);
    expect(large.shown).toBeLessThan(1.3);
    expect(large.shown).toBeGreaterThanOrEqual(large.drawn);
  });

  it('never draws more than the screen has', () => {
    for (const level of ['low', 'medium', 'high'] as const) expect(pixelRatios(level, NOTHING, 300, 500, 1.5)).toEqual({ drawn: 1.5, shown: 1.5 });
  });
});

describe('hairLevel', () => {
  it('leaves the hair until the very last step', () => {
    expect(hairLevel('high', saves({ pixels: 2 }))).toBe('high');
    expect(hairLevel('high', saves({ extras: true, pixels: 2 }))).toBe('medium');
    expect(hairLevel('medium', saves({ extras: true, pixels: 2 }))).toBe('medium');
    expect(hairLevel('high', saves({ extras: true, hair: true }))).toBe('none');
  });
});
