import { addDays, isoWeekday } from '../core/dates.js';
import { LOADS } from '../core/model.js';
import { Sheet } from './components.jsx';
import { WD_SHORT, WD_FULL, LOAD_NAME, LOAD_SHORT, LOAD_DESC, fmtDay, fmtRange } from './format.js';

/** Тренування: поточний тиждень (зміна окремого дня) і звичайний тиждень. */
export function TrainingScreen({ today, weekStart, week, loadOf, onDay, onWeekday }) {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  return (
    <>
      <div class="section-title"><h2>Цей тиждень</h2><span>{fmtRange(dates[0], dates[6])}</span></div>
      <section class="card weekstrip">
        {dates.map((d) => {
          const l = loadOf(d);
          const changed = l !== week[isoWeekday(d)];
          return (
            <button key={d} class={`wday ${d === today ? 'today' : ''}`} aria-label={`${WD_FULL[isoWeekday(d)]}, ${fmtDay(d)}: ${LOAD_NAME[l]}${changed ? ', змінено' : ''}`} onClick={() => onDay(d)}>
              <small>{WD_SHORT[isoWeekday(d)]}</small>
              <span class={`dot l-${l}`}>{Number(d.slice(8))}</span>
              <em>{LOAD_SHORT[l]}</em>
              {changed && <i class="changed" />}
            </button>
          );
        })}
      </section>
      <p class="hint">Торкніться дня, щоб змінити лише його. Крапка — змінено проти звичайного тижня.</p>

      <div class="section-title"><h2>Звичайний тиждень</h2><span>повторюється</span></div>
      <section class="card tpl">
        {[1, 2, 3, 4, 5, 6, 7].map((wd) => (
          <div class="tpl-row" key={wd}>
            <b>{WD_SHORT[wd]}</b>
            <div class="tpl-seg" role="group" aria-label={WD_FULL[wd]}>
              {LOADS.map((l) => (
                <button key={l} class={week[wd] === l ? `l-${l}` : ''} aria-pressed={week[wd] === l ? 'true' : 'false'} onClick={() => onWeekday(wd, l)}>{LOAD_NAME[l]}</button>
              ))}
            </div>
          </div>
        ))}
      </section>
      <Legend />
    </>
  );
}

export function Legend() {
  return (
    <div class="legend" aria-label="Що вважається яким днем">
      {LOADS.map((l) => (
        <span key={l}><i class={`l-${l}`} /><span><b style={{ fontWeight: 600 }}>{LOAD_NAME[l]}</b> — {LOAD_DESC[l]}{l === 'hard' ? ' · +300–400 ккал' : ''}</span></span>
      ))}
    </div>
  );
}

/** Шторка зміни одного дня. */
export function DaySheet({ date, current, planned, onPick, onClose }) {
  return (
    <Sheet title={`${WD_FULL[isoWeekday(date)]}, ${fmtDay(date)}`} sub="Змінюється лише цей день; звичайний тиждень лишається як є." onClose={onClose}>
      {LOADS.map((l) => (
        <button key={l} class="opt" aria-pressed={current === l ? 'true' : 'false'} onClick={() => onPick(l === planned ? null : l)}>
          <i class={`swatch l-${l}`} />
          <span><b>{LOAD_NAME[l]}</b><small>{LOAD_DESC[l]}{l === 'hard' ? ' · +300–400 ккал' : ''}</small></span>
        </button>
      ))}
      {current !== planned && (
        <button class="link-btn" onClick={() => onPick(null)}>Повернути як у звичайному тижні ({LOAD_NAME[planned].toLowerCase()})</button>
      )}
    </Sheet>
  );
}
