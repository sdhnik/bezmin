import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { _reset } from '../src/db.js';
import { EMPTY, fromSheet, loadLocal, saveWeight, setWeekday, setOverride, saveTarget, syncData, saveTreats } from '../src/data.js';

/** Імітація ядра: черга змін і таблиця в пам'яті. */
function fakeHospoda(sheet = {}, { signedIn = true, sheetId = 'S1' } = {}) {
  const queue = [];
  const tabs = { weights: [], trainingWeek: [], trainingOverrides: [], dietTarget: [], settings: [], ...sheet };
  const apply = (q) => {
    const rows = tabs[q.tab];
    if (q.kind === 'upsert') {
      const i = rows.findIndex((r) => String(r.id) === String(q.row.id));
      if (i >= 0) rows[i] = { ...rows[i], ...q.row }; else rows.push({ ...q.row });
    } else if (q.kind === 'remove') {
      tabs[q.tab] = rows.filter((r) => !Object.entries(q.where).every(([k, v]) => String(r[k]) === String(v)));
    }
  };
  return {
    queue, tabs,
    status: async () => ({ sheetId, signedIn, pending: queue.length }),
    upsert: async (tab, row) => { queue.push({ tab, kind: 'upsert', row }); },
    remove: async (tab, where) => { queue.push({ tab, kind: 'remove', where }); },
    sync: async () => { while (queue.length) apply(queue.shift()); },
    read: async (names) => Object.fromEntries(names.map((n) => [n, (tabs[n] || []).map((r, i) => ({ ...r, _row: i + 2 }))])),
  };
}

beforeEach(async () => {
  await _reset();
  indexedDB.deleteDatabase('hospoda-bezmin');
});

describe('дані Безміна', () => {
  it('рядки таблиці: числа з комою, розклад, налаштування JSON', () => {
    const d = fromSheet({
      weights: [{ id: '2026-12-04', date: '2026-12-04', kg: '84,6', snackYesterday: 'small' }, { id: 'x', date: '', kg: 80 }],
      trainingWeek: [{ id: '2', weekday: '2', load: 'hard' }, { id: '9', weekday: 9, load: 'hard' }],
      trainingOverrides: [{ id: '2026-12-05', date: '2026-12-05', load: 'easy' }, { id: 'b', date: '2026-12-06', load: 'zzz' }],
      settings: [{ id: 'bezmin.profile', value: '{"heightCm":182,"birthYear":1986,"sex":"male"}' }, { id: 'floorKcalDay', value: '1900' }],
    });
    expect(d.weights).toEqual([{ id: '2026-12-04', date: '2026-12-04', kg: 84.6, snackYesterday: 'small', createdAt: '' }]);
    expect(d.week[2]).toBe('hard');
    expect(d.week[1]).toBe('easy'); // типовий розклад для днів, яких немає в таблиці
    expect(d.weekSet).toBe(true);
    expect(d.overrides).toHaveLength(1);
    expect(d.profile.heightCm).toBe(182);
    expect(d.goal).toBeNull();
    expect(d.floorKcalDay).toBe(1900);
  });

  it('повторний запис того ж дня замінює попередній', async () => {
    const h = fakeHospoda();
    let d = await loadLocal();
    d = await saveWeight(h, d, { date: '2026-12-04', kg: 84.6, snackYesterday: 'none' });
    d = await saveWeight(h, d, { date: '2026-12-04', kg: 84.4, snackYesterday: 'small' });
    expect(d.weights).toHaveLength(1);
    expect((await loadLocal()).weights[0].kg).toBe(84.4);
    await h.sync();
    expect(h.tabs.weights).toHaveLength(1);
    expect(h.tabs.weights[0]).toMatchObject({ id: '2026-12-04', kg: 84.4, snackYesterday: 'small' });
  });

  it('перший запис розкладу пише весь тиждень, далі — лише день', async () => {
    const h = fakeHospoda();
    let d = await setWeekday(h, { ...EMPTY }, 3, 'easy');
    expect(h.queue).toHaveLength(7);
    d = await setWeekday(h, d, 4, 'hard');
    expect(h.queue).toHaveLength(8);
    expect(h.queue[7].row).toMatchObject({ id: '4', weekday: 4, load: 'hard' });
  });

  it('зміна дня й повернення до розкладу', async () => {
    const h = fakeHospoda();
    let d = await setOverride(h, { ...EMPTY }, '2026-12-05', 'hard');
    await h.sync();
    expect(h.tabs.trainingOverrides).toHaveLength(1);
    d = await setOverride(h, d, '2026-12-05', null);
    await h.sync();
    expect(h.tabs.trainingOverrides).toHaveLength(0);
    expect(d.overrides).toEqual([]);
  });

  it('ціль тижня пишеться лише при зміні', async () => {
    const h = fakeHospoda();
    const row = { weekStart: '2026-11-30', targetKcalDay: 2130, proteinMinG: 135, loadBonus: 350, phase: 'calibrating', goalKg: 78, ratePctWeek: 0.5 };
    let d = await saveTarget(h, { ...EMPTY }, row);
    const same = await saveTarget(h, d, { ...row });
    expect(same).toBe(d);
    d = await saveTarget(h, d, { ...row, targetKcalDay: 2100 });
    expect(h.queue).toHaveLength(2);
    expect(d.targets).toHaveLength(1);
  });

  it('синхронізація: спершу черга, потім таблиця; профіль до входу доїжджає в таблицю', async () => {
    const h = fakeHospoda({ weights: [{ id: '2026-12-01', date: '2026-12-01', kg: '85' }] });
    let d = { ...EMPTY, profile: { heightCm: 182, birthYear: 1986, sex: 'male' } };
    d = await saveWeight(h, d, { date: '2026-12-04', kg: 84.6, snackYesterday: 'none' });
    const next = await syncData(h, d);
    expect(next.weights.map((w) => w.date).sort()).toEqual(['2026-12-01', '2026-12-04']);
    expect(next.profile.heightCm).toBe(182);
    expect(h.tabs.settings[0].id).toBe('bezmin.profile');
    expect(h.queue).toHaveLength(0);
  });

  it('без входу синхронізація кидає AuthNeeded, локальні дані лишаються', async () => {
    const h = fakeHospoda({}, { signedIn: false });
    await expect(syncData(h, { ...EMPTY })).rejects.toThrow();
    const none = fakeHospoda({}, { sheetId: '' });
    expect(await syncData(none, { ...EMPTY })).toBeNull();
  });
});

describe('журнал Печі', () => {
  it('калорії страв читаються з cooklog; без калорій — пропускаються', () => {
    const d = fromSheet({ cooklog: [
      { id: 'a-0', at: '2026-12-04T07:30:00.000Z', recipeId: 'shakshuka', kcal: '620', protein: '45' },
      { id: 'a-1', at: '2026-12-04T08:00:00.000Z', recipeId: 'old', kcal: '' },
    ] });
    expect(d.meals).toEqual([{ id: 'a-0', date: '2026-12-04', kcal: 620, protein: 45 }]);
    expect(fromSheet({}, d).meals).toEqual(d.meals);
  });

  it('ласощі вдень: рядок bezmin.treats, лише останні 3 тижні', async () => {
    const h = fakeHospoda();
    let d = { ...EMPTY, treats: { '2026-11-01': { t: 5, o: 0 }, '2026-12-08': { t: 1, o: 1 } } };
    d = await saveTreats(h, d, '2026-12-09', { t: 2 });
    d = await saveTreats(h, d, '2026-12-09', { t: 3 });
    expect(d.treats).toEqual({ '2026-12-08': { t: 1, o: 1 }, '2026-12-09': { t: 3, o: 0 } });
    await h.sync();
    expect(h.tabs.settings).toHaveLength(1);
    expect(JSON.parse(h.tabs.settings[0].value)).toEqual(d.treats);
    expect(fromSheet({ settings: h.tabs.settings }).treats).toEqual(d.treats);
    expect((await loadLocal()).treats).toEqual(d.treats);
  });
});
