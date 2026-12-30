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
  const source = readFileSync(resolve(__dirname, '../../public/sw.js'), 'utf8').replace('[__APP_ASSETS__]', '[]');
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
