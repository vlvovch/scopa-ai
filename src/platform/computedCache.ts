// A cache for large things the browser has computed itself and can compute
// again: the sculptures of the 3D table's opponents (src/table3d/characters/
// sculpt/keep.ts). Not part of storage.ts, on purpose: that is the player's
// own data, small texts that must never get lost. What is in here is binary,
// megabytes of it, and may vanish at any time without anyone noticing, so it
// is not backed up, not moved into the native stores of the iOS app, and
// nobody waits for it for long.
//
// IndexedDB, because it holds binary data and is there everywhere, also on an
// insecure address (the Cache API is not). Whatever goes wrong with it (a
// private window, no space, a blocked or broken database, another tab that is
// upgrading it) means the same: it is not there. Nothing in here ever fails.
//
// Only the lazy chunk of the 3D table uses this file, which vite.config.ts
// (scriptName) has to know.

const DATABASE = 'computed-cache';
/** The things themselves, and when each was last used: that changes often, and must not rewrite megabytes. */
const DATA = 'data';
const USED = 'used';

/** So many things stay; the one that was not used for the longest time goes first. */
export const KEPT = 4;
/** ms after which a database that does not answer counts as one that has nothing. */
export const PATIENCE_MS = 500;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(DATA);
      request.result.createObjectStore(USED);
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      // Another tab wants to change the database: it shall not have to wait for this one
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

type Stores = Record<typeof DATA | typeof USED, IDBObjectStore>;

/** One transaction: all of it happens, or nothing. */
async function transact<T>(mode: IDBTransactionMode, work: (stores: Stores) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction([DATA, USED], mode);
      const request = work({ data: tx.objectStore(DATA), used: tx.objectStore(USED) });
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** What was kept under this name, or null: also when the database takes too long to say. */
export async function readComputed(key: string): Promise<ArrayBuffer | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), PATIENCE_MS);
  });
  const found = transact<unknown>('readonly', ({ data }) => data.get(key)).catch(() => null);
  const data = await Promise.race([found, late]);
  clearTimeout(timer);
  return data instanceof ArrayBuffer ? data : null;
}

/** Keeps `data` under this name, in place of what has not been used for the longest time. */
export async function writeComputed(key: string, data: ArrayBuffer): Promise<void> {
  await transact('readwrite', (stores) => {
    const names = stores.used.getAllKeys();
    const times = stores.used.getAll();
    times.onsuccess = () => {
      const others = names.result
        .map((name, i) => ({ name, at: Number(times.result[i]) }))
        .filter(({ name }) => name !== key)
        .sort((a, b) => b.at - a.at);
      // First, so that there is room for the new one
      for (const { name } of others.slice(KEPT - 1)) {
        stores.data.delete(name);
        stores.used.delete(name);
      }
      stores.data.put(data, key);
      stores.used.put(Date.now(), key);
    };
    return times;
  }).catch(() => undefined);
}

/** It was of use again: others go before it. */
export async function touchComputed(key: string): Promise<void> {
  await transact('readwrite', ({ used }) => {
    const known = used.getKey(key);
    known.onsuccess = () => {
      if (known.result !== undefined) used.put(Date.now(), key);
    };
    return known;
  }).catch(() => undefined);
}
