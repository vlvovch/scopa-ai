import { describe, expect, it, vi } from 'vitest';
import { evenRates, Pacer } from './Pacer';

/** Gaps between the pictures that are drawn in so many seconds, once the pacer knows the screen. */
function watch(pacer: Pacer, screen: number, seconds = 2, tell = (sec: number) => sec): number[] {
  const gaps: number[] = [];
  let told = 0;
  for (let i = 1; i <= screen * (seconds + 1); i++) {
    const now = tell(i / screen);
    const sec = pacer.tick(now - told);
    told = now;
    if (sec > 0 && i > screen) gaps.push(sec);
  }
  return gaps;
}

const rateOf = (gaps: readonly number[]) => gaps.length / gaps.reduce((a, b) => a + b, 0);

describe('Pacer', () => {
  it('knows the even shares of a screen\'s rate, none of them above sixty', () => {
    const rates = (screen: number) => evenRates(screen).map((rate) => Math.round(rate * 10) / 10);
    expect(rates(60)).toEqual([60, 30, 20]);
    expect(rates(90)).toEqual([45, 30, 22.5]);
    expect(rates(120)).toEqual([60, 40, 30, 24, 20]);
    expect(rates(144)[0]).toBe(48);
    // Power saving, and a screen for which one would have to give up half
    expect(rates(30)).toEqual([30]);
    expect(rates(75)[0]).toBe(75);
    expect(rates(15)).toEqual([15]);
  });

  it.each([[30, 30], [60, 60], [90, 45], [120, 60], [144, 48]])('draws evenly on a screen with %i pictures a second: %i', (screen, rate) => {
    const gaps = watch(new Pacer(), screen);
    expect(rateOf(gaps)).toBeCloseTo(rate, 3);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1e-6);
  });

  it.each([[60, 60], [90, 45], [120, 60]])('does so where the browser tells only whole milliseconds (%i)', (screen, rate) => {
    const gaps = watch(new Pacer(), screen, 4, (sec) => Math.floor(sec * 1000) / 1000);
    expect(rateOf(gaps)).toBeCloseTo(rate, 0);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.0021);
  });

  it('draws the quickest even share that the device can do, and all for a moment to see how many that is', () => {
    const pacer = new Pacer();
    for (const [most, rate] of [[50, 45], [43, 30], [30, 30], [25, 22.5], [5, 22.5], [Infinity, 45]]) {
      pacer.most = most;
      expect(rateOf(watch(pacer, 90))).toBeCloseTo(rate, 3);
    }
    pacer.free = true;
    expect(rateOf(watch(pacer, 90))).toBeCloseTo(90, 3);
  });

  it('follows a screen that becomes quicker or slower', () => {
    const pacer = new Pacer();
    for (const [screen, rate] of [[90, 45], [60, 60], [120, 60], [90, 45], [60, 60], [30, 30]]) {
      expect(rateOf(watch(pacer, screen))).toBeCloseTo(rate, 0);
      expect(pacer.screen).toBeCloseTo(screen);
    }
    // Also while all of them are drawn
    pacer.free = true;
    for (const screen of [120, 60, 90, 60]) {
      watch(pacer, screen);
      expect(pacer.screen).toBeCloseTo(screen);
    }
  });

  it.each([15, 20, 24, 25])('draws all of the %i pictures of a very slow screen', (screen) => {
    expect(rateOf(watch(new Pacer(), screen, 4))).toBeCloseTo(screen, 3);
  });

  it('does not take a chip that shows every second picture for a slower screen, and does not ask over and over', () => {
    const pacer = new Pacer();
    watch(pacer, 60);
    const look = vi.spyOn(pacer, 'look');
    let drew = false;
    // The screen waits for the chip after every picture that was drawn
    for (let i = 0; i < 600; i++) drew = pacer.tick(drew ? 2 / 60 : 1 / 60) > 0;
    expect(pacer.screen).toBeCloseTo(60);
    expect(look.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it('loses no time, and draws a picture that comes late at once', () => {
    const pacer = new Pacer();
    let real = 0, drawn = 0, longest = 0, since = 0;
    for (let i = 0; i < 4000; i++) {
      // Every now and then the page is busy, and one of the screen's pictures does not come
      const dt = i % 37 === 5 ? 2 / 120 : i % 91 === 7 ? 0.04 : 1 / 120;
      real += dt;
      since += dt;
      const sec = pacer.tick(dt);
      drawn += sec;
      if (sec === 0) continue;
      longest = Math.max(longest, since);
      since = 0;
    }
    expect(real - drawn).toBeCloseTo(since, 9);
    expect(longest).toBeLessThan(0.04 + 1.1 / 120);
  });
});
