import { beforeEach, describe, it, expect, vi } from 'vitest';
import { startPreviousApp } from './previousAppStart';
import { previousApp } from './previousApp';
import { createNativeStorage, type NativeStorage } from './storage';

function setup(saved: Record<string, string> = {}, degraded: string[] = []) {
  const map = new Map(Object.entries(saved));
  const flush = vi.fn(async () => {});
  const storage = {
    get: (k: string) => map.get(k) ?? null, set: (k: string, v: string) => void map.set(k, v), remove: (k: string) => void map.delete(k), flush, degraded, unsaved: [],
  } as unknown as NativeStorage;
  return { map, storage, flush };
}
const plugin = (taken: { data?: string; failed?: boolean }, updated = true) => ({
  take: async () => taken, status: async () => ({ updated }), open: async () => {}, addListener: vi.fn(async () => ({ remove: async () => {} })),
});
const DATA = JSON.stringify({ v: 1, left: 0, data: { 'scopa-language': 'it', 'scopa-game-stats': '{"games":[{"id":"a","timestamp":1}]}' } });

describe('startPreviousApp', () => {
  beforeEach(() => previousApp.set({ available: false, dialog: null, moved: null }));

  it('offers it once after the update, and only with a connection', async () => {
    await startPreviousApp(setup().storage, plugin({}), true);
    expect(previousApp.get()).toMatchObject({ available: true, dialog: 'offer' });
    await startPreviousApp(setup().storage, plugin({}), false);
    expect(previousApp.get()).toMatchObject({ available: true, dialog: null });
    await startPreviousApp(setup({ 'previous-app': 'later' }).storage, plugin({}), true);
    expect(previousApp.get()).toMatchObject({ available: true, dialog: null });
  });

  it('says nothing in a new installation or once it is done', async () => {
    await startPreviousApp(setup().storage, plugin({}, false), true);
    expect(previousApp.get()).toMatchObject({ available: false, dialog: null });
    await startPreviousApp(setup({ 'previous-app': 'moved' }).storage, plugin({}), true);
    expect(previousApp.get()).toMatchObject({ available: false, dialog: null });
  });

  it('puts in place what has arrived, saves it and tells', async () => {
    const { map, storage, flush } = setup();
    await startPreviousApp(storage, plugin({ data: DATA }), true);
    expect(map.get('scopa-language')).toBe('it');
    expect(map.get('previous-app')).toBe('moved');
    expect(flush).toHaveBeenCalledTimes(2);
    expect(previousApp.get()).toMatchObject({ available: false, dialog: 'moved', moved: { scopa: 1 } });
  });

  it('keeps the way open when the browser had nothing', async () => {
    const { map, storage } = setup();
    await startPreviousApp(storage, plugin({ data: '{"v":1,"left":0,"data":{"scopa-language":"it"}}' }), true);
    expect(map.get('previous-app')).toBe('later');
    expect(previousApp.get()).toMatchObject({ available: true, dialog: 'moved' });
  });

  it.each([
    ['a link that does not decrypt', setup(), plugin({ failed: true })],
    ['data of another kind', setup(), plugin({ data: '{"v":9}' })],
    ['saved data that could not be read', setup({}, ['files:*']), plugin({ data: DATA })],
  ])('changes nothing after %s, and lets the player try again', async (_, { map, storage }, sent) => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    await startPreviousApp(storage, sent, true);
    expect(map.size).toBe(0);
    expect(previousApp.get()).toMatchObject({ available: true, dialog: 'failed' });
    quiet.mockRestore();
  });

  it('does not call it done while something could not be saved, and the next try does it', async () => {
    const quiet = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')].map((spy) => spy.mockImplementation(() => {}));
    const disk = { prefs: new Map<string, string>(), files: new Map<string, string>(), full: true };
    const start = async () => {
      const storage = createNativeStorage({
        prefs: { keys: async () => [...disk.prefs.keys()], get: async (k) => disk.prefs.get(k) ?? null, set: async (k, v) => void disk.prefs.set(k, v), remove: async (k) => void disk.prefs.delete(k) },
        files: {
          list: async () => [...disk.files.keys()],
          read: async (n) => disk.files.get(n) ?? null,
          write: async (n, v) => {
            if (disk.full) throw new Error('disk full');
            disk.files.set(n, v);
          },
          remove: async (n) => void disk.files.delete(n),
        },
        secrets: { get: async () => null, set: async () => {}, remove: async () => {} },
      });
      await storage.ready();
      return storage;
    };
    await startPreviousApp(await start(), plugin({ data: DATA }), true);
    expect(previousApp.get()).toMatchObject({ available: true, dialog: 'failed' });
    expect(disk.prefs.has('previous-app')).toBe(false);

    // The app is started again: the offer is still there
    const again = await start();
    expect(again.get('scopa-game-stats')).toBeNull();
    await startPreviousApp(again, plugin({}), true);
    expect(previousApp.get()).toMatchObject({ available: true, dialog: 'offer' });

    disk.full = false;
    await startPreviousApp(again, plugin({ data: DATA }), true);
    expect(previousApp.get()).toMatchObject({ available: false, dialog: 'moved', moved: { scopa: 1 } });
    expect(JSON.parse(disk.files.get('scopa-game-stats.json')!).games).toHaveLength(1);
    expect(disk.prefs.get('previous-app')).toBe('moved');
    quiet.forEach((spy) => spy.mockRestore());
  });

  it('starts over at the same address when it arrives, for that may name an invitation still open', async () => {
    const shell = plugin({}), location = { reload: vi.fn(), replace: vi.fn() };
    vi.stubGlobal('window', { location });
    await startPreviousApp(setup().storage, shell, true);
    const [event, arrived] = shell.addListener.mock.calls[0] as unknown as [string, () => void];
    arrived();
    vi.unstubAllGlobals();
    expect(event).toBe('arrived');
    expect(location.reload).toHaveBeenCalledTimes(1);
    expect(location.replace).not.toHaveBeenCalled();
  });
});
