import { describe, expect, it } from 'vitest';
import { evenness, playOn } from './fakePhone';
import { Governor } from './Governor';
import type { Moment } from './moment';
import { Pacer } from './Pacer';
import { NOTHING, pixelRatios, QUALITY, type Saving } from './quality';

type Level = 'low' | 'medium';

interface Phone {
  screen: number | ((sec: number) => number);
  /** Milliseconds for a picture in full, on a chip that is cool. */
  ms: number | ((sec: number) => number);
  level?: Level;
  /** 'auto', which may also take the glow and the hair. */
  auto?: boolean;
  /** Share of the work that is less with fewer pixels, without the extras, without hair. */
  share?: { pixels: number; extras: number; hair: number };
  heat?: { from: number; slowed: number };
  /** Whether the page is busy with something else just now, and misses this picture of the screen. */
  misses?: (sec: number) => boolean;
}

/** A scopa every fifty seconds: three seconds that take half as much again. */
const celebrates = (sec: number) => sec > 20 && sec % 50 < 3;
const SHARE = { pixels: 0.7, extras: 0.1, hair: 0.07 };

function play({ screen, ms, level = 'low', auto = false, share = SHARE, heat, misses = () => false }: Phone, seconds: number, options: { each?: (governor: Governor, sec: number) => void; festive?: (sec: number) => boolean; moves?: (sec: number) => boolean } = {}) {
  const { festive = () => false, moves = () => false } = options;
  const momentAt = (sec: number): Moment => (festive(sec) ? 'festive' : moves(sec) ? 'busy' : 'still');
  const pacer = new Pacer();
  const pixels = (saving: Saving) => pixelRatios(level, saving, 412, 727, 2.625).drawn ** 2;
  const saved: { sec: number; saving: Saving }[] = [];
  const rates: { sec: number; rate: number }[] = [];
  /** Moments in which each picture is drawn more than once. */
  const strains: { from: number; to: number; times: number }[] = [];
  let saving = NOTHING, now = 0, times = 1, due = 0, missed = 0;
  const governor = new Governor({
    pixels,
    save: (next) => {
      saving = next;
      pacer.most = next.most;
      saved.push({ sec: now, saving });
    },
    strain: (next) => {
      if (next > 1) strains.push({ from: now, to: Infinity, times: next });
      else strains[strains.length - 1].to = now;
      times = next;
      due = 0;
    },
  }, pacer, { extras: auto ? QUALITY[level].extras : 0, hair: auto });
  const cost = (sec: number) => {
    let work = 1 - share.pixels * (1 - pixels(saving) / pixels(NOTHING));
    if (saving.extras) work *= 1 - share.extras;
    if (saving.hair) work *= 1 - share.hair;
    if (festive(sec)) work *= saving.sparks ? 1.35 : 1.5;
    let drawn = 1;
    for (due += times - 1; due >= 1; due--) drawn++;
    return drawn * work * (typeof ms === 'number' ? ms : ms(sec));
  };
  const played = playOn({ screen, cost, heat }, seconds, (dt, sec) => {
    now = sec;
    options.each?.(governor, sec);
    missed += dt;
    if (misses(sec)) return false;
    const since = pacer.tick(missed);
    missed = 0;
    if (since === 0) return false;
    governor.sample(since, momentAt(sec));
    const rate = Math.round(pacer.rateFor(pacer.most));
    if (rate !== rates[rates.length - 1]?.rate) rates.push({ sec, rate });
    return true;
  });
  /** What the player might see change: sharpness, glow, hair. */
  const looks = saved.filter(({ saving: { extras, pixels: px, hair } }, i) => {
    const before = i > 0 ? saved[i - 1].saving : NOTHING;
    return extras !== before.extras || px !== before.pixels || hair !== before.hair;
  });
  return { ...played, saving, saved, strains, looks, rates, rate: Math.round(pacer.rateFor(pacer.most)) };
}

describe('Governor', () => {
  it.each([
    // The phone this was made for: 49 pictures a second, as fast as it could, were 45 without a pause
    [90, 20.4, 45, 2], [60, 20.4, 60, 2], [60, 22, 30, 0], [120, 20.4, 40, 0],
    // Quick ones, and slow ones
    [60, 8, 60, 0], [90, 8, 45, 0], [120, 8, 60, 0], [90, 27, 30, 0], [60, 60, 20, 2],
  ])('finds an even rate that a phone can do: %i a second, %f ms a picture', (screen, ms, rate, pixels) => {
    const { saving, at, busy, ...played } = play({ screen, ms }, 120);
    expect(played.rate).toBe(rate);
    expect(saving.pixels).toBe(pixels);
    expect(evenness(at, 15, 30).rate).toBeCloseTo(rate, 0);
    expect(evenness(at, 15, 30).uneven).toBeLessThan(0.03);
    expect(busy).toBeLessThan(1);
  });

  it('shows 27 pictures a second that are not quite even rather than 20 that are', () => {
    const { rate, at } = play({ screen: 60, ms: 45 }, 60);
    expect(rate).toBe(30);
    expect(evenness(at, 30, 60).rate).toBeGreaterThan(25);
  });

  describe('in a match of twenty minutes', () => {
    const minutes = 20;
    const phones: Phone[] = [];
    for (const screen of [60, 90, 120]) {
      for (const ms of [8, 13, 17, 20.4, 26, 30]) {
        for (const heat of [{ from: 0.4, slowed: 0.4 }, { from: 0.6, slowed: 0.5 }]) {
          phones.push({ screen, ms, heat, level: 'low' }, { screen, ms: ms * 1.2, heat, level: 'medium', auto: true });
        }
      }
    }
    /** The camera moves, he bends over the table: the pictures take now more, now less. */
    const alive = (phone: Phone) => ({ ...phone, ms: (sec: number) => (phone.ms as number) * (1 + 0.06 * Math.sin(sec / 7) + 0.04 * Math.sin(sec / 2.3)) });
    const uneven = (at: readonly number[]) => {
      let sum = 0;
      for (let minute = 1; minute < minutes; minute++) sum += evenness(at, minute * 60, minute * 60 + 60).uneven;
      return sum / (minutes - 1);
    };

    it('changes hardly anything on a phone that gets hot, and gives nothing back to take it again', () => {
      for (const phone of phones) {
        const { rates, looks, at, busy } = play(alive(phone), minutes * 60, { festive: celebrates });
        const name = `${JSON.stringify(phone)} ${JSON.stringify(rates)} ${JSON.stringify(looks)}`;
        const later = <T extends { sec: number }>(changes: T[]) => changes.filter(({ sec }) => sec > 30).length;
        expect(later(rates), name).toBeLessThanOrEqual(3);
        expect(later(looks), name).toBeLessThanOrEqual(2);
        expect(uneven(at), name).toBeLessThan(0.11);
        expect(busy, name).toBeLessThan(0.99);
      }
    }, 120_000);

    it('draws evenly where a phone that draws all it can does not', () => {
      const phone = alive({ screen: 90, ms: 20.4, heat: { from: 0.5, slowed: 0.4 } });
      const before = playOn({ screen: 90, cost: (sec) => phone.ms(sec) * (celebrates(sec) ? 1.5 : 1), heat: phone.heat }, minutes * 60, () => true);
      const now = play(phone, minutes * 60, { festive: celebrates });
      expect(uneven(before.at)).toBeGreaterThan(0.25);
      expect(uneven(now.at)).toBeLessThan(0.06);
      expect(before.busy).toBeGreaterThan(0.99);
      expect(now.busy).toBeLessThan(0.88);
      expect(now.hottest).toBeLessThan(before.hottest);
      expect(evenness(now.at, 900, 1200).rate).toBeGreaterThan(evenness(before.at, 900, 1200).rate);
    }, 30_000);
  });

  it('leaves the glow and the hair of a level that was chosen by hand', () => {
    for (const ms of [20, 40, 90]) {
      const { saved } = play({ screen: 60, ms, level: 'medium' }, 120);
      expect(saved.length).toBeGreaterThan(0);
      for (const { saving } of saved) expect(saving).toMatchObject({ extras: false, hair: false });
    }
  });

  it('gives up what is hardly seen first, and the hair last', () => {
    const quick = play({ screen: 60, ms: 18, level: 'medium', auto: true }, 60);
    expect(quick.looks.map(({ saving }) => saving)).toEqual([{ ...NOTHING, extras: true, sparks: true }]);
    const slow = play({ screen: 60, ms: 75, level: 'medium', auto: true, share: { ...SHARE, hair: 0.2 } }, 120);
    expect(slow.looks[0].saving).toMatchObject({ extras: true, pixels: 0, hair: false });
    expect(slow.looks[slow.looks.length - 1].saving).toMatchObject({ pixels: 2, hair: true });
    expect(slow.looks.filter(({ saving }) => saving.hair)).toHaveLength(1);
  });

  it('does without the glow for good, though that is worth only a tenth', () => {
    for (const screen of [60, 90, 120]) {
      for (const ms of [20, 25, 32, 40]) {
        const { saved } = play({ screen, ms, level: 'medium', auto: true }, 300);
        const glow = saved.map(({ saving }) => saving.extras).filter((off, i, all) => off !== (i > 0 && all[i - 1]));
        expect(glow, `${screen} a second, ${ms} ms`).toEqual([true]);
      }
    }
  });

  it('goes on to fewer pixels where the first step is a small one, as at medium, and not to a lower rate', () => {
    for (const pixels of [0.4, 0.55, 0.7]) {
      for (const ms of [18.5, 20, 21]) {
        const { rate, looks } = play({ screen: 90, ms, level: 'medium', share: { ...SHARE, pixels } }, 120);
        const steps = looks.map(({ saving }) => saving.pixels), name = `${ms} ms, pixels ${pixels}: ${steps}`;
        expect(rate, name).toBe(45);
        expect(steps, name).toEqual([...steps].sort());
      }
    }
  });

  it('strains the chip by as much as the glow is worth at that level, and a little more', () => {
    // Without the glow alone: 1.15 times a picture in full
    const { looks, strains } = play({ screen: 60, ms: (sec) => (sec < 9 ? 18.2 : 5), level: 'medium', auto: true }, 60);
    expect(looks[0].saving).toMatchObject({ extras: true, pixels: 0 });
    expect(strains[0].times).toBeCloseTo(1.15 / (1 - QUALITY.medium.extras), 5);
  });

  it('does not take the fewest pixels for the whole match because the chip was slow at the start', () => {
    for (const slow of [22, 24, 26]) {
      const { saving, rate } = play({ screen: 90, ms: (sec) => (sec < 7 ? slow : 17), level: 'medium' }, 120);
      expect(rate, `${slow} ms at first`).toBe(45);
      expect(saving.pixels, `${slow} ms at first`).toBeLessThan(2);
    }
    // Whoever stays that slow needs them
    expect(play({ screen: 90, ms: 26, level: 'medium' }, 120).saving.pixels).toBe(2);
  });

  it('tries the next step if a small one seemed to be worth nothing because the chip got slower meanwhile', () => {
    const { saving, rate, looks } = play({ screen: 90, ms: (sec) => (sec > 6 && sec < 9 ? 26 : 21), level: 'medium', share: { ...SHARE, pixels: 0.5 } }, 120);
    expect(looks.map(({ saving: { pixels } }) => pixels)).toEqual([1, 0, 2]);
    expect([rate, saving.pixels]).toEqual([45, 2]);
  });

  it('has no glow to give up at the lowest quality, but a little hair', () => {
    const { looks } = play({ screen: 60, ms: 60, auto: true, share: { ...SHARE, hair: 0.2 } }, 120);
    expect(looks.length).toBeGreaterThan(1);
    expect(looks.every(({ saving }) => !saving.extras)).toBe(true);
    expect(looks[looks.length - 1].saving).toMatchObject({ pixels: 2, hair: true });
  });

  it('shows sharp pictures on a phone that shows thirty a second to save power, also if it begins to in a match', () => {
    for (const screen of [30, (sec: number) => (sec < 40 ? 60 : 30), (sec: number) => (sec < 40 ? 90 : 30)]) {
      const { saving, at } = play({ screen, ms: 10, level: 'medium', auto: true }, 120);
      expect(saving).toEqual(NOTHING);
      expect(evenness(at, 60, 120)).toEqual({ rate: expect.closeTo(30, 0), uneven: 0 });
    }
  });

  it.each([90, 120])('is not misled by a phone that shows %i pictures a second when it is touched, and 60 otherwise', (quick) => {
    for (const ms of [8, 12]) {
      const { saved, at } = play({ screen: (sec) => (sec % 7.3 < 2.9 ? quick : 60), ms }, 600);
      expect(saved, `${ms} ms`).toEqual([]);
      expect(evenness(at, 30, 600).rate).toBeGreaterThan(quick === 90 ? 50 : 57);
      expect(evenness(at, 30, 600).uneven).toBeLessThan(0.1);
    }
  });

  // The verdict may fall just when the finger has gone, and pictures are left out to see how quick the screen is now
  it.each([90, 120])('gives everything back after a slow start on a phone that shows %i pictures a second when it is touched, whenever that is', (quick) => {
    for (let until = 33; until < 40; until += 0.05) {
      const touched = (sec: number) => sec > until - 2 && sec < until;
      const { saving } = play({ screen: (sec) => (touched(sec) ? quick : 60), ms: (sec) => (sec < 6 ? 30 : 6) }, 60);
      expect(saving, `let go at ${until.toFixed(2)} s`).toEqual(NOTHING);
    }
  });

  it('keeps the pixels if it is not the chip that is slow', () => {
    const { saving, looks, rate } = play({ screen: 60, ms: 22, share: { pixels: 0.05, extras: 0.02, hair: 0 }, level: 'medium', auto: true }, 300);
    expect(saving).toMatchObject({ extras: false, pixels: 0, hair: false });
    expect(rate).toBe(30);
    // Glow, and either step with the pixels: each is tried once
    expect(looks.length).toBeLessThanOrEqual(6);
  });

  it('does not mind hitches', () => {
    let next = 0;
    const { saved } = play({ screen: 60, ms: (sec) => (sec > next ? (next = sec + 0.5, 120) : 8) }, 60);
    expect(saved).toEqual([]);
  });

  it('gives a match three seconds to get going', () => {
    expect(play({ screen: 60, ms: (sec) => (sec < 2.8 ? 60 : 8) }, 60).saved).toEqual([]);
  });

  it.each([6, 9, 18, 24])('gives everything back when only the start was slow (%i s)', (seconds) => {
    for (const screen of [60, 90]) {
      const { saved, saving, rate } = play({ screen, ms: (sec) => (sec < seconds ? 60 : 8), level: 'medium', auto: true }, 80);
      expect(saved.length).toBeGreaterThan(1);
      expect(saving).toEqual(NOTHING);
      expect(rate).toBe(screen === 60 ? 60 : 45);
    }
  });

  describe('on a screen that shows more pictures than are asked for', () => {
    const SLOW = [24, 30, 40, 60], TILL = [5.5, 7, 9];

    // The last of each can only just do it
    it.each([[90, [8, 12, 16, 17]], [120, [8, 11, 12, 13]], [144, [6, 9, 12, 16]]])('gives everything back too when only the start was slow (%i a second)', (screen, quick) => {
      for (const ms of quick) {
        expect(play({ screen, ms }, 60).saved, `${ms} ms from the beginning`).toEqual([]);
        for (const slow of SLOW) {
          for (const till of TILL) {
            const { looks, saving } = play({ screen, ms: (sec) => (sec < till ? slow : ms) }, 90);
            const name = `${slow} ms for ${till} s, then ${ms}`;
            expect(saving, name).toEqual(NOTHING);
            expect(looks.every(({ sec }) => sec < 40), name).toBe(true);
          }
        }
      }
    });

    it.each([[90, 15], [120, 11], [144, 12]])('and the glow with "auto" (%i a second, %i ms a picture)', (screen, ms) => {
      for (const slow of SLOW) {
        for (const till of TILL) {
          const { looks, saving } = play({ screen, level: 'medium', auto: true, ms: (sec) => (sec < till ? slow : ms) }, 90);
          expect(looks[0].saving.extras).toBe(true);
          expect(saving, `${slow} ms for ${till} s, then ${ms}`).toEqual(NOTHING);
        }
      }
    });

    it('gives one that cannot do everything what it would have without the slow start: its rate first', () => {
      const ms = 19;
      const clean = play({ screen: 90, ms }, 90), late = play({ screen: 90, ms: (sec) => (sec < 7 ? 50 : ms) }, 90);
      expect(late.rates.some(({ rate }) => rate < 45)).toBe(true);
      expect(late.saving).toEqual(clean.saving);
      expect(late.saving).toMatchObject({ pixels: 2, most: Infinity });
      expect(late.rate).toBe(45);
    });

    it.each([[90, 19], [90, 21], [120, 14.5], [120, 17], [144, 18], [144, 20]])('gives nothing back to one that has always been a little too slow (%i a second, %f ms a picture)', (screen, ms) => {
      for (const [level, auto] of [['low', false], ['medium', true]] as const) {
        const { saved, looks, rates } = play({ screen, ms, level, auto }, 1200);
        expect(saved.length).toBeGreaterThan(0);
        expect(looks.filter(({ sec }) => sec > 20)).toEqual([]);
        expect(rates.filter(({ sec }) => sec > 20)).toEqual([]);
      }
    });
  });

  describe('on a screen that shows no more than sixty a second', () => {
    const computer = { screen: 60, level: 'medium', auto: true } as const;

    it.each([18, 20, 22, 25, 30])('gives everything back too when the start was only a little slow (%i ms a picture)', (slow) => {
      for (const till of [6, 9]) {
        for (const quick of [5, 9, 13]) {
          const { looks, saving, strains } = play({ ...computer, ms: (sec) => (sec < till ? slow : quick) }, 300);
          const name = `${slow} ms for ${till} s, then ${quick}`;
          expect(looks.length, name).toBeGreaterThan(1);
          expect(looks[looks.length - 1].sec, name).toBeLessThan(40);
          expect(saving, name).toEqual(NOTHING);
          expect(strains.length, name).toBeLessThanOrEqual(1);
        }
      }
    });

    it('and when it was not the chip, but the page that had something else to do', () => {
      const deals = (sec: number) => sec > 3 && sec < 5 && Math.floor(sec * 5) !== Math.floor((sec - 1 / 60) * 5);
      const { looks, saving } = play({ ...computer, ms: 5, misses: deals }, 60);
      expect(looks.map(({ saving: { extras } }) => extras)).toEqual([true, false]);
      expect(saving).toEqual(NOTHING);
    });

    it('shows nothing of the question to those who are slow: it only takes a moment, and is asked once', () => {
      for (const ms of [18, 20.4, 24, 28]) {
        const { looks, strains, at } = play({ ...computer, ms }, 1200);
        expect(looks.filter(({ sec }) => sec > 20), `${ms} ms`).toEqual([]);
        expect(strains, `${ms} ms`).toHaveLength(1);
        const [{ from, to }] = strains;
        expect(from).toBeGreaterThan(30);
        // The whole of it takes 1.3 seconds: it is over as soon as they cannot do it any more
        expect(to - from, `${ms} ms`).toBeLessThan(ms > 20 ? 0.8 : 1);
        expect(evenness(at, from, to).rate).toBeGreaterThan(28);
      }
    });

    // On a screen like this nobody sees what the chip can do now, only that it was much slower at the start
    it.each([[18, 'medium'], [22, 'medium'], [19, 'low'], [21, 'low']] as const)('shows nothing of the later questions either to one that is slow after an even slower start (%i ms a picture, %s)', (ms, level) => {
      const { looks, strains } = play({ screen: 60, level, auto: level !== 'low', ms: (sec) => (sec < 9 ? ms * 5 : ms) }, 1500);
      expect(looks.length).toBeGreaterThan(0);
      expect(looks.filter(({ sec }) => sec > 60)).toEqual([]);
      expect(strains.length).toBeGreaterThan(1);
      expect(strains.length).toBeLessThanOrEqual(4);
    });

    it('puts the question off for a celebration, and for another scene', () => {
      const party = (sec: number) => sec > 35 && sec < 38;
      const slowStart = { ...computer, ms: (sec: number) => (sec < 6 ? 25 : 5) };
      const celebrated = play(slowStart, 60, { festive: party });
      expect(celebrated.strains).toHaveLength(2);
      expect(celebrated.strains[0].to).toBeCloseTo(35, 1);
      expect(celebrated.strains[1].from).toBeGreaterThan(39);
      expect(celebrated.saving).toEqual(NOTHING);
      const moved = play(slowStart, 60, { each: (governor, sec) => void (Math.abs(sec - 35.2) < 0.009 && governor.restart()) });
      expect(moved.strains).toHaveLength(2);
      expect(moved.saving).toEqual(NOTHING);
    });

    describe('while cards are played', () => {
      const slowStart = { ...computer, ms: (sec: number) => (sec < 6 ? 25 : 5) };

      it('asks only when nothing has moved for a second, and breaks off when something does', () => {
        // The opponent plays, the player thinks for a second and a half, plays, and thinks for longer
        const moves = (sec: number) => sec < 40 || (sec > 41.5 && sec < 44) || sec > 50;
        const { strains, saving, at } = play(slowStart, 60, { moves });
        expect(strains).toHaveLength(2);
        const [first, second] = strains;
        expect(first.from).toBeCloseTo(41.1, 1);
        expect(first.to).toBeCloseTo(41.5, 1);
        expect(second.from).toBeCloseTo(45.1, 1);
        // What was heard in the first counts: the whole of it takes 1.33 seconds
        expect(second.to - second.from).toBeCloseTo(1.23, 1);
        expect(second.to - second.from).toBeLessThan(1.29);
        // Broken off, it draws as before, and not all it can
        expect(evenness(at, 41.6, 44)).toEqual({ rate: expect.closeTo(60, 0), uneven: 0 });
        expect(saving).toEqual(NOTHING);
      });

      it('waits if there is no such moment, but has the rate back at once', () => {
        const { strains, saving, rate } = play({ ...slowStart, ms: (sec) => (sec < 6 ? 60 : 5) }, 300, { moves: () => true });
        expect(strains).toEqual([]);
        expect(saving.extras).toBe(true);
        expect(rate).toBe(60);
      });

      it('puts together what it hears from somebody who never thinks for long', () => {
        const { strains, saving } = play(slowStart, 90, { moves: (sec) => sec % 4 > 1.6 });
        expect(strains.length).toBeGreaterThan(3);
        expect(strains.every(({ to, from }) => to - from < 0.6)).toBe(true);
        expect(saving).toEqual(NOTHING);
      });

      it('makes do with less when two bots play, who take half a second to a second', () => {
        const { strains, saving } = play(slowStart, 120, { moves: (sec) => sec % 3.1 > 0.5 + (Math.floor(sec / 3.1) % 6) / 10 });
        expect(strains[0].from).toBeGreaterThan(60);
        expect(strains.every(({ to, from }) => to - from < 0.8)).toBe(true);
        expect(saving).toEqual(NOTHING);
      });

      it('does not ask for ever somebody who never thinks for long', () => {
        const moves = (sec: number) => sec % 4 > 1.5;
        const { strains, saving } = play({ ...computer, ms: 18 }, 1200, { moves });
        expect(strains.length).toBeGreaterThan(2);
        expect(strains.length).toBeLessThanOrEqual(7);
        expect(strains.every(({ to, from }) => to - from < 0.8)).toBe(true);
        expect(strains[strains.length - 1].to).toBeLessThan(70);
        expect(saving.extras).toBe(true);
      });
    });
  });

  it('throws half of the dust when only the celebrations are too much, and leaves the rest', () => {
    const { saved } = play({ screen: 90, ms: 17 }, 600, { festive: celebrates });
    expect(saved.map(({ saving }) => saving)).toEqual([{ ...NOTHING, sparks: true }]);
  });

  it('helps a phone that gets slower later, before it stutters for long', () => {
    const { saved, at } = play({ screen: 90, ms: (sec) => (sec < 300 ? 15 : 24) }, 400);
    expect(saved[0].sec).toBeGreaterThan(300);
    expect(saved[0].sec).toBeLessThan(310);
    expect(evenness(at, 320, 400).uneven).toBeLessThan(0.02);
  });

  it('asks again soon after the phone has been put away for a while', () => {
    const slow = (sec: number) => (sec < 100 ? 8 : sec < 130 ? 26 : 8);
    const away = (governor: Governor, sec: number) => {
      if (Math.abs(sec - 160) < 0.004) governor.rested(600);
    };
    expect(play({ screen: 60, ms: slow }, 200).rate).toBe(30);
    expect(play({ screen: 60, ms: slow }, 200, { each: away }).rate).toBe(60);
  });

  it('takes a few long gaps for returns from the background', () => {
    const governor = new Governor({ save: () => expect.unreachable(), pixels: () => 1, strain: () => expect.unreachable() }, new Pacer(), { extras: 0.1, hair: true });
    for (let i = 0; i < 20; i++) {
      governor.sample(30);
      governor.sample(1);
      for (let t = 0; t < 1; t += 1 / 60) governor.sample(1 / 60);
    }
  });

  it('takes a step back that has no verdict yet when another scene is up, and tries it there', () => {
    const scene = (governor: Governor, sec: number) => {
      if (Math.abs(sec - 5.5) < 0.009) governor.restart();
    };
    const { looks } = play({ screen: 60, ms: 18, level: 'medium', auto: true }, 20, { each: scene });
    expect(looks.map(({ saving }) => saving.extras)).toEqual([true, false, true]);
  });
});
