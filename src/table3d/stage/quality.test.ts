import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FrameRateGovernor, NOTHING, pixelRatios, type Saving } from './quality';

const saves = (saving: Partial<Saving>): Saving => ({ ...NOTHING, ...saving });

describe('FrameRateGovernor', () => {
  let saving: Saving;
  let apply: ReturnType<typeof vi.fn<(saving: Saving) => boolean>>;
  let governor: FrameRateGovernor;
  const run = (fps: number, seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / fps) governor.sample(1 / fps);
  };
  /** A device whose rate depends on what is saved. */
  const play = (rate: (saving: Saving) => number, seconds: number) => {
    for (let t = 0; t < seconds;) {
      const dt = 1 / rate(saving);
      governor.sample(dt);
      t += dt;
    }
  };
  const steps = () => apply.mock.calls.map(([asked]) => asked);

  beforeEach(() => {
    saving = NOTHING;
    apply = vi.fn((wanted: Saving) => {
      saving = wanted;
      return true;
    });
    governor = new FrameRateGovernor(apply);
  });

  it('leaves a smooth picture alone', () => {
    run(60, 60);
    expect(apply).not.toHaveBeenCalled();
  });

  it('first gives up what is hardly seen, and leaves it at that if it helps', () => {
    play(({ extras }) => (extras ? 52 : 40), 60);
    expect(steps()).toEqual([saves({ extras: true })]);
  });

  it('shows thirty sharp pictures a second rather than fifty blurred ones', () => {
    play(({ extras, pixels }) => 30 + (extras ? 6 : 0) + pixels * 10, 60);
    expect(saving).toEqual(saves({ extras: true }));
  });

  it('gives everything back, once, if neither makes the picture faster', () => {
    // Capped to save power, or the processor is too slow
    for (const fps of [30, 22]) {
      apply.mockClear();
      governor = new FrameRateGovernor(apply);
      run(fps, 120);
      expect(steps()).toEqual([saves({ extras: true }), NOTHING, saves({ pixels: 1 }), NOTHING]);
    }
  });

  it('keeps what helped when the next step does not', () => {
    play(({ extras }) => (extras ? 28 : 20), 60);
    expect(steps()).toEqual([saves({ extras: true }), saves({ extras: true, pixels: 1 }), saves({ extras: true })]);
  });

  it('goes down to the fewest pixels only on a device that gains a lot from fewer', () => {
    play(({ pixels }) => [12, 18, 24][pixels], 60);
    expect(saving).toEqual(saves({ pixels: 2 }));
    apply(NOTHING);
    governor = new FrameRateGovernor(apply);
    play(({ pixels }) => [12, 14, 24][pixels], 60);
    expect(saving).toEqual(saves({ pixels: 1 }));
  });

  it('passes over a step that would leave as much to draw', () => {
    apply.mockImplementation((wanted) => {
      if (wanted.extras) return false;
      saving = wanted;
      return true;
    });
    play(({ pixels }) => (pixels ? 40 : 25), 60);
    expect(saving).toEqual(saves({ pixels: 1 }));
  });

  it('does not mind hitches', () => {
    // The deal: every half a second something takes a fifth of one
    for (let i = 0; i < 40; i++) {
      run(60, 0.5);
      governor.sample(0.2);
    }
    expect(apply).not.toHaveBeenCalled();
  });

  it('gives a match three seconds to get going', () => {
    run(15, 2.8);
    run(60, 30);
    expect(apply).not.toHaveBeenCalled();
  });

  it('still helps a device that gets slower later, when it is warm', () => {
    run(60, 300);
    play(({ extras }) => (extras ? 50 : 38), 60);
    expect(steps()).toEqual([saves({ extras: true })]);
  });

  it('helps a device that needs longer than a quarter of a second for every frame', () => {
    play(({ extras, pixels }) => 2 + (extras ? 1 : 0) + pixels, 120);
    expect(saving).toEqual({ extras: true, pixels: 2 });
  });

  it('takes a few long gaps for returns from the background', () => {
    for (let i = 0; i < 20; i++) {
      governor.sample(30);
      governor.sample(1);
      run(60, 1);
    }
    expect(apply).not.toHaveBeenCalled();
  });

  it('forgets what it measured when another scene is up', () => {
    run(20, 6.5);
    governor.restart();
    run(20, 2.5);
    run(60, 20);
    expect(apply).not.toHaveBeenCalled();
  });

  it('takes a step back that has no verdict yet when another scene is up, and tries it there', () => {
    // Capped: fewer pixels do not help, but that is not known yet
    run(30, 19);
    expect(saving).toEqual(saves({ pixels: 1 }));
    governor.restart();
    expect(saving).toEqual(NOTHING);
    run(30, 120);
    expect(steps().slice(-2)).toEqual([saves({ pixels: 1 }), NOTHING]);
  });

  it.each([8, 9, 18, 19])('gives the full picture back when only the start was slow (%i s)', (seconds) => {
    run(15, seconds);
    expect(saving).not.toEqual(NOTHING);
    run(60, 80);
    expect(saving).toEqual(NOTHING);
  });

  it('asks only once whether a step is still needed that is', () => {
    play(({ extras }) => (extras ? 60 : 40), 600);
    expect(steps()).toEqual([saves({ extras: true }), NOTHING, saves({ extras: true })]);
  });
});

describe('pixelRatios', () => {
  const phone = (level: 'low' | 'medium' | 'high', pixels: Saving['pixels'] = 0) => pixelRatios(level, saves({ pixels }), 412, 727, 2.625);

  it('draws a phone\'s cards sharp in every tier', () => {
    expect(phone('high')).toEqual({ drawn: 2.625, shown: 2.625 });
    expect(phone('medium').drawn).toBeCloseTo(2.25);
    expect(phone('low').drawn).toBeCloseTo(1.75);
  });

  it('never goes below what the cards can be read with', () => {
    for (const [width, height, device, sharp, least] of [
      [412, 727, 2.625, 1.8, 1.49], [360, 640, 3.5, 2, 1.7], [390, 664, 3, 2, 1.6], [375, 550, 2, 1.99, 1.8],
    ]) {
      expect(pixelRatios('medium', saves({ pixels: 1 }), width, height, device).drawn).toBeGreaterThan(sharp);
      expect(pixelRatios('medium', saves({ pixels: 2 }), width, height, device).drawn).toBeGreaterThan(least);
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
