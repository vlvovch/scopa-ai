// The cache for computed things: what stays, what goes, and that nothing which
// can go wrong with a database is ever noticed by whoever asks.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KEPT, PATIENCE_MS, readComputed, touchComputed, writeComputed } from './computedCache';

type Row = [IDBValidKey, unknown];

/** As much of IndexedDB as the cache uses: requests answer later, and a transaction happens as a whole or not at all. */
class FakeDatabase {
  stores = new Map<string, Row[]>();
  open = 0;
  /** What a put into this store does, instead of putting. */
  refuses: string | null = null;

  factory = {
    open: () => {
      const request: Record<string, unknown> = {};
      setTimeout(() => {
        request.result = this.connection();
        if (!this.stores.size) (request.onupgradeneeded as () => void)();
        this.open++;
        (request.onsuccess as () => void)();
      }, 1);
      return request;
    },
  };

  private connection() {
    return {
      createObjectStore: (name: string) => this.stores.set(name, []),
      close: () => void this.open--,
      transaction: () => {
        const draft = new Map([...this.stores].map(([name, rows]) => [name, [...rows]]));
        const tx: Record<string, unknown> = { error: null };
        let requests = 0;
        const ask = (answer: () => unknown) => {
          const request: Record<string, unknown> = {};
          requests++;
          setTimeout(() => {
            if (tx.error) return;
            try {
              request.result = answer();
              (request.onsuccess as (() => void) | undefined)?.();
            } catch (error) {
              tx.error = error;
              (tx.onabort as () => void)();
              return;
            }
            if (--requests) return;
            draft.forEach((rows, name) => this.stores.set(name, rows));
            (tx.oncomplete as () => void)();
          }, 1);
          return request;
        };
        tx.objectStore = (name: string) => {
          const rows = draft.get(name)!;
          const at = (key: unknown) => rows.findIndex(([k]) => k === key);
          return {
            get: (key: string) => ask(() => rows[at(key)]?.[1]),
            getKey: (key: string) => ask(() => rows[at(key)]?.[0]),
            getAll: () => ask(() => rows.map(([, value]) => value)),
            getAllKeys: () => ask(() => rows.map(([key]) => key)),
            delete: (key: string) => ask(() => void (at(key) >= 0 && rows.splice(at(key), 1))),
            put: (value: unknown, key: string) => ask(() => {
              if (this.refuses === name) throw new DOMException('full', 'QuotaExceededError');
              if (at(key) >= 0) rows[at(key)] = [key, value];
              else rows.push([key, value]);
            }),
          };
        };
        return tx;
      },
    };
  }
}

let database: FakeDatabase;
const bytes = (n: number) => new Uint8Array([n, n, n]).buffer;
const names = () => database.stores.get('data')!.map(([key]) => key).sort();
const settled = async <T,>(work: Promise<T>): Promise<T> => {
  await vi.advanceTimersByTimeAsync(60);
  return work;
};
const write = async (key: string, n = 1) => {
  await settled(writeComputed(key, bytes(n)));
};

beforeEach(() => {
  vi.useFakeTimers();
  database = new FakeDatabase();
  vi.stubGlobal('indexedDB', database.factory);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('computedCache', () => {
  it('gives back what was kept, and nothing for a name it does not know', async () => {
    expect(await settled(readComputed('a'))).toBeNull();
    await write('a', 7);
    expect(new Uint8Array((await settled(readComputed('a')))!)).toEqual(new Uint8Array([7, 7, 7]));
    expect(await settled(readComputed('b'))).toBeNull();
    // Another tab that wants to upgrade it does not have to wait
    expect(database.open).toBe(0);
  });

  it('keeps the last few, and lets go first of what was not used for the longest time', async () => {
    for (const key of ['a', 'b', 'c', 'd']) await write(key);
    expect(names()).toEqual(['a', 'b', 'c', 'd']);
    expect(names()).toHaveLength(KEPT);
    await settled(touchComputed('a'));
    await write('e');
    expect(names()).toEqual(['a', 'c', 'd', 'e']);
    // The same thing again takes nobody's place
    await write('d', 2);
    expect(names()).toEqual(['a', 'c', 'd', 'e']);
    await write('f');
    expect(names()).toEqual(['a', 'd', 'e', 'f']);
    expect(database.stores.get('used')).toHaveLength(KEPT);
  });

  it('does not note the use of something that is gone', async () => {
    await write('a');
    await settled(touchComputed('b'));
    expect(database.stores.get('used')!.map(([key]) => key)).toEqual(['a']);
  });

  it('leaves everything as it was when there is no space', async () => {
    for (const key of ['a', 'b', 'c', 'd']) await write(key);
    database.refuses = 'data';
    await write('e');
    expect(names()).toEqual(['a', 'b', 'c', 'd']);
    expect(database.open).toBe(0);
  });

  it('has nothing where there is no database, or a forbidden or broken one', async () => {
    const broken = [
      undefined,
      { open: () => { throw new DOMException('no', 'SecurityError'); } },
      { open: () => {
        const request = { error: new Error('broken'), onerror: () => {} };
        setTimeout(() => request.onerror(), 1);
        return request;
      } },
    ];
    for (const factory of broken) {
      vi.stubGlobal('indexedDB', factory);
      expect(await settled(readComputed('a'))).toBeNull();
      await write('a');
      await settled(touchComputed('a'));
    }
  });

  it('does not wait long for a database that never answers: another tab is upgrading it', async () => {
    vi.stubGlobal('indexedDB', { open: () => ({}) });
    const answer = vi.fn();
    void readComputed('a').then(answer);
    await vi.advanceTimersByTimeAsync(PATIENCE_MS - 1);
    expect(answer).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(answer).toHaveBeenCalledExactlyOnceWith(null);
  });
});
