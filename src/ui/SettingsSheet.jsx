import { useState } from 'preact/hooks';
import { VERSION as CORE_VERSION } from 'hospoda-core';
import { Sheet, GoogleButton } from './components.jsx';

const fmtTime = (iso) => {
  if (!iso) return 'ще не було';
  const d = new Date(iso);
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return new Date().toDateString() === d.toDateString() ? `сьогодні, ${hm}` : `${d.getDate()}.${String(d.getMonth() + 1).padStart(2, '0')}, ${hm}`;
};

/** Вхід, синхронізація, профіль. */
export function SettingsSheet({ account, sync, pending, onClose, onSignIn, onSyncNow, onSignOut, onProfile }) {
  const [confirmOff, setConfirmOff] = useState(false);
  const connected = !!account.sheetId;
  return (
    <Sheet title="Безмін" onClose={onClose}>
      <div class="facts">
        <div class="fact"><span>Google</span><b>{account.email ? `${account.email}${account.signedIn ? '' : ' · вхід минув'}` : 'не ввійшли'}</b></div>
        <div class="fact"><span>Таблиця</span><b>{connected ? <a href={`https://docs.google.com/spreadsheets/d/${account.sheetId}/edit`} target="_blank" rel="noopener">«Господа» <span aria-hidden="true">↗</span></a> : 'не підключено'}</b></div>
        <div class="fact"><span>Синхронізація</span><b>{fmtTime(sync.lastSync)}</b></div>
        {pending > 0 && <div class="fact"><span>Чекає запису</span><b>{pending}</b></div>}
        {sync.status === 'held' && <div class="fact"><span>Відправлено не все</span><b style={{ color: 'var(--urgent)' }}>{sync.error}</b></div>}
        {sync.status === 'error' && <div class="fact"><span>Помилка</span><b style={{ color: 'var(--urgent)' }}>{sync.error}</b></div>}
      </div>
      {!connected || !account.signedIn ? (
        <>
          <GoogleButton onSignIn={onSignIn} cta={connected ? 'Увійти ще раз' : 'Увійти через Google'} />
          <p class="hint center">{connected ? 'Google пускає на годину. Після входу все, що чекає, запишеться в таблицю.' : 'Та сама таблиця «Господа», що й у Коморі та Печі.'}</p>
        </>
      ) : (
        <button class="btn-big" onClick={onSyncNow} disabled={sync.status === 'syncing'}>{sync.status === 'syncing' ? 'Синхронізую…' : 'Синхронізувати зараз'}</button>
      )}
      <button class="btn-soft" onClick={onProfile}>Профіль: зріст, рік, стать</button>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <small class="muted">Безмін {__APP_VERSION__} · ядро {CORE_VERSION}</small>
        {account.email && (confirmOff
          ? <button class="link-btn danger" onClick={() => { setConfirmOff(false); onSignOut(); }}>Так, вийти</button>
          : <button class="link-btn danger" onClick={() => setConfirmOff(true)}>Вийти з Google</button>)}
      </div>
    </Sheet>
  );
}
