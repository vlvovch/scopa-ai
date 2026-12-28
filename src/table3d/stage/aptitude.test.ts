// What 'auto' knows of a device: a made-up chip is asked, and the answer is
// still there after the page has been loaded again.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Aptitude = typeof import('./aptitude');

const KEY = 'table3d-aptitude';
const DAY = 86_400_000;
let kept: Map<string, string>;

/** As a page finds it that has just been loaded. */
async function load(chip = 'Mali-G710'): Promise<Aptitude> {
  vi.resetModules();
  const page = await import('./aptitude');
  page.meet(chip);
  return page;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('document', { hidden: false });
  kept = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value), removeItem: (key: string) => kept.delete(key),
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A chip that takes `ms` for a picture at medium, of which it is the `n`th, and says a few milliseconds later that it is done. */
function madeUpChip(ms: number | ((n: number) => number), { late = () => 4, lost = () => false }: { late?: () => number; lost?: () => boolean } = {}) {
  let done = 0, longest = 0;
  const chip = {
    pictures: 0,
    /** So many milliseconds of work it had before it at most. */
    get longest() {
      return longest;
    },
    draw: () => {
      const n = chip.pictures++;
      done = Math.max(done, performance.now()) + (typeof ms === 'number' ? ms : ms(n));
      longest = Math.max(longest, done - performance.now());
    },
    caughtUp: () => new Promise<void>((resolve) => setTimeout(resolve, done - performance.now() + late())),
    gone: lost,
  };
  return chip;
}

/** What the page knows after it has asked the chip, and how long that took. */
async function ask(page: Aptitude, made: 'low' | 'medium', chip: ReturnType<typeof madeUpChip>) {
  const start = performance.now();
  let took = 0;
  void page.examine(made, chip.draw, chip.caughtUp, chip.gone).then(() => (took = performance.now() - start));
  await vi.advanceTimersByTimeAsync(20_000);
  return { ...page.known(), took };
}

describe('a chip that is asked', () => {
  // Without the opponent, and on a table made for low, a picture is less work than what is asked for
  const onLow = (ms: number) => ms / 1.8, onMedium = (ms: number) => ms / 1.4;

  it('gets medium if it is quick, and low if it is like the Mali-G710 that needs 43 ms for a picture at medium', async () => {
    expect(await ask(await load(), 'low', madeUpChip(onLow(43)))).toMatchObject({ level: 'low', ms: expect.closeTo(43, -1) });
    expect(await ask(await load(), 'low', madeUpChip(onLow(12)))).toMatchObject({ level: 'medium' });
    expect(await ask(await load(), 'medium', madeUpChip(onMedium(43)))).toMatchObject({ level: 'low' });
    expect(await ask(await load(), 'medium', madeUpChip(onMedium(20)))).toMatchObject({ level: 'medium' });
  });

  it('keeps what it was taken for if it is neither quick nor slow', async () => {
    expect((await ask(await load(), 'low', madeUpChip(onLow(27)))).level).toBe('low');
    expect((await ask(await load(), 'medium', madeUpChip(onMedium(27)))).level).toBe('medium');
  });

  it('is heard out quickly, and never has much before it', async () => {
    for (const [ms, most] of [[2, 100], [7, 100], [26, 350], [60, 500], [200, 850]]) {
      const chip = madeUpChip(ms);
      expect((await ask(await load(), 'low', chip)).took).toBeLessThan(most);
      expect(chip.longest).toBeLessThanOrEqual(Math.max(35, 2 * ms));
    }
  });

  it('is not misjudged because it runs at a low speed at first, or the page is busy for a moment', async () => {
    // Eight times as slow after a rest, and quicker with every picture
    const wakes = madeUpChip((n) => 7 * Math.max(1, 8 - n));
    expect((await ask(await load(), 'low', wakes)).level).toBe('medium');
    let busy = 2;
    const missed = madeUpChip(7, { late: () => (busy-- === 0 ? 180 : 4) });
    expect((await ask(await load(), 'low', missed)).level).toBe('medium');
  });

  it('says nothing if a picture takes for ever, as without a graphics chip, if nobody looks at the page, or if the context is gone', async () => {
    const none = madeUpChip(1500);
    expect(await ask(await load(), 'low', none)).toEqual({ took: expect.closeTo(1504, -1) });
    expect(none.pictures).toBe(1);

    let left = 5;
    expect(await ask(await load(), 'low', madeUpChip(26, { lost: () => --left === 0 }))).not.toHaveProperty('level');
    const broken = madeUpChip(26);
    broken.caughtUp = () => Promise.reject(new Error('lost'));
    expect(await ask(await load(), 'low', broken)).not.toHaveProperty('level');
    expect(kept.size).toBe(0);
  });

  it('is asked once if it is quick, and again with every visit if it was not', async () => {
    let page = await load();
    expect(page.isOpen()).toBe(true);
    await ask(page, 'low', madeUpChip(7));
    expect(page.isOpen()).toBe(false);
    expect((await load()).isOpen()).toBe(false);

    kept.clear();
    page = await load();
    await ask(page, 'low', madeUpChip(26));
    expect(page.isOpen()).toBe(false);
    expect((await load()).isOpen()).toBe(true);
    // A match has the last word
    page.learn('low');
    expect((await load()).isOpen()).toBe(false);
  });
});

describe('what was learnt', () => {
  it('is still known after a reload, for a month', async () => {
    (await load()).learn('low');
    expect((await load()).known()).toEqual({ chip: 'Mali-G710', level: 'low', ms: null, at: Date.now() });
    vi.setSystemTime(Date.now() + 29 * DAY);
    expect((await load()).known()?.level).toBe('low');
    vi.setSystemTime(Date.now() + 2 * DAY);
    expect((await load()).known()).toBeNull();
  });

  it('is worth nothing for another chip', async () => {
    const page = await load();
    page.learn('low');
    expect((await load('Adreno (TM) 830')).known()).toBeNull();
    page.meet('Adreno (TM) 830');
    expect(page.known()).toBeNull();
  });

  it('is forgotten if it cannot be read', async () => {
    for (const value of ['', '{', 'null', '7', '{}', '{"chip":"Mali-G710"}', '{"chip":"Mali-G710","level":"best","at":0}', '{"chip":"Mali-G710","level":"low"}']) {
      kept.set(KEY, value);
      expect((await load()).known()).toBeNull();
    }
  });

  it('is known as long as the page is open if nothing can be kept', async () => {
    const refuse = () => {
      throw new Error('SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse, removeItem: refuse });
    const page = await load();
    expect(page.known()).toBeNull();
    page.learn('low');
    page.meet('Mali-G710');
    expect(page.known()?.level).toBe('low');
  });
});
