// The sounds of the games: at the 2D table they come as ever, and only while
// the 3D one is heard itself do they keep quiet.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The hook without React: the effects run once, and what is kept between two renders is
let kept: unknown[];
let next: number;
const keep = <T,>(make: () => T): T => {
  const i = next++;
  return (kept[i] ??= make()) as T;
};
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useRef: <T,>(first: T) => keep(() => ({ current: first })),
  useEffect: (effect: () => void) => void keep(() => effect() ?? true),
  useCallback: <T,>(fn: T, deps: unknown[]) => {
    const slot = keep(() => ({ fn, deps }));
    if (slot.deps.some((dep, i) => dep !== deps[i])) Object.assign(slot, { fn, deps });
    return slot.fn;
  },
}));

const ALL = ['deal', 'play', 'capture', 'slide', 'scopa', 'setteBello', 'victory', 'coin'] as const;

describe('useSound', () => {
  let started: Array<{ at: number; when: number }>;
  let sound: typeof import('./useSound');
  const render = (enabled = true) => {
    next = 0;
    return sound.useSound({ enabled });
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    kept = [];
    started = [];
    const context = {
      state: 'running', destination: {}, resume: () => Promise.resolve(),
      decodeAudioData: () => Promise.resolve({}),
      createBufferSource: () => ({ connect: vi.fn(), stop: vi.fn(), start: (when: number) => void started.push({ at: Date.now(), when }) }),
    };
    vi.stubGlobal('window', { AudioContext: function () { return context; } });
    vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: vi.fn(), removeEventListener: vi.fn() });
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('mp3')));
    sound = await import('./useSound');
    render();
    await vi.advanceTimersByTimeAsync(10);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('plays everything at once at the 2D table, also after the 3D one has gone', () => {
    const { play } = render();
    for (const type of ALL) play(type);
    expect(started).toEqual(ALL.map(() => ({ at: Date.now(), when: 0 })));
    sound.hearTable(true);
    sound.hearTable(false);
    started = [];
    for (const type of ALL) play(type);
    expect(started).toHaveLength(ALL.length);
  });

  it('leaves the cards, the coins and the broom to the 3D table, but not the end of a match', () => {
    const { play, playDeal } = render();
    sound.hearTable(true);
    for (const type of ALL) if (type !== 'victory') play(type);
    playDeal(3);
    vi.advanceTimersByTime(1000);
    expect(started).toHaveLength(0);
    play('victory');
    expect(started).toHaveLength(1);
  });

  it('gives the games the same functions in both views: turn timers depend on them', () => {
    const before = render();
    sound.hearTable(true);
    const after = render();
    expect(after.play).toBe(before.play);
    expect(after.playDeal).toBe(before.playDeal);
  });
});
