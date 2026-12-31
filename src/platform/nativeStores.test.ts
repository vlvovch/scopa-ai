// The Capacitor-backed stores: pins the contract storage.ts relies on —
// a read resolves null when nothing is saved and rejects when it could not
// read — so a failed read can never look like "empty" and get overwritten.
// The plugins are mocked; the module is re-imported per test because it
// caches the data-directory check.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  Filesystem: {
    readdir: vi.fn(),
    readFile: vi.fn(),
    writeFile: vi.fn(),
    deleteFile: vi.fn(),
    rename: vi.fn(),
    mkdir: vi.fn(),
  },
  Preferences: {
    configure: vi.fn(),
    get: vi.fn(),
    set: vi.fn(),
    remove: vi.fn(),
    keys: vi.fn(),
  },
  SecureStorage: { get: vi.fn(), set: vi.fn(), remove: vi.fn() },
}));

vi.mock('@capacitor/filesystem', () => ({
  Filesystem: mocks.Filesystem,
  Directory: { Library: 'LIBRARY' },
  Encoding: { UTF8: 'utf8' },
}));
vi.mock('@capacitor/preferences', () => ({ Preferences: mocks.Preferences }));
vi.mock('./keychain', () => ({ SecureStorage: mocks.SecureStorage }));

const listing = (names: string[]) => ({ files: names.map((name) => ({ name })) });

async function freshStores() {
  vi.resetModules();
  const { createCapacitorStores } = await import('./nativeStores');
  return createCapacitorStores();
}

beforeEach(() => {
  for (const group of Object.values(mocks)) {
    for (const fn of Object.values(group)) fn.mockReset();
  }
  mocks.Preferences.configure.mockResolvedValue(undefined);
});

describe('files backend', () => {
  it('first launch: no data directory means nothing saved (and nothing is created)', async () => {
    mocks.Filesystem.readdir.mockResolvedValueOnce(listing(['Caches', 'Preferences']));
    const stores = await freshStores();
    await expect(stores.files.list()).resolves.toEqual([]);
    expect(mocks.Filesystem.readdir).toHaveBeenCalledTimes(1);
    expect(mocks.Filesystem.mkdir).not.toHaveBeenCalled();
  });

  it('lists the saved files when the directory exists', async () => {
    mocks.Filesystem.readdir
      .mockResolvedValueOnce(listing(['scopa-data']))
      .mockResolvedValueOnce(listing(['scopa-game-stats.json', 'scopa-game-state.json']));
    const stores = await freshStores();
    await expect(stores.files.list()).resolves.toEqual(['scopa-game-stats.json', 'scopa-game-state.json']);
    expect(mocks.Filesystem.readdir).toHaveBeenLastCalledWith({ path: 'scopa-data', directory: 'LIBRARY' });
  });

  it('rejects when the directory or its parent cannot be listed', async () => {
    mocks.Filesystem.readdir
      .mockResolvedValueOnce(listing(['scopa-data']))
      .mockRejectedValueOnce(new Error('EIO'));
    let stores = await freshStores();
    await expect(stores.files.list()).rejects.toThrow('EIO');

    mocks.Filesystem.readdir.mockRejectedValueOnce(new Error('Library unavailable'));
    stores = await freshStores();
    await expect(stores.files.list()).rejects.toThrow('Library unavailable');
  });

  it('read returns the text, and rejects on failure instead of pretending the file is missing', async () => {
    mocks.Filesystem.readFile.mockResolvedValueOnce({ data: '{"games":[]}' });
    const stores = await freshStores();
    await expect(stores.files.read('scopa-game-stats.json')).resolves.toBe('{"games":[]}');
    expect(mocks.Filesystem.readFile).toHaveBeenCalledWith({
      path: 'scopa-data/scopa-game-stats.json',
      directory: 'LIBRARY',
      encoding: 'utf8',
    });

    mocks.Filesystem.readFile.mockRejectedValueOnce(new Error('EACCES'));
    await expect(stores.files.read('scopa-game-stats.json')).rejects.toThrow('EACCES');

    mocks.Filesystem.readFile.mockResolvedValueOnce({ data: 42 });
    await expect(stores.files.read('scopa-game-stats.json')).rejects.toThrow('unexpected number content');
  });

  it('write creates the directory first, once', async () => {
    mocks.Filesystem.readdir.mockResolvedValueOnce(listing([]));
    mocks.Filesystem.mkdir.mockResolvedValue(undefined);
    mocks.Filesystem.writeFile.mockResolvedValue(undefined);
    const stores = await freshStores();
    await stores.files.write('scopa-game-stats.json', '[]');
    await stores.files.write('scopa-game-state.json', '{}');
    expect(mocks.Filesystem.mkdir).toHaveBeenCalledTimes(1);
    expect(mocks.Filesystem.mkdir).toHaveBeenCalledWith({ path: 'scopa-data', directory: 'LIBRARY', recursive: true });
    expect(mocks.Filesystem.writeFile).toHaveBeenCalledTimes(2);
    // Beside the old file, whose place it takes when it is complete
    expect(mocks.Filesystem.writeFile).toHaveBeenCalledWith({
      path: 'scopa-data/scopa-game-stats.json.new',
      directory: 'LIBRARY',
      data: '[]',
      encoding: 'utf8',
    });
    expect(mocks.Filesystem.rename).toHaveBeenCalledWith({
      from: 'scopa-data/scopa-game-stats.json.new', directory: 'LIBRARY',
      to: 'scopa-data/scopa-game-stats.json', toDirectory: 'LIBRARY',
    });
  });
});

/**
 * A disk as the plugin leaves it on iOS and Android: a file is emptied before
 * it is written, a rename deletes what is in the way first. `dies` stops the
 * app at that step.
 */
describe('files backend: a full disk, and an app stopped while it saves', () => {
  const OLD = '{"games":[1]}', NEXT = '{"games":[1,2]}';
  const disk = { files: new Map<string, string>(), size: Infinity, dies: null as null | 'writing' | 'between' };
  const name = (path: string) => path.replace('scopa-data/', '');
  const never = () => new Promise<never>(() => {});

  beforeEach(() => {
    Object.assign(disk, { files: new Map([['stats.json', OLD]]), size: Infinity, dies: null });
    mocks.Filesystem.readdir.mockImplementation(async ({ path }) => listing(path ? [...disk.files.keys()] : ['scopa-data']));
    mocks.Filesystem.readFile.mockImplementation(async ({ path }) => ({ data: disk.files.get(name(path)) }));
    mocks.Filesystem.writeFile.mockImplementation(async ({ path, data }: { path: string; data: string }) => {
      disk.files.set(name(path), '');
      const free = disk.size - [...disk.files.values()].join('').length;
      disk.files.set(name(path), data.slice(0, disk.dies === 'writing' ? 5 : Math.max(0, free)));
      if (disk.dies === 'writing') return never();
      if (data.length > free) throw new Error('ENOSPC');
    });
    mocks.Filesystem.deleteFile.mockImplementation(async ({ path }) => {
      if (!disk.files.delete(name(path))) throw new Error('File does not exist');
    });
    mocks.Filesystem.rename.mockImplementation(async ({ from, to }) => {
      disk.files.delete(name(to));
      if (disk.dies === 'between') return never();
      disk.files.set(name(to), disk.files.get(name(from))!);
      disk.files.delete(name(from));
    });
  });
  /** The next start: what is listed, and what is in it. */
  const nextStart = async () => {
    disk.dies = null;
    const stores = await freshStores();
    return Object.fromEntries(await Promise.all((await stores.files.list()).map(async (n) => [n, await stores.files.read(n)])));
  };

  it('replaces a file', async () => {
    const stores = await freshStores();
    await stores.files.write('stats.json', NEXT);
    expect(Object.fromEntries(disk.files)).toEqual({ 'stats.json': NEXT });
  });

  it('keeps the old file when there is no space for the new one, and leaves nothing behind', async () => {
    disk.size = OLD.length + 4;
    const stores = await freshStores();
    await expect(stores.files.write('stats.json', NEXT)).rejects.toThrow('ENOSPC');
    expect(Object.fromEntries(disk.files)).toEqual({ 'stats.json': OLD });
    disk.size = Infinity;
    await stores.files.write('stats.json', NEXT);
    expect(await nextStart()).toEqual({ 'stats.json': NEXT });
  });

  it.each([
    ['while it wrote: the old one counts', 'writing', OLD],
    ['between the two files: the new one counts', 'between', NEXT],
  ] as const)('stopped %s', async (_, dies, kept) => {
    disk.dies = dies;
    const stores = await freshStores();
    void stores.files.write('stats.json', NEXT);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(disk.files.has('stats.json.new')).toBe(true);
    expect(await nextStart()).toEqual({ 'stats.json': kept });
    expect([...disk.files.keys()]).toEqual(['stats.json']);
  });

  it('stopped during the very first save: half a file is none', async () => {
    disk.files.clear();
    disk.dies = 'writing';
    const stores = await freshStores();
    void stores.files.write('stats.json', NEXT);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(await nextStart()).toEqual({});
    expect(disk.files.size).toBe(0);
  });

  it('what is removed does not come back from a rename that failed', async () => {
    const stores = await freshStores();
    await stores.files.list();
    mocks.Filesystem.rename.mockRejectedValueOnce(new Error('EBUSY'));
    await expect(stores.files.write('stats.json', NEXT)).rejects.toThrow('EBUSY');
    await stores.files.remove('stats.json');
    expect(disk.files.size).toBe(0);
  });

  it('an import that did not fit costs none of the games played here, and the next try adds the others', async () => {
    const quiet = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')].map((spy) => spy.mockImplementation(() => {}));
    const mine = JSON.stringify({ games: [{ id: 'mine', timestamp: 2 }] });
    disk.files = new Map([['scopa-game-stats.json', mine]]);
    disk.size = mine.length + 20;
    const prefs = new Map<string, string>();
    mocks.Preferences.keys.mockImplementation(async () => ({ keys: [...prefs.keys()] }));
    mocks.Preferences.get.mockImplementation(async ({ key }) => ({ value: prefs.get(key) ?? null }));
    mocks.Preferences.set.mockImplementation(async ({ key, value }) => void prefs.set(key, value));
    mocks.SecureStorage.get.mockResolvedValue({ value: null });
    const data = JSON.stringify({ v: 1, left: 0, data: { 'scopa-game-stats': '{"games":[{"id":"theirs","timestamp":1}]}' } });
    /** The page is loaded again when the data arrives: everything comes from the disk. */
    const arrive = async () => {
      const stores = await freshStores();
      const [{ createNativeStorage }, { startPreviousApp }, { previousApp }] = await Promise.all([
        import('./storage'), import('./previousAppStart'), import('./previousApp'),
      ]);
      const storage = createNativeStorage(stores);
      await storage.ready();
      await startPreviousApp(storage, { take: async () => ({ data }), status: async () => ({ updated: true }), open: async () => {}, addListener: async () => ({ remove: async () => {} }) }, true);
      return previousApp.get();
    };
    const games = () => JSON.parse(disk.files.get('scopa-game-stats.json')!).games.map((g: { id: string }) => g.id);
    expect(await arrive()).toMatchObject({ available: true, dialog: 'failed' });
    expect(games()).toEqual(['mine']);
    disk.size = Infinity;
    expect(await arrive()).toMatchObject({ available: false, dialog: 'moved', moved: { scopa: 1 } });
    expect(games()).toEqual(['theirs', 'mine']);
    quiet.forEach((spy) => spy.mockRestore());
  });
});

describe('files backend: remove', () => {
  it('deletes only files it has listed or written, and never asks the plugin about others', async () => {
    mocks.Filesystem.readdir
      .mockResolvedValueOnce(listing(['scopa-data']))
      .mockResolvedValueOnce(listing(['scopa-game-stats.json']));
    mocks.Filesystem.writeFile.mockResolvedValue(undefined);
    mocks.Filesystem.deleteFile.mockResolvedValue(undefined);
    const stores = await freshStores();
    await stores.files.list();
    await stores.files.write('scopa-game-state.json', '{}');
    // never existed: no plugin call, so the bridge logs no failed delete
    await stores.files.remove('briscola-game-stats.json');
    expect(mocks.Filesystem.deleteFile).not.toHaveBeenCalled();
    await stores.files.remove('scopa-game-stats.json');
    await stores.files.remove('scopa-game-state.json');
    expect(mocks.Filesystem.deleteFile).toHaveBeenCalledTimes(2);
    expect(mocks.Filesystem.deleteFile).toHaveBeenCalledWith({ path: 'scopa-data/scopa-game-stats.json', directory: 'LIBRARY' });
    // deleted once, forgotten: a second remove is a no-op
    await stores.files.remove('scopa-game-stats.json');
    expect(mocks.Filesystem.deleteFile).toHaveBeenCalledTimes(2);
  });

  it('treats the plugin\'s "does not exist" rejection as done', async () => {
    mocks.Filesystem.mkdir.mockResolvedValue(undefined);
    mocks.Filesystem.writeFile.mockResolvedValue(undefined);
    mocks.Filesystem.deleteFile.mockRejectedValueOnce(new Error("'deleteFile' failed because file at 'file:///x/scopa-data/scopa-game-state.json'  does not exist."));
    const stores = await freshStores();
    await stores.files.write('scopa-game-state.json', '{}');
    await expect(stores.files.remove('scopa-game-state.json')).resolves.toBeUndefined();
    await stores.files.remove('scopa-game-state.json'); // forgotten: no second plugin call
    expect(mocks.Filesystem.deleteFile).toHaveBeenCalledTimes(1);
  });

  it('propagates any other failure and keeps the file known so the next attempt really retries', async () => {
    mocks.Filesystem.mkdir.mockResolvedValue(undefined);
    mocks.Filesystem.writeFile.mockResolvedValue(undefined);
    mocks.Filesystem.deleteFile
      .mockRejectedValueOnce(new Error('EBUSY: resource busy'))
      .mockResolvedValueOnce(undefined);
    const stores = await freshStores();
    await stores.files.write('scopa-game-state.json', '{}');
    await expect(stores.files.remove('scopa-game-state.json')).rejects.toThrow('EBUSY');
    await expect(stores.files.remove('scopa-game-state.json')).resolves.toBeUndefined();
    expect(mocks.Filesystem.deleteFile).toHaveBeenCalledTimes(2);
    await stores.files.remove('scopa-game-state.json'); // now forgotten
    expect(mocks.Filesystem.deleteFile).toHaveBeenCalledTimes(2);
  });
});

describe('preferences and keychain backends', () => {
  it('preferences: null for a missing key, a rejection propagates, the group is configured once', async () => {
    mocks.Preferences.get
      .mockResolvedValueOnce({ value: null })
      .mockResolvedValueOnce({ value: 'briscola' });
    mocks.Preferences.keys.mockRejectedValueOnce(new Error('defaults unavailable'));
    const stores = await freshStores();
    await expect(stores.prefs.get('selected-game')).resolves.toBeNull();
    await expect(stores.prefs.get('selected-game')).resolves.toBe('briscola');
    await expect(stores.prefs.keys()).rejects.toThrow('defaults unavailable');
    expect(mocks.Preferences.configure).toHaveBeenCalledTimes(1);
    expect(mocks.Preferences.configure).toHaveBeenCalledWith({ group: 'ScopaAI' });
  });

  it('keychain: null for a missing item, a rejection propagates', async () => {
    mocks.SecureStorage.get
      .mockResolvedValueOnce({ value: null })
      .mockRejectedValueOnce(new Error('Keychain read failed (-25308)'));
    const stores = await freshStores();
    await expect(stores.secrets.get('geminiApiKey')).resolves.toBeNull();
    await expect(stores.secrets.get('geminiApiKey')).rejects.toThrow('-25308');
  });
});
