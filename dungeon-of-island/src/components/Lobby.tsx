import { useState } from 'react';
import { unlockAudio, play } from '../game/sound.ts';
import { CHARACTERS } from '../shared/characters.ts';
import type { Seat } from '../shared/engine.ts';
import { RulesModal, img } from './Bits.tsx';

const MAX_AI = 3;

export default function Lobby({ onStart }: { onStart: (seats: Seat[]) => void }) {
  const [name, setName] = useState(() => localStorage.getItem('doi-name') ?? '');
  const [picked, setPicked] = useState<string[]>([]);
  const [rules, setRules] = useState(false);

  const toggle = (id: string) => {
    unlockAudio();
    play('click');
    setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length < MAX_AI ? [...cur, id] : cur));
  };

  const start = () => {
    const me = name.trim().slice(0, 10) || '모험가';
    localStorage.setItem('doi-name', me);
    unlockAudio();
    play('enter');
    const ai: Seat[] = picked.map((id) => {
      const c = CHARACTERS.find((x) => x.id === id)!;
      return { name: c.name, charId: c.id };
    });
    onStart([{ name: me, charId: null }, ...ai]);
  };

  return (
    <div className="lobby" style={{ backgroundImage: `url(${img.title})` }}>
      <video className="bg-video" src={img.gateVideo} poster={img.title} autoPlay muted loop playsInline />
      <div className="lobby-shade" />
      <div className="lobby-inner">
        <header className="lobby-head">
          <p className="eyebrow">안개섬 선술집의 담력 내기</p>
          <h1>
            <span>Dungeon of Island</span>
            던전 오브 아일랜드
          </h1>
          <p className="sub">
            함께 테이블에 앉을 모험가를 <b>1~3명</b> 고르세요. 저마다 성격도, 거짓말 솜씨도 다릅니다.
          </p>
        </header>

        <div className="char-grid">
          {CHARACTERS.map((c) => {
            const order = picked.indexOf(c.id);
            const full = picked.length >= MAX_AI && order < 0;
            return (
              <button
                key={c.id}
                className={`char-card ${order >= 0 ? 'picked' : ''} ${full ? 'dim' : ''}`}
                style={{ ['--accent' as string]: c.color }}
                onClick={() => toggle(c.id)}
                aria-pressed={order >= 0}
              >
                <img src={img.char(c.id)} alt={c.name} draggable={false} />
                {order >= 0 && <span className="char-order">{order + 1}</span>}
                <div className="char-info">
                  <strong>{c.name}</strong>
                  <em>{c.title}</em>
                  <q>{c.tagline.replace(/^"|"$/g, '')}</q>
                  <div className="char-stats">
                    <Stat label="배짱" value={c.courage} />
                    <Stat label="허풍" value={c.bluff} />
                    <Stat label="수다" value={c.chatty} />
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <footer className="lobby-foot">
          <label className="name-field">
            <span>내 이름</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={10} placeholder="모험가" />
          </label>
          <button className="btn ghost" onClick={() => setRules(true)}>
            게임 방법
          </button>
          <button className="btn primary big" disabled={picked.length === 0} onClick={start}>
            {picked.length === 0 ? '상대를 골라주세요' : `${picked.length + 1}인 게임 시작`}
          </button>
        </footer>
      </div>
      {rules && <RulesModal onClose={() => setRules(false)} />}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <span className="stat">
      {label}
      <i>
        <b style={{ width: `${Math.round(value * 100)}%` }} />
      </i>
    </span>
  );
}
