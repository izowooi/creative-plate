import { useEffect, useState } from 'react';
import { play, setBgm, unlockAudio } from '../game/sound.ts';
import { CHARACTERS, TUTORIAL_GUIDE, CHARACTER_BY_ID } from '../shared/characters.ts';
import type { Seat } from '../shared/engine.ts';
import { Bubbles, MuteButton, RulesModal, img } from './Bits.tsx';

const MAX_AI = 3;
const TUTORIAL_SEEN = 'ksat-tutorial-seen';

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
  const [name, setName] = useState(() => stored('ksat-name') ?? '');
  const [picked, setPicked] = useState<string[]>([]);
  const [rules, setRules] = useState(false);
  const [firstVisit, setFirstVisit] = useState(() => stored(TUTORIAL_SEEN) === null);

  useEffect(() => setBgm('lobby'), []);

  const myName = () => name.trim().slice(0, 8) || '나';

  const startTutorial = () => {
    store(TUTORIAL_SEEN, '1');
    store('ksat-name', myName());
    unlockAudio();
    play('click');
    onTutorial(myName());
  };

  const toggle = (id: string) => {
    unlockAudio();
    play('pencil');
    setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length < MAX_AI ? [...cur, id] : cur));
  };

  const start = () => {
    const me = myName();
    store('ksat-name', me);
    unlockAudio();
    play('chime');
    onStart([{ name: me, charId: null }, ...picked.map((id) => ({ name: CHARACTER_BY_ID[id].name, charId: id }))]);
  };

  return (
    <div className="lobby" onPointerDown={unlockAudio}>
      <video className="lobby-video" src={img.hallway} poster={img.bg('hallway')} autoPlay muted loop playsInline />
      <div className="lobby-shade" />
      <div className="grain" />
      <div className="lobby-inner">
        <div className="lobby-top">
          <span className="dday">수능 D-1 · 23:40</span>
          <MuteButton />
        </div>
        <header className="lobby-head">
          <p className="eyebrow">단톡방 멘탈 내기</p>
          <h1>11월 셋째 주 목요일</h1>
          <p className="sub">
            내일이 수능인데, 아무도 잘 생각이 없다. 같은 단톡방 친구를 <b>1~3명</b> 고르세요.
            <br />
            마지막까지 버틴 한 사람이 우리가 쌓은 시험지로 실전을 치릅니다.
          </p>
        </header>

        <div className="ticket-grid">
          {CHARACTERS.map((c) => {
            const order = picked.indexOf(c.id);
            const full = picked.length >= MAX_AI && order < 0;
            return (
              <button
                key={c.id}
                className={`ticket ${order >= 0 ? 'picked' : ''} ${full ? 'dim' : ''}`}
                style={{ ['--accent' as string]: c.color }}
                onClick={() => toggle(c.id)}
                aria-pressed={order >= 0}
              >
                <div className="ticket-band">
                  <span>수 험 표</span>
                  <em>{c.ticket.no}</em>
                </div>
                <div className="ticket-body">
                  <img className="ticket-photo" src={img.char(c.id)} alt={c.name} draggable={false} />
                  <div className="ticket-overlay">
                    <p className="ticket-title">{c.title}</p>
                    <p className="ticket-name">
                      <small>성명</small>
                      {c.name}
                    </p>
                    <p className="ticket-meta">
                      <span>{c.ticket.track}</span>
                      <span>{c.ticket.school}</span>
                    </p>
                    <q className="ticket-quote">{c.tagline}</q>
                  </div>
                </div>
                <div className="ticket-omr">
                  <Bubbles label="배짱" value={c.courage} />
                  <Bubbles label="허풍" value={c.bluff} />
                  <Bubbles label="수다" value={c.chatty} />
                </div>
                {order >= 0 && (
                  <span className="seal-stamp" aria-hidden>
                    응시
                    <b>{order + 1}</b>
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <footer className="lobby-foot">
          <label className="name-field">
            <span>내 이름</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={8} placeholder="나" />
          </label>
          <button className="btn ghost" onClick={startTutorial}>
            튜토리얼
          </button>
          <button className="btn ghost" onClick={() => setRules(true)}>
            게임 방법
          </button>
          <button className="btn lamp big" disabled={picked.length === 0} onClick={start}>
            {picked.length === 0 ? '친구를 골라 주세요' : `${picked.length + 1}명이서 밤새기 시작`}
          </button>
        </footer>
      </div>

      {rules && <RulesModal onClose={() => setRules(false)} />}
      {firstVisit && (
        <div className="veil">
          <div className="welcome phone-card" role="dialog" aria-label="튜토리얼 안내">
            <div className="welcome-head">
              <img src={img.char(TUTORIAL_GUIDE, 'smug')} alt="" />
              <div>
                <b>반장 예린</b>
                <span>3학년 2반 단톡방</span>
              </div>
            </div>
            <p className="welcome-bubble">처음이지? 연습 한 판만 같이 하자! 2분이면 끝나 ㅋㅋ</p>
            <div className="welcome-buttons">
              <button className="btn lamp big" onClick={startTutorial}>
                2분 튜토리얼
              </button>
              <button
                className="btn ghost"
                onClick={() => {
                  store(TUTORIAL_SEEN, '1');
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
