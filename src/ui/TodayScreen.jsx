import { useState } from 'preact/hooks';
import { Ico } from './components.jsx';
import { WeekChart } from './charts.jsx';
import { fmtKg, fmtSigned, parseKg, SNACK_NAME, LOAD_NAME, plural } from './format.js';

const BASE = import.meta.env.BASE_URL;
const SNACKS = [
  { id: 'none', name: 'Ні', sub: 'нічого', tint: '#E8F3E5' },
  { id: 'small', name: 'Малий', sub: 'фрукт чи йогурт', tint: '#FFF4DC', img: 'apple' },
  { id: 'medium', name: 'Середній', sub: 'жменя горіхів', tint: '#F6EFE4', img: 'nuts' },
  { id: 'large', name: 'Великий', sub: 'бутерброд, випічка', tint: '#F8ECDD', img: 'croissant' },
];

/** Ранок: вага й перекуси; після запису — підсумок дня. */
export function TodayScreen({ today, entry, lastKg, series, trendNow, rate, calib, load, loadChanged, onSave, onTrend, onLoad }) {
  const [editing, setEditing] = useState(false);
  if (entry && !editing) {
    return (
      <>
        <section class="card done">
          <span class="done-ico"><Ico name="check" color="#2E7D57" width={2.2} /></span>
          <span class="done-text">
            <b>Записано: {fmtKg(entry.kg)} кг</b>
            <small>Вчора {SNACK_NAME[entry.snackYesterday] || 'перекуси не вказано'}</small>
          </span>
          <button class="link-btn" onClick={() => setEditing(true)}>Виправити</button>
        </section>

        <section class="card">
          <div class="card-h">
            <h2>Тренд</h2>
            <button class="link-btn" style={{ minHeight: 0, padding: 0 }} onClick={onTrend}>Детальніше</button>
          </div>
          <div class="big-num">
            <b>{fmtKg(trendNow)}</b><span>кг</span>
            {rate != null && <span class={`pill ${rate < -0.05 ? 'down' : rate > 0.05 ? 'up' : ''}`}>{fmtSigned(rate)} кг/тиж</span>}
          </div>
          <WeekChart series={series} today={today} />
          <p class="hint" style={{ padding: 0, marginTop: 4 }}>Останні 7 днів: точки — зважування, лінія — тренд.</p>
        </section>

        {!calib.done && <Calibration calib={calib} />}
        <LoadRow load={load} changed={loadChanged} onLoad={onLoad} />
      </>
    );
  }
  return <EntryForm key={entry?.date || 'new'} entry={entry} lastKg={lastKg} load={load} loadChanged={loadChanged} onLoad={onLoad} onCancel={entry ? () => setEditing(false) : null}
    onSave={async (v) => { await onSave(v); setEditing(false); }} />;
}

function EntryForm({ entry, lastKg, load, loadChanged, onLoad, onSave, onCancel }) {
  const [text, setText] = useState(fmtKg(entry?.kg ?? lastKg ?? null).replace('—', ''));
  const [snack, setSnack] = useState(entry?.snackYesterday || null);
  const [busy, setBusy] = useState(false);
  const kg = parseKg(text);
  const step = (d) => {
    const base = kg ?? lastKg ?? 70;
    setText(fmtKg(Math.round((base + d) * 10) / 10));
  };
  const save = async () => {
    setBusy(true);
    try { await onSave({ kg, snackYesterday: snack }); } finally { setBusy(false); }
  };
  return (
    <>
      <section class="card weigh">
        <h2 style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink-2)' }}>Вага сьогодні</h2>
        <div class="weigh-row">
          <button class="pm" aria-label="Менше на 0,1 кг" onClick={() => step(-0.1)}><Ico name="minus" width={2} /></button>
          <label>
            <span class="sr">Вага, кг</span>
            <input class="kg-input" inputMode="decimal" autocomplete="off" placeholder="00,0" value={text}
              onInput={(e) => setText(e.currentTarget.value)} onFocus={(e) => e.currentTarget.select()} />
          </label>
          <span class="kg-unit">кг</span>
          <button class="pm plus" aria-label="Більше на 0,1 кг" onClick={() => step(0.1)}><Ico name="plus" color="#fff" width={2} /></button>
        </div>
        <p>{lastKg != null ? `Попереднє зважування ${fmtKg(lastKg)} кг` : 'Перше зважування — вранці, до сніданку'}</p>
      </section>

      <section class="card">
        <div class="card-h"><h2>Вчора були перекуси?</h2></div>
        <div class="snacks">
          {SNACKS.map((s) => (
            <button key={s.id} class="choice" aria-pressed={snack === s.id ? 'true' : 'false'} onClick={() => setSnack(s.id)}>
              <span class="choice-ico" style={{ background: s.tint }}>
                {s.img ? <img src={`${BASE}icons/items/${s.img}.webp`} alt="" /> : <Ico name="check" color="#3FA374" width={2.2} size={20} />}
              </span>
              <span><b>{s.name}</b><small>{s.sub}</small></span>
            </button>
          ))}
        </div>
      </section>

      <LoadRow load={load} changed={loadChanged} onLoad={onLoad} />

      <button class="btn-big" disabled={!kg || !snack || busy} onClick={save}>
        {!kg ? 'Введіть вагу' : !snack ? 'Оберіть, чи були перекуси' : busy ? 'Записую…' : 'Записати'}
      </button>
      {onCancel && <button class="link-btn" onClick={onCancel}>Скасувати</button>}
    </>
  );
}

function LoadRow({ load, changed, onLoad }) {
  return (
    <div class="mini">
      <span class={`mini-ico l-${load}`}><Ico name="bolt" size={20} /></span>
      <span class="mini-text"><b>Сьогодні: {load === 'rest' ? 'відпочинок' : `${LOAD_NAME[load].toLowerCase()} тренування`}</b><small>{changed ? 'змінено на сьогодні' : 'за звичайним тижнем'}</small></span>
      <button class="link-btn" onClick={onLoad}>Змінити</button>
    </div>
  );
}

export function Calibration({ calib }) {
  const left = calib.of - calib.day;
  return (
    <section class="card" style={{ padding: '14px 16px' }}>
      <div class="card-h"><b style={{ fontSize: 15, fontWeight: 600 }}>Калібрування</b><span>день {calib.day} з {calib.of}</span></div>
      <div class="track"><i style={{ width: `${Math.round((calib.day / calib.of) * 100)}%` }} /></div>
      <p style={{ marginTop: 10, fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.4 }}>
        Зважуйтеся щоранку. Ще {left} {plural(left, ['день', 'дні', 'днів'])}, і тренд стане надійним; поки ціль на день — оцінка за формулою.
      </p>
    </section>
  );
}

