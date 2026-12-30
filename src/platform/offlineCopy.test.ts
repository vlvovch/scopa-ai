import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isInstalledApp, watchOfflineCopy, type OfflineCopy } from './offlineCopy';

describe('isInstalledApp', () => {
  it('is the Play Store app or a site on the home screen', () => {
    expect(isInstalledApp('android-app://net.vovchenko.scopaai/', false, false)).toBe(true);
    expect(isInstalledApp('', true, false)).toBe(true);
    expect(isInstalledApp('', false, true)).toBe(true);
  });

  it('is not a browser tab, also when a link in another Android app opened it', () => {
    expect(isInstalledApp('', false, false)).toBe(false);
    expect(isInstalledApp('https://www.google.com/', false, false)).toBe(false);
    expect(isInstalledApp('android-app://com.google.android.gm/', false, false)).toBe(false);
  });
});

describe('watchOfflineCopy', () => {
  type Answer = { ready: boolean; missing: number } | null;
  const browser = { onLine: true, registered: true, active: true, answers: [] as Answer[], asked: 0, loaded: true, online: () => {}, takeOver: () => {} };
  let said: OfflineCopy[];

  beforeEach(() => {
    vi.useFakeTimers();
    said = [];
    Object.assign(browser, { onLine: true, registered: true, active: true, answers: [], asked: 0, loaded: true });
    const worker = {
      postMessage: (_: unknown, [port]: MessagePort[]) => {
        browser.asked++;
        const answer = browser.answers.length > 1 ? browser.answers.shift() : browser.answers[0];
        if (answer) port.postMessage(answer);
      },
    };
    vi.stubGlobal('navigator', {
      get onLine() { return browser.onLine; },
      serviceWorker: {
        getRegistration: async () => (browser.registered ? { active: browser.active ? worker : null } : undefined),
        addEventListener: (_: string, listener: () => void) => (browser.takeOver = listener),
      },
    });
    vi.stubGlobal('document', { get readyState() { return browser.loaded ? 'complete' : 'interactive'; } });
    vi.stubGlobal('window', { addEventListener: (_: string, listener: () => void) => (browser.online = listener) });
    // Delivers at once, so that the made-up clock is the only one
    vi.stubGlobal('MessageChannel', class {
      port1: { onmessage?: (event: { data: unknown }) => void; close: () => void } = { close: () => {} };
      port2 = { postMessage: (data: unknown) => this.port1.onmessage?.({ data }) };
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const watch = () => watchOfflineCopy((state) => said[said.length - 1] !== state && said.push(state), true);

  it('says that it is being saved, then that it is there, and asks no more', async () => {
    browser.answers = [{ ready: false, missing: 9 }, { ready: false, missing: 2 }, { ready: true, missing: 0 }];
    const done = watch();
    await vi.advanceTimersByTimeAsync(7000);
    await done;
    expect(said).toEqual(['saving', 'ready']);
    expect(browser.asked).toBe(3);
  });

  it('asks ever more rarely while nothing arrives', async () => {
    browser.answers = [{ ready: false, missing: 9 }];
    void watch();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(browser.asked).toBeGreaterThan(5);
    expect(browser.asked).toBeLessThan(12);
  });

  it('is silent without a network, and goes on when it is back', async () => {
    browser.onLine = false;
    browser.answers = [{ ready: true, missing: 0 }];
    const done = watch();
    await vi.advanceTimersByTimeAsync(60_000);
    expect([said, browser.asked]).toEqual([[null], 0]);
    browser.onLine = true;
    browser.online();
    await done;
    expect(said).toEqual([null, 'ready']);
  });

  it('survives an answer that comes too late', async () => {
    browser.answers = [null, null, { ready: true, missing: 0 }];
    const done = watch();
    await vi.advanceTimersByTimeAsync(20_000);
    await done;
    expect(said).toEqual(['ready']);
  });

  it('leaves a worker alone that does not know the question, and asks the next one', async () => {
    browser.answers = [null];
    const done = watch();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect([said, browser.asked]).toEqual([[null], 5]);
    browser.answers = [{ ready: true, missing: 0 }];
    browser.takeOver();
    await vi.advanceTimersByTimeAsync(4000);
    await done;
    expect(said).toEqual([null, 'ready']);
  });

  it('waits for a page that loads slowly, since the worker is registered after that', async () => {
    Object.assign(browser, { registered: false, loaded: false, answers: [{ ready: true, missing: 0 }] });
    const done = watch();
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    Object.assign(browser, { registered: true, loaded: true });
    await vi.advanceTimersByTimeAsync(4000);
    await done;
    expect(said).toEqual(['ready']);
  });

  it('stops looking where no worker is ever registered', async () => {
    browser.registered = false;
    const done = watch();
    await vi.advanceTimersByTimeAsync(60_000);
    await done;
    expect([said, browser.asked]).toEqual([[null], 0]);
  });

  it('takes back what it said when the installation fails', async () => {
    browser.active = false;
    const done = watch();
    await vi.advanceTimersByTimeAsync(4000);
    browser.registered = false;
    await vi.advanceTimersByTimeAsync(60_000);
    await done;
    expect(said).toEqual(['saving', null]);
  });
});
