"use client";

/**
 * Original videos, kept only in this browser (IndexedDB) when the athlete
 * has "Keep original videos" on. Nothing here is uploaded.
 */
const DB = "motionmirror-videos";
const STORE = "videos";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    let result: T;
    r.onsuccess = () => { result = r.result; };
    t.oncomplete = () => resolve(result);
    t.onabort = () => reject(t.error ?? new Error("Video storage transaction was aborted."));
    t.onerror = () => reject(t.error);
    r.onerror = () => reject(r.error);
  }).finally(() => db.close());
}

export const putVideo = (key: string, blob: Blob) => tx("readwrite", (s) => s.put(blob, key)).then(() => undefined);
export const getVideo = (key: string) => tx<Blob | undefined>("readonly", (s) => s.get(key)).catch(() => undefined);
export const deleteVideo = (key: string) => tx("readwrite", (s) => s.delete(key)).then(() => undefined).catch(() => undefined);
export const clearVideos = () => tx("readwrite", (s) => s.clear()).then(() => undefined).catch(() => undefined);
