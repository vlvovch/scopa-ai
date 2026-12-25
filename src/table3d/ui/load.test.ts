// Loading the 3D chunk: once per page, also when that fails, and therefore
// never ahead of its use while offline.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const TableView = () => null;
let fetches = 0;

function chunk(available: boolean) {
  vi.doMock('./TableView', () => {
    fetches += 1;
    if (!available) throw new Error('Failed to fetch dynamically imported module');
    return { TableView };
  });
}

beforeEach(() => {
  vi.resetModules();
  fetches = 0;
});

afterEach(() => {
  vi.doUnmock('./TableView');
  vi.unstubAllGlobals();
});

describe('loadTableView', () => {
  it('fetches the chunk once, also after a preload', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    chunk(true);
    const { loadTableView, preloadTable3D } = await import('./load');
    preloadTable3D();
    expect(await loadTableView()).toBe(TableView);
    expect(await loadTableView()).toBe(TableView);
    expect(fetches).toBe(1);
  });

  it('reports a failed download every time, without another try', async () => {
    const { loadTableView } = await import('./load');
    chunk(false);
    await expect(loadTableView()).rejects.toThrow();
    chunk(true);
    await expect(loadTableView()).rejects.toThrow();
    expect(fetches).toBe(1);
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
    expect(await loadTableView()).toBe(TableView);
  });

  it('keeps a failure to itself', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    chunk(false);
    const { preloadTable3D } = await import('./load');
    preloadTable3D();
    await vi.waitFor(() => expect(fetches).toBe(1));
  });
});
