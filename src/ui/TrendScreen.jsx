import { useState } from 'preact/hooks';
import { addDays } from '../core/dates.js';
import { TrendChart } from './charts.jsx';
import { fmtKg, fmtSigned, fmtNum, fmtRange, fmtMonth } from './format.js';

const PERIODS = [['14', '2 тиж'], ['30', 'Місяць'], ['90', '3 міс'], ['all', 'Усе']];

/** Тренд: графік за обраний період, темп, відстань до цілі й тижні. */
export function TrendScreen({ series, today, trendNow, rate, goalKg, eta, weeks }) {
  const [period, setPeriod] = useState(() => { try { return localStorage.getItem('bezmin.period') || '30'; } catch { return '30'; } });
  const pick = (p) => { setPeriod(p); try { localStorage.setItem('bezmin.period', p); } catch { /* не критично */ } };
  if (!series.length) return <section class="card empty">Тут буде графік ваги. Запишіть перше зважування на вкладці «Сьогодні».</section>;
  const from = period === 'all' ? series[0].date : addDays(today, -Number(period) + 1);
  const shown = series.filter((p) => p.date >= from);
  const pct = rate != null && trendNow ? (rate / trendNow) * 100 : null;
  const left = goalKg && trendNow ? goalKg - trendNow : null;
  return (
    <>
      <div class="seg" role="group" aria-label="Період">
        {PERIODS.map(([id, label]) => <button key={id} aria-pressed={period === id ? 'true' : 'false'} onClick={() => pick(id)}>{label}</button>)}
      </div>
      <section class="card" style={{ padding: '14px 12px 10px' }}>
        <TrendChart series={shown} goalKg={goalKg} />
      </section>
      <div class="tiles">
        <div class="tile"><small>Тренд</small><b>{fmtKg(trendNow)}</b><small>кг</small></div>
        <div class="tile"><small>Темп</small><b class={rate != null && rate < -0.05 ? 'down' : ''}>{rate == null ? '—' : fmtSigned(rate)}</b><small>{rate == null ? 'потрібно 7 днів' : `кг/тиж · ${fmtNum(Math.abs(pct), 1)}%`}</small></div>
        <div class="tile"><small>До цілі</small><b>{left == null ? '—' : Math.abs(left) < 0.3 ? '✓' : fmtKg(Math.abs(left))}</b><small>{left == null ? 'ціль не задано' : Math.abs(left) < 0.3 ? 'на цілі' : `кг${eta ? ` · ~ ${fmtMonth(eta)}` : ''}`}</small></div>
      </div>
      {weeks.length > 0 && (
        <section class="card weeks">
          {weeks.map((w) => (
            <div class="week-row" key={w.start}>
              <span>
                <b>{w.current ? 'Цей тиждень' : fmtRange(w.start, w.end)}</b>
                <small>{w.current ? `${fmtRange(w.start, w.end)} · ` : ''}{w.weighed} з {w.total} зважувань</small>
              </span>
              <b class={`pill ${w.delta < -0.05 ? 'down' : w.delta > 0.05 ? 'up' : ''}`}>{fmtSigned(w.delta)}</b>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
