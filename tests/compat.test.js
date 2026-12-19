// PK-04 (крок 2): Безмін на ядрі 1.13.0 — безпечна база, зміни інших застосунків, що чекають, плашка.
// Усі дані синтетичні.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { openDB } from 'idb';
import { createHospoda, setToken } from 'hospoda-core';
import { getMeta, setMeta, bezminStorage, _reset } from '../src/db.js';
import { loadLocal, saveWeight, setOverride, syncData } from '../src/data.js';
import { noticeOf } from '../src/notice.js';
import { fakeGoogle } from './fakeGoogle.js';

const wipe = (name) => new Promise((ok) => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = () => ok(); });

beforeEach(async () => {
  await _reset();
  await wipe('hospoda-bezmin');
});

describe('безпечна база Безміна', () => {
  it('стара база v1 без позначки (Безмін 0.3) — повний доступ, дані на місці', async () => {
    const db = await openDB('hospoda-bezmin', 1, { upgrade(d) { d.createObjectStore('meta'); } });
    await db.put('meta', '2026-12-18T07:00:00Z', 'lastSync');
    db.close();
    expect(await getMeta('lastSync')).toBe('2026-12-18T07:00:00Z');
    await setMeta('x', 1);
    expect(bezminStorage().access).toBe('full');
  });

  it('новіша база без позначки — лише читання; запис ваги не губить старого й каже, що потрібне оновлення', async () => {
    const db = await openDB('hospoda-bezmin', 2, { upgrade(d) { d.createObjectStore('meta'); d.createObjectStore('future'); } });
    await db.put('meta', { weights: [{ id: '2026-12-18', date: '2026-12-18', kg: 80 }] }, 'data');
    db.close();
    const before = await getMeta('data');
    expect(bezminStorage()).toEqual({ access: 'read', reason: 'not-guaranteed' });
    const fakeH = { upsert: async () => { throw new Error('не мало дійти до ядра'); } };
    await expect(saveWeight(fakeH, await loadLocal(), { date: '2026-12-19', kg: 79.8 })).rejects.toMatchObject({ name: 'UpdateRequired' });
    await _reset();
    const raw = await openDB('hospoda-bezmin');
    expect(await raw.get('meta', 'data')).toEqual(before);
    raw.close();
  });

  it('новіша база з іншою будовою — UpdateRequired замість порожнього екрана', async () => {
    const db = await openDB('hospoda-bezmin', 3, { upgrade(d) { d.createObjectStore('other'); } });
    db.close();
    await expect(loadLocal()).rejects.toMatchObject({ name: 'UpdateRequired', reason: 'local-structure' });
  });
});

describe('спільна черга ядра з невідомою зміною від новішого застосунку', () => {
  it('Безмін відправляє своє, невідоме чекає й не губиться', async () => {
    const g = fakeGoogle();
    const h = createHospoda({ app: 'bezmin', fetchFn: g.fetch });
    await h.init();
    await h.signOut();
    await setToken('t1');
    await h.signIn();
    const sheet = (await h.connect()).id;

    let d = await loadLocal();
    d = await saveWeight(h, d, { date: '2026-12-18', kg: 80.1 });
    // Зміна від майбутньої Комори (формат 2) — у спільній черзі ядра цього пристрою, після ваги.
    const core = await openDB('hospoda');
    await core.add('outbox', { app: 'komora', tab: 'products', kind: 'upsert', key: 'id', row: { id: 'p9' }, v: 2 });
    core.close();
    d = await setOverride(h, d, '2026-12-20', 'hard');

    await syncData(h, d);
    const st = await h.status();
    expect(st.held).toBe(2);                     // невідома + override після неї (порядок зберігається)
    expect(st.heldReason).toBe('newer-format');
    expect(g.table(sheet, 'weights').map((r) => r.id)).toEqual(['2026-12-18']);
    expect(g.table(sheet, 'products')).toHaveLength(0);
    await syncData(h, d);                        // повторна синхронізація нічого не губить
    expect((await h.status()).held).toBe(2);
  });
});

describe('плашка в Безміні', () => {
  const base = { update: 'none', storageEvent: '', localAccess: 'full', coreAccess: 'full', writeBlockedBy: '', held: 0, heldReason: '' };
  it('нова версія — «Оновити»; зміни від новішого застосунку — «чекають оновлення»', () => {
    expect(noticeOf('Безмін', { ...base, update: 'ready' })).toMatchObject({ text: 'Є нова версія', action: 'update' });
    expect(noticeOf('Безмін', { ...base, held: 2, heldReason: 'newer-format' }).text).toBe('2 зміни чекають оновлення');
    expect(noticeOf('Безмін', { ...base, storageEvent: 'blocked' }).text).toBe('Закрийте інші вкладки: Безмін');
  });
});
