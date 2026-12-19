// Локальне сховище: IndexedDB «hospoda-bezmin». Тут копія даних Безміна з таблиці «Господа»,
// тож застосунок працює без інтернету; зміни чекають у черзі ядра (hospoda-core).

import { openDbSafe, UpdateRequired } from 'hospoda-core';

const STORES = { meta: { keyPath: null } }; // будова, яку знає ця версія (PK-04)

let dbPromise = null;
// Стан бази цього пристрою: { access: 'full' | 'read' | 'none' | 'closed', reason }.
let access = { access: 'full', reason: '' };
const storageListeners = new Set();

/** Підписатися на події бази Безміна: 'blocked' | 'versionchange' | 'terminated'. Повертає відписку. */
export function onBezminStorage(fn) {
  storageListeners.add(fn);
  return () => storageListeners.delete(fn);
}

const emit = (type, info = {}) => {
  if (type === 'versionchange' || type === 'terminated') access = { access: 'closed', reason: type };
  for (const fn of storageListeners) {
    try { fn({ type, ...info }); } catch { /* слухач не повинен ламати базу */ }
  }
};

/** Чи може ця версія писати в базу цього пристрою. */
export const bezminStorage = () => ({ ...access });

export function openStore(name = 'hospoda-bezmin') {
  if (!dbPromise) {
    dbPromise = openDbSafe({
      name,
      version: 1,
      stores: STORES,
      // Кроки лише додають (правило PK-04).
      upgrade(db, oldVersion) { if (oldVersion < 1) db.createObjectStore('meta'); },
      onEvent: emit,
    }).then((r) => {
      access = { access: r.access, reason: r.reason };
      if (r.access === 'none') throw new UpdateRequired('Дані на цьому пристрої записав новіший Безмін. Оновіть застосунок.', { reason: 'local-structure' });
      return r.db;
    });
  }
  return dbPromise;
}

/** З'єднання для запису. Якщо писати не можна, нічого не змінюємо й кидаємо UpdateRequired. */
async function writable() {
  const db = await openStore();
  if (access.access === 'closed') throw new UpdateRequired('Безмін оновлено в іншій вкладці. Перезавантажте сторінку, щоб зберігати зміни.', { reason: 'local-closed' });
  if (access.access !== 'full') throw new UpdateRequired('Дані на цьому пристрої записав новіший Безмін. Оновіть застосунок, щоб зберігати зміни.', { reason: 'local-read' });
  return db;
}

/** Тільки для тестів. */
export async function _reset() {
  if (dbPromise) {
    try { (await dbPromise).close(); } catch { /* база не відкрилась */ }
  }
  dbPromise = null;
  access = { access: 'full', reason: '' };
}

export async function getMeta(key) {
  return (await openStore()).get('meta', key);
}

export async function setMeta(key, value) {
  await (await writable()).put('meta', value, key);
}

/** Просимо браузер не видаляти дані самостійно. */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch { /* не критично */ }
}
