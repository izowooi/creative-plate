import { useEffect, useRef, useState } from 'react';
import { play, setBgm, unlockAudio } from '../game/sound.ts';
import { burst, centerOf } from '../fx/particles.ts';
import { CHARACTERS, CHARACTER_BY_ID, TUTORIAL_GUIDE } from '../shared/characters.ts';
import type { Seat } from '../shared/engine.ts';
import { Kinetic, LineBadge, Modal, MuteButton, RulesModal, StatLine, css, img, reducedMotion } from './Bits.tsx';

const MAX_AI = 3;
const TUTORIAL_SEEN = 'subway-tutorial-seen';
const NAME_KEY = 'subway-name';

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

/** 승강장 앞을 지나가는 출근 인파 그림자 */
function CrowdFlow() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g || reducedMotion()) return;
    let raf = 0;
    let last = performance.now();
    let spawn = 0;
    const people: { x: number; depth: number; dir: number; phase: number; bag: boolean }[] = [];
    const fit = () => {
      canvas.width = canvas.clientWidth;
      canvas.height = canvas.clientHeight;
    };
    fit();
    window.addEventListener('resize', fit);
    for (let i = 0; i < 7; i++) people.push({ x: Math.random() * canvas.width, depth: Math.random(), dir: i % 2 ? 1 : -1, phase: Math.random() * 6, bag: i % 3 === 0 });
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      spawn -= dt;
      if (spawn <= 0 && people.length < 16) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        people.push({ x: dir > 0 ? -120 : canvas.width + 120, depth: Math.random(), dir, phase: Math.random() * 6, bag: Math.random() < 0.4 });
        spawn = 0.5 + Math.random() * 1.1;
      }
      g.clearRect(0, 0, canvas.width, canvas.height);
      people.sort((a, b) => a.depth - b.depth);
      for (let i = people.length - 1; i >= 0; i--) {
        const p = people[i];
        p.x += p.dir * (50 + p.depth * 120) * dt;
        if (p.x < -160 || p.x > canvas.width + 160) people.splice(i, 1);
      }
      for (const p of people) {
        const s = 90 + p.depth * 170;
        const y = canvas.height + s * 0.25 - p.depth * 10;
        const bob = Math.sin(now / 150 + p.phase) * s * 0.018;
        g.fillStyle = `rgba(13,24,30,${0.16 + p.depth * 0.34})`;
        g.filter = `blur(${(1 - p.depth) * 3 + 1}px)`;
        g.beginPath();
        g.arc(p.x, y - s * 1.52 + bob, s * 0.17, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.roundRect(p.x - s * 0.3, y - s * 1.3 + bob, s * 0.6, s * 1.4, s * 0.2);
        g.fill();
        if (p.bag) {
          g.beginPath();
          g.roundRect(p.x - p.dir * s * 0.46, y - s * 1.16 + bob, s * 0.26, s * 0.5, s * 0.08);
          g.fill();
        }
      }
      g.filter = 'none';
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
    };
  }, []);
  return <canvas ref={ref} className="crowd-flow" aria-hidden />;
}

function LedClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  // 출근 시간대처럼 보이도록 분·초만 실제 시계를 따른다
  const mm = String(now.getMinutes()).padStart(2, '0');
  return (
    <span className="led-clock">
      08<i className={now.getSeconds() % 2 ? 'off' : ''}>:</i>
      {mm}
    </span>
  );
}

interface Props {
  onStart: (seats: Seat[]) => void;
  onTutorial: (name: string) => void;
}

export default function Lobby({ onStart, onTutorial }: Props) {
  const [name, setName] = useState(() => stored(NAME_KEY) ?? '');
  const [picked, setPicked] = useState<string[]>([]);
  const [rules, setRules] = useState(false);
  const [firstVisit, setFirstVisit] = useState(() => stored(TUTORIAL_SEEN) === null && !location.search.includes('demo='));
  const [tagged, setTagged] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const pad = useRef<HTMLButtonElement>(null);

  useEffect(() => setBgm('lobby'), []);

  const myName = () => name.trim().slice(0, 8) || '나';

  const startTutorial = () => {
    store(TUTORIAL_SEEN, '1');
    store(NAME_KEY, myName());
    unlockAudio();
    play('tag');
    onTutorial(myName());
  };

  const toggle = (id: string, el: HTMLElement) => {
    unlockAudio();
    const on = picked.includes(id);
    if (!on && picked.length >= MAX_AI) {
      play('tagFail');
      return;
    }
    play(on ? 'click' : 'tag');
    if (!on) {
      const c = centerOf(el);
      burst('ring', c.x, c.y, 2, { color: CHARACTER_BY_ID[id].color });
    }
    setPicked((cur) => (on ? cur.filter((x) => x !== id) : [...cur, id]));
  };

  const start = () => {
    if (tagged || picked.length === 0) return;
    const me = myName();
    store(NAME_KEY, me);
    unlockAudio();
    setTagged(true);
    play('tag');
    const c = centerOf(pad.current);
    burst('ring', c.x, c.y, 3);
    setTimeout(
      () => onStart([{ name: me, charId: null }, ...picked.map((id) => ({ name: CHARACTER_BY_ID[id].name, charId: id }))]),
      reducedMotion() ? 0 : 420,
    );
  };

  const parallax = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch' || !root.current) return;
    root.current.style.setProperty('--px', String(e.clientX / window.innerWidth - 0.5));
    root.current.style.setProperty('--py', String(e.clientY / window.innerHeight - 0.5));
  };

  return (
    <div className="lobby" ref={root} onPointerDown={unlockAudio} onPointerMove={parallax}>
      <div className="scene-photo lobby-photo">
        <img src={img.bg('platform')} alt="" draggable={false} />
        <div className="pass-train">
          <div className="train-strip" />
        </div>
        <div className="glass-sheen" />
      </div>
      <CrowdFlow />
      <div className="lobby-shade" />

      <div className="lobby-inner">
        <div className="led-board lobby-led">
          <LineBadge size={30} />
          <span className="led-dest">내선순환</span>
          <div className="led-marquee">
            <span>
              이번 열차 · 회사행 · 09:00 정각 도착 예정 &nbsp;&nbsp;◆&nbsp;&nbsp; 발 빠짐과 지각에 주의하시기 바랍니다 &nbsp;&nbsp;◆&nbsp;&nbsp;
              신도림에서 갈아타는 승객이 많으니 한 걸음 물러서 주십시오 &nbsp;&nbsp;◆&nbsp;&nbsp;
            </span>
          </div>
          <LedClock />
          <MuteButton />
        </div>

        <header className="lobby-head">
          <p className="eyebrow">
            <i /> 출근길 눈치 싸움 · 1인 + AI 동료 1~3명
          </p>
          <h1>
            <Kinetic text="2호선" className="title-line" />
            <Kinetic text="신도림 환승" className="title-main" step={70} />
          </h1>
          <p className="sub">
            내일 아침 9시 전사 회의, 발표자는 아직 미정. 단톡방 동료를 <b>1~3명</b> 고르세요.{' '}
            <br />
            마지막까지 반차를 안 쓴 한 사람이, 우리가 쌓아 올린 지옥철을 뚫고 출근합니다.
          </p>
        </header>

        <div className="badge-rail">
          {CHARACTERS.map((c, i) => {
            const order = picked.indexOf(c.id);
            const full = picked.length >= MAX_AI && order < 0;
            return (
              <button
                key={c.id}
                className={`id-card ${order >= 0 ? 'picked' : ''} ${full ? 'dim' : ''}`}
                style={css({ '--accent': c.color, '--i': i })}
                onClick={(e) => toggle(c.id, e.currentTarget)}
                aria-pressed={order >= 0}
              >
                <span className="lanyard" aria-hidden />
                <span className="id-body">
                  <span className="id-band">
                    <b>순환상사</b>
                    <em>{c.badge.no}</em>
                  </span>
                  <span className="id-photo">
                    <img src={img.char(c.id, order >= 0 ? 'smug' : 'base')} alt={c.name} draggable={false} />
                    <span className="id-rank">{c.rank}</span>
                  </span>
                  <span className="id-info">
                    <span className="id-title">{c.title}</span>
                    <span className="id-name">{c.name}</span>
                    <q className="id-quote">{c.tagline}</q>
                    <span className="id-commute">{c.badge.commute}</span>
                    <span className="id-stats">
                      <StatLine label="배짱" value={c.courage} />
                      <StatLine label="허풍" value={c.bluff} />
                      <StatLine label="수다" value={c.chatty} />
                    </span>
                  </span>
                  {order >= 0 && (
                    <span className="board-stamp" aria-hidden>
                      탑승<b>{order + 1}</b>
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <footer className="lobby-foot">
          <label className="name-field">
            <span>내 이름</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={8} placeholder="나" />
          </label>
          <button className="btn glass" onClick={startTutorial}>
            튜토리얼
          </button>
          <button
            className="btn glass"
            onClick={() => {
              play('click');
              setRules(true);
            }}
          >
            게임 방법
          </button>
          <button ref={pad} className={`tag-pad ${tagged ? 'tagged' : ''}`} disabled={picked.length === 0} onClick={start}>
            <span className="tag-ring" aria-hidden>
              <span className="tag-card" />
            </span>
            <span className="tag-text">
              <small>{picked.length === 0 ? '동료를 골라 주세요' : '교통카드를 대 주세요'}</small>
              <b>{picked.length === 0 ? '탑승 대기' : `${picked.length + 1}명 탑승 · 출발`}</b>
            </span>
          </button>
        </footer>
      </div>

      {rules && <RulesModal onClose={() => setRules(false)} />}
      {firstVisit && (
        <Modal
          label="튜토리얼 안내"
          className="welcome"
          onClose={() => {
            store(TUTORIAL_SEEN, '1');
            setFirstVisit(false);
          }}
        >
          <div className="welcome-head">
            <img src={img.char(TUTORIAL_GUIDE, 'smug')} alt="" />
            <div>
              <b>나보람 주임</b>
              <span>순환상사 기획팀 단톡방</span>
            </div>
          </div>
          <p className="welcome-bubble">처음이시쥬? 연습 한 판만 같이 해요! 2분이면 끝나용 ㅋㅋ</p>
          <div className="welcome-buttons">
            <button className="btn primary big" onClick={startTutorial}>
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
        </Modal>
      )}
    </div>
  );
}
