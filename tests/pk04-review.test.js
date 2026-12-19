// PK-04 крок 2, незалежне рев'ю, зауваження 1 (High): невідправлені зміни не зникають з локальної копії,
// поки частина черги ядра чекає. Усі дані синтетичні.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { openDB } from 'idb';
import { createHospoda, setToken } from 'hospoda-core';
import { _reset, setMeta } from '../src/db.js';
import { loadLocal, saveWeight, setOverride, saveGoal, syncData } from '../src/data.js';
import { fakeGoogle } from './fakeGoogle.js';

const wipe = (name) => new Promise((ok) => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = () => ok(); });
let g, h, sheet;

beforeEach(async () => {
  await _reset();
  await wipe('hospoda-bezmin');
  g = fakeGoogle();
  h = createHospoda({ app: 'bezmin', fetchFn: g.fetch });
  await h.init();
  await h.signOut();
  await setToken('t1');
  await h.signIn();
  sheet = (await h.connect()).id;
  const core = await openDB('hospoda'); await core.clear('outbox'); core.close(); // черга ядра попереднього тесту
});

const futureOp = async () => {
  const core = await openDB('hospoda');
  const seq = await core.add('outbox', { app: 'komora', tab: 'products', kind: 'upsert', key: 'id', row: { id: 'p9' }, v: 2 });
  core.close();
  return seq;
};
const dropOp = async (seq) => { const core = await openDB('hospoda'); await core.delete('outbox', seq); core.close(); };

describe('Безмін: синхронізація з утриманою чергою ядра', () => {
  it('сценарій рев’ю: вага 19.12 і override 20.12 лишаються локально після syncData і повторної синхронізації', async () => {
    let d = await loadLocal();
    d = await saveWeight(h, d, { date: '2026-12-18', kg: 80.1 });
    const seq = await futureOp();
    d = await setOverride(h, d, '2026-12-20', 'hard');
    d = await saveWeight(h, d, { date: '2026-12-19', kg: 79.5 });

    const after = await syncData(h, d);
    const check = (x) => {
      expect(x.weights.map((w) => [w.date, w.kg]).sort()).toEqual([['2026-12-18', 80.1], ['2026-12-19', 79.5]]);
      expect(x.overrides.map((o) => [o.date, o.load])).toEqual([['2026-12-20', 'hard']]);
    };
    check(after);
    check(await loadLocal());
    check(await syncData(h, await loadLocal()));      // повторна синхронізація
    check(await loadLocal());
    expect(g.table(sheet, 'weights').map((w) => w.id)).toEqual(['2026-12-18']);

    // Блокування зникло (оновили застосунок, що записав v:2) — усе доходить, локальна копія та сама.
    await dropOp(seq);
    const done = await syncData(h, await loadLocal());
    check(done);
    expect(g.table(sheet, 'weights').map((w) => w.id).sort()).toEqual(['2026-12-18', '2026-12-19']);
    expect(g.table(sheet, 'trainingOverrides').map((o) => o.id)).toEqual(['2026-12-20']);
    expect((await loadLocal()).unsent || []).toEqual([]);
  });

  it('скасований override, що чекає, не повертається з таблиці', async () => {
    let d = await loadLocal();
    d = await setOverride(h, d, '2026-12-21', 'easy');
    await syncData(h, d);                               // доходить у таблицю
    const seq = await futureOp();
    d = await setOverride(h, await loadLocal(), '2026-12-21', null); // прибрали, але це чекає
    expect((await syncData(h, d)).overrides).toEqual([]);
    expect(g.table(sheet, 'trainingOverrides')).toHaveLength(1);
    await dropOp(seq);
    expect((await syncData(h, await loadLocal())).overrides).toEqual([]);
    expect(g.table(sheet, 'trainingOverrides')).toHaveLength(0);
  });

  it('ціль, що чекає, не замінюється старою з таблиці', async () => {
    let d = await loadLocal();
    d = await saveGoal(h, d, { goalKg: 78, ratePct: 0.5 });
    await syncData(h, d);
    await futureOp();
    d = await saveGoal(h, await loadLocal(), { goalKg: 76, ratePct: 0.5 });
    expect((await syncData(h, d)).goal.goalKg).toBe(76);
    expect((await loadLocal()).goal.goalKg).toBe(76);
  });
});

describe('повторне рев’ю, 3: налаштування, яких ще немає в таблиці, не дублюються в черзі ядра', () => {
  const settingsOps = async () => {
    const core = await openDB('hospoda');
    const all = (await core.getAll('outbox')).filter((o) => o.tab === 'settings');
    core.close();
    return ['bezmin.profile', 'bezmin.goal', 'bezmin.treats'].map((id) => all.filter((o) => o.row?.id === id).length);
  };

  it('за блокуванням v:2 кожна синхронізація не додає profile/goal/treats знову; після зняття — один запис кожного', async () => {
    // Локальні налаштування, яких немає в таблиці (внесені до першого входу старішою версією, без черги).
    await setMeta('data', { profile: { heightCm: 180, birthYear: 1990, sex: 'male' }, goal: { goalKg: 75, ratePct: 0.5 }, treats: { '2026-12-18': { t: 1, o: 0 } } });
    const seq = await futureOp();
    for (let i = 0; i < 4; i++) {
      await syncData(h, await loadLocal());
      expect(await settingsOps()).toEqual([1, 1, 1]);
    }
    const local = await loadLocal();
    expect(local.profile.heightCm).toBe(180);
    expect(local.goal.goalKg).toBe(75);
    await dropOp(seq);
    await syncData(h, await loadLocal());
    expect(await settingsOps()).toEqual([0, 0, 0]);
    const rows = g.table(sheet, 'settings').map((r) => r.id).sort();
    expect(rows).toEqual(['bezmin.goal', 'bezmin.profile', 'bezmin.treats']);
  });

  it('перша синхронізація без блокування переносить локальні налаштування в таблицю один раз', async () => {
    await setMeta('data', { profile: { heightCm: 170, birthYear: 1985, sex: 'female' } });
    await syncData(h, await loadLocal());
    await syncData(h, await loadLocal());
    expect(g.table(sheet, 'settings').filter((r) => r.id === 'bezmin.profile')).toHaveLength(1);
    expect(await settingsOps()).toEqual([0, 0, 0]);
  });
});
