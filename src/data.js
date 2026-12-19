// Дані Безміна: локальна копія + запис змін у таблицю «Господа» через ядро.
//
// Вкладки (src/schema.js у sdhnik/hospoda): weights, trainingWeek, trainingOverrides, dietTarget, settings;
// cooklog (журнал Печі) лише читається: калорії приготованих страв.
// Ключі рядків: weights.id = дата, trainingWeek.id = день тижня (1–7), trainingOverrides.id = дата,
// dietTarget.id = понеділок тижня, settings.id = 'bezmin.profile' | 'bezmin.goal' | 'bezmin.treats' (+ спільний floorKcalDay).
// bezmin.treats — ласощі, записані вдень: JSON { 'YYYY-MM-DD': { t: порцій, o: разів поза домом } } за останні 3 тижні.
// Остаточна відповідь за день D — weights.snackYesterday у записі D+1 (код «t3o1», див. core/model.js).

import { AuthNeeded } from 'hospoda-core';
import { getMeta, setMeta } from './db.js';
import { DEFAULT_WEEK, LOADS, DEFAULTS } from './core/model.js';
import { addDays } from './core/dates.js';

export const EMPTY = {
  weights: [],
  week: { ...DEFAULT_WEEK },
  weekSet: false, // розклад ще не зберігався в таблиці
  overrides: [],
  targets: [],
  meals: [], // з журналу Печі: { id, date, kcal, protein }
  profile: null,
  goal: null,
  treats: {},
  floorKcalDay: DEFAULTS.floorKcalDay,
  // Ключі змін, які ще можуть чекати в черзі ядра (PK-04): 'weights:дата', 'overrides:дата', 'week:день',
  // 'targets:понеділок', 'profile', 'goal', 'treats'. Поки черга ядра не порожня, таблиця їх не перезаписує.
  unsent: [],
};

const num = (v) => {
  const n = Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) && String(v ?? '').trim() !== '' ? n : null;
};
const json = (v) => {
  if (v && typeof v === 'object') return v;
  try { return JSON.parse(v); } catch { return null; }
};
const day = (v) => String(v ?? '').slice(0, 10);
const pad = (n) => String(n).padStart(2, '0');
/** Час запису журналу (ISO, UTC) → дата на цьому пристрої: страва о 00:30 за Кіпром — цього дня. */
const localDay = (v) => {
  const d = new Date(String(v ?? ''));
  return Number.isNaN(d.getTime()) ? day(v) : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export async function loadLocal() {
  return { ...EMPTY, ...(await getMeta('data')) };
}

const save = (d) => setMeta('data', d);

/** Позначити зміни як ще не відправлені. */
const mark = (d, ...keys) => ({ ...d, unsent: [...new Set([...(d.unsent || []), ...keys])] });

/**
 * Дані з таблиці + локальні зміни, які ще чекають у черзі ядра (PK-04). Інакше вага чи розклад,
 * що стоять у черзі за зміною, якої це ядро не знає, зникли б з екрана до її відправки.
 * Для таких ключів береться локальне значення (і відсутність — для прибраного override).
 */
export function keepUnsent(next, local) {
  const keys = local.unsent || [];
  if (!keys.length) return next;
  const out = { ...next, unsent: keys, week: { ...next.week } };
  const byDate = (list, date) => list.filter((x) => x.date !== date);
  for (const k of keys) {
    const [kind, id] = k.split(':');
    if (kind === 'weights') out.weights = [...byDate(out.weights, id), ...local.weights.filter((w) => w.date === id)];
    else if (kind === 'overrides') out.overrides = [...byDate(out.overrides, id), ...local.overrides.filter((o) => o.date === id)];
    else if (kind === 'targets') out.targets = [...out.targets.filter((t) => t.weekStart !== id), ...local.targets.filter((t) => t.weekStart === id)];
    else if (kind === 'week') { out.week[id] = local.week[id]; out.weekSet = out.weekSet || local.weekSet; }
    else if (kind === 'profile' || kind === 'goal' || kind === 'treats') out[kind] = local[kind];
  }
  return out;
}

/** Рядки таблиці → локальний стан. */
export function fromSheet(r, prev = EMPTY) {
  const weights = (r.weights || [])
    .map((w) => ({ id: String(w.id || day(w.date)), date: day(w.date), kg: num(w.kg), snackYesterday: w.snackYesterday || '', createdAt: w.createdAt || '' }))
    .filter((w) => w.date && w.kg);
  const week = { ...DEFAULT_WEEK };
  let weekSet = false;
  for (const t of r.trainingWeek || []) {
    const wd = num(t.weekday ?? t.id);
    if (wd >= 1 && wd <= 7 && LOADS.includes(t.load)) { week[wd] = t.load; weekSet = true; }
  }
  const overrides = (r.trainingOverrides || [])
    .map((o) => ({ id: String(o.id || day(o.date)), date: day(o.date), load: o.load }))
    .filter((o) => o.date && LOADS.includes(o.load));
  const targets = (r.dietTarget || [])
    .map((t) => ({ ...t, id: String(t.id || day(t.weekStart)), weekStart: day(t.weekStart), targetKcalDay: num(t.targetKcalDay), proteinMinG: num(t.proteinMinG), loadBonus: num(t.loadBonus), goalKg: num(t.goalKg), ratePctWeek: num(t.ratePctWeek) }))
    .filter((t) => t.weekStart);
  const settings = Object.fromEntries((r.settings || []).map((s) => [s.id, s.value]));
  const meals = r.cooklog === undefined ? prev.meals : r.cooklog
    .map((c) => ({ id: String(c.id || ''), date: localDay(c.at), kcal: num(c.kcal), protein: num(c.protein) }))
    .filter((c) => c.date && c.kcal > 0);
  return {
    ...prev,
    weights, week, weekSet, overrides, targets, meals,
    profile: json(settings['bezmin.profile']) ?? prev.profile,
    goal: json(settings['bezmin.goal']) ?? prev.goal,
    treats: json(settings['bezmin.treats']) ?? prev.treats ?? {},
    floorKcalDay: num(settings.floorKcalDay) ?? DEFAULTS.floorKcalDay,
  };
}

const strip = ({ _row, ...row }) => row;

/**
 * Синхронізація: спершу відправити чергу ядра, потім прочитати вкладки Безміна й замінити локальну копію.
 * Без таблиці — нічого; без входу — AuthNeeded (зміни чекають у черзі).
 */
export async function syncData(h, local) {
  const st = await h.status();
  if (!st.sheetId) return null;
  if (!st.signedIn) throw new AuthNeeded();
  await h.sync();
  const r = await h.read(['weights', 'trainingWeek', 'trainingOverrides', 'dietTarget', 'settings', 'cooklog']);
  // Черга ядра порожня — усе відправлено, таблиця є правдою. Інше (утримане, помилка) — локальні зміни лишаються.
  const queued = (await h.status()).pending > 0;
  const sheetData = fromSheet(Object.fromEntries(Object.entries(r).map(([k, rows]) => [k, rows.map(strip)])), local);
  const next = queued ? keepUnsent(sheetData, local) : { ...sheetData, unsent: [] };
  // Профіль, ціль і ласощі, внесені до першого входу, ще не в таблиці — відправляємо їх.
  // Лише один раз: ключ стає «невідправленим» (unsent), і поки він там (зміна ще в черзі ядра, наприклад
  // за незнайомою зміною іншого застосунку), повторна синхронізація не ставить ту саму зміну знову.
  const remote = new Set(r.settings.filter((s) => s.value).map((s) => s.id));
  const already = new Set(queued ? local.unsent || [] : []); // черга порожня — усе попереднє вже відправлено
  const added = [];
  const carry = async (key, value) => {
    if (remote.has(`bezmin.${key}`) || already.has(key)) return;
    added.push(key);
    await h.upsert('settings', { id: `bezmin.${key}`, value: JSON.stringify(value) });
  };
  if (local.profile) await carry('profile', local.profile);
  if (local.goal) await carry('goal', local.goal);
  if (Object.keys(local.treats || {}).length) {
    if (!remote.has('bezmin.treats')) next.treats = local.treats;
    await carry('treats', local.treats);
  }
  const more = added.length > 0;
  if (more) next.unsent = [...new Set([...(next.unsent || []), ...added])];
  await save(next);
  if (more) await h.sync();
  return next;
}

/** Запис ваги за день (повторний запис того ж дня замінює попередній). */
export async function saveWeight(h, d, { date, kg, snackYesterday }) {
  const row = { id: date, date, kg, snackYesterday, createdAt: new Date().toISOString() };
  const next = mark({ ...d, weights: [...d.weights.filter((w) => w.date !== date), row] }, `weights:${date}`);
  await save(next);
  await h.upsert('weights', row);
  return next;
}

/** Ласощі за день, записані одразу (вдень). Зберігаються останні 3 тижні. */
export async function saveTreats(h, d, date, { t = 0, o = 0 }) {
  const keep = addDays(date, -21);
  const treats = Object.fromEntries(Object.entries(d.treats || {}).filter(([k]) => k >= keep && k !== date));
  treats[date] = { t: Math.max(0, t | 0), o: Math.max(0, o | 0) };
  const next = mark({ ...d, treats }, 'treats');
  await save(next);
  await h.upsert('settings', { id: 'bezmin.treats', value: JSON.stringify(treats) });
  return next;
}

/** Звичайний тиждень: навантаження дня тижня (1 = понеділок). */
export async function setWeekday(h, d, weekday, load) {
  const next = mark({ ...d, week: { ...d.week, [weekday]: load }, weekSet: true }, ...(d.weekSet ? [`week:${weekday}`] : [1, 2, 3, 4, 5, 6, 7].map((i) => `week:${i}`)));
  await save(next);
  if (!d.weekSet) {
    // Перший запис розкладу — усі сім днів, щоб Піч бачила повний тиждень.
    for (let i = 1; i <= 7; i++) await h.upsert('trainingWeek', { id: String(i), weekday: i, load: next.week[i] });
  } else {
    await h.upsert('trainingWeek', { id: String(weekday), weekday, load });
  }
  return next;
}

/** Зміна конкретного дня; null — повернути як у звичайному тижні. */
export async function setOverride(h, d, date, load) {
  const rest = d.overrides.filter((o) => o.date !== date);
  const next = mark({ ...d, overrides: load ? [...rest, { id: date, date, load }] : rest }, `overrides:${date}`);
  await save(next);
  if (load) await h.upsert('trainingOverrides', { id: date, date, load });
  else await h.remove('trainingOverrides', { id: date });
  return next;
}

export async function saveProfile(h, d, profile) {
  const next = mark({ ...d, profile }, 'profile');
  await save(next);
  await h.upsert('settings', { id: 'bezmin.profile', value: JSON.stringify(profile) });
  return next;
}

export async function saveGoal(h, d, goal) {
  const next = mark({ ...d, goal }, 'goal');
  await save(next);
  await h.upsert('settings', { id: 'bezmin.goal', value: JSON.stringify(goal) });
  return next;
}

/** Ціль тижня для Печі. Пишемо, лише коли рядок справді змінився. */
export async function saveTarget(h, d, row) {
  const old = d.targets.find((t) => t.weekStart === row.weekStart);
  const same = old && ['targetKcalDay', 'proteinMinG', 'loadBonus', 'phase', 'goalKg', 'ratePctWeek'].every((k) => String(old[k] ?? '') === String(row[k] ?? ''));
  if (same) return d;
  const full = { id: row.weekStart, ...row };
  const next = mark({ ...d, targets: [...d.targets.filter((t) => t.weekStart !== row.weekStart), full] }, `targets:${row.weekStart}`);
  await save(next);
  await h.upsert('dietTarget', full);
  return next;
}
