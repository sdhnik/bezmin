import { useState } from 'preact/hooks';
import { fmtKg, parseKg } from './format.js';

/** Профіль для оцінки за формулою: зріст, рік народження, стать (+ бажана вага при першому запуску). */
export function ProfileForm({ profile, goal, withGoal, onSave, cta = 'Зберегти' }) {
  const [height, setHeight] = useState(profile?.heightCm ? String(profile.heightCm) : '');
  const [year, setYear] = useState(profile?.birthYear ? String(profile.birthYear) : '');
  const [sex, setSex] = useState(profile?.sex || '');
  const [goalText, setGoalText] = useState(goal?.goalKg ? fmtKg(goal.goalKg) : '');
  const [busy, setBusy] = useState(false);
  const h = Number(height), y = Number(year), g = parseKg(goalText);
  const thisYear = new Date().getFullYear();
  const ok = h >= 120 && h <= 230 && y >= thisYear - 100 && y <= thisYear - 14 && sex && (!withGoal || g);
  const save = async () => {
    setBusy(true);
    try { await onSave({ heightCm: h, birthYear: y, sex }, withGoal ? { goalKg: g, ratePct: goal?.ratePct ?? 0.5 } : null); } finally { setBusy(false); }
  };
  return (
    <div class="form">
      <div class="pair">
        <label class="field"><span>Зріст, см</span><input class="input" inputMode="numeric" value={height} onInput={(e) => setHeight(e.currentTarget.value.replace(/\D/g, ''))} placeholder="180" /></label>
        <label class="field"><span>Рік народження</span><input class="input" inputMode="numeric" value={year} onInput={(e) => setYear(e.currentTarget.value.replace(/\D/g, ''))} placeholder="1985" /></label>
      </div>
      <div class="field">
        <span id="sex-l">Стать</span>
        <div class="pair" role="group" aria-labelledby="sex-l">
          <button aria-pressed={sex === 'male' ? 'true' : 'false'} onClick={() => setSex('male')}>Чоловіча</button>
          <button aria-pressed={sex === 'female' ? 'true' : 'false'} onClick={() => setSex('female')}>Жіноча</button>
        </div>
      </div>
      {withGoal && (
        <label class="field"><span>Бажана вага, кг</span><input class="input" inputMode="decimal" value={goalText} onInput={(e) => setGoalText(e.currentTarget.value)} placeholder="78" /></label>
      )}
      <p class="hint" style={{ padding: 0 }}>Потрібно лише для орієнтовної добової цілі. Дані лежать у вашій таблиці «Господа».</p>
      <button class="btn-big" disabled={!ok || busy} onClick={save}>{busy ? 'Зберігаю…' : cta}</button>
    </div>
  );
}
