import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { play, setBgm, unlockAudio } from '../game/sound.ts';
import { CHARACTERS, CHARACTER_BY_ID, TUTORIAL_GUIDE } from '../shared/characters.ts';
import type { Seat } from '../shared/engine.ts';
import { Kinetic, MuteButton, RulesModal, img } from './Bits.tsx';
import { burst, reducedMotion, setAmbient } from './Particles.tsx';

const MAX_AI = 3;
const TUTORIAL_SEEN = 'wuxia-tutorial-seen';
const NAME_KEY = 'wuxia-name';

function stored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 저장이 막힌 환경에서는 그냥 넘어간다
  }
}

interface Props {
  onStart: (seats: Seat[]) => void;
  onTutorial: (name: string) => void;
}

export default function Lobby({ onStart, onTutorial }: Props) {
  const [name, setName] = useState(() => stored(NAME_KEY) ?? '');
  const [picked, setPicked] = useState<string[]>([]);
  const [rules, setRules] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [firstVisit] = useState(() => stored(TUTORIAL_SEEN) === null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setBgm('inn');
    setAmbient('petals');
  }, []);

  // 마우스·기울기에 따라 원경·중경·근경이 서로 다른 폭으로 밀린다 (패럴랙스)
  useEffect(() => {
    if (reducedMotion()) return;
    const el = root.current!;
    const move = (e: PointerEvent) => {
      el.style.setProperty('--px', ((e.clientX / window.innerWidth - 0.5) * 2).toFixed(3));
      el.style.setProperty('--py', ((e.clientY / window.innerHeight - 0.5) * 2).toFixed(3));
    };
    window.addEventListener('pointermove', move);
    return () => window.removeEventListener('pointermove', move);
  }, []);

  const myName = () => name.trim().slice(0, 8) || '나';

  /** 검기가 화면을 가른 뒤에 다음 장면으로 넘어간다 */
  const leave = (then: () => void) => {
    if (leaving) return;
    setLeaving(true);
    unlockAudio();
    play('unsheathe');
    setTimeout(() => play('slash'), 380);
    burst('qi', window.innerWidth / 2, window.innerHeight / 2, 60, 1.4);
    setTimeout(then, reducedMotion() ? 100 : 780);
  };

  const startTutorial = () => {
    store(TUTORIAL_SEEN, '1');
    store(NAME_KEY, myName());
    leave(() => onTutorial(myName()));
  };

  const toggle = (id: string, el: HTMLElement) => {
    unlockAudio();
    const on = !picked.includes(id);
    if (on && picked.length >= MAX_AI) {
      play('block');
      return;
    }
    play(on ? 'pick' : 'click');
    if (on) {
      const r = el.getBoundingClientRect();
      burst('petal', r.left + r.width / 2, r.top + r.height / 2, 14, 0.7);
    }
    setPicked((cur) => (on ? [...cur, id] : cur.filter((x) => x !== id)));
  };

  const start = () => {
    const me = myName();
    store(NAME_KEY, me);
    store(TUTORIAL_SEEN, '1');
    leave(() => onStart([{ name: me, charId: null }, ...picked.map((id) => ({ name: CHARACTER_BY_ID[id].name, charId: id }))]));
  };

  const guide = CHARACTER_BY_ID[TUTORIAL_GUIDE];

  return (
    <div className={`lobby ${leaving ? 'leaving' : ''}`} ref={root} onPointerDown={unlockAudio}>
      <div className="lobby-sky" style={{ backgroundImage: `url(${img.bg('lobby')})` }} />
      <div className="lobby-moon" />
      <div className="fog fog-a" />
      <div className="fog fog-b" />
      <div className="lobby-vignette" />

      <div className="lobby-top">
        <button className="icon-btn" onClick={() => setRules(true)} aria-label="게임 방법" title="게임 방법">
          ?
        </button>
        <MuteButton />
      </div>

      <main className="lobby-main">
        <header className="title">
          <span className="title-hanja" aria-hidden>
            <Kinetic text="魔敎總壇" step={90} />
          </span>
          <h1>
            <Kinetic text="마교 총단 잠입" step={70} delay={350} />
          </h1>
          <p className="title-sub">객잔 매화루의 밤. 허세는 술보다 빨리 돈다 — 끝까지 버틴 한 사람이 총단의 담을 넘는다.</p>
        </header>

        <section className="lobby-panel">
          <div className="lobby-row">
            <label className="name-field">
              <span>그대의 이름</span>
              <input value={name} maxLength={8} placeholder="나" onChange={(e) => setName(e.target.value)} />
            </label>
            <button className={`btn btn-ghost ${firstVisit ? 'nudge' : ''}`} onClick={startTutorial} disabled={leaving}>
              처음이오 <small>{guide.name}과 연습 판</small>
            </button>
          </div>

          <h2 className="pick-title">
            한 탁자에 앉을 강호인 <em>{picked.length}/{MAX_AI}</em>
          </h2>
          <div className="roster-grid">
            {CHARACTERS.map((c, i) => {
              const on = picked.includes(c.id);
              return (
                <button
                  key={c.id}
                  className={`hero-card ${on ? 'on' : ''}`}
                  style={{ ['--aura' as string]: c.color, ['--i' as string]: i } as CSSProperties}
                  aria-pressed={on}
                  onClick={(e) => toggle(c.id, e.currentTarget)}
                >
                  <img src={img.char(c.id, on ? 'smug' : undefined)} alt="" draggable={false} />
                  <span className="hero-hanja" aria-hidden>
                    {c.hanja}
                  </span>
                  <span className="hero-info">
                    <b>{c.name}</b>
                    <i>
                      {c.title} · {c.sect}
                    </i>
                    <q>{c.tagline}</q>
                  </span>
                  <span className="hero-stats" aria-hidden>
                    <Stat label="배짱" value={c.courage} />
                    <Stat label="허풍" value={c.bluff} />
                    <Stat label="수다" value={c.chatty} />
                  </span>
                  {on && <span className="hero-seal">同席</span>}
                </button>
              );
            })}
          </div>

          <button className="btn btn-primary btn-start" disabled={picked.length === 0 || leaving} onClick={start}>
            {picked.length === 0 ? '함께 앉을 강호인을 고르시오' : `객잔에 앉는다 (${picked.length + 1}인)`}
          </button>
        </section>
      </main>

      {leaving && (
        <div className="slash-wipe" aria-hidden>
          <i />
          <b />
          <b />
        </div>
      )}
      {rules && <RulesModal onClose={() => setRules(false)} />}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <span className="stat">
      {label}
      <i>
        <u style={{ width: `${Math.round(value * 100)}%` }} />
      </i>
    </span>
  );
}
