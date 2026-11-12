import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { GameController, type Demo, type Snapshot } from '../game/controller.ts';
import { play, unlockAudio } from '../game/sound.ts';
import { coachFor, type Coach, type CoachFocus } from '../game/tutorial.ts';
import { burst, centerOf } from '../fx/particles.ts';
import { CHARACTER_BY_ID, TUTORIAL_GUIDE, faceOf } from '../shared/characters.ts';
import type { Seat } from '../shared/engine.ts';
import {
  DEADLINE_MIN,
  GEARS,
  GEAR_ORDER,
  THREATS,
  clock,
  startingSlack,
  startingStamina,
  type GearId,
} from '../shared/rules.ts';
import {
  CoachCard,
  Face,
  Kinetic,
  LineBadge,
  Modal,
  MuteButton,
  Rolling,
  RulesModal,
  SPRING,
  Stamps,
  css,
  img,
  kindLabel,
  reducedMotion,
  threatEffect,
} from './Bits.tsx';
import CommuteScene from './CommuteScene.tsx';

interface Props {
  seats: Seat[];
  tutorial: boolean;
  demo: Demo | null;
  demoAt: number;
  onRestart: () => void;
  onExit: () => void;
}

const ME_COLOR = '#19a04b';
/** 노선도에 그리는 칸 수: 제보 16칸 + 회사 */
const SLOTS = 16;

function colorOf(snap: Snapshot, seat: number): string {
  const id = snap.game.players[seat]?.charId;
  return id ? CHARACTER_BY_ID[id].color : ME_COLOR;
}

function useNarrow(): boolean {
  const query = '(max-width: 820px)';
  const [narrow, set] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => set(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return narrow;
}

/** 순환선(경기장 모양) 둘레를 따라 n개의 점을 고르게 놓는다. 좌표는 0~1 */
function loopPoints(n: number, aspect: number): { x: number; y: number }[] {
  const W = aspect * 100;
  const H = 100;
  const px = aspect > 1.5 ? 7 : 9;
  const py = aspect > 1.5 ? 13 : 10;
  const r = (H - py * 2) / 2;
  const L = W - px * 2 - r * 2;
  const P = 2 * L + 2 * Math.PI * r;
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    let s = ((i + 0.5) / n) * P;
    let x: number;
    let y: number;
    if (s < L) {
      x = px + r + s;
      y = py;
    } else if (s < L + Math.PI * r) {
      const a = -Math.PI / 2 + (s - L) / r;
      x = W - px - r + r * Math.cos(a);
      y = H / 2 + r * Math.sin(a);
    } else if (s < 2 * L + Math.PI * r) {
      s -= L + Math.PI * r;
      x = W - px - r - s;
      y = H - py;
    } else {
      const a = Math.PI / 2 + (s - 2 * L - Math.PI * r) / r;
      x = px + r + r * Math.cos(a);
      y = H / 2 + r * Math.sin(a);
    }
    out.push({ x: x / W, y: y / H });
  }
  return out;
}

function loopPath(aspect: number): string {
  const W = aspect * 100;
  const px = aspect > 1.5 ? 7 : 9;
  const py = aspect > 1.5 ? 13 : 10;
  const r = (100 - py * 2) / 2;
  return `M ${px + r} ${py} H ${W - px - r} A ${r} ${r} 0 0 1 ${W - px - r} ${100 - py} H ${px + r} A ${r} ${r} 0 0 1 ${px + r} ${py} Z`;
}

export default function GameScreen({ seats, tutorial, demo, demoAt, onRestart, onExit }: Props) {
  const controller = useMemo(() => new GameController(seats, { tutorial, demo, demoAt }), [seats, tutorial, demo, demoAt]);
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const [rules, setRules] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const flyers = useRef<HTMLDivElement>(null);

  useEffect(() => {
    controller.start();
    return () => controller.dispose();
  }, [controller]);

  useFlyers(snap, flyers);

  // 튜토리얼: 안내가 가리키는 곳이 화면 밖이면(좁은 화면) 그쪽으로 스크롤한다
  const coachFocus = tutorial ? `${snap.tutorialStep}:${controller.canAct()}` : '';
  useEffect(() => {
    if (!coachFocus) return;
    const t = setTimeout(() => {
      document.querySelector('.board .focus')?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
    }, 120);
    return () => clearTimeout(t);
  }, [coachFocus]);

  const g = snap.game;
  const myTurn = controller.canAct();
  const runForCoach = snap.run && g.run ? { ...snap.run, events: g.run.events, success: g.run.success } : null;
  const coach = tutorial && !snap.tutorialDone ? coachFor(snap.tutorialStep, runForCoach, myTurn) : null;
  const focus = (key: CoachFocus) => (coach?.focus === key ? 'focus' : '');
  const me = g.players[snap.human];
  const zoomed = Boolean(g.pending && myTurn);

  return (
    <div className={`game ${chatOpen ? 'chat-open' : ''} ${zoomed ? 'zoomed' : ''}`} onPointerDown={unlockAudio}>
      <div className="game-bg" style={{ backgroundImage: `url(${img.bg('platform')})` }} />
      <main className="board">
        <TopBoard snap={snap} tutorial={tutorial} onRules={() => setRules(true)} onExit={onExit} />

        {coach && !snap.run && <CoachCard coach={coach} onNext={() => controller.coachNext()} />}

        <section className={`team ${focus('team')}`} aria-label="참가자">
          {g.players.map((_, seat) => (
            <TeamBadge key={seat} snap={snap} seat={seat} />
          ))}
        </section>

        <section className="mid">
          <RouteLoop snap={snap} controller={controller} myTurn={myTurn} focusRoute={focus('route')} focusCommuter={focus('commuter')} />
          <Bag snap={snap} controller={controller} myTurn={myTurn} coach={coach} focused={focus('bag')} />
        </section>

        <ChatPeek snap={snap} onOpen={() => setChatOpen(true)} />

        <section className={`my-zone ${focus('actions')}`} aria-label="내 행동">
          {g.pending && myTurn ? (
            <DrawnCard snap={snap} controller={controller} coach={coach} />
          ) : (
            <ActionBar snap={snap} controller={controller} myTurn={myTurn} tutorial={tutorial} meAway={me.away} />
          )}
        </section>
      </main>

      <Chat snap={snap} controller={controller} focused={focus('chat')} onClose={() => setChatOpen(false)} />
      <RoundBanner snap={snap} tutorial={tutorial} />
      <div className="flyers" ref={flyers} aria-hidden />

      {snap.run && g.run && (
        <CommuteScene snap={snap} coach={coach} onAdvance={() => controller.advance()} onCoachNext={() => controller.coachNext()} />
      )}

      {g.phase === 'gameOver' && !snap.run && <GameOver snap={snap} onRestart={onRestart} onExit={onExit} />}
      {snap.tutorialDone && <TutorialDone onExit={onExit} onRestart={onRestart} />}
      {rules && <RulesModal onClose={() => setRules(false)} />}
    </div>
  );
}

// ───────────── 날아다니는 것들 ─────────────

function rectOf(anchor: string): DOMRect | null {
  return document.querySelector(`[data-anchor="${anchor}"]`)?.getBoundingClientRect() ?? null;
}

/** 진행 신호(fx)에 맞춰 제보 카드·준비물이 실제 위치 사이를 날아간다 */
function useFlyers(snap: Snapshot, host: React.RefObject<HTMLDivElement | null>): void {
  const fxId = snap.fx?.id;
  useEffect(() => {
    const fx = snap.fx;
    const el = host.current;
    if (!fx || !el || reducedMotion()) return;
    const fly = (className: string, from: DOMRect | null, to: DOMRect | null, opts: { src?: string; duration?: number; tail?: 'fall' | 'shrink'; delay?: number }) => {
      if (!from || !to) return;
      const node = document.createElement(opts.src ? 'img' : 'div');
      node.className = `flyer ${className}`;
      if (opts.src) (node as HTMLImageElement).src = opts.src;
      el.appendChild(node);
      const size = node.getBoundingClientRect();
      const at = (r: DOMRect) => `translate(${r.left + r.width / 2 - size.width / 2}px, ${r.top + r.height / 2 - size.height / 2}px)`;
      const frames: Keyframe[] = [
        { transform: `${at(from)} scale(0.6) rotate(-8deg)`, opacity: 0.2 },
        { transform: `${at(to)} scale(1) rotate(0deg)`, opacity: 1, offset: opts.tail ? 0.62 : 1 },
      ];
      if (opts.tail === 'fall') frames.push({ transform: `${at(to)} translateY(90px) scale(0.5) rotate(40deg)`, opacity: 0 });
      if (opts.tail === 'shrink') frames.push({ transform: `${at(to)} scale(0.2)`, opacity: 0 });
      const anim = node.animate(frames, { duration: opts.duration ?? 620, easing: opts.tail ? 'ease-out' : SPRING, delay: opts.delay ?? 0, fill: 'both' });
      anim.onfinish = () => node.remove();
    };
    const seat = rectOf(`seat-${fx.seat}`);
    const human = fx.seat === snap.human;
    if (fx.kind === 'draw') {
      fly('fly-card', rectOf('deck'), human ? rectOf('drawn') ?? seat : seat, { duration: 560, tail: 'shrink' });
    } else if (fx.kind === 'place') {
      const slot = rectOf(`slot-${snap.game.route.length - 1}`);
      fly('fly-card', human ? rectOf('my-zone') : seat, slot, { duration: 600, tail: 'shrink' });
      if (slot) setTimeout(() => burst('ring', slot.left + slot.width / 2, slot.top + slot.height / 2, 2, { color: '#19a04b' }), 380);
    } else if (fx.kind === 'drop' && fx.gear) {
      fly('fly-gear', rectOf(`gear-${fx.gear}`), seat, { src: img.gear(fx.gear), duration: 900, tail: 'fall' });
      fly('fly-card', human ? rectOf('my-zone') : seat, rectOf('bag'), { duration: 700, tail: 'fall', delay: 80 });
    }
    // snap.fx.id가 바뀔 때만 다시 실행한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fxId]);
}

// ───────────── 전광판 ─────────────

function TopBoard({ snap, tutorial, onRules, onExit }: { snap: Snapshot; tutorial: boolean; onRules: () => void; onExit: () => void }) {
  const g = snap.game;
  const lastSystem = [...snap.chat].reverse().find((m) => m.seat < 0);
  return (
    <header className="led-board top-board">
      <LineBadge size={28} />
      <div className="led-round">
        <b>{tutorial ? '연습 판' : `${g.round}번째 판`}</b>
        <span>전날 밤 · 기획팀 단톡방</span>
      </div>
      <div className="led-ticker" key={lastSystem?.id ?? 0}>
        <span>{lastSystem?.text ?? '내일 09:00 전사 회의 · 발표자 미정'}</span>
      </div>
      <div className="top-actions">
        {snap.aiMode === 'offline' && <span className="offline-chip" title="서버 없이 기본 대사로 진행 중">기본 대사</span>}
        <button className="icon-btn" onClick={onRules} aria-label="게임 방법" title="게임 방법">
          ?
        </button>
        <MuteButton />
        <button className="icon-btn" onClick={onExit} aria-label="나가기" title="로비로">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
    </header>
  );
}

// ───────────── 팀원 사원증 ─────────────

function TeamBadge({ snap, seat }: { snap: Snapshot; seat: number }) {
  const g = snap.game;
  const p = g.players[seat];
  const char = p.charId ? CHARACTER_BY_ID[p.charId] : null;
  const turn = g.phase === 'prep' && g.turn === seat && !p.away;
  const state = p.out ? 'out' : p.away ? 'away' : turn ? 'turn' : '';
  const busy = snap.peeking === seat ? '제보 확인 중' : snap.thinking === seat ? '입력 중' : null;
  return (
    <div className={`team-badge ${state}`} style={css({ '--accent': colorOf(snap, seat) })} data-anchor={`seat-${seat}`}>
      <span className="tb-strap" aria-hidden />
      <span className="tb-face">
        <Face charId={p.charId} name={p.name} emotion={snap.faces[seat]} />
        {turn && <i className="tb-turn" aria-label="차례" />}
      </span>
      <span className="tb-info">
        <b>
          {p.name}
          <small>{char ? char.rank : p.name === '나' ? '' : '나'}</small>
        </b>
        <Stamps wins={p.wins} fails={p.fails} />
      </span>
      {busy && (
        <span className="tb-busy">
          {busy}
          <i />
          <i />
          <i />
        </span>
      )}
      {p.out ? <span className="tb-stamp out">시말서</span> : p.away ? <span className="tb-stamp">반차</span> : null}
    </div>
  );
}

// ───────────── 순환 노선도 ─────────────

function RouteLoop({
  snap,
  controller,
  myTurn,
  focusRoute,
  focusCommuter,
}: {
  snap: Snapshot;
  controller: GameController;
  myTurn: boolean;
  focusRoute: string;
  focusCommuter: string;
}) {
  const g = snap.game;
  const narrow = useNarrow();
  const cell = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = cell.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setBox({ w: entry.contentRect.width, h: entry.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // 넓은 화면에서는 남는 자리에 맞춰 순환선의 비율을 정한다
  const aspect = narrow ? 1.22 : box.h > 0 ? Math.round(Math.max(1.2, Math.min(2.6, box.w / box.h)) * 20) / 20 : 1.65;
  // 순환선이 작아지면 가운데 계기와 역 표지도 같이 줄인다
  const loopW = narrow || !box.h ? 0 : Math.min(box.w, box.h * aspect);
  const coreScale = loopW ? Math.max(0.6, Math.min(1.25, loopW / 580)) : 1;
  const tag = loopW ? Math.round(Math.max(32, Math.min(52, loopW / 13))) : 36;
  const points = useMemo(() => loopPoints(SLOTS + 1, aspect), [aspect]);
  const path = useMemo(() => loopPath(aspect), [aspect]);
  const stamina = startingStamina(g.gear);
  const slack = startingSlack(g.gear);
  const canDraw = myTurn && !g.pending && g.deck.length > 0;
  const filled = g.route.length;
  // 지금까지 올라온 칸까지만 굵은 초록으로 칠한다
  const progress = filled === 0 ? 0 : (filled - 0.5) / (SLOTS + 1);

  return (
    <div className="loop-cell" ref={cell}>
    <div
      className={`loop ${focusRoute}`}
      style={css({ '--aspect': aspect, '--cell-h': `${box.h}px`, '--core-scale': coreScale, '--tag': `${tag}px` })}
    >
      <svg className="loop-svg" viewBox={`0 0 ${aspect * 100} 100`} aria-hidden>
        <path d={path} className="loop-rail" />
        <path d={path} className={`loop-line ${filled === 0 ? 'none' : ''}`} pathLength={1} style={{ strokeDasharray: `${progress} 1` }} />
      </svg>
      {points.map((pt, i) => {
        const pos = css({ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` });
        if (i === SLOTS) {
          return (
            <div key="office" className="slot office" style={pos}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden>
                <path d="M4 21V5a2 2 0 012-2h8a2 2 0 012 2v4h2a2 2 0 012 2v10h-6v-4h-4v4H4zm4-14v2h2V7H8zm4 0v2h2V7h-2zm-4 4v2h2v-2H8zm4 0v2h2v-2h-2z" />
              </svg>
              <em>회사 09:00</em>
            </div>
          );
        }
        if (i >= filled) {
          return <div key={i} className={`slot empty ${i === filled ? 'next' : ''}`} style={pos} data-anchor={`slot-${i}`} />;
        }
        const by = g.routeBy[i];
        const mine = by === snap.human;
        const card = g.route[i];
        return (
          <div
            key={i}
            className={`slot tag ${mine ? 'mine' : ''} ${i === filled - 1 ? 'fresh' : ''}`}
            style={{ ...pos, ...css({ '--accent': colorOf(snap, by) }) }}
            data-anchor={`slot-${i}`}
            title={mine ? `내가 올린 제보: ${THREATS[card].name}` : `${g.players[by].name}의 제보 (내용 모름)`}
          >
            {mine ? <img src={img.threat(card)} alt={THREATS[card].name} /> : <Face charId={g.players[by].charId} name={g.players[by].name} face="base" />}
            <b>{mine ? THREATS[card].short : '?'}</b>
            <i className="slot-no">{i + 1}</i>
          </div>
        );
      })}

      <div className={`core ${focusCommuter}`}>
        <button
          className={`deck ${canDraw ? 'live' : ''}`}
          data-anchor="deck"
          onClick={() => controller.humanDraw()}
          disabled={!canDraw}
          aria-label={`제보함 ${g.deck.length}장`}
        >
          <span className="deck-stack" aria-hidden>
            {Array.from({ length: Math.min(5, g.deck.length) }, (_, i) => (
              <i key={i} style={{ transform: `translate(${i * 2}px, ${-i * 3}px) rotate(${(i % 3) - 1}deg)` }} />
            ))}
          </span>
          <b>
            <Rolling value={g.deck.length} />
          </b>
          <span>제보함</span>
        </button>
        <div className="commuter">
          <span className="commuter-label">공용 출근러</span>
          <div className="gauges">
            <div className="gauge stamina">
              <em>기력</em>
              <b>
                <Rolling value={stamina} />
              </b>
              <span className="pips">
                {Array.from({ length: 5 }, (_, i) => (
                  <i key={i} className={i < stamina ? 'on' : ''} />
                ))}
              </span>
            </div>
            <div className="gauge slack">
              <em>여유 시간</em>
              <b>
                <Rolling value={slack} />
                <small>분</small>
              </b>
              <span className="eta">도착 예정 {clock(DEADLINE_MIN - slack)}</span>
            </div>
          </div>
          <span className="commuter-hint">
            노선 <Rolling value={filled} />역 · 인파는 기력, 지연은 시간
          </span>
        </div>
      </div>
    </div>
    </div>
  );
}

// ───────────── 출근 가방 ─────────────

function Bag({
  snap,
  controller,
  myTurn,
  coach,
  focused,
}: {
  snap: Snapshot;
  controller: GameController;
  myTurn: boolean;
  coach: Coach | null;
  focused: string;
}) {
  const g = snap.game;
  const [sel, setSel] = useState<GearId | null>(null);
  const armed = Boolean(myTurn && g.pending);
  useEffect(() => {
    if (!armed) setSel(null);
  }, [armed]);
  const selected = sel && g.gear.includes(sel) ? sel : null;

  return (
    <div className={`bag ${armed ? 'armed' : ''} ${focused}`} data-anchor="bag">
      <img className="bag-photo" src={img.bg('bag')} alt="" draggable={false} />
      <div className="bag-head">
        <b>출근 가방</b>
        <span>{armed ? '뺄 준비물을 고르면 제보를 묻습니다' : `준비물 ${g.gear.length}/6`}</span>
      </div>
      <div className="bag-grid">
        {GEAR_ORDER.map((id) => {
          const has = g.gear.includes(id);
          const removed = g.removed.find((r) => r.gear === id);
          const target = coach?.expect === 'drop' && coach.gear === id && armed;
          return (
            <button
              key={id}
              className={`gear ${has ? '' : 'gone'} ${selected === id ? 'sel' : ''} ${target ? 'target' : ''}`}
              data-anchor={`gear-${id}`}
              onClick={() => {
                if (!has) return;
                play('click');
                setSel(selected === id ? null : id);
              }}
              aria-pressed={selected === id}
              aria-label={`${GEARS[id].name}: ${GEARS[id].desc}${has ? '' : ' (빠짐)'}`}
            >
              <img src={img.gear(id)} alt="" draggable={false} />
              <b>{GEARS[id].short}</b>
              {removed && <em style={css({ '--accent': colorOf(snap, removed.by) })}>{snap.game.players[removed.by].name} 뺌</em>}
            </button>
          );
        })}
      </div>
      {selected && (
        <div className="gear-detail" key={selected}>
          <img src={img.gear(selected)} alt="" />
          <div>
            <b>{GEARS[selected].name}</b>
            <span>{GEARS[selected].desc}</span>
          </div>
          {armed && (
            <button
              className="btn danger"
              disabled={!controller.canDrop(selected)}
              onClick={() => {
                const c = centerOf(document.querySelector(`[data-anchor="gear-${selected}"]`));
                if (selected === 'coffee') burst('ice', c.x, c.y, 14);
                controller.humanDrop(selected);
              }}
            >
              빼고 제보 묻기
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ───────────── 내 행동 ─────────────

function OddsMeter({ odds }: { odds: number }) {
  const pct = Math.round(odds * 100);
  const mood = pct >= 65 ? 'odds-good' : pct >= 40 ? 'odds-mid' : 'odds-bad';
  return (
    <div className={`odds ${mood}`} aria-label={`정시 도착 예감 ${pct}%`}>
      <span className="odds-label">
        정시 도착 예감
        <b>
          <Rolling value={pct} />%
        </b>
      </span>
      <span className="odds-rail">
        <i className="odds-fill" style={{ width: `${pct}%` }} />
        <i className="odds-train" style={{ left: `${pct}%` }} />
      </span>
    </div>
  );
}

function ActionBar({
  snap,
  controller,
  myTurn,
  tutorial,
  meAway,
}: {
  snap: Snapshot;
  controller: GameController;
  myTurn: boolean;
  tutorial: boolean;
  meAway: boolean;
}) {
  const g = snap.game;
  const turnPlayer = g.players[g.turn];
  let status: string;
  if (g.phase === 'gameOver') status = '게임이 끝났습니다.';
  else if (g.phase === 'commute') status = '출근길이 시작됩니다…';
  else if (myTurn) status = g.route.length === 0 ? '첫 차례입니다. 빈 노선에서는 버티는 게 이득이에요.' : '내 차례 — 제보를 확인하거나, 반차를 쓰세요.';
  else if (meAway) status = `반차 중 · ${turnPlayer.name}의 차례를 구경합니다.`;
  else status = `${turnPlayer.name}의 차례…`;
  return (
    <div className="action-bar" data-anchor="my-zone">
      <OddsMeter odds={snap.odds} />
      <p className={`status ${myTurn ? 'mine' : ''}`}>{status}</p>
      <div className="action-buttons">
        <button className="btn ghost leave" disabled={!myTurn || tutorial} onClick={() => controller.humanLeave()}>
          <small>이번 판 빠지기</small>
          저 내일 반차 쓸게요
        </button>
        <button className="btn primary big draw" disabled={!myTurn || g.deck.length === 0} onClick={() => controller.humanDraw()}>
          <small>한 장 보기</small>
          제보 확인
        </button>
      </div>
    </div>
  );
}

function DrawnCard({ snap, controller, coach }: { snap: Snapshot; controller: GameController; coach: Coach | null }) {
  const card = snap.game.pending!;
  const t = THREATS[card];
  const lockAdd = coach !== null && coach.expect !== 'add';
  return (
    <div className="drawn" data-kind={t.kind} data-anchor="my-zone">
      <div className="drawn-card" data-anchor="drawn">
        <img src={img.threat(card)} alt="" draggable={false} />
        <span className="drawn-flag">나만 본 제보</span>
      </div>
      <div className="drawn-body">
        <span className="kind-chip" data-kind={t.kind}>
          {kindLabel(card)}
        </span>
        <h3>
          <Kinetic text={t.name} step={28} />
        </h3>
        <b className="drawn-effect">{threatEffect(card)}</b>
        <p>{t.desc}</p>
      </div>
      <div className="drawn-actions">
        <button className="btn primary big" disabled={lockAdd} onClick={() => controller.humanAdd()}>
          <small>출근길이 험해진다</small>
          노선에 올리기
        </button>
        <span className="drawn-or">
          또는 <b>가방</b>에서 준비물을 골라 빼면서 묻기
        </span>
      </div>
    </div>
  );
}

// ───────────── 단톡방 ─────────────

function ChatPeek({ snap, onOpen }: { snap: Snapshot; onOpen: () => void }) {
  const last = [...snap.chat].reverse().find((m) => m.seat >= 0);
  if (!last) {
    return (
      <button className="chat-peek quiet" onClick={onOpen}>
        <span>단톡방이 아직 조용합니다 · 눌러서 열기</span>
      </button>
    );
  }
  const p = snap.game.players[last.seat];
  return (
    <button className="chat-peek" key={last.id} onClick={onOpen} style={css({ '--accent': colorOf(snap, last.seat) })}>
      <Face charId={p.charId} name={p.name} emotion={last.emotion} />
      <span>
        <b>{last.name}</b>
        {last.text}
      </span>
    </button>
  );
}

function Chat({ snap, controller, focused, onClose }: { snap: Snapshot; controller: GameController; focused: string; onClose: () => void }) {
  const [text, setText] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const count = snap.chat.length;
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [count, snap.thinking]);
  const g = snap.game;
  const typing = snap.thinking !== null && g.players[snap.thinking]?.charId ? g.players[snap.thinking] : null;

  const send = () => {
    if (!text.trim()) return;
    controller.sendChat(text);
    setText('');
  };

  return (
    <aside className={`chat ${focused}`} aria-label="단톡방">
      <header className="chat-head">
        <span className="chat-avatars" aria-hidden>
          {g.players
            .filter((p) => p.charId)
            .slice(0, 3)
            .map((p) => (
              <img key={p.charId} src={img.char(p.charId!)} alt="" />
            ))}
        </span>
        <div>
          <b>순환상사 기획팀</b>
          <span>{g.players.length}명 · 내일 발표자 정하는 방</span>
        </div>
        <button className="icon-btn chat-close" onClick={onClose} aria-label="단톡방 닫기">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
      </header>
      <div className="chat-list" ref={list}>
        {snap.chat.map((m) => {
          if (m.seat < 0) {
            return (
              <p key={m.id} className="chat-system">
                {m.text}
              </p>
            );
          }
          const p = g.players[m.seat];
          const mine = m.seat === snap.human;
          return (
            <div key={m.id} className={`chat-row ${mine ? 'mine' : ''}`} style={css({ '--accent': colorOf(snap, m.seat) })}>
              {!mine && <Face charId={p.charId} name={p.name} face={faceOf(m.emotion)} />}
              <div className="chat-col">
                {!mine && (
                  <span className="chat-name">
                    {m.name}
                    {p.charId && <small>{CHARACTER_BY_ID[p.charId].rank}</small>}
                  </span>
                )}
                <div className="chat-line">
                  <p className="bubble">{m.text}</p>
                  {m.unread > 0 && <i className="unread">{m.unread}</i>}
                </div>
              </div>
            </div>
          );
        })}
        {typing && (
          <div className="chat-row typing" style={css({ '--accent': colorOf(snap, snap.thinking!) })}>
            <Face charId={typing.charId} name={typing.name} />
            <p className="bubble dots">
              <i />
              <i />
              <i />
            </p>
          </div>
        )}
      </div>
      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={200}
          placeholder="떠보기, 허세, 변명… 한마디"
          aria-label="단톡 메시지"
        />
        <button className="btn primary" type="submit" disabled={!text.trim()}>
          전송
        </button>
      </form>
    </aside>
  );
}

// ───────────── 배너와 결과 ─────────────

function RoundBanner({ snap, tutorial }: { snap: Snapshot; tutorial: boolean }) {
  const [shown, setShown] = useState<{ id: number; round: number; first: string } | null>(null);
  const fx = snap.fx;
  useEffect(() => {
    if (!fx || fx.kind !== 'round') return;
    const g = snap.game;
    const banner = { id: fx.id, round: g.round, first: g.players[fx.seat].name };
    // 스크린도어가 다 열린 뒤에 띄운다
    const show = setTimeout(() => {
      setShown(banner);
      play('slam');
    }, 750);
    const hide = setTimeout(() => setShown(null), 750 + (reducedMotion() ? 900 : 1900));
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
    // 새 판 신호가 올 때만 띄운다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fx?.id]);
  if (!shown) return null;
  return (
    <div className="banner round-banner" key={shown.id} role="status">
      <div className="banner-strip">
        <LineBadge size={44} />
        <div>
          <Kinetic text={tutorial ? '연습 판' : `${shown.round}번째 판`} className="banner-title" step={60} />
          <span className="banner-sub">전날 밤 22:40 · {shown.first}부터 · 내일 발표자를 정합니다</span>
        </div>
      </div>
    </div>
  );
}

function GameOver({ snap, onRestart, onExit }: { snap: Snapshot; onRestart: () => void; onExit: () => void }) {
  const g = snap.game;
  const winner = g.players[g.winner!];
  const iWon = g.winner === snap.human;
  const char = winner.charId ? CHARACTER_BY_ID[winner.charId] : null;
  useEffect(() => {
    const t = setTimeout(() => {
      burst('confetti', window.innerWidth * 0.3, window.innerHeight * 0.75, 50);
      burst('confetti', window.innerWidth * 0.7, window.innerHeight * 0.75, 50);
    }, 350);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="veil over-veil">
      <div className="over" style={css({ '--accent': colorOf(snap, g.winner!) })}>
        <img className="over-bg" src={img.bg('office')} alt="" />
        <span className="over-tag">순환상사 사내 게시판</span>
        <Kinetic text="이달의 우수사원" className="over-title" step={70} />
        <div className="over-winner">
          <Face charId={winner.charId} name={winner.name} face="smug" />
          <div>
            <b>
              {winner.name}
              {char && <small>{char.rank}</small>}
            </b>
            <span>{iWon ? '지옥철을 두 번 뚫었습니다. 발표도 잘하실 거예요.' : char ? char.lines.win[0] : ''}</span>
          </div>
        </div>
        <ul className="over-table">
          {g.players.map((p, i) => (
            <li key={i} className={p.out ? 'out' : ''}>
              <span>{p.name}</span>
              <Stamps wins={p.wins} fails={p.fails} />
              <em>{i === g.winner ? '우수사원' : p.out ? '시말서' : '출근 중'}</em>
            </li>
          ))}
        </ul>
        <div className="over-buttons">
          <button className="btn primary big" onClick={onRestart}>
            한 판 더
          </button>
          <button className="btn ghost" onClick={onExit}>
            로비로
          </button>
        </div>
      </div>
    </div>
  );
}

function TutorialDone({ onExit, onRestart }: { onExit: () => void; onRestart: () => void }) {
  return (
    <Modal label="튜토리얼 완료" className="welcome" onClose={() => {}}>
      <div className="welcome-head">
        <img src={img.char(TUTORIAL_GUIDE, 'smug')} alt="" />
        <div>
          <b>나보람 주임</b>
          <span>출근 과외 수료</span>
        </div>
      </div>
      <p className="welcome-bubble">
        완벽해용! 이제 진짜 단톡방에서 붙어 봐요. 본 게임에서는 다들 거짓말도 하고, 일부러 센 제보를 올리고 반차 쓰기도 하니까 조심하세요 ㅋㅋ
      </p>
      <div className="welcome-buttons">
        <button className="btn primary big" onClick={onExit}>
          동료 고르러 가기
        </button>
        <button className="btn ghost" onClick={onRestart}>
          연습 한 번 더
        </button>
      </div>
    </Modal>
  );
}
