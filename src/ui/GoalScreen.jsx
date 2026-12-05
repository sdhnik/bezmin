import { Ico } from './components.jsx';
import { fmtKg, fmtSigned, fmtNum, fmtKcal, fmtDay } from './format.js';
import { KCAL_PER_KG } from '../core/model.js';

const RATES = [[0.25, '0,25', 'повільно'], [0.5, '0,5', 'типово'], [0.75, '0,75', ''], [1, '1', 'максимум']];

/** Ціль: бажана вага, темп і добова ціль (поки — оцінка за формулою). */
export function GoalScreen({ trendNow, goal, target, split, floor, eta, profileOk, measured, eaten, onGoal, onProfile }) {
  const isMeasured = target?.source === 'measured';
  const goalKg = goal?.goalKg ?? (trendNow ? Math.round(trendNow) : 75);
  const rate = goal?.ratePct ?? 0.5;
  const set = (patch) => onGoal({ goalKg, ratePct: rate, ...patch });
  const diff = trendNow ? goalKg - trendNow : null;
  const kgWeek = trendNow ? (trendNow * rate) / 100 : null;
  return (
    <>
      <section class="card" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px' }}>
        <span style={{ flex: 1 }}>
          <b style={{ display: 'block', fontSize: 15, fontWeight: 600 }}>Бажана вага</b>
          <small class="muted" style={{ fontSize: 13 }}>{diff == null ? 'кг' : Math.abs(diff) < 0.3 ? 'утримувати вагу' : `${fmtSigned(diff)} кг від тренду`}</small>
        </span>
        <div class="stepper">
          <button class="pm sm" aria-label="Менше на 0,5 кг" onClick={() => set({ goalKg: Math.round((goalKg - 0.5) * 10) / 10 })}><Ico name="minus" size={18} width={2.2} /></button>
          <b aria-live="polite">{fmtKg(goalKg)}</b>
          <button class="pm sm plus" aria-label="Більше на 0,5 кг" onClick={() => set({ goalKg: Math.round((goalKg + 0.5) * 10) / 10 })}><Ico name="plus" size={18} color="#fff" width={2.2} /></button>
        </div>
      </section>

      <section class="card">
        <div class="card-h"><h2>Темп</h2><span>% ваги на тиждень</span></div>
        <div class="rates" role="group" aria-label="Темп">
          {RATES.map(([v, name, sub]) => (
            <button key={v} aria-pressed={rate === v ? 'true' : 'false'} onClick={() => set({ ratePct: v })}><b>{name}</b><small>{sub || ' '}</small></button>
          ))}
        </div>
        {diff != null && Math.abs(diff) >= 0.3 && (
          <div class="note">
            <span><b>≈ {fmtNum(kgWeek, 2)} кг</b> на тиждень (≈ {fmtKcal(Math.round((kgWeek * KCAL_PER_KG) / 70) * 10)} ккал на день)</span>
            {eta && <span>{fmtKg(goalKg)} кг — <b>близько {fmtDay(eta)}{eta.slice(0, 4) !== new Date().getFullYear().toString() ? ` ${eta.slice(0, 4)}` : ''}</b></span>}
          </div>
        )}
      </section>

      <section class="card">
        <div class="card-h"><h2>Добова ціль</h2><span class="badge">{isMeasured ? 'виміряно' : 'орієнтовно'}</span></div>
        {!profileOk && !isMeasured ? (
          <>
            <p style={{ fontSize: 14, color: 'var(--ink-2)', marginTop: 8 }}>Для оцінки потрібні зріст, рік народження й стать.</p>
            <button class="btn-soft" style={{ marginTop: 12 }} onClick={onProfile}>Заповнити профіль</button>
          </>
        ) : !target ? (
          <p style={{ fontSize: 14, color: 'var(--ink-2)', marginTop: 8 }}>З'явиться після першого зважування.</p>
        ) : (
          <div class="facts">
            <div class="fact main"><span>На день</span><b>{fmtKcal(target.target)} ккал</b></div>
            {split && <div class="fact"><span>Важкий день / інші</span><b>{fmtKcal(split.hard)} / {fmtKcal(split.other)}</b></div>}
            <div class="fact"><span>{isMeasured ? 'Ваша норма, виміряна' : 'Підтримка за формулою'}</span><b>{fmtKcal(target.maintenance)} ккал</b></div>
            {eaten?.week && <div class="fact"><span>З'їдено, середнє за тиждень</span><b>{fmtKcal(eaten.week.avg)} ккал</b></div>}
            {target.deficit !== 0 && <div class="fact"><span>{target.deficit > 0 ? 'Дефіцит' : 'Профіцит'} для темпу</span><b>{target.deficit > 0 ? '−' : '+'}{fmtKcal(Math.abs(target.deficit))} ккал</b></div>}
            <div class="fact"><span>Не нижче</span><b>{fmtKcal(floor)} ккал</b></div>
            <div class="fact"><span>Білок, мінімум</span><b>{target.proteinMinG} г</b></div>
          </div>
        )}
        <p class="hint" style={{ padding: 0, marginTop: 8, lineHeight: 1.4 }}>
          {target?.limited === 'step' ? 'Зміну обмежено 150 ккал за тиждень, щоб меню не смикалося. ' : ''}
          {target?.limited === 'floor' ? 'Ціль піднято до нижньої межі. ' : ''}
          Щопонеділка ціль перераховується за трендом.{' '}
          {isMeasured
            ? `Норму виміряно за ${measured.days} днів: у середньому з'їдено ${fmtKcal(measured.avgIntake)} ккал, тренд ${fmtSigned(measured.deltaKg)} кг.`
            : measured && measured.days > 0
              ? `Виміряна норма замінить оцінку, коли буде ${measured.needed} днів зі стравами з Печі й відповіддю про перекуси (зараз ${measured.days}).`
              : 'Коли Піч записуватиме калорії страв, за 2–3 тижні оцінку замінить ваша виміряна норма.'}
        </p>
        {profileOk && <button class="link-btn" style={{ padding: 0 }} onClick={onProfile}>Змінити профіль</button>}
      </section>
    </>
  );
}
