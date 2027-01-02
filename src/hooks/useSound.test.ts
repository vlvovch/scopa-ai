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

describe('the sound of the 3D table', () => {
  let made: Array<{ options?: AudioContextOptions; state: string; resume: ReturnType<typeof vi.fn> }>;
  let listeners: Record<string, () => void>;

  const on = async (userAgent: string, maxTouchPoints = 5) => {
    vi.resetModules();
    [kept, next, made, listeners] = [[], 0, [], {}];
    vi.stubGlobal('navigator', { userAgent, maxTouchPoints });
    vi.stubGlobal('window', {
      AudioContext: function (options?: AudioContextOptions) {
        const context = { options, state: 'suspended', resume: vi.fn(() => new Promise(() => {})), decodeAudioData: () => Promise.resolve({}) };
        made.push(context);
        return context;
      },
    });
    vi.stubGlobal('document', {
      visibilityState: 'visible', removeEventListener: vi.fn(), addEventListener: (type: string, listener: () => void) => void (listeners[type] = listener),
    });
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('mp3')));
    return import('./useSound');
  };

  afterEach(() => vi.unstubAllGlobals());

  it('has a larger buffer of its own on Android, and the 2D table keeps the smallest', async () => {
    const sound = await on('Mozilla/5.0 (Linux; Android 16; Pixel 7) Chrome/159');
    const game = sound.getAudioContext(), table = sound.getTableAudioContext();
    expect(table).not.toBe(game);
    expect(made.map(({ options }) => options)).toEqual([undefined, { latencyHint: 'balanced' }]);
    expect(sound.getTableAudioContext()).toBe(table);
    expect(sound.getAudioContext()).toBe(game);
  });

  it('has it with the desktop site too, where Chrome says it runs on Linux', async () => {
    const sound = await on('Mozilla/5.0 (X11; Linux x86_64) Chrome/159');
    expect(sound.getTableAudioContext()).not.toBe(sound.getAudioContext());
  });

  it('is started there by the same touch, although the other one never answers', async () => {
    const sound = await on('Mozilla/5.0 (Linux; Android 16; Pixel 7) Chrome/159');
    sound.useSound();
    sound.getTableAudioContext();
    listeners.touchstart();
    expect(made).toHaveLength(2);
    for (const { resume } of made) expect(resume).toHaveBeenCalledTimes(1);
  });

  it('goes through the one of the games everywhere else', async () => {
    const sound = await on('Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) Safari/605');
    expect(sound.getTableAudioContext()).toBe(sound.getAudioContext());
    expect(made.map(({ options }) => options)).toEqual([undefined]);
  });
});

describe('the Android app in the background', () => {
  type Context = { state: string; changed: () => void; started: number };
  let visibility: string;
  let looks: Array<() => void>;
  let context: Context;
  const show = (next: 'visible' | 'hidden') => {
    visibility = next;
    looks.forEach((look) => look());
  };

  const app = async (platform: 'android' | 'ios' | null) => {
    vi.resetModules();
    vi.doMock('../platform/native', () => ({ IS_NATIVE_BUILD: platform !== null, NATIVE_PLATFORM: platform }));
    [kept, next, looks, visibility] = [[], 0, [], 'visible'];
    vi.stubGlobal('window', {
      AudioContext: function () {
        const turn = (state: string) => () => {
          context.state = state;
          context.changed();
          return Promise.resolve();
        };
        const made = {
          state: 'running', changed: () => {}, started: 0, destination: {}, resume: turn('running'), suspend: turn('suspended'),
          addEventListener: (_: string, fn: () => void) => void (made.changed = fn), decodeAudioData: () => Promise.resolve({}),
          createBufferSource: () => ({ connect: () => {}, stop: () => {}, start: () => void made.started++ }),
        };
        return (context = made);
      },
    });
    vi.stubGlobal('document', {
      get visibilityState() { return visibility; },
      removeEventListener: () => {}, addEventListener: (type: string, fn: () => void) => void (type === 'visibilitychange' && looks.push(fn)),
    });
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('mp3')));
    const { useSound: listen } = await import('./useSound');
    const { play } = listen();
    await vi.waitFor(() => { play('deal'); expect(context.started).toBeGreaterThan(0); });
    context.started = 0;
    return play;
  };

  afterEach(() => {
    vi.doUnmock('../platform/native');
    vi.unstubAllGlobals();
  });

  it('makes no sound, and goes on when it is back', async () => {
    const play = await app('android');
    show('hidden');
    expect(context.state).toBe('suspended');
    play('play'); // The opponent moves on
    await Promise.resolve();
    expect([context.state, context.started]).toEqual(['suspended', 0]);
    show('visible');
    play('play');
    expect([context.state, context.started]).toEqual(['running', 1]);
  });

  it.each(['ios', null] as const)('is the only one that is told to stop (%s)', async (platform) => {
    const play = await app(platform);
    show('hidden');
    play('play');
    expect([context.state, context.started]).toEqual(['running', 1]);
  });
});
