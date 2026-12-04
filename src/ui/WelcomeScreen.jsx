import { Ico, GoogleButton } from './components.jsx';

const BASE = import.meta.env.BASE_URL;

const Float = ({ img, tint, size, style, children }) => (
  <div class="float" style={{ ...style, width: `${size}px`, height: `${size}px`, background: tint }}>
    {img ? <img src={`${BASE}icons/items/${img}.webp`} alt="" style={{ width: `${size * 0.7}px`, height: `${size * 0.7}px` }} /> : children}
  </div>
);

/** Перший запуск — як у Комори: ілюстрація, три пункти, вхід через Google або без входу. */
export function WelcomeScreen({ onSignIn, onStart }) {
  return (
    <main class="screen no-tabs welcome">
      <div class="welcome-art" aria-hidden="true">
        <div class="ring" />
        <div class="core"><img src={`${BASE}icons/icon-512.png`} alt="" /></div>
        <Float img="apple" tint="#FFF4DC" size={72} style={{ left: '6%', top: '14%', transform: 'rotate(-8deg)' }} />
        <Float tint="#FFE1A6" size={66} style={{ right: '7%', top: '10%', transform: 'rotate(7deg)' }}>
          <Ico name="bolt" size={30} color="#7A4D00" width={2} />
        </Float>
        <Float img="nuts" tint="#F6EFE4" size={64} style={{ left: '9%', bottom: '6%', transform: 'rotate(6deg)' }} />
        <Float img="croissant" tint="#F8ECDD" size={70} style={{ right: '8%', bottom: '8%', transform: 'rotate(-6deg)' }} />
      </div>

      <h1 class="welcome-title">Безмін</h1>
      <p class="welcome-sub">Вага без паніки: тренд замість щоденних стрибків.</p>

      <div class="welcome-points">
        <div><span><Ico name="scale" size={20} color="#FF6A3D" width={2} /></span>Щоранку — вага й одне питання про перекуси</div>
        <div><span><Ico name="trend" size={20} color="#FF6A3D" width={2} /></span>Безмін згладжує стрибки й показує справжній темп</div>
        <div><span><Ico name="target" size={20} color="#FF6A3D" width={2} /></span>І рахує добову ціль, яку потім візьме Піч</div>
      </div>

      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '6px', paddingTop: '16px' }}>
        <GoogleButton onSignIn={onSignIn} />
        <p class="hint center" style={{ padding: '0 0 4px' }}>Дані зберігаються в таблиці «Господа» на вашому Google Drive</p>
        <button class="link-btn" style={{ height: 48, color: 'var(--ink-2)' }} onClick={onStart}>Почати без входу</button>
      </div>
    </main>
  );
}
