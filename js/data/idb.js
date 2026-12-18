/*
  A very small IndexedDB helper (BUILD-BRIEF section 3, "Local storage").

  Two stores:
  - cache:  the last copy of the Sheet's tables, so the app opens with
            data even when the Wi-Fi is slow or down.
  - queue:  counts and undos not yet confirmed by the Sheet. Nothing is
            removed from here until the Sheet says "saved".

  Why IndexedDB and not localStorage: the browser treats it as proper
  storage and it survives the app being closed mid-save.
*/

const DB_NAME = 'dialysis-buddy';
const DB_VERSION = 1;
let dbPromise = null;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('cache')) db.createObjectStore('cache');
        if (!db.objectStoreNames.contains('queue')) db.createObjectStore('queue', { keyPath: 'opId' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

/** Run one request in a transaction and wait for the transaction to finish. */
async function run(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const cacheGet = (key) => run('cache', 'readonly', (s) => s.get(key));
export const cacheSet = (key, value) => run('cache', 'readwrite', (s) => s.put(value, key));
export const cacheClear = () => run('cache', 'readwrite', (s) => s.clear());

/** All queued operations, oldest first. */
export async function queueAll() {
  const all = (await run('queue', 'readonly', (s) => s.getAll())) || [];
  return all.sort((a, b) => a.queuedAt.localeCompare(b.queuedAt) || a.seq - b.seq);
}
export const queuePut = (op) => run('queue', 'readwrite', (s) => s.put(op));
export const queueDelete = (opId) => run('queue', 'readwrite', (s) => s.delete(opId));
