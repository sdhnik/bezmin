// Локальне сховище: IndexedDB «hospoda-bezmin». Тут копія даних Безміна з таблиці «Господа»,
// тож застосунок працює без інтернету; зміни чекають у черзі ядра (hospoda-core).

import { openDB } from 'idb';

let dbPromise = null;

export function openStore(name = 'hospoda-bezmin') {
  if (!dbPromise) {
    dbPromise = openDB(name, 1, {
      upgrade(db) { db.createObjectStore('meta'); },
    });
  }
  return dbPromise;
}

/** Тільки для тестів. */
export async function _reset() {
  if (dbPromise) (await dbPromise).close();
  dbPromise = null;
}

export async function getMeta(key) {
  return (await openStore()).get('meta', key);
}

export async function setMeta(key, value) {
  await (await openStore()).put('meta', value, key);
}

/** Просимо браузер не видаляти дані самостійно. */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch { /* не критично */ }
}
