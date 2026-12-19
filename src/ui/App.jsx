import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { hospoda, AuthNeeded } from '../hospoda.js';
import { getMeta, setMeta, bezminStorage, onBezminStorage } from '../db.js';
import { onStorageEvent } from 'hospoda-core';
import { updateState, onUpdate, applyUpdate } from '../update.js';
import { noticeOf, heldText } from '../notice.js';
import { loadLocal, syncData, saveWeight, setWeekday, setOverride, saveProfile, saveGoal, saveTarget, saveTreats } from '../data.js';
import { todayISO, addDays, isoWeekday, daysBetween } from '../core/dates.js';
import {
  trendSeries, weeklyRate, trendAt, weekStartOf, loadOn, weeksSummary, dailyTarget, dayTargets,
  etaDate, calibration, profileReady, DEFAULTS, intakeByDay, measuredMaintenance, weekIntake, TREAT_KCAL,
} from '../core/model.js';
import { Head, TabBar, SyncButton, Sheet, Notice } from './components.jsx';
import { TodayScreen } from './TodayScreen.jsx';
import { TrendScreen } from './TrendScreen.jsx';
import { GoalScreen } from './GoalScreen.jsx';
import { TrainingScreen, DaySheet } from './TrainingScreen.jsx';
import { ProfileForm } from './ProfileForm.jsx';
import { SettingsSheet } from './SettingsSheet.jsx';
import { WelcomeScreen } from './WelcomeScreen.jsx';
import { fmtToday, fmtKg, fmtKcal, portions } from './format.js';

const AUTH = 'Потрібно увійти в Google';

export function App() {
  const [data, setData] = useState(null);
  const [account, setAccount] = useState({ email: '', signedIn: false, sheetId: '', pending: 0 });
  const [sync, setSync] = useState({ status: 'idle', error: null, lastSync: null });
  const [tab, setTab] = useState('today');
  const [sheet, setSheet] = useState(null); // { kind: 'day', date } | { kind: 'settings' } | { kind: 'profile' }
  const [toast, setToast] = useState('');
  const [welcomed, setWelcomed] = useState(true);
  const [profileLater, setProfileLater] = useState(false);
  const [today, setToday] = useState(todayISO());
  const syncing = useRef(false);
  // Оновлення й сумісність (PK-04): «Є нова версія», база лише для читання, стара вкладка.
  const [compat, setCompat] = useState({ update: updateState(), storageEvent: '' });
  const [fatal, setFatal] = useState(null); // база цього пристрою незнайома цій версії
  const dataRef = useRef(null);
  const toastTimer = useRef(null);
  dataRef.current = data;

  const showToast = (msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2600);
  };

  const refreshAccount = async () => setAccount(await hospoda.status());

  async function runSync(manual = false) {
    if (syncing.current) return;
    const st = await hospoda.status();
    setAccount(st);
    if (!st.sheetId) return;
    if (!st.signedIn) { setSync((x) => ({ ...x, status: 'auth', error: AUTH })); return; }
    syncing.current = true;
    setSync((x) => ({ ...x, status: 'syncing' }));
    try {
      const next = await syncData(hospoda, dataRef.current);
      if (next) setData(next);
      const lastSync = new Date().toISOString();
      await setMeta('lastSync', lastSync);
      // Частина змін чекає (оновлення чи виправлення): не кажемо «Синхронізовано».
      const st2 = await hospoda.status();
      const msg = st2.held ? heldText(st2.held, st2.heldReason) : null;
      setSync({ status: st2.held ? 'held' : 'ok', error: msg, lastSync });
      if (manual) showToast(msg || 'Синхронізовано');
    } catch (e) {
      const auth = e instanceof AuthNeeded;
      setSync((x) => ({ ...x, status: auth ? 'auth' : 'error', error: auth ? AUTH : e.message || 'Не вдалося синхронізувати' }));
    } finally {
      syncing.current = false;
      refreshAccount();
    }
  }

  // Старт: локальна копія одразу, потім тиха синхронізація.
  useEffect(() => {
    const stopUpdate = onUpdate((update) => setCompat((c) => ({ ...c, update })));
    const onStorage = (e) => setCompat((c) => ({ ...c, storageEvent: e.type === 'incompatible' ? c.storageEvent : e.type }));
    const stopCore = onStorageEvent(onStorage);
    const stopLocal = onBezminStorage(onStorage);
    (async () => {
      const [d, w, last, acc] = await Promise.all([loadLocal(), getMeta('welcomed'), getMeta('lastSync'), hospoda.init().catch(() => hospoda.status())]);
      setData(d);
      // База відкрилась: «закрийте інші вкладки» більше не актуальне.
      setCompat((c) => (c.storageEvent === 'blocked' ? { ...c, storageEvent: '' } : c));
      setWelcomed(!!w || !!acc.email || !!d.profile || d.weights.length > 0);
      setSync((x) => ({ ...x, lastSync: last ?? null }));
      setAccount(acc);
      if (acc.sheetId) runSync();
    })().catch((err) => {
      // Порожнього екрана не буде: показуємо, що потрібне оновлення.
      if (err?.name === 'UpdateRequired') setFatal(err); else throw err;
    });
    const wake = () => {
      if (document.visibilityState !== 'visible') return;
      setToday(todayISO());
      runSync();
    };
    document.addEventListener('visibilitychange', wake);
    // Токен Google живе годину: перший дотик після паузи сам продовжує вхід, без кнопки «Увійти».
    const stopKeep = hospoda.keepSignedIn(() => runSync());
    return () => { stopKeep(); stopUpdate(); stopCore(); stopLocal(); document.removeEventListener('visibilitychange', wake); };
  }, []);

  // Зміна → локально, у чергу ядра, і спроба відправити.
  // Не вдалося (наприклад, ця версія не може писати в базу) — кажемо про це; форма лишається з введеним.
  const act = async (fn) => {
    let next;
    try {
      next = await fn(dataRef.current);
    } catch (err) {
      showToast(err?.message || 'Не вдалося зберегти');
      throw err;
    }
    dataRef.current = next;
    setData(next);
    await refreshAccount();
    runSync();
    return next;
  };

  const signIn = async () => {
    await hospoda.signIn();
    await hospoda.connect();
    await setMeta('welcomed', true);
    setWelcomed(true);
    await runSync();
  };

  const derived = useMemo(() => {
    if (!data) return null;
    const series = trendSeries(data.weights, today);
    const trendNow = series.length ? series[series.length - 1].trend : null;
    const weekStart = weekStartOf(today);
    const loadOf = (d) => loadOn(d, data.week, data.overrides);
    // Ціль тижня рахується від тренду на початок тижня, тож протягом тижня вона не смикається.
    const kgWeek = trendAt(series, addDays(weekStart, -1)) ?? trendNow;
    const prev = data.targets.find((t) => t.weekStart === addDays(weekStart, -7))?.targetKcalDay ?? null;
    const goal = data.goal;
    // З'їдене: страви з журналу Печі + ласощі (ранкові відповіді або записане вдень). Виміряна норма — від початку тижня.
    const intake = intakeByDay(data.meals || [], data.weights, data.treats);
    const measured = measuredMaintenance(series, intake, weekStart);
    const target = goal ? dailyTarget({ kg: kgWeek, profile: data.profile, week: data.week, goal, prev, date: today, settings: { floorKcalDay: data.floorKcalDay }, measured: measured.value }) : null;
    // Ціль на вчора: ціль того тижня з урахуванням навантаження дня.
    const yesterday = addDays(today, -1);
    const yWeek = weekStartOf(yesterday);
    const yBase = yWeek === weekStart ? target?.target : data.targets.find((t) => t.weekStart === yWeek)?.targetKcalDay ?? target?.target;
    const yTarget = yBase ? dayTargets(yBase, Array.from({ length: 7 }, (_, i) => loadOf(addDays(yWeek, i))))[daysBetween(yWeek, yesterday)] : null;
    let split = null;
    if (target) {
      const loads = Array.from({ length: 7 }, (_, i) => loadOf(addDays(weekStart, i)));
      const per = dayTargets(target.target, loads);
      const hi = loads.indexOf('hard');
      const lo = loads.findIndex((l) => l !== 'hard');
      if (hi >= 0 && lo >= 0) split = { hard: per[hi], other: per[lo] };
    }
    return {
      series, trendNow, weekStart, loadOf, target, split,
      rate: weeklyRate(series, today),
      entry: data.weights.find((w) => w.date === today) || null,
      lastKg: [...data.weights].filter((w) => w.date < today).sort((a, b) => (a.date < b.date ? 1 : -1))[0]?.kg ?? null,
      calib: calibration(series, today),
      eta: goal ? etaDate(trendNow, goal.goalKg, goal.ratePct, today) : null,
      weeks: weeksSummary(series, today),
      measured,
      eaten: (data.meals || []).length ? { day: intake.get(yesterday) || null, target: yTarget, week: weekIntake(intake, today) } : null,
    };
  }, [data, today]);

  // Ціль тижня → вкладка dietTarget (її читає Піч). Пишемо лише зміни.
  useEffect(() => {
    if (!data || !derived?.target || !data.goal) return;
    const row = {
      weekStart: derived.weekStart,
      targetKcalDay: derived.target.target,
      proteinMinG: derived.target.proteinMinG,
      loadBonus: DEFAULTS.loadBonus,
      phase: derived.target.source === 'measured' ? 'active' : 'calibrating',
      goalKg: data.goal.goalKg,
      ratePctWeek: data.goal.ratePct,
    };
    saveTarget(hospoda, data, row).then((next) => { if (next !== data) { dataRef.current = next; setData(next); refreshAccount(); } });
  }, [derived?.target?.target, derived?.target?.proteinMinG, derived?.target?.source, data?.goal?.goalKg, data?.goal?.ratePct, derived?.weekStart]);

  const notice = noticeOf('Безмін', { ...compat, localAccess: bezminStorage().access, coreAccess: account.storage?.access, writeBlockedBy: account.writeBlockedBy, held: account.held || 0, heldReason: account.heldReason || '' });
  const onNotice = () => (notice?.action === 'update' ? applyUpdate() : window.location.reload());
  if (fatal) return <main class="screen no-tabs"><Notice notice={notice || { text: 'Потрібне оновлення', small: fatal.message }} onAction={onNotice} /></main>;
  // Поки база відкривається (наприклад, її тримає стара вкладка) — плашка замість порожнього екрана.
  if (!data || !derived) return <div class="screen">{notice && <Notice notice={notice} onAction={onNotice} />}</div>;

  const connected = !!account.sheetId;
  const syncBtn = <SyncButton pending={account.pending} connected={connected} status={sync.status} onClick={() => setSheet({ kind: 'settings' })} />;

  if (!welcomed) {
    return (
      <>
        <Notice notice={notice} onAction={onNotice} />
        <WelcomeScreen onSignIn={signIn} onStart={async () => { await setMeta('welcomed', true); setWelcomed(true); }} />
      </>
    );
  }

  if (!data.profile && !profileLater) {
    return (
      <main class="screen no-tabs">
        <Head title="Про вас" sub="один раз, для оцінки цілі" right={syncBtn} />
        <section class="card">
          <ProfileForm withGoal goal={data.goal} cta="Почати"
            onSave={async (profile, goal) => { await act(async (d) => { const d1 = await saveProfile(hospoda, d, profile); return goal ? saveGoal(hospoda, d1, goal) : d1; }); }} />
        </section>
        <button class="link-btn" onClick={() => setProfileLater(true)}>Пізніше</button>
        {sheet?.kind === 'settings' && settingsSheet()}
      </main>
    );
  }

  function settingsSheet() {
    return (
      <SettingsSheet account={account} sync={sync} pending={account.pending} onClose={() => setSheet(null)}
        onSignIn={signIn} onSyncNow={() => runSync(true)}
        onSignOut={async () => { await hospoda.signOut(); await refreshAccount(); setSync((x) => ({ ...x, status: 'idle', error: null })); }}
        onProfile={() => setSheet({ kind: 'profile' })} />
    );
  }

  const titles = {
    today: ['Безмін', fmtToday(today)],
    trend: ['Тренд', derived.series.length ? `${data.weights.length} зважувань` : ''],
    goal: ['Ціль', derived.trendNow ? `зараз ${fmtKg(derived.trendNow)} кг за трендом` : ''],
    training: ['Тренування', 'важкі дні отримують більше їжі'],
  };
  const todayLoad = derived.loadOf(today);

  return (
    <main class="screen">
      <Head title={titles[tab][0]} sub={titles[tab][1]} right={syncBtn} />
      {/* Лише коли не відкрито форму: плашка не спокушає перезавантажити посеред введення. */}
      {!sheet && <Notice notice={notice} onAction={onNotice} />}

      {tab === 'today' && (
        <TodayScreen today={today} entry={derived.entry} lastKg={derived.lastKg} series={derived.series} trendNow={derived.trendNow}
          rate={derived.rate} calib={derived.calib} eaten={derived.eaten} load={todayLoad}
          treatsToday={data.treats?.[today]} treatsYesterday={data.treats?.[addDays(today, -1)]}
          onTreats={async (t) => {
            const o = data.treats?.[today]?.o || 0;
            await act((d) => saveTreats(hospoda, d, today, { t, o }));
            showToast(`Записано: ${portions(t)} сьогодні ≈ ${fmtKcal(t * TREAT_KCAL)} ккал`);
          }} loadChanged={todayLoad !== data.week[isoWeekday(today)]}
          onTrend={() => setTab('trend')} onLoad={() => setSheet({ kind: 'day', date: today })}
          onSave={async ({ kg, snackYesterday }) => { await act((d) => saveWeight(hospoda, d, { date: today, kg, snackYesterday })); showToast('Записано'); }} />
      )}
      {tab === 'trend' && (
        <TrendScreen series={derived.series} today={today} trendNow={derived.trendNow} rate={derived.rate}
          goalKg={data.goal?.goalKg} eta={derived.eta} weeks={derived.weeks} />
      )}
      {tab === 'goal' && (
        <GoalScreen trendNow={derived.trendNow} goal={data.goal} target={derived.target} split={derived.split} floor={data.floorKcalDay}
          eta={derived.eta} profileOk={profileReady(data.profile)} measured={derived.measured} eaten={derived.eaten}
          onGoal={(goal) => act((d) => saveGoal(hospoda, d, goal))} onProfile={() => setSheet({ kind: 'profile' })} />
      )}
      {tab === 'training' && (
        <TrainingScreen today={today} weekStart={derived.weekStart} week={data.week} loadOf={derived.loadOf}
          onDay={(date) => setSheet({ kind: 'day', date })} onWeekday={(wd, load) => act((d) => setWeekday(hospoda, d, wd, load))} />
      )}

      <TabBar tab={tab} onTab={(t) => { setTab(t); window.scrollTo(0, 0); }} />

      {sheet?.kind === 'day' && (
        <DaySheet date={sheet.date} current={derived.loadOf(sheet.date)} planned={data.week[isoWeekday(sheet.date)]}
          onClose={() => setSheet(null)}
          onPick={async (load) => { setSheet(null); await act((d) => setOverride(hospoda, d, sheet.date, load)); }} />
      )}
      {sheet?.kind === 'settings' && settingsSheet()}
      {sheet?.kind === 'profile' && (
        <Sheet title="Профіль" sub="Для орієнтовної добової цілі за формулою." onClose={() => setSheet(null)}>
          <ProfileForm profile={data.profile} onSave={async (profile) => { await act((d) => saveProfile(hospoda, d, profile)); setSheet(null); showToast('Збережено'); }} />
        </Sheet>
      )}
      {toast && <div class="toast" role="status">{toast}</div>}
    </main>
  );
}
