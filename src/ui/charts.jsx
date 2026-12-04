// Графіки ваги: сірі точки — зважування, помаранчева лінія — тренд.
import { addDays, isoWeekday } from '../core/dates.js';
import { WD_SHORT, fmtKg, fmtDayShort } from './format.js';

const FONT = 'Onest, system-ui, sans-serif';

function yScale(values, top, bottom, minSpan = 1) {
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (hi - lo < minSpan) { const mid = (hi + lo) / 2; lo = mid - minSpan / 2; hi = mid + minSpan / 2; }
  const pad = (hi - lo) * 0.08;
  lo -= pad; hi += pad;
  return { lo, hi, y: (v) => top + ((hi - v) / (hi - lo)) * (bottom - top) };
}

const path = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');

/** Останні 7 днів: під кожним днем назва, біля точки — вага; пропуск — порожній кружечок. */
export function WeekChart({ series, today }) {
  const map = new Map(series.map((p) => [p.date, p]));
  const dates = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const pts = dates.map((d) => map.get(d) || null);
  const vals = pts.flatMap((p) => (p ? [p.trend, ...(p.kg != null ? [p.kg] : [])] : []));
  if (!vals.length) return null;
  const W = 326, H = 108;
  const { y } = yScale(vals, 12, 62, 0.8);
  const x = (i) => 20 + i * ((W - 40) / 6);
  const trend = pts.map((p, i) => (p ? [x(i), y(p.trend)] : null)).filter(Boolean);
  const missing = dates.filter((d, i) => pts[i] && pts[i].kg == null).map((d) => WD_SHORT[isoWeekday(d)]);
  const weighed = pts.filter((p) => p && p.kg != null);
  const mid = weighed.length ? weighed.reduce((a, p) => a + y(p.kg), 0) / weighed.length : 40;
  const label = `Вага за останні 7 днів: ${weighed.map((p) => fmtKg(p.kg)).join(', ')} кг${missing.length ? `; пропущено: ${missing.join(', ')}` : ''}`;
  return (
    <svg class="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {trend.length > 1 && <path d={path(trend)} fill="none" stroke="#FF6A3D" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />}
      {pts.map((p, i) => {
        const last = i === 6;
        if (!p) return null; // до першого зважування
        if (p.kg == null) {
          return <circle key={i} cx={x(i)} cy={mid} r="4" fill="none" stroke="#B5BAB5" stroke-width="1.5" stroke-dasharray="2 2" />;
        }
        return (
          <g key={i}>
            <circle cx={x(i)} cy={y(p.kg)} r={last ? 5 : 4} fill={last ? '#141414' : '#9AA09B'} />
            <text x={x(i)} y={y(p.kg) + 18} text-anchor="middle" font-size="11" font-weight={last ? 700 : 500} fill={last ? '#141414' : '#5F645F'} font-family={FONT}>{fmtKg(p.kg)}</text>
          </g>
        );
      })}
      {dates.map((d, i) => (
        <text key={d} x={x(i)} y={H - 4} text-anchor="middle" font-size="12" font-weight={i === 6 ? 700 : 500} fill={i === 6 ? '#141414' : '#5F645F'} font-family={FONT}>{WD_SHORT[isoWeekday(d)]}</text>
      ))}
    </svg>
  );
}

/** Графік за період: сітка з поділками ваги, підписи дат на початку, в середині й наприкінці. */
export function TrendChart({ series, goalKg }) {
  if (series.length < 2) return <p class="empty">Графік з'явиться після другого зважування.</p>;
  const W = 334, H = 200, L = 34, R = W - 4, T = 12, B = H - 24;
  const vals = series.flatMap((p) => (p.kg != null ? [p.kg, p.trend] : [p.trend]));
  const showGoal = goalKg && goalKg >= Math.min(...vals) - 1.5 && goalKg <= Math.max(...vals) + 1.5;
  const { lo, hi, y } = yScale(showGoal ? [...vals, goalKg] : vals, T, B, 1.5);
  const n = series.length;
  const x = (i) => L + (i * (R - L)) / (n - 1);
  const span = hi - lo;
  const step = span > 12 ? 4 : span > 6 ? 2 : span > 2.5 ? 1 : 0.5;
  const ticks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);
  const r = n > 120 ? 1.6 : n > 45 ? 2.4 : 3;
  const first = series[0], last = series[n - 1];
  const label = `Вага з ${fmtDayShort(first.date)} по ${fmtDayShort(last.date)}: тренд від ${fmtKg(first.trend)} до ${fmtKg(last.trend)} кг`;
  return (
    <svg class="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <g stroke="#EEF0EC" stroke-width="1">
        {ticks.map((v) => <line key={v} x1={L} y1={y(v)} x2={R} y2={y(v)} />)}
      </g>
      <g font-size="11" fill="#6E736F" font-family={FONT} text-anchor="end">
        {ticks.map((v) => <text key={v} x={L - 6} y={y(v) + 4}>{step < 1 ? fmtKg(v) : v}</text>)}
      </g>
      {showGoal && (
        <g>
          <line x1={L} y1={y(goalKg)} x2={R} y2={y(goalKg)} stroke="#2E7D57" stroke-width="1.5" stroke-dasharray="5 4" />
          <text x={R} y={y(goalKg) - 5} text-anchor="end" font-size="11" fill="#2E7D57" font-weight="600" font-family={FONT}>ціль {fmtKg(goalKg)}</text>
        </g>
      )}
      <g fill="#B5BAB5">
        {series.map((p, i) => (p.kg != null ? <circle key={p.date} cx={x(i)} cy={y(p.kg)} r={r} /> : null))}
      </g>
      <path d={path(series.map((p, i) => [x(i), y(p.trend)]))} fill="none" stroke="#FF6A3D" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
      <circle cx={x(n - 1)} cy={y(last.trend)} r="6" fill="#FF6A3D" stroke="#fff" stroke-width="2" />
      <g font-size="11" fill="#6E736F" font-family={FONT}>
        <text x={L} y={H - 4}>{fmtDayShort(first.date)}</text>
        {n > 10 && <text x={x(Math.floor((n - 1) / 2))} y={H - 4} text-anchor="middle">{fmtDayShort(series[Math.floor((n - 1) / 2)].date)}</text>}
        <text x={R} y={H - 4} text-anchor="end">{fmtDayShort(last.date)}</text>
      </g>
    </svg>
  );
}
