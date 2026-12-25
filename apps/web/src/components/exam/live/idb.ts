import type { QueueState } from './queue';

// IndexedDB persistence of the live runner (PRD G.5): the student's own choices as opaque option keys, the pending
// queue and the device id. By design nothing here can hold an answer key, explanation or correctness (PRD N.7):
// the only inputs are `QueueState` (own choices) and a device id. Every call degrades to "unavailable" instead of
// throwing, so a private-mode browser still runs the exam online (the runner then shows the noStorage banner).

const DB = 'hsc-exam';
const STORE = 'attempt';
const DEVICE_KEY = 'hsc-exam-device';

function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore(STORE, { keyPath: 'attemptId' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbAvailable(): Promise<boolean> {
  const db = await open();
  db?.close();
  return db !== null;
}

export async function loadQueue(attemptId: string): Promise<QueueState | null> {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(attemptId);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as QueueState | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

/** Resolves true when the write is durable. */
export async function saveQueue(state: QueueState): Promise<boolean> {
  const db = await open();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(state);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

/** The attempt is over and the server has everything: its local copy is removed. */
export async function clearQueue(attemptId: string): Promise<void> {
  const db = await open();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(attemptId);
      tx.oncomplete =
        tx.onerror =
        tx.onabort =
          () => {
            db.close();
            resolve();
          };
    } catch {
      db.close();
      resolve();
    }
  });
}

/** A stable random id for this browser profile (G.7); falls back to a per-tab id when localStorage is blocked. */
let tabFallback: string | null = null;
export function deviceId(): string {
  try {
    const have = localStorage.getItem(DEVICE_KEY);
    if (have && have.length >= 8) return have;
    const id = crypto.randomUUID();
    localStorage.setItem(DEVICE_KEY, id);
    return id;
  } catch {
    tabFallback ??= crypto.randomUUID();
    return tabFallback;
  }
}
