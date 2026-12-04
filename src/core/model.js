// Розрахунки Безміна: тренд ваги, темп, ціль тижня. Чисті функції без браузера, усе покрито тестами.
//
// Вхід — записи зважувань { date: 'YYYY-MM-DD', kg, snackYesterday }, розклад тренувань і профіль.
// Логіка й стартові значення — розділ «Безмін» документа «Господа — архітектура».

import { addDays, daysBetween, isoWeekday, toDays, fromDays } from './dates.js';

export const ALPHA = 0.1; // згладжування тренду (EWMA): нове зважування важить 10%
export const KCAL_PER_KG = 7700;
export const SNACK_KCAL = { none: 0, small: 150, medium: 300, large: 600 };
export const LOADS = ['rest', 'easy', 'hard'];
export const DEFAULT_WEEK = { 1: 'easy', 2: 'rest', 3: 'hard', 4: 'rest', 5: 'hard', 6: 'easy', 7: 'rest' };
export const DEFAULTS = {
  floorKcalDay: 1800, // нижня межа (вирішено 2 грудня)
  maxStepKcal: 150, // максимальна зміна цілі за тиждень
  loadBonus: 350, // важкий день: +300–400 ккал за рахунок інших днів
  ratePct: 0.5, // типовий темп, % ваги на тиждень
  maxRatePct: 1,
  calibrationDays: 21,
};
// Коефіцієнт активності: база для звичайного дня + добавки за тренування в тижневому розкладі.
export const ACTIVITY = { base: 1.3, easy: 0.025, hard: 0.05, max: 1.7 };

const round = (x, step = 1) => Math.round(x / step) * step;

/** Зважування, впорядковані за датою; на один день — останній запис. */
export function cleanWeights(weights) {
  const byDate = new Map();
  for (const w of weights) {
    const kg = Number(String(w.kg).replace(',', '.'));
    if (!w.date || !(kg > 20 && kg < 400)) continue;
    byDate.set(w.date, { ...w, kg });
  }
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

/**
 * Тренд по днях від першого зважування до `until` включно: [{ date, kg|null, trend }].
 * Пропущений день не змінює тренд (немає нових даних — немає підстав його рухати).
 */
export function trendSeries(weights, until) {
  const ws = cleanWeights(weights);
  if (!ws.length) return [];
  const map = new Map(ws.map((w) => [w.date, w.kg]));
  const end = until && until > ws[ws.length - 1].date ? until : ws[ws.length - 1].date;
  const out = [];
  let t = ws[0].kg;
  for (let d = ws[0].date; d <= end; d = addDays(d, 1)) {
    const kg = map.has(d) ? map.get(d) : null;
    if (kg != null) t = t + ALPHA * (kg - t);
    out.push({ date: d, kg, trend: t });
  }
  return out;
}

/** Значення тренду на дату (або останнє відоме до неї). */
export function trendAt(series, date) {
  let v = null;
  for (const p of series) {
    if (p.date > date) break;
    v = p.trend;
  }
  return v;
}

/**
 * Темп: нахил тренду за останні 14 днів (метод найменших квадратів), кг на тиждень.
 * Поки даних менше ніж 7 днів — null.
 */
export function weeklyRate(series, today, span = 14) {
  const pts = series.filter((p) => p.date <= today && daysBetween(p.date, today) < span);
  if (pts.length < 7) return null;
  const xs = pts.map((p) => toDays(p.date));
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = pts.reduce((a, p) => a + p.trend, 0) / n;
  let num = 0, den = 0;
  pts.forEach((p, i) => { num += (xs[i] - mx) * (p.trend - my); den += (xs[i] - mx) ** 2; });
  return den ? (num / den) * 7 : 0;
}

/** Понеділок тижня, до якого належить дата. */
export const weekStartOf = (date) => addDays(date, 1 - isoWeekday(date));

/** Навантаження на дату: зміна конкретного дня або тижневий розклад. */
export function loadOn(date, week, overrides) {
  const o = overrides.find((x) => x.date === date);
  if (o && LOADS.includes(o.load)) return o.load;
  return week[isoWeekday(date)] || 'rest';
}

/** Тижні від поточного назад: зміна тренду й кількість зважувань. */
export function weeksSummary(series, today, count = 6) {
  const out = [];
  let start = weekStartOf(today);
  const first = series[0]?.date;
  for (let i = 0; i < count && first && addDays(start, 6) >= first; i++) {
    const end = addDays(start, 6) < today ? addDays(start, 6) : today;
    const before = trendAt(series, addDays(start, -1)) ?? series[0].trend;
    const after = trendAt(series, end);
    const days = series.filter((p) => p.date >= start && p.date <= end);
    out.push({
      start, end,
      delta: after - before,
      weighed: days.filter((p) => p.kg != null).length,
      total: daysBetween(start, end) + 1,
      current: i === 0,
    });
    start = addDays(start, -7);
  }
  return out;
}

/** Повних років на дату. */
export const ageOn = (birthYear, date) => Number(date.slice(0, 4)) - Number(birthYear);

/** Базовий обмін за формулою Міффліна–Сан Жеора, ккал/день. */
export function bmr({ kg, heightCm, age, sex }) {
  return 10 * kg + 6.25 * heightCm - 5 * age + (sex === 'female' ? -161 : 5);
}

/** Коефіцієнт активності з тижневого розкладу тренувань. */
export function activityFactor(week) {
  let f = ACTIVITY.base;
  for (let d = 1; d <= 7; d++) f += ACTIVITY[week[d]] || 0;
  return Math.min(f, ACTIVITY.max);
}

/** Чи вистачає профілю для оцінки за формулою. */
export const profileReady = (p) => !!(p && Number(p.heightCm) > 100 && Number(p.birthYear) > 1900 && (p.sex === 'male' || p.sex === 'female'));

/**
 * Добова ціль на тиждень `weekStart`.
 * kg — вага за трендом; goal = { goalKg, ratePct }; prev — ціль минулого тижня (ккал) або null.
 * Повертає { maintenance, deficit, target, proteinMinG, direction, source, limited }.
 */
export function dailyTarget({ kg, profile, week, goal, prev = null, date, settings = {} }) {
  const floor = Number(settings.floorKcalDay) || DEFAULTS.floorKcalDay;
  const maxStep = DEFAULTS.maxStepKcal;
  if (!kg || !profileReady(profile)) return null;
  const maintenance = round(bmr({ kg, heightCm: Number(profile.heightCm), age: ageOn(profile.birthYear, date), sex: profile.sex }) * activityFactor(week), 10);
  const rate = Math.min(Math.max(Number(goal?.ratePct) || DEFAULTS.ratePct, 0), DEFAULTS.maxRatePct);
  const gap = (Number(goal?.goalKg) || kg) - kg;
  const direction = Math.abs(gap) < 0.3 ? 'keep' : gap < 0 ? 'lose' : 'gain';
  // Енергія для темпу; біля цілі темп сповільнюється, щоб не проскочити її.
  const kgWeek = direction === 'keep' ? 0 : Math.min(kg * rate / 100, Math.abs(gap));
  const deficit = round(kgWeek * KCAL_PER_KG / 7, 10) * (direction === 'gain' ? -1 : 1);
  let target = maintenance - deficit;
  let limited = null;
  if (prev && Math.abs(target - prev) > maxStep) {
    target = prev + Math.sign(target - prev) * maxStep;
    limited = 'step';
  }
  if (target < floor) { target = floor; limited = 'floor'; }
  const proteinMinG = round(kg * (direction === 'lose' ? 1.6 : 1.4), 5);
  return { maintenance, deficit, target: round(target, 10), proteinMinG, direction, kgWeek, source: 'formula', limited };
}

/** Розподіл тижневої суми: важкі дні отримують loadBonus за рахунок інших днів. */
export function dayTargets(target, loads, bonus = DEFAULTS.loadBonus) {
  const hard = loads.filter((l) => l === 'hard').length;
  if (!hard || hard === loads.length) return loads.map(() => target);
  const minus = (hard * bonus) / (loads.length - hard);
  return loads.map((l) => round(l === 'hard' ? target + bonus : target - minus, 10));
}

/** Коли тренд досягне цілі за поточного темпу (% на тиждень). null — якщо ціль уже досягнута. */
export function etaDate(kg, goalKg, ratePct, today) {
  if (!kg || !goalKg || Math.abs(goalKg - kg) < 0.3) return null;
  const r = Math.min(Math.max(ratePct, 0.1), DEFAULTS.maxRatePct) / 100;
  const weeks = goalKg < kg ? Math.log(goalKg / kg) / Math.log(1 - r) : Math.log(goalKg / kg) / Math.log(1 + r);
  return fromDays(toDays(today) + Math.round(weeks * 7));
}

/** Прогрес калібрування: скільки днів від першого зважування з 21. */
export function calibration(series, today) {
  if (!series.length) return { day: 0, of: DEFAULTS.calibrationDays, done: false };
  const day = Math.min(daysBetween(series[0].date, today) + 1, DEFAULTS.calibrationDays);
  return { day, of: DEFAULTS.calibrationDays, done: day >= DEFAULTS.calibrationDays };
}
