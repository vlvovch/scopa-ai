// Runs public/sw.js itself, with stand-ins for the browser's caches and network.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

type FetchEvent = { request: { url: string; method: string; mode: string }; respondWith: (answer: Promise<Response>) => void };

function worker(answer: () => Response) {
  const stored: string[] = [];
  const listeners = new Map<string, (event: FetchEvent) => void>();
  const self = {
    location: { origin: 'https://playscopa.net' },
    addEventListener: (name: string, listener: (event: FetchEvent) => void) => listeners.set(name, listener),
  };
  const caches = {
    match: async () => undefined,
    open: async (cache: string) => ({ match: async () => undefined, put: async (request: { url: string }) => void stored.push(`${cache} ${new URL(request.url).pathname}`) }),
  };
  const source = readFileSync(resolve(__dirname, '../../public/sw.js'), 'utf8').replace('[__APP_ASSETS__]', '[]').replace('[__DECK_ASSETS__]', '[]');
  new Function('self', 'caches', 'fetch', source)(self, caches, async () => answer());

  return async (path: string) => {
    let given: Promise<Response> | undefined;
    listeners.get('fetch')!({
      request: { url: `https://playscopa.net${path}`, method: 'GET', mode: 'cors' },
      respondWith: (response) => (given = response),
    });
    const response = await given;
    await new Promise((done) => setTimeout(done));
    return { response, stored };
  };
}

const file = (type: string | null, status = 200) => () => {
  const response = new Response('x', { status });
  response.headers.delete('content-type');
  if (type) response.headers.set('content-type', type);
  return response;
};

describe('the service worker', () => {
  it('keeps scripts, cards and files without a type', async () => {
    expect((await worker(file('text/javascript; charset=utf-8'))('/assets/index-1.js')).stored).toEqual(['__GAME__-app-__BUILD_ID__ /assets/index-1.js']);
    expect((await worker(file('image/webp'))('/cards/sarde/back.webp')).stored).toEqual(['__GAME__-static-__STATIC_VER__ /cards/sarde/back.webp']);
    expect((await worker(file(null))('/assets/table3d-furbo-1.voice')).stored).toHaveLength(1);
  });

  it('hands on a page sent in place of a file, but does not keep it', async () => {
    const { response, stored } = await worker(file('text/html; charset=utf-8'))('/assets/index-1.js');
    expect(response?.status).toBe(200);
    expect(stored).toEqual([]);
    expect((await worker(file('text/html'))('/cards/sarde/back.webp')).stored).toEqual([]);
  });

  it('does not keep an error', async () => {
    expect((await worker(file('text/javascript', 404))('/assets/index-1.js')).stored).toEqual([]);
  });
});

/** The worker with caches that keep what they are given, and a network of which some paths are down. */
function offlineWorker(version = 'v2', kept = new Map<string, Map<string, Response>>()) {
  const down = new Set<string>();
  const pages = new Set<string>();
  const stuck = new Set<string>();
  const asked: string[] = [];
  const pathOf = (request: string | { url: string }) => new URL(typeof request === 'string' ? request : request.url, 'https://playscopa.net').pathname;
  const cacheOf = (name: string) => kept.get(name) ?? kept.set(name, new Map()).get(name)!;
  const fetch = async (request: string | { url: string }) => {
    const path = pathOf(request);
    asked.push(path);
    if (stuck.has(path)) return new Promise<Response>(() => {});
    if (down.has(path) || down.has('*')) throw new TypeError('Failed to fetch');
    return new Response(version, { headers: { 'content-type': pages.has(path) ? 'text/html' : 'image/webp' } });
  };
  const caches = {
    keys: async () => [...kept.keys()],
    delete: async (name: string) => kept.delete(name),
    match: async (request: string | { url: string }) => [...kept.values()].map((cache) => cache.get(pathOf(request))).find(Boolean),
    open: async (name: string) => ({
      keys: async () => [...cacheOf(name).keys()].map((path) => ({ url: `https://playscopa.net${path}` })),
      delete: async (request: string | { url: string }) => cacheOf(name).delete(pathOf(request)),
      match: async (request: string | { url: string }) => cacheOf(name).get(pathOf(request)),
      put: async (request: string | { url: string }, response: Response) => void cacheOf(name).set(pathOf(request), response),
      addAll: async (urls: { url: string }[]) => {
        const all = await Promise.all(urls.map((url) => fetch(url)));
        urls.forEach((url, i) => cacheOf(name).set(pathOf(url), all[i]));
      },
    }),
  };
  type Listener = (event: object) => void;
  const listeners = new Map<string, Listener>();
  const self = {
    location: { origin: 'https://playscopa.net' },
    navigator: { onLine: true },
    clients: { claim: () => {} },
    skipWaiting: () => {},
    addEventListener: (name: string, listener: Listener) => listeners.set(name, listener),
  };
  const source = readFileSync(resolve(__dirname, '../../public/sw.js'), 'utf8')
    .replace('[__APP_ASSETS__]', '["/", "/assets/index-1.js"]')
    .replaceAll('__STATIC_VER__', version)
    .replace('__ICON_PATH__', '/scopa-icon.svg')
    .replace('[__DECK_ASSETS__]', '["/cards/napoletane/back.webp", "/cards/sarde/back.webp", "/cards/sarde/cups-1.webp"]');
  new Function('self', 'caches', 'fetch', 'Request', source)(self, caches, fetch, class { constructor(public url: string) {} });

  /** Sends an event and waits for all the worker wants to finish. */
  const send = async (name: string, event: object) => {
    const work: Promise<unknown>[] = [];
    listeners.get(name)!({ waitUntil: (p: Promise<unknown>) => work.push(p), respondWith: (p: Promise<unknown>) => work.push(p), ...event });
    return Promise.all(work);
  };
  const status = async (allDecks: boolean) => {
    const answers: { ready: boolean; missing: number }[] = [];
    await send('message', { data: { type: 'offline-status', allDecks }, ports: [{ postMessage: (answer: { ready: boolean; missing: number }) => answers.push(answer) }] });
    return answers;
  };
  const open = (path: string) => send('fetch', { request: { url: `https://playscopa.net${path}`, method: 'GET', mode: 'navigate' } });
  const get = async (path: string) => {
    const [response] = await send('fetch', { request: { url: `https://playscopa.net${path}`, method: 'GET', mode: 'cors' } });
    return (response as Response | undefined)?.clone().text();
  };
  return { down, pages, stuck, asked, kept, self, send, status, open, get };
}

describe('the offline copy', () => {
  const card = '/cards/napoletane/cups-7.webp';

  it('is there although a card could not be loaded, and gets the card with the next launch', async () => {
    const sw = offlineWorker();
    sw.down.add(card);
    await sw.send('install', {});
    expect(await sw.status(false)).toEqual([{ ready: false, missing: 1 }]);
    sw.down.clear();
    await sw.open('/');
    expect(await sw.status(false)).toEqual([{ ready: true, missing: 0 }]);
  });

  it('is not made without the app itself', async () => {
    const sw = offlineWorker();
    sw.down.add('/assets/index-1.js');
    await expect(sw.send('install', {})).rejects.toThrow();
  });

  it('is not made with a page in place of a script', async () => {
    const sw = offlineWorker();
    sw.pages.add('/assets/index-1.js');
    await expect(sw.send('install', {})).rejects.toThrow('/assets/index-1.js');
  });

  it('is there soon although a card hangs', async () => {
    vi.useFakeTimers();
    try {
      const sw = offlineWorker();
      sw.stuck.add(card);
      const installed = sw.send('install', {});
      await vi.advanceTimersByTimeAsync(6000);
      await installed;
      expect([...sw.kept.get('__GAME__-app-__BUILD_ID__')!.keys()]).toEqual(['/', '/assets/index-1.js']);
      // The others did not wait for it
      expect(sw.kept.get('__GAME__-static-v2')!.has('/cards/napoletane/clubs-10.webp')).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('gets a missing card when the start screen asks', async () => {
    const sw = offlineWorker();
    sw.down.add(card);
    await sw.send('install', {});
    sw.down.clear();
    expect(await sw.status(false)).toEqual([{ ready: false, missing: 1 }]);
    expect(await sw.status(false)).toEqual([{ ready: true, missing: 0 }]);
  });

  it('does not try every file while nothing gets through', async () => {
    const sw = offlineWorker();
    await sw.send('install', {});
    sw.asked.length = 0;
    sw.self.navigator.onLine = false;
    await sw.status(true);
    expect(sw.asked).toEqual([]);

    const patchy = offlineWorker();
    patchy.down.add('*');
    await expect(patchy.send('install', {})).rejects.toThrow();
    expect(patchy.asked.length).toBeLessThan(20);
  });

  it('does not keep a page sent in place of a card', async () => {
    const sw = offlineWorker();
    sw.pages.add(card);
    await sw.send('install', {});
    expect(await sw.status(false)).toEqual([{ ready: false, missing: 1 }]);
  });

  it('has the other decks only once the installed app asks for them', async () => {
    const sw = offlineWorker();
    await sw.send('install', {});
    expect(await sw.status(false)).toEqual([{ ready: true, missing: 0 }]);
    expect(sw.asked.filter((path) => path.startsWith('/cards/sarde/'))).toEqual([]);
    expect(await sw.status(true)).toEqual([{ ready: false, missing: 2 }]);
    expect(await sw.status(true)).toEqual([{ ready: true, missing: 0 }]);
    // The default deck, which was there, is not loaded a second time
    expect(sw.asked.filter((path) => path === '/cards/napoletane/back.webp')).toHaveLength(1);
  });

  it('keeps the cards of the version before until the new ones are complete', async () => {
    const before = offlineWorker('v2');
    await before.send('install', {});
    await before.status(true);

    const sw = offlineWorker('v3', before.kept);
    sw.down.add(card);
    await sw.send('install', {});
    await sw.send('activate', {});
    expect(await sw.get(card)).toBe('v2');
    expect(await sw.get('/cards/napoletane/cups-6.webp')).toBe('v3');
    // The other deck this device had is brought up to date too
    expect(await sw.get('/cards/sarde/cups-1.webp')).toBe('v3');
    expect([...sw.kept.keys()]).toContain('__GAME__-static-v2');

    sw.down.clear();
    await sw.open('/');
    expect(await sw.get(card)).toBe('v3');
    expect([...sw.kept.keys()]).not.toContain('__GAME__-static-v2');
  });

  it('leaves the cards of the next version alone while they are being saved', async () => {
    const sw = offlineWorker('v2');
    await sw.send('install', {});
    await sw.send('activate', {});
    const next = offlineWorker('v3', sw.kept);
    await next.send('install', {});
    // The old worker still runs, and the player opens the game once more
    await sw.open('/');
    await sw.status(false);
    expect(sw.kept.get('__GAME__-static-v3')?.has(card)).toBe(true);
    await next.send('activate', {});
    expect(await next.status(false)).toEqual([{ ready: true, missing: 0 }]);
    expect([...next.kept.keys()]).not.toContain('__GAME__-static-v2');
  });

  it('drops the caches of older builds, and older cards once the new ones are there', async () => {
    const kept = new Map([['__GAME__-app-old', new Map()], ['__GAME__-static-v1', new Map()], ['__GAME__-v18', new Map()], ['other', new Map()]]);
    const sw = offlineWorker('v2', kept);
    await sw.send('install', {});
    await sw.send('activate', {});
    expect([...sw.kept.keys()].sort()).toEqual(['__GAME__-app-__BUILD_ID__', '__GAME__-static-v2', 'other']);
  });

  it('starts the game without a network', async () => {
    const sw = offlineWorker();
    await sw.send('install', {});
    sw.down.add('*');
    const [page] = await sw.open('/scopa');
    expect(await (page as Response).text()).toBe('v2');
  });
});
