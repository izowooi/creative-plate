import { useEffect, useState } from 'react';
import { play, setBgm, unlockAudio } from '../game/sound.ts';
import { CHARACTERS, portrait } from '../shared/characters.ts';
import type { Seat } from '../shared/engine.ts';
import { RulesModal, img } from './Bits.tsx';

const MAX_AI = 3;
const TUTORIAL_SEEN = 'idol-tutorial-seen';
const NAME_KEY = 'idol-name';

function load(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function save(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 저장소를 못 쓰는 환경이면 무시
  }
}

interface Props {
  onStart: (seats: Seat[]) => void;
  onTutorial: (name: string) => void;
}

export default function Lobby({ onStart, onTutorial }: Props) {
  const [name, setName] = useState(() => load(NAME_KEY) ?? '');
  const [picked, setPicked] = useState<string[]>([]);
  const [rules, setRules] = useState(false);
  const [firstVisit, setFirstVisit] = useState(() => load(TUTORIAL_SEEN) === null);

  useEffect(() => setBgm('lobby'), []);

  const myName = () => name.trim().slice(0, 8) || '새내기';

  const startTutorial = () => {
    save(TUTORIAL_SEEN, '1');
    save(NAME_KEY, myName());
    unlockAudio();
    play('click');
    onTutorial(myName());
  };

  const toggle = (id: string) => {
    unlockAudio();
    play('click');
    setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length < MAX_AI ? [...cur, id] : cur));
  };

  const start = () => {
    const me = myName();
    save(NAME_KEY, me);
    unlockAudio();
    play('call');
    const ai: Seat[] = picked.map((id) => {
      const c = CHARACTERS.find((x) => x.id === id)!;
      return { name: c.name, charId: c.id };
    });
    onStart([{ name: me, charId: null }, ...ai]);
  };

  return (
    <div className="lobby" onPointerDown={() => unlockAudio()}>
      <header className="hero" style={{ backgroundImage: `url(${img.lineup})` }}>
        <div className="hero-glow" />
        <div className="hero-copy">
          <p className="hero-kicker">PRISM RIBBON · ENCORE LIVE</p>
          <h1 className="logo">
            <span>앵콜까지,</span>
            <span>라이브로</span>
          </h1>
          <p className="hero-sub">앵콜 무대 메인보컬은 단 한 명. 대기실 눈치 싸움, 지금 시작!</p>
        </div>
      </header>

      <main className="lobby-main">
        <h2 className="section-title">
          <span>오늘 같이 회의할 멤버</span>
          <em>1~3명 PICK</em>
        </h2>
        <div className="pc-grid">
          {CHARACTERS.map((c) => {
            const order = picked.indexOf(c.id);
            const full = picked.length >= MAX_AI && order < 0;
            return (
              <button
                key={c.id}
                className={`photocard ${order >= 0 ? 'picked' : ''} ${full ? 'dim' : ''}`}
                style={{ ['--mc' as string]: c.color }}
                onClick={() => toggle(c.id)}
                aria-pressed={order >= 0}
              >
                <div className="pc-img">
                  <img className="pc-calm" src={portrait(c.id, 'calm')} alt={c.name} draggable={false} />
                  <img className="pc-smug" src={portrait(c.id, 'smug')} alt="" draggable={false} />
                  {order >= 0 && <span className="pick-sticker">PICK {order + 1}</span>}
                </div>
                <div className="pc-body">
                  <div className="pc-name">
                    <strong>{c.name}</strong>
                    <span>{c.sticker}</span>
                  </div>
                  <em>{c.position}</em>
                  <q>{c.tagline}</q>
                  <div className="pc-stats">
                    <Meter label="배짱" value={c.courage} />
                    <Meter label="허풍" value={c.bluff} />
                    <Meter label="수다" value={c.chatty} />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </main>

      <footer className="lobby-dock">
        <label className="field">
          <span>내 활동명</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={8} placeholder="새내기" />
        </label>
        <div className="dock-buttons">
          <button className="btn soft" onClick={startTutorial}>
            튜토리얼
          </button>
          <button className="btn soft" onClick={() => setRules(true)}>
            게임 방법
          </button>
          <button className="btn hot big" disabled={picked.length === 0} onClick={start}>
            {picked.length === 0 ? '멤버를 골라 주세요' : `${picked.length + 1}인 앵콜 회의 시작 ♪`}
          </button>
        </div>
      </footer>

      {rules && <RulesModal onClose={() => setRules(false)} />}
      {firstVisit && (
        <div className="veil">
          <div className="sheet welcome" role="dialog" aria-label="튜토리얼 안내">
            <img className="welcome-face" src={portrait('hanbyeol', 'smug')} alt="한별" />
            <p className="hero-kicker">처음이야?</p>
            <h2 className="sheet-title">2분 리허설부터!</h2>
            <p>리더 한별이랑 연습 한 판 하면서 규칙을 익혀 보자. 직접 눌러 보는 게 제일 빨라!</p>
            <div className="sheet-buttons">
              <button className="btn hot big" onClick={startTutorial}>
                리허설 시작
              </button>
              <button
                className="btn soft big"
                onClick={() => {
                  save(TUTORIAL_SEEN, '1');
                  setFirstVisit(false);
                }}
              >
                건너뛰기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Meter({ label, value }: { label: string; value: number }) {
  const n = Math.round(value * 5);
  return (
    <span className="meter">
      {label}
      <i>
        {Array.from({ length: 5 }, (_, i) => (
          <b key={i} className={i < n ? 'on' : ''}>
            ♥
          </b>
        ))}
      </i>
    </span>
  );
}
