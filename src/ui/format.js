// Числа й дати українською.
import { isoWeekday } from '../core/dates.js';

export const MONTHS_GEN = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
export const MONTHS_SHORT = ['січ', 'лют', 'бер', 'кві', 'тра', 'чер', 'лип', 'сер', 'вер', 'жов', 'лис', 'гру'];
export const MONTHS_NOM = ['січень', 'лютий', 'березень', 'квітень', 'травень', 'червень', 'липень', 'серпень', 'вересень', 'жовтень', 'листопад', 'грудень'];
export const WD_SHORT = ['', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
export const WD_FULL = ['', 'Понеділок', 'Вівторок', 'Середа', 'Четвер', 'Пʼятниця', 'Субота', 'Неділя'];
export const LOAD_NAME = { rest: 'Відпочинок', easy: 'Легке', hard: 'Важке' };
export const LOAD_SHORT = { rest: 'відп.', easy: 'легке', hard: 'важке' };
export const LOAD_DESC = {
  rest: 'без тренування, звичайна прогулянка',
  easy: 'спокійний біг до 45 хв, йога, розтяжка',
  hard: 'біг від години, інтервали, темп, силове',
};
export const SNACK_NAME = { none: 'без перекусів', small: 'малий перекус', medium: 'середній перекус', large: 'великий перекус', out: 'їжа поза домом' };

const parts = (iso) => iso.split('-').map(Number);

export const fmtNum = (x, digits = 1) => (x == null || Number.isNaN(x) ? '—' : x.toFixed(digits).replace('.', ','));
export const fmtKg = (x) => fmtNum(x, 1);
export const fmtSigned = (x, digits = 1) => {
  if (x == null) return '—';
  const v = Number(x.toFixed(digits));
  if (v === 0) return fmtNum(0, digits);
  return (v > 0 ? '+' : '−') + fmtNum(Math.abs(v), digits);
};
export const fmtKcal = (x) => (x == null ? '—' : Math.round(x).toLocaleString('uk-UA').replace(/ /g, ' '));

export const fmtDay = (iso) => { const [, m, d] = parts(iso); return `${d} ${MONTHS_GEN[m - 1]}`; };
export const fmtDayShort = (iso) => { const [, m, d] = parts(iso); return `${d} ${MONTHS_SHORT[m - 1]}`; };
export const fmtToday = (iso) => `${WD_FULL[isoWeekday(iso)]}, ${fmtDay(iso)}`;
export const fmtMonth = (iso) => { const [y, m] = parts(iso); return `${MONTHS_NOM[m - 1]}${y !== new Date().getFullYear() ? ` ${y}` : ''}`; };

/** «30 лис – 4 гру» або «23–29 листопада». */
export function fmtRange(a, b) {
  const [, ma, da] = parts(a);
  const [, mb, db] = parts(b);
  if (a === b) return fmtDay(a);
  if (ma === mb) return `${da}–${db} ${MONTHS_GEN[mb - 1]}`;
  return `${fmtDayShort(a)} – ${fmtDayShort(b)}`;
}

/** Українське множинне: plural(5, ['день', 'дні', 'днів']). */
export function plural(n, [one, few, many]) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  if (b >= 2 && b <= 4) return few;
  return many;
}

/** Розібрати введену вагу: «84,6» → 84.6. */
export const parseKg = (s) => {
  const n = Number(String(s).trim().replace(',', '.'));
  return Number.isFinite(n) && n > 20 && n < 400 ? Math.round(n * 10) / 10 : null;
};

export const portions = (n) => `${n} ${plural(n, ['порція', 'порції', 'порцій'])}`;

/** Відповідь про перекуси словами: «2 порції ласощів», «ласощі 1 порція, поза домом 1 раз», «без ласощів». */
export function snackText(s) {
  if (!s) return '';
  if (s.legacy) return SNACK_NAME[s.legacy];
  const parts = [];
  if (s.treats > 0) parts.push(`${portions(s.treats)} ласощів`);
  if (s.out > 0) parts.push(`поза домом ${s.out} ${plural(s.out, ['раз', 'рази', 'разів'])}`);
  return parts.length ? parts.join(', ') : 'без ласощів';
}
