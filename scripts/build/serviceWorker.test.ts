// Runs public/sw.js itself, with stand-ins for the browser's caches and network.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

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
    open: async (cache: string) => ({ put: async (request: { url: string }) => void stored.push(`${cache} ${new URL(request.url).pathname}`) }),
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
function offlineWorker() {
  const kept = new Map<string, Map<string, Response>>();
  const down = new Set<string>();
  const pages = new Set<string>();
  const asked: string[] = [];
  const pathOf = (request: string | { url: string }) => new URL(typeof request === 'string' ? request : request.url, 'https://playscopa.net').pathname;
  const cacheOf = (name: string) => kept.get(name) ?? kept.set(name, new Map()).get(name)!;
  const fetch = async (request: string | { url: string }) => {
    const path = pathOf(request);
    asked.push(path);
    if (down.has(path) || down.has('*')) throw new TypeError('Failed to fetch');
    return new Response('x', { headers: { 'content-type': pages.has(path) ? 'text/html' : 'image/webp' } });
  };
  const caches = {
    open: async (name: string) => ({
      match: async (request: string | { url: string }) => cacheOf(name).get(pathOf(request)),
      put: async (request: string | { url: string }, response: Response) => void cacheOf(name).set(pathOf(request), response),
      addAll: async (urls: string[]) => {
        const all = await Promise.all(urls.map((url) => fetch(url)));
        urls.forEach((url, i) => cacheOf(name).set(pathOf(url), all[i]));
      },
    }),
  };
  type Listener = (event: object) => void;
  const listeners = new Map<string, Listener>();
  const self = {
    location: { origin: 'https://playscopa.net' },
    skipWaiting: () => {},
    addEventListener: (name: string, listener: Listener) => listeners.set(name, listener),
  };
  const source = readFileSync(resolve(__dirname, '../../public/sw.js'), 'utf8')
    .replace('[__APP_ASSETS__]', '["/", "/assets/index-1.js"]')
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
  return { down, pages, asked, send, status, open };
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

  it('starts the game without a network', async () => {
    const sw = offlineWorker();
    await sw.send('install', {});
    sw.down.add('*');
    const [page] = await sw.open('/scopa');
    expect(await (page as Response).text()).toBe('x');
  });
});
