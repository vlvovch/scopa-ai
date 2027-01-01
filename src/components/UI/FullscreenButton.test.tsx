// The whole-screen button: offered only where the browser can do it and the
// page does not fill the screen already, and the same in Safari's old names.
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../i18n/en';
import { isFullscreen, offersFullscreen, onFullscreenChange, toggleFullscreen } from '../../platform/fullscreen';
import { FullscreenButton } from './FullscreenButton';

type Page = NonNullable<Parameters<typeof isFullscreen>[0]>;

/** A page in a browser with the standard names, or with Safari's old ones. */
function fakePage(old = false) {
  const listeners = new Map<string, Set<() => void>>();
  let filled = false;
  const set = (next: boolean) => {
    filled = next;
    listeners.get(old ? 'webkitfullscreenchange' : 'fullscreenchange')?.forEach((l) => l());
  };
  const enter = vi.fn(async () => set(true));
  const leave = vi.fn(async () => set(false));
  const page = {
    addEventListener: (name: string, l: () => void) => void listeners.set(name, (listeners.get(name) ?? new Set()).add(l)),
    removeEventListener: (name: string, l: () => void) => void listeners.get(name)?.delete(l),
    documentElement: old ? { webkitRequestFullscreen: enter } : { requestFullscreen: enter },
    ...(old
      ? { webkitFullscreenEnabled: true, webkitExitFullscreen: leave }
      : { fullscreenEnabled: true, exitFullscreen: leave }),
  } as unknown as Page;
  Object.defineProperty(page, old ? 'webkitFullscreenElement' : 'fullscreenElement', { get: () => (filled ? {} : null) });
  return { page, enter, leave, listening: () => [...listeners.values()].reduce((n, l) => n + l.size, 0) };
}

describe('offersFullscreen', () => {
  it('is for the website in a browser that can do it', () => {
    expect(offersFullscreen(fakePage().page, false, false)).toBe(true);
    expect(offersFullscreen(fakePage(true).page, false, false)).toBe(true);
  });

  it('is not for the apps, nor for the site installed as one', () => {
    expect(offersFullscreen(fakePage().page, true, false)).toBe(false);
    expect(offersFullscreen(fakePage().page, false, true)).toBe(false);
  });

  it('is not where the browser has none (iPhone) or refuses (a frame)', () => {
    expect(offersFullscreen({ documentElement: {} } as Page, false, false)).toBe(false);
    expect(offersFullscreen({ fullscreenEnabled: false, documentElement: {} } as Page, false, false)).toBe(false);
    expect(offersFullscreen(undefined, false, false)).toBe(false);
  });
});

describe.each([['standard names', false], ['the old names of Safari', true]])('toggleFullscreen, %s', (_, old) => {
  it('fills the screen, leaves it again, and tells who listens', async () => {
    const { page, enter, leave, listening } = fakePage(old);
    const changed = vi.fn();
    const stop = onFullscreenChange(changed, page);
    await toggleFullscreen(page);
    expect([isFullscreen(page), enter.mock.calls.length, changed.mock.calls.length]).toEqual([true, 1, 1]);
    await toggleFullscreen(page);
    expect([isFullscreen(page), leave.mock.calls.length, changed.mock.calls.length]).toEqual([false, 1, 2]);
    stop();
    expect(listening()).toBe(0);
  });
});

it('leaves everything as it is when the browser refuses', async () => {
  const { page, enter } = fakePage();
  enter.mockRejectedValueOnce(new TypeError('not now'));
  await expect(toggleFullscreen(page)).resolves.toBeUndefined();
  expect(isFullscreen(page)).toBe(false);
});

describe('FullscreenButton', () => {
  afterEach(() => void vi.unstubAllGlobals());

  it('is there, with its name, where the browser can do it', () => {
    vi.stubGlobal('document', fakePage().page);
    expect(renderToStaticMarkup(<FullscreenButton />)).toContain(`aria-label="${en.controls.fullscreen}"`);
  });

  it('is not there otherwise', () => {
    vi.stubGlobal('document', { documentElement: {} });
    expect(renderToStaticMarkup(<FullscreenButton />)).toBe('');
  });
});
