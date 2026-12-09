import { useState } from 'preact/hooks';
import { Ico, Sheet } from './components.jsx';
import { WeekChart } from './charts.jsx';
import { fmtKg, fmtSigned, fmtKcal, parseKg, LOAD_NAME, plural, portions, snackText } from './format.js';
import { parseSnack, snackCode, TREAT_KCAL, OUT_KCAL } from '../core/model.js';

const BASE = import.meta.env.BASE_URL;
const icon = (name) => `${BASE}icons/items/${name}.webp`;
const EXAMPLES = [
  { name: 'Шматок торта', sub: 'звичайний, як у кафе', img: 'cake', tint: '#FBE9E4' },
  { name: 'Пів плитки шоколаду', sub: '50 г', img: 'choco', tint: '#F6EFE4' },
  { name: '3 печива', sub: 'або 2 великі', img: 'cookie', tint: '#FFF4DC' },
  { name: 'Булочка чи круасан', sub: 'одна штука', img: 'croissant', tint: '#F8ECDD' },
  { name: 'Жменя горіхів', sub: '≈ 40 г', img: 'nuts', tint: '#F6EFE4' },
  { name: 'Морозиво', sub: 'ріжок або 2 кульки', img: 'ice_cream', tint: '#E8F0F8' },
  { name: '5 цукерок', sub: 'шоколадних', img: 'candy', tint: '#FBE9E4' },
  { name: 'Шматок піци', sub: 'один трикутник', img: 'pizza', tint: '#FFF4DC' },
];

/** Ранок: вага й ласощі за вчора; після запису — ласощі сьогодні й підсумок дня. */
export function TodayScreen({ today, entry, lastKg, series, trendNow, rate, calib, eaten, load, loadChanged, treatsToday, treatsYesterday, onSave, onTreats, onTrend, onLoad }) {
  const [editing, setEditing] = useState(false);
  const [help, setHelp] = useState(false);
  const helpSheet = help && <PortionSheet onClose={() => setHelp(false)} />;
  if (entry && !editing) {
    const said = parseSnack(entry.snackYesterday);
    return (
      <>
        <section class="card done">
          <span class="done-ico"><Ico name="check" color="#2E7D57" width={2.2} /></span>
          <span class="done-text">
            <b>Записано: {fmtKg(entry.kg)} кг</b>
            <small>Вчора {said ? snackText(said) : 'перекуси не вказано'}</small>
          </span>
          <button class="link-btn" onClick={() => setEditing(true)}>Виправити</button>
        </section>

        <TreatsToday n={treatsToday?.t || 0} onSet={(t) => onTreats(t)} onHelp={() => setHelp(true)} />

        {eaten && <Eaten eaten={eaten} />}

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
        {helpSheet}
      </>
    );
  }
  return (
    <>
      <EntryForm key={entry?.date || 'new'} entry={entry} lastKg={lastKg} load={load} loadChanged={loadChanged} onLoad={onLoad} treatsYesterday={treatsYesterday}
        onHelp={() => setHelp(true)} onCancel={entry ? () => setEditing(false) : null}
        onSave={async (v) => { await onSave(v); setEditing(false); }} />
      {helpSheet}
    </>
  );
}

function EntryForm({ entry, lastKg, load, loadChanged, treatsYesterday, onLoad, onSave, onCancel, onHelp }) {
  const [text, setText] = useState(fmtKg(entry?.kg ?? lastKg ?? null).replace('—', ''));
  // Вчорашні ласощі: те, що вже відповіли, або те, що записали вдень.
  const said = entry ? parseSnack(entry.snackYesterday) : null;
  const day = treatsYesterday || null;
  const [treats, setTreats] = useState(said ? said.treats : day?.t || 0);
  const [out, setOut] = useState(said ? said.out : day?.o || 0);
  const [busy, setBusy] = useState(false);
  const kg = parseKg(text);
  const step = (d) => {
    const base = kg ?? lastKg ?? 70;
    setText(fmtKg(Math.round((base + d) * 10) / 10));
  };
  const save = async () => {
    setBusy(true);
    try { await onSave({ kg, snackYesterday: snackCode(treats, out) }); } finally { setBusy(false); }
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

      <section class="card treats">
        <div class="card-h">
          <h2>Ласощі вчора</h2>
          <button class="link-btn" style={{ minHeight: 0, padding: 0 }} onClick={onHelp}>Що таке порція?</button>
        </div>
        <div class="treat-row">
          <button class="pm big" aria-label="Мінус одна порція" disabled={treats === 0} onClick={() => setTreats(Math.max(0, treats - 1))}><Ico name="minus" width={2} /></button>
          <div class="treat-num">
            <b>{treats}</b>
            <small>{plural(treats, ['порція', 'порції', 'порцій'])} · ≈ {fmtKcal(treats * TREAT_KCAL)} ккал</small>
          </div>
          <button class="pm big accent" aria-label="Плюс одна порція" onClick={() => setTreats(treats + 1)}><Ico name="plus" color="#fff" width={2.2} /></button>
        </div>
        <div class="treat-hint">
          <span class="treat-icons" aria-hidden="true">
            {['cake', 'choco', 'cookie'].map((n) => <img key={n} src={icon(n)} alt="" />)}
          </span>
          <span>1 порція: шматок торта, пів плитки шоколаду, 3 печива, булочка чи жменя горіхів</span>
        </div>
        {!entry && day?.t > 0 && (
          <p class="treat-note"><Ico name="check" size={16} color="#2E7D57" width={2.4} />{portions(day.t)} ви додали вчора вдень. Було ще щось? Додайте.</p>
        )}
        <div class="out-row">
          <span class="choice-ico" style={{ background: '#FBE9E4' }}><img src={icon('pizza')} alt="" /></span>
          <span class="out-text"><b>Їжа поза домом</b><small>кафе, гості · ≈ {fmtKcal(OUT_KCAL)} ккал</small></span>
          <span class="stepper sm">
            <button class="pm sm" aria-label="Менше разів поза домом" disabled={out === 0} onClick={() => setOut(Math.max(0, out - 1))}><Ico name="minus" size={16} width={2} /></button>
            <b>{out}</b>
            <button class="pm sm plus" aria-label="Більше разів поза домом" onClick={() => setOut(out + 1)}><Ico name="plus" size={16} color="#fff" width={2} /></button>
          </span>
        </div>
      </section>

      <LoadRow load={load} changed={loadChanged} onLoad={onLoad} />

      <button class="btn-big" disabled={!kg || busy} onClick={save}>
        {!kg ? 'Введіть вагу' : busy ? 'Записую…' : 'Записати'}
      </button>
      {!entry && <p class="hint center">Нічого не було? Просто «Записати» з нулем.</p>}
      {onCancel && <button class="link-btn" onClick={onCancel}>Скасувати</button>}
    </>
  );
}

/** Вдень: «+» одразу записує порцію ласощів на сьогодні. */
function TreatsToday({ n, onSet, onHelp }) {
  return (
    <section class="card treats">
      <div class="card-h">
        <h2>Ласощі сьогодні</h2>
        <button class="link-btn" style={{ minHeight: 0, padding: 0 }} onClick={onHelp}>Що таке порція?</button>
      </div>
      <div class="treat-day">
        <span class="treat-icons" aria-hidden="true"><img src={icon('cake')} alt="" /><img src={icon('choco')} alt="" /></span>
        <span class="treat-day-text"><b>{portions(n)}</b><small>≈ {fmtKcal(n * TREAT_KCAL)} ккал</small></span>
        <button class="pm" aria-label="Мінус одна порція" disabled={n === 0} onClick={() => onSet(Math.max(0, n - 1))}><Ico name="minus" width={2} /></button>
        <button class="pm accent" aria-label="Плюс одна порція" onClick={() => onSet(n + 1)}><Ico name="plus" color="#fff" width={2.2} /></button>
      </div>
      <p class="hint" style={{ padding: 0 }}>З'їли щось солодке — натисніть «+» одразу. Завтра вранці це вже буде в питанні про вчора.</p>
    </section>
  );
}

function PortionSheet({ onClose }) {
  return (
    <Sheet title={`Одна порція ≈ ${TREAT_KCAL} ккал`} sub="Рахуйте на око. Кожне з цього — одна порція:" onClose={onClose}>
      <div class="snacks" style={{ marginTop: 0 }}>
        {EXAMPLES.map((x) => (
          <div key={x.img} class="choice">
            <span class="choice-ico" style={{ background: x.tint }}><img src={icon(x.img)} alt="" /></span>
            <span><b style={{ fontSize: 14 }}>{x.name}</b><small>{x.sub}</small></span>
          </div>
        ))}
      </div>
      <div class="note" style={{ background: 'var(--accent-soft)', marginTop: 4, fontSize: 13, lineHeight: 1.4 }}>
        <span><b>Великий шматок чи ціла плитка</b> — 2 порції.</span>
        <span><b>Вагаєтесь між двома числами?</b> Беріть більше.</span>
        <span>Точність не потрібна: Безмін звіряє записане з вагою і сам підправляє норму.</span>
      </div>
      <button class="btn-big" style={{ background: 'var(--ink)', marginTop: 4 }} onClick={onClose}>Зрозуміло</button>
    </Sheet>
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


/** Вчора з'їдено: страви з Печі + перекус, поруч із ціллю дня. */
function Eaten({ eaten }) {
  const d = eaten.day;
  const pct = d && eaten.target ? Math.min(100, Math.round((d.total / eaten.target) * 100)) : 0;
  return (
    <section class="card">
      <div class="card-h"><h2>Вчора з'їдено</h2>{eaten.target && <span>ціль {fmtKcal(eaten.target)} ккал</span>}</div>
      {d && d.dishes > 0 ? (
        <>
          <div class="big-num"><b>{fmtKcal(d.total)}</b><span>ккал</span>
            {eaten.target && <span class={`pill ${d.total > eaten.target + 100 ? 'up' : ''}`}>{d.total > eaten.target ? '+' : '−'}{fmtKcal(Math.abs(d.total - eaten.target))}</span>}
          </div>
          {eaten.target && <div class={`track${d.total > eaten.target ? ' over' : ''}`}><i style={{ width: `${pct}%` }} /></div>}
          <p class="hint" style={{ padding: 0, marginTop: 8 }}>
            {d.dishes} {plural(d.dishes, ['страва', 'страви', 'страв'])} з Печі: {fmtKcal(d.meals)} ккал, білок {Math.round(d.protein)} г{d.snack ? `; ${snackText(parseSnack(d.snackId))} ≈ ${fmtKcal(d.snack)}` : ''}
          </p>
        </>
      ) : (
        <p class="hint" style={{ padding: 0, marginTop: 6 }}>Піч не записала вчора страв{d?.snack ? `, лише ${snackText(parseSnack(d.snackId))} ≈ ${fmtKcal(d.snack)} ккал` : ''}. Такі дні не рахуються в норму.</p>
      )}
      {eaten.week && <p class="hint" style={{ padding: 0, marginTop: 4 }}>За тиждень у середньому {fmtKcal(eaten.week.avg)} ккал ({eaten.week.days} {plural(eaten.week.days, ['день', 'дні', 'днів'])} зі стравами).</p>}
    </section>
  );
}
