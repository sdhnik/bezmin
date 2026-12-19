import { useState } from 'preact/hooks';

const P = {
  scale: <><rect x="3" y="4" width="18" height="16" rx="4" /><path d="M8.5 10a4.5 4.5 0 0 1 7 0M12 10l1.4-2" /></>,
  trend: <><path d="M3 7l6 6 4-4 8 8" /><path d="M21 11v6h-6" /></>,
  target: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3.5" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  bolt: <path d="M13 3L5 14h6l-1 7 8-11h-6z" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  chevron: <path d="M9 5l7 7-7 7" />,
  person: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
};

export function Ico({ name, size = 22, color = 'currentColor', width = 1.9, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} stroke-width={width} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" {...rest}>
      {P[name]}
    </svg>
  );
}

export function Head({ title, sub, right, left }) {
  return (
    <header class="head">
      {left ?? <span />}
      <div class="head-title"><b>{title}</b>{sub && <small>{sub}</small>}</div>
      {right ?? <span />}
    </header>
  );
}

const TABS = [
  ['today', 'Сьогодні', 'scale'],
  ['trend', 'Тренд', 'trend'],
  ['goal', 'Ціль', 'target'],
  ['training', 'Тренування', 'calendar'],
];

export function TabBar({ tab, onTab }) {
  return (
    <nav class="tabs" aria-label="Розділи">
      <div class="tabs-in">
        {TABS.map(([id, label, icon]) => (
          <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => onTab(id)}>
            <Ico name={icon} />{label}
          </button>
        ))}
      </div>
    </nav>
  );
}

/** Кнопка синхронізації в шапці: хмаринка з галочкою, лічильником або знаком помилки. */
/** Плашка про оновлення й сумісність (PK-04). Дія — лише з дотику. */
export function Notice({ notice, onAction }) {
  if (!notice) return null;
  return (
    <div class="notice" role="status">
      <span><b>{notice.text}</b><small>{notice.small}</small></span>
      {notice.action && <button onClick={onAction}>{notice.button}</button>}
    </div>
  );
}

export function SyncButton({ pending, connected, status, onClick }) {
  const error = connected && (status === 'error' || status === 'auth');
  const label = !connected ? 'Вхід і синхронізація' : status === 'auth' ? 'Увійти в Google' : error ? 'Помилка синхронізації' : status === 'syncing' ? 'Синхронізую…' : pending ? `${pending} змін чекають` : 'Синхронізовано';
  const stroke = !connected ? '#A4A9A5' : error ? '#D2401F' : '#141414';
  return (
    <button class={`round ${status === 'syncing' ? 'pulse' : ''}`} aria-label={label} title={label} onClick={onClick}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 8.5a4 4 0 0 1-.5 9.5H7z" stroke={stroke} />
        {connected && !error && !pending && status !== 'syncing' && <path d="M9.5 13.5l2 2 3.5-3.5" stroke="#2E9C6A" />}
        {error && <path d="M12 10.5v3M12 15.8v.01" stroke="#D2401F" stroke-width="2" />}
        {connected && !error && pending > 0 && <text x="12" y="15.5" text-anchor="middle" font-size="7" font-weight="700" fill="#FF6A3D" stroke="none">{pending > 9 ? '9+' : pending}</text>}
      </svg>
    </button>
  );
}

/** Нижня шторка. Закривається дотиком до затемнення. */
export function Sheet({ title, sub, onClose, children }) {
  return (
    <>
      <button class="sheet-scrim" aria-label="Закрити" onClick={onClose} />
      <section class="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <i class="grip" />
        <h2>{title}</h2>
        {sub && <p>{sub}</p>}
        {children}
      </section>
    </>
  );
}

const G = () => (
  <svg width="24" height="24" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

/** Вхід через Google. Вікно Google відкривається лише з дотику, тож onSignIn викликається прямо з onClick. */
export function GoogleButton({ onSignIn, cta = 'Увійти через Google' }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const go = async () => {
    setBusy(true);
    setError('');
    try {
      await onSignIn();
    } catch (e) {
      setError(e.message || 'Не вдалося увійти');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button class="btn-google" disabled={busy} onClick={go}><G />{busy ? 'Зачекайте…' : cta}</button>
      {error && <p class="err-text">{error}</p>}
    </>
  );
}
