// Loading the 3D chunk: once per page, also when that fails, and therefore
// never ahead of its use while offline.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EngineOptions } from '../TableEngine';

/** The portraits of the start screen: on their way until this resolves; null: there. */
let coming: Promise<void> | null = null;
const askForPortraits = vi.fn();
vi.mock('./portraits', () => ({ MODEL_SITTERS: ['gemini'], askForPortraits, portraitsComing: () => coming }));

const FURBO = { opponent: 'furbo' } as const;
const TableView = () => null;
const prepareTable = vi.fn<(options: EngineOptions) => Promise<void>>(() => Promise.resolve());
const dismissTable = vi.fn();
let fetches = 0;

/** Browsers report a script that did not arrive as a TypeError, Vite a style sheet as an Error. */
function chunk(available: boolean, kind: ErrorConstructor = TypeError) {
  vi.doMock('./TableView', () => {
    fetches += 1;
    if (!available) {
      // vitest puts what is thrown here into an Error of its own
      vi.stubGlobal('Error', kind);
      throw new Error('it did not arrive');
    }
    return { TableView, prepareTable, dismissTable };
  });
}

/** The page: which files the table is made of, as the build writes it (in development it does not), and WebGL 2 or not. */
const pageWith = (files: Record<string, string[]> | null = null, webgl2 = true) => ({
  getElementById: () => files && { textContent: JSON.stringify(files) },
  createElement: () => ({ getContext: () => (webgl2 ? { getExtension: () => null } : null) }),
});

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubGlobal('document', pageWith());
  fetches = 0;
  coming = null;
});

afterEach(() => {
  vi.doUnmock('./TableView');
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('loadTableView', () => {
  it('fetches the chunk once, also after a preload', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    chunk(true);
    const { loadTableView, preloadTable3D } = await import('./load');
    preloadTable3D();
    expect(await loadTableView(FURBO)).toBe(TableView);
    expect(await loadTableView(FURBO)).toBe(TableView);
    expect(fetches).toBe(1);
  });

  it('reports a failed download every time, without another try', async () => {
    const { loadTableView } = await import('./load');
    chunk(false);
    await expect(loadTableView(FURBO)).rejects.toThrow();
    chunk(true);
    await expect(loadTableView(FURBO)).rejects.toThrow();
    expect(fetches).toBe(1);
  });
});

describe('loadedTableView', () => {
  it('has the view as soon as it is loaded, without waiting', async () => {
    chunk(true);
    const { loadTableView, loadedTableView } = await import('./load');
    expect(loadedTableView()).toBeNull();
    await loadTableView(FURBO);
    expect(loadedTableView()).toBe(TableView);
  });
});

describe('preloadTable3D', () => {
  it('leaves the chunk alone while offline', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    chunk(false);
    const { loadTableView, preloadTable3D } = await import('./load');
    preloadTable3D();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fetches).toBe(0);
    vi.stubGlobal('navigator', { onLine: true });
    chunk(true);
    expect(await loadTableView(FURBO)).toBe(TableView);
  });

  it('keeps a failure to itself', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    chunk(false);
    const { preloadTable3D } = await import('./load');
    preloadTable3D();
    await vi.waitFor(() => expect(fetches).toBe(1));
  });
});

describe('prepareTable3D', () => {
  const options = { opponent: 'furbo' } as EngineOptions;
  const going = () => new AbortController().signal;
  /** A browser with WebGL 2, or without. */
  const browser = (webgl2: boolean, navigator: object = { onLine: true }) => {
    vi.stubGlobal('navigator', navigator);
    vi.stubGlobal('document', pageWith(null, webgl2));
  };

  it('has the engine make the table', async () => {
    browser(true);
    chunk(true);
    const { prepareTable3D } = await import('./load');
    await prepareTable3D(options, going());
    expect(prepareTable).toHaveBeenCalledExactlyOnceWith(options);
  });

  it('touches nothing while offline, with data saving on, or without WebGL 2', async () => {
    chunk(true);
    for (const [webgl2, navigator] of [
      [true, { onLine: false }], [true, { onLine: true, connection: { saveData: true } }], [false, { onLine: true }],
    ] as const) {
      vi.resetModules();
      browser(webgl2, navigator);
      const { prepareTable3D } = await import('./load');
      await prepareTable3D(options, going());
    }
    expect(fetches).toBe(0);
    vi.resetModules();
    browser(true, { onLine: true, connection: { saveData: false } });
    await (await import('./load')).prepareTable3D(options, going());
    expect(fetches).toBe(1);
  });

  it('has the table made in the apps also without a network: their files are at hand', async () => {
    vi.stubEnv('VITE_NATIVE', 'true');
    browser(true, { onLine: false, connection: { saveData: true } });
    chunk(true);
    await (await import('./load')).prepareTable3D(options, going());
    expect(prepareTable).toHaveBeenCalledExactlyOnceWith(options);
  });

  it('makes nothing for a choice that has changed during the download', async () => {
    browser(true);
    chunk(true);
    const { prepareTable3D } = await import('./load');
    const over = new AbortController();
    const prepared = prepareTable3D(options, over.signal);
    over.abort();
    await prepared;
    expect(fetches).toBe(1);
    expect(prepareTable).not.toHaveBeenCalled();
  });

  it('keeps a failure to itself, and leaves the real try to the view', async () => {
    browser(true);
    chunk(true);
    const { prepareTable3D, loadTableView } = await import('./load');
    prepareTable.mockRejectedValueOnce(new Error('no memory'));
    await expect(prepareTable3D(options, going())).resolves.toBeUndefined();
    expect(await loadTableView(FURBO)).toBe(TableView);

    vi.resetModules();
    chunk(false);
    await expect((await import('./load')).prepareTable3D(options, going())).resolves.toBeUndefined();
  });
});

describe('the portraits of the start screen', () => {
  const options = { opponent: 'furbo' } as EngineOptions;
  let arrive = () => {};
  beforeEach(() => {
    vi.stubGlobal('navigator', { onLine: true });
    chunk(true);
    coming = new Promise((resolve) => (arrive = resolve));
  });
  const quiet = () => new Promise((resolve) => setTimeout(resolve, 30));

  it('come before the files of the table', async () => {
    const { prepareTable3D, preloadTable3D } = await import('./load');
    const prepared = prepareTable3D(options, new AbortController().signal);
    preloadTable3D();
    await quiet();
    expect(fetches).toBe(0);
    arrive();
    await prepared;
    expect(prepareTable).toHaveBeenCalledOnce();
    expect(fetches).toBe(1);
  });

  it('hold the table up for a moment only, if they do not come', async () => {
    const { prepareTable3D } = await import('./load');
    const begun = performance.now();
    await prepareTable3D(options, new AbortController().signal);
    expect(performance.now() - begun).toBeLessThan(1000);
    expect(prepareTable).toHaveBeenCalledOnce();
  });

  it('do not hold up a match that has begun', async () => {
    const { preloadTable3D, loadTableView } = await import('./load');
    preloadTable3D();
    expect(await loadTableView(FURBO)).toBe(TableView);
    arrive();
    await quiet();
    expect(fetches).toBe(1);
  });

  it('end the matter if another choice was made meanwhile', async () => {
    const { prepareTable3D } = await import('./load');
    const over = new AbortController();
    const prepared = prepareTable3D(options, over.signal);
    over.abort();
    arrive();
    await prepared;
    expect(fetches).toBe(0);
  });

  it('that are not looked at yet come after the table', async () => {
    coming = null;
    const { prepareTable3D } = await import('./load');
    prepareTable.mockImplementationOnce(() => Promise.resolve(expect(askForPortraits).not.toHaveBeenCalled()));
    await prepareTable3D(options, new AbortController().signal);
    expect(askForPortraits).toHaveBeenCalledExactlyOnceWith(['gemini'], 'low');
  });
});

describe('a download that fails before anyone needs it', () => {
  const options = { opponent: 'furbo' } as EngineOptions;
  const ahead = async (kind?: ErrorConstructor) => {
    vi.stubGlobal('navigator', { onLine: true });
    chunk(false, kind);
    const load = await import('./load');
    await load.prepareTable3D(options, new AbortController().signal);
    chunk(true);
    return load;
  };

  it('does not cost the player the match in 3D', async () => {
    const { loadTableView } = await ahead();
    expect(await loadTableView(FURBO)).toBe(TableView);
    expect(fetches).toBe(2);
  });

  it('stays if it was the style sheet: the view would come up without it', async () => {
    const { loadTableView } = await ahead(Error);
    await expect(loadTableView(FURBO)).rejects.toThrow();
  });

  it('stays if a view is waiting for it as well', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    chunk(false);
    const { loadTableView, preloadTable3D } = await import('./load');
    preloadTable3D();
    await expect(loadTableView(FURBO)).rejects.toThrow();
    chunk(true);
    await expect(loadTableView(FURBO)).rejects.toThrow();
    expect(fetches).toBe(1);
  });
});

// Safari remembers a script that failed to arrive when it was imported, fetch() does not
describe('the files of the table, before anyone needs it', () => {
  const options = { opponent: 'furbo' } as EngineOptions;
  const files = { TableView: ['assets/view.js', 'assets/view.css'], furbo: ['assets/furbo.js', 'assets/bones.js'], osteria: ['assets/osteria.js'], esperto: ['assets/esperto.js', 'assets/bones.js'] };
  const all = ['/assets/bones.js', '/assets/furbo.js', '/assets/osteria.js', '/assets/view.css', '/assets/view.js'];
  let fetch: ReturnType<typeof vi.fn<(url: string, init: RequestInit) => Promise<Response>>>;
  const asked = () => fetch.mock.calls.map(([url]) => url).sort();
  const ahead = async (who: Partial<EngineOptions> = options) =>
    (await import('./load')).prepareTable3D(who as EngineOptions, new AbortController().signal);

  beforeEach(() => {
    vi.stubGlobal('navigator', { onLine: true });
    vi.stubGlobal('document', pageWith(files));
    fetch = vi.fn(() => Promise.resolve(new Response('…')));
    vi.stubGlobal('fetch', fetch);
    chunk(true);
  });

  it('are all fetched before the first is imported, and only once', async () => {
    let deliver = () => {};
    fetch.mockImplementationOnce(() => new Promise((resolve) => (deliver = () => resolve(new Response('…')))));
    const prepared = ahead();
    await vi.waitFor(() => expect(asked()).toEqual(all));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(prepareTable).not.toHaveBeenCalled();
    deliver();
    await prepared;
    expect(prepareTable).toHaveBeenCalledExactlyOnceWith(options);
    await ahead();
    expect(asked()).toEqual(all);
    await ahead({ opponent: 'esperto' });
    expect(asked().filter((url) => !all.includes(url))).toEqual(['/assets/esperto.js']);
    expect(fetch).toHaveBeenCalledTimes(all.length + 1);
  });

  it.each([['the view', '/assets/view.js'], ['the opponent', '/assets/furbo.js']])('leave no trace when one of %s fails', async (whose, failing) => {
    fetch.mockImplementation((url) => (url === failing ? Promise.reject(new TypeError('no network')) : Promise.resolve(new Response('…'))));
    await ahead();
    await new Promise((resolve) => setTimeout(resolve, 20));
    // What was not imported cannot be remembered as failed
    if (whose === 'the view') expect(fetches).toBe(0);
    expect(prepareTable).not.toHaveBeenCalled();
    // The server is there, the file is not
    fetch.mockImplementation((url) => Promise.resolve(new Response('…', { status: url === failing ? 503 : 200 })));
    await ahead();
    expect(prepareTable).not.toHaveBeenCalled();
    fetch.mockImplementation(() => Promise.resolve(new Response('…')));
    await ahead();
    expect(prepareTable).toHaveBeenCalledOnce();
    expect(asked().filter((url) => url === failing)).toHaveLength(3);
  });

  it('are waited for by a view that comes up meanwhile, also in vain', async () => {
    const answers: Array<(arrived: boolean) => void> = [];
    fetch.mockImplementation(() => new Promise((resolve, reject) => {
      answers.push((arrived) => (arrived ? resolve(new Response('…')) : reject(new TypeError('no network'))));
    }));
    void ahead();
    const { loadTableView } = await import('./load');
    const view = loadTableView(FURBO);
    await vi.waitFor(() => expect(answers).toHaveLength(all.length));
    await new Promise((resolve) => setTimeout(resolve, 20));
    // Not a second download of the same
    expect(fetches).toBe(0);
    answers.forEach((answer, i) => answer(i > 0));
    expect(await view).toBe(TableView);
    expect(fetches).toBe(1);
  });

  it('hold up nobody once another opponent is chosen', async () => {
    const stopped: string[] = [];
    // Furbo's own file never arrives; it can only be stopped
    fetch.mockImplementation((url, { signal }) => (url === '/assets/furbo.js'
      ? new Promise((_, reject) => signal!.addEventListener('abort', () => {
        stopped.push(url);
        reject(new DOMException('stopped', 'AbortError'));
      }))
      : Promise.resolve(new Response('…'))));
    const forFurbo = ahead();
    await vi.waitFor(() => expect(asked()).toEqual(all));
    expect(stopped).toEqual([]);
    // The match begins with Esperto before anything was made ready for that
    const { loadTableView } = await import('./load');
    expect(await loadTableView({ opponent: 'esperto' })).toBe(TableView);
    expect(stopped).toEqual(['/assets/furbo.js']);
    await forFurbo;
    // Chosen again it is asked for again; what had arrived is not
    void ahead();
    await vi.waitFor(() => expect(asked()).toEqual([...all, '/assets/furbo.js'].sort()));
    // Another match begins, and the view is there already
    (await import('./load')).dropOthers({ opponent: 'esperto' });
    expect(stopped).toHaveLength(2);
    void ahead();
    await vi.waitFor(() => expect(asked()).toHaveLength(all.length + 2));
    // The classic table wants none of it
    (await import('./load')).dismissTable3D(false);
    expect(stopped).toHaveLength(3);
  });
});

describe('dismissTable3D', () => {
  it('loads nothing only to say that nothing is wanted', async () => {
    chunk(true);
    const { dismissTable3D, loadTableView } = await import('./load');
    dismissTable3D(false);
    await loadTableView(FURBO);
    expect(dismissTable).not.toHaveBeenCalled();
    dismissTable3D(true);
    expect(dismissTable).toHaveBeenCalledExactlyOnceWith(true);
  });
});

describe('asksForStats', () => {
  it('knows what the page was opened with, also when the address has changed since', async () => {
    vi.stubGlobal('location', { search: '?table=3d&stats=1' });
    const load = await import('./load');
    // What choosing a game on the first visit does (App.tsx)
    vi.stubGlobal('location', { search: '' });
    expect(load.asksForStats).toBe(true);

    vi.resetModules();
    expect((await import('./load')).asksForStats).toBe(false);
  });
});
