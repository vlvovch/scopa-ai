import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const A = 'https://playscopa.net/join/SCOPA-AAAA', B = 'playscopa://join/BRISCOLA-BBBB';

/** The app as Capacitor 8 runs it, and the page in it, which can be loaded again. */
function app(system: 'ios' | 'android') {
  let named: string | undefined; // iOS: the last link, Android: the one the app started with
  const kept: string[] = [];
  let listener: ((opened: { url: string }) => void) | null = null;
  const session = new Map<string, string>(), saved = new Map<string, string>();
  const page = { asked: [] as string[], path: '/', listens: true };
  const queue: Array<() => void> = []; // The shell answers in order

  const shell = {
    addListener: (_: string, l: (opened: { url: string }) => void) => {
      queue.push(() => {
        listener = l;
        for (const url of kept.splice(0)) l({ url });
      });
      return Promise.resolve({});
    },
    getLaunchUrl: () => new Promise<{ url: string } | undefined>((resolve) => {
      queue.push(() => resolve(named ? { url: named } : undefined));
      setTimeout(() => { for (const answer of queue.splice(0)) answer(); }, 1);
    }),
  };
  return {
    page, saved,
    /** A link is tapped; `lost`: the page has just been stopped, and the shell does not know it yet. */
    tap(url: string, how: 'start' | 'running' | 'lost' = 'running') {
      if (system === 'ios' || how === 'start') named = url;
      if (how === 'lost') return;
      if (listener) listener({ url });
      else kept.push(url);
    },
    /** The page is gone; from now on the shell keeps what comes. */
    stop() { listener = null; page.listens = false; },
    async load() {
      listener = null;
      page.listens = false;
      vi.resetModules();
      vi.stubGlobal('CustomEvent', class { constructor(public type: string, public init: { detail: { joinCode: string } }) {} });
      vi.stubGlobal('window', {
        sessionStorage: { getItem: (k: string) => session.get(k) ?? null, setItem: (k: string, v: string) => void session.set(k, v) },
        location: { get pathname() { return page.path; } },
        history: { replaceState: (_: unknown, __: string, path: string) => { page.path = path; } },
        // As dispatchEvent: false once a listener has cancelled the event
        dispatchEvent: (event: { init: { detail: { joinCode: string } } }) => {
          if (page.listens) page.asked.push(event.init.detail.joinCode);
          return !page.listens;
        },
      });
      vi.doMock('./storage', () => ({ storage: { get: (k: string) => saved.get(k) ?? null } }));
      const links = await import('./openedLinks');
      const start = links.takeOpenedLinks(shell);
      await vi.advanceTimersByTimeAsync(1);
      await start;
      page.listens = true; // The first render
      await vi.advanceTimersByTimeAsync(100);
      return links;
    },
  };
}

describe.each(['ios', 'android'] as const)('a link the %s app is opened with', (system) => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.doUnmock('./storage');
  });

  it('is in the address before the first render, and named once', async () => {
    const { tap, load, page } = app(system);
    tap(A, 'start');
    await load();
    expect(page).toMatchObject({ path: '/join/SCOPA-AAAA', asked: [] });
  });

  it('is not opened again when the page is loaded again', async () => {
    const { tap, load, page } = app(system);
    tap(A, 'start');
    await load();
    page.path = '/'; // Answered with Cancel, or played and left
    await load();
    expect(page).toMatchObject({ path: '/', asked: [] });
  });

  it('is kept while it is still open there', async () => {
    const { tap, load, page } = app(system);
    tap(A, 'start');
    await load();
    await load();
    expect(page.path).toBe('/join/SCOPA-AAAA');
  });

  it('goes to the game while the app runs', async () => {
    const { tap, load, page } = app(system);
    await load();
    tap(B);
    expect(page).toMatchObject({ path: '/', asked: ['BRISCOLA-BBBB'] });
  });

  it('does not come back once the game has answered it', async () => {
    const { tap, load, page } = app(system);
    const { markLinkDone } = await load();
    tap(A);
    markLinkDone('/join/SCOPA-AAAA');
    await load();
    expect(page).toMatchObject({ path: '/', asked: ['SCOPA-AAAA'] });
  });

  it('counts when it is tapped a second time, also while the page is gone', async () => {
    const { tap, load, stop, page } = app(system);
    tap(A, 'start');
    await load();
    page.path = '/';
    tap(A);
    expect(page.asked).toEqual(['SCOPA-AAAA']);
    stop();
    tap(A);
    await load();
    expect(page.path).toBe('/join/SCOPA-AAAA');
  });

  it('that names only a game does nothing while the app runs, nor later', async () => {
    const { tap, load, page } = app(system);
    await load();
    tap('playscopa://briscola');
    await load();
    expect(page).toMatchObject({ path: '/', asked: [] });
  });

  it('is asked about again while its question is open', async () => {
    const { tap, load, page } = app(system);
    const { markLinkDone } = await load();
    tap(B);
    await load();
    expect(page.path).toBe('/join/BRISCOLA-BBBB');
    page.path = '/'; // Left
    tap(A);
    markLinkDone('/join/SCOPA-AAAA');
    tap(A); // Again, after it was answered
    await load();
    expect(page.path).toBe('/join/SCOPA-AAAA');
    page.path = '/';
    await load();
    expect(page.path).toBe('/');
  });

  it('replaces one whose question is still open', async () => {
    const { tap, load, stop, page } = app(system);
    await load();
    tap(B);
    stop();
    tap(A);
    await load();
    expect(page.path).toBe('/join/SCOPA-AAAA');
    page.path = '/';
    await load();
    expect(page.path).toBe('/');
  });

  it('replaces the one the app was started with, also when that was tapped again', async () => {
    const { tap, load, page } = app(system);
    tap(A, 'start');
    const { markLinkDone } = await load();
    page.path = '/';
    tap(A);
    tap(B);
    await load();
    expect(page.path).toBe('/join/BRISCOLA-BBBB');
    page.path = '/';
    tap(A);
    tap(B);
    markLinkDone('/join/BRISCOLA-BBBB');
    await load();
    expect(page.path).toBe('/');
  });

  it('stays open when a link that names only a game follows', async () => {
    const { tap, load, stop, page } = app(system);
    await load();
    tap(A);
    stop();
    tap('playscopa://briscola');
    await load();
    expect(page.path).toBe('/join/SCOPA-AAAA');
    page.path = '/';
    await load();
    expect(page.path).toBe('/');
  });

  it('never takes the seat in another room: the game asks', async () => {
    const { tap, load, stop, page, saved } = app(system);
    tap(A, 'start');
    await load();
    page.path = '/join/SCOPA-CCCC'; // Meanwhile in a room of their own
    saved.set('scopa-mp-session', JSON.stringify({ roomCode: 'SCOPA-CCCC' }));
    await load();
    expect(page).toMatchObject({ path: '/join/SCOPA-CCCC', asked: [] });
    stop();
    tap(B);
    await load();
    expect(page).toMatchObject({ path: '/join/SCOPA-CCCC', asked: ['BRISCOLA-BBBB'] });
    await load(); // Not answered yet
    expect(page).toMatchObject({ path: '/join/SCOPA-CCCC', asked: ['BRISCOLA-BBBB', 'BRISCOLA-BBBB'] });
  });

  it('nor when the server was never reached, so that the address does not name the room', async () => {
    const { tap, load, stop, page, saved } = app(system);
    saved.set('scopa-mp-session', JSON.stringify({ roomCode: 'SCOPA-CCCC' }));
    await load();
    stop();
    tap(A);
    await load();
    expect(page).toMatchObject({ path: '/', asked: ['SCOPA-AAAA'] });
  });

  it('opens the lobby at once when the app starts with it, or when the seat is in that room', async () => {
    const { tap, load, stop, page, saved } = app(system);
    saved.set('scopa-mp-session', JSON.stringify({ roomCode: 'SCOPA-AAAA' }));
    tap(B, 'start');
    await load();
    expect(page).toMatchObject({ path: '/join/BRISCOLA-BBBB', asked: [] });
    page.path = '/';
    stop();
    tap(A);
    await load();
    expect(page).toMatchObject({ path: '/join/SCOPA-AAAA', asked: [] });
  });
});

describe('on iOS, where the page may be stopped at any time', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.doUnmock('./storage');
  });

  it('a link that went to a page just stopped is not lost', async () => {
    const { tap, load, page } = app('ios');
    tap(A, 'start');
    await load();
    page.path = '/';
    tap(B, 'lost');
    await load();
    expect(page.path).toBe('/join/BRISCOLA-BBBB');
  });
});
