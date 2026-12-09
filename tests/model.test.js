import { describe, it, expect } from 'vitest';
import { parseSnack, snackCode,
  cleanWeights, trendSeries, trendAt, weeklyRate, weekStartOf, loadOn, weeksSummary,
  bmr, activityFactor, dailyTarget, dayTargets, etaDate, calibration, DEFAULT_WEEK,
  intakeByDay, measuredMaintenance, weekIntake,
} from '../src/core/model.js';
import { addDays } from '../src/core/dates.js';

const days = (start, kgs) => kgs.map((kg, i) => {
  const d = new Date(Date.UTC(...start.split('-').map((x, j) => (j === 1 ? x - 1 : +x))) + i * 86400000);
  return kg == null ? null : { date: d.toISOString().slice(0, 10), kg };
}).filter(Boolean);

describe('зважування', () => {
  it('на один день лишається останній запис, кома й сміття обробляються', () => {
    const ws = cleanWeights([
      { date: '2026-12-02', kg: '84,6' },
      { date: '2026-12-01', kg: 85 },
      { date: '2026-12-02', kg: 84.4 },
      { date: '2026-12-03', kg: '' },
      { date: '', kg: 80 },
    ]);
    expect(ws.map((w) => [w.date, w.kg])).toEqual([['2026-12-01', 85], ['2026-12-02', 84.4]]);
  });
});

describe('тренд', () => {
  it('EWMA 0,1: перший день — сама вага, далі 10% від різниці', () => {
    const s = trendSeries([{ date: '2026-12-01', kg: 80 }, { date: '2026-12-02', kg: 81 }]);
    expect(s[0].trend).toBe(80);
    expect(s[1].trend).toBeCloseTo(80.1);
  });

  it('пропущений день не рухає тренд і доходить до сьогодні', () => {
    const s = trendSeries([{ date: '2026-12-01', kg: 80 }, { date: '2026-12-03', kg: 81 }], '2026-12-05');
    expect(s.map((p) => p.date)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
    expect(s[1].kg).toBeNull();
    expect(s[1].trend).toBe(80);
    expect(s[4].trend).toBeCloseTo(80.1);
    expect(trendAt(s, '2026-12-10')).toBeCloseTo(80.1);
  });

  it('темп: рівне зниження 0,1 кг/день дає близько −0,7 кг/тиж після розгону', () => {
    const kgs = Array.from({ length: 60 }, (_, i) => 90 - i * 0.1);
    const s = trendSeries(days('2026-10-01', kgs));
    expect(weeklyRate(s, s[s.length - 1].date)).toBeCloseTo(-0.7, 1);
  });

  it('темп невідомий, поки менше ніж 7 днів', () => {
    const s = trendSeries(days('2026-12-01', [80, 80, 80]));
    expect(weeklyRate(s, '2026-12-03')).toBeNull();
  });

  it('тижні рахуються з понеділка, поточний — до сьогодні', () => {
    const s = trendSeries(days('2026-11-23', [85, 85, 84.8, null, 84.9, 84.7, 84.6, 84.6, 84.5, null, 84.4, 84.4]), '2026-12-04');
    const w = weeksSummary(s, '2026-12-04');
    expect(w[0]).toMatchObject({ start: '2026-11-30', end: '2026-12-04', weighed: 4, total: 5, current: true });
    expect(w[1]).toMatchObject({ start: '2026-11-23', end: '2026-11-29', weighed: 6, total: 7 });
    expect(w[0].delta).toBeLessThan(0);
    expect(w).toHaveLength(2);
  });
});

describe('тренування', () => {
  it('понеділок тижня', () => {
    expect(weekStartOf('2026-12-04')).toBe('2026-11-30');
    expect(weekStartOf('2026-11-30')).toBe('2026-11-30');
    expect(weekStartOf('2026-12-06')).toBe('2026-11-30');
  });

  it('зміна дня важливіша за розклад', () => {
    const ov = [{ date: '2026-12-05', load: 'hard' }];
    expect(loadOn('2026-12-05', DEFAULT_WEEK, ov)).toBe('hard');
    expect(loadOn('2026-12-04', DEFAULT_WEEK, ov)).toBe('hard'); // п'ятниця за розкладом
    expect(loadOn('2026-12-01', DEFAULT_WEEK, ov)).toBe('rest');
  });

  it('коефіцієнт активності: 2 легкі + 2 важкі = 1,45', () => {
    expect(activityFactor(DEFAULT_WEEK)).toBeCloseTo(1.45);
    expect(activityFactor({})).toBeCloseTo(1.3);
  });

  it('важкі дні отримують бонус, тижнева сума не змінюється', () => {
    const loads = ['easy', 'rest', 'hard', 'rest', 'hard', 'easy', 'rest'];
    const t = dayTargets(2300, loads);
    expect(t[2]).toBe(2650);
    expect(t[0]).toBe(2160);
    expect(t.reduce((a, b) => a + b, 0)).toBeCloseTo(2300 * 7, -1);
    expect(dayTargets(2300, ['rest', 'rest'])).toEqual([2300, 2300]);
  });
});

describe('добова ціль', () => {
  const profile = { heightCm: 182, birthYear: 1986, sex: 'male' };
  const base = { kg: 85, profile, week: DEFAULT_WEEK, goal: { goalKg: 78, ratePct: 0.5 }, date: '2026-12-04' };

  it('Міффлін–Сан Жеор', () => {
    expect(bmr({ kg: 85, heightCm: 182, age: 40, sex: 'male' })).toBeCloseTo(1792.5);
    expect(bmr({ kg: 60, heightCm: 165, age: 30, sex: 'female' })).toBeCloseTo(1320.25);
  });

  it('схуднення 0,5%: дефіцит з темпу, білок 1,6 г/кг', () => {
    const t = dailyTarget(base);
    expect(t.maintenance).toBe(2600); // 1792,5 × 1,45
    expect(t.deficit).toBe(470); // 0,425 кг × 7700 / 7
    expect(t.target).toBe(2130);
    expect(t.proteinMinG).toBe(135);
    expect(t.direction).toBe('lose');
  });

  it('крок за тиждень не більше 150 ккал', () => {
    const t = dailyTarget({ ...base, prev: 2600 });
    expect(t.target).toBe(2450);
    expect(t.limited).toBe('step');
  });

  it('не нижче нижньої межі', () => {
    const t = dailyTarget({ ...base, kg: 60, profile: { heightCm: 160, birthYear: 1960, sex: 'female' }, week: {}, goal: { goalKg: 50, ratePct: 1 } });
    expect(t.target).toBe(1800);
    expect(t.limited).toBe('floor');
  });

  it('біля цілі темп сповільнюється, на цілі — підтримка', () => {
    expect(dailyTarget({ ...base, goal: { goalKg: 84.8, ratePct: 1 } }).direction).toBe('keep');
    const near = dailyTarget({ ...base, goal: { goalKg: 84.5, ratePct: 1 } });
    expect(near.kgWeek).toBeCloseTo(0.5);
  });

  it('набір ваги дає профіцит', () => {
    const t = dailyTarget({ ...base, goal: { goalKg: 90, ratePct: 0.25 } });
    expect(t.target).toBeGreaterThan(t.maintenance);
    expect(t.proteinMinG).toBe(120);
  });

  it('без профілю — нічого', () => {
    expect(dailyTarget({ ...base, profile: {} })).toBeNull();
  });
});

describe('прогноз і калібрування', () => {
  it('дата досягнення цілі', () => {
    expect(etaDate(84.9, 78, 0.5, '2026-12-04')).toBe('2027-04-01');
    expect(etaDate(84.9, 84.8, 0.5, '2026-12-04')).toBeNull();
  });

  it('калібрування — 21 день від першого зважування', () => {
    const s = trendSeries(days('2026-11-26', [85]), '2026-12-04');
    expect(calibration(s, '2026-12-04')).toEqual({ day: 9, of: 21, done: false });
    expect(calibration([], '2026-12-04').day).toBe(0);
  });
});

describe("з'їдене й виміряна норма", () => {
  const weights = (from, days, kgAt, snack = 'small') => Array.from({ length: days }, (_, i) => ({ date: addDays(from, i), kg: kgAt(i), snackYesterday: snack }));

  it('страви за день + перекус із відповіді наступного ранку', () => {
    const meals = [{ date: '2026-12-04', kcal: 620, protein: 45 }, { date: '2026-12-04', kcal: 700, protein: 50 }, { date: '2026-12-03', kcal: '' }];
    const w = [{ date: '2026-12-05', kg: 80, snackYesterday: 'out' }, { date: '2026-12-04', kg: 80, snackYesterday: 'none' }];
    const m = intakeByDay(meals, w);
    expect(m.get('2026-12-04')).toEqual({ meals: 1320, protein: 95, dishes: 2, snack: 800, snackId: 'out', total: 2120 });
    expect(m.get('2026-12-03')).toMatchObject({ dishes: 0, snack: 0, total: 0 });
  });

  it('ласощі порціями: код t3o1, старі відповіді теж читаються', () => {
    expect(snackCode(3, 1)).toBe('t3o1');
    expect(snackCode(0)).toBe('t0');
    expect(parseSnack('t3o1')).toEqual({ treats: 3, out: 1, kcal: 3 * 250 + 800 });
    expect(parseSnack('t12')).toMatchObject({ treats: 12, out: 0, kcal: 3000 });
    expect(parseSnack('large')).toMatchObject({ treats: 2, out: 0, kcal: 600, legacy: 'large' });
    expect(parseSnack('out')).toMatchObject({ out: 1, kcal: 800 });
    expect(parseSnack('')).toBeNull();
    expect(parseSnack('t-1')).toBeNull();
  });

  it('ласощі, записані вдень, рахуються, поки немає ранкової відповіді', () => {
    const meals = [{ date: '2026-12-09', kcal: 1500 }, { date: '2026-12-08', kcal: 1600 }];
    const treats = { '2026-12-09': { t: 3, o: 0 }, '2026-12-08': { t: 1, o: 0 } };
    const w = [{ date: '2026-12-09', kg: 80, snackYesterday: 't2o1' }];
    const m = intakeByDay(meals, w, treats);
    expect(m.get('2026-12-09')).toMatchObject({ snack: 750, snackId: 't3', total: 2250 });
    // Ранкова відповідь важливіша за денний запис.
    expect(m.get('2026-12-08')).toMatchObject({ snack: 1300, snackId: 't2o1', total: 2900 });
  });

  it('норма = середнє з’їдене − зміна тренду × 7700 / днів', () => {
    // 28 днів по 2150 ккал (2000 страви + малий перекус 150), вага рівно падає 0,1 кг/день,
    // тренд (EWMA) відстає, тож перевіряємо формулу через його фактичну зміну.
    const from = '2026-11-01';
    const ws = weights(from, 40, (i) => 85 - 0.1 * i);
    const meals = Array.from({ length: 30 }, (_, i) => ({ date: addDays(from, i), kcal: 2000 }));
    const series = trendSeries(ws, '2026-12-05');
    const r = measuredMaintenance(series, intakeByDay(meals, ws), '2026-11-30');
    expect(r.days).toBe(28);
    expect(r.avgIntake).toBe(2150);
    expect(r.value).toBe(Math.round((2150 - (r.deltaKg * 7700) / r.span) / 10) * 10);
    expect(r.value).toBeGreaterThan(2500);
  });

  it('менше 14 днів з даними — норми ще немає', () => {
    const ws = weights('2026-11-01', 30, () => 80);
    const meals = Array.from({ length: 10 }, (_, i) => ({ date: addDays('2026-11-10', i), kcal: 1900 }));
    const r = measuredMaintenance(trendSeries(ws, '2026-11-30'), intakeByDay(meals, ws), '2026-11-30');
    expect(r).toMatchObject({ value: null, days: 10, needed: 14 });
  });

  it('виміряна норма замінює формулу в цілі', () => {
    const t = dailyTarget({ kg: 80, profile: null, week: DEFAULT_WEEK, goal: { goalKg: 75, ratePct: 0.5 }, date: '2026-12-05', measured: 2604 });
    expect(t).toMatchObject({ maintenance: 2600, source: 'measured', target: 2600 - 440 });
  });

  it('середнє за тиждень — лише дні зі стравами', () => {
    const ws = [{ date: '2026-12-05', snackYesterday: 'medium', kg: 80 }];
    const meals = [{ date: '2026-12-04', kcal: 1500 }, { date: '2026-12-02', kcal: 1700 }];
    expect(weekIntake(intakeByDay(meals, ws), '2026-12-05')).toEqual({ avg: 1750, days: 2 });
  });
});
