import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { GameController, type Snapshot } from '../game/controller.ts';
import { play, unlockAudio } from '../game/sound.ts';
import { coachFor, type Coach, type CoachFocus } from '../game/tutorial.ts';
import { CHARACTER_BY_ID, TUTORIAL_GUIDE, faceOf } from '../shared/characters.ts';
import type { Seat } from '../shared/engine.ts';
import { GEARS, GEAR_ORDER, THREATS, startingMental, type GearId } from '../shared/rules.ts';
import { CoachCard, Face, MuteButton, RulesModal, StampSlots, img, periodLabel, powerLabel } from './Bits.tsx';
import ExamHall from './ExamHall.tsx';

interface Props {
  seats: Seat[];
  tutorial: boolean;
  onRestart: () => void;
  onExit: () => void;
}

export default function GameScreen({ seats, tutorial, onRestart, onExit }: Props) {
  const controller = useMemo(() => new GameController(seats, { tutorial }), [seats, tutorial]);
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const [rules, setRules] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);

  useEffect(() => {
    controller.start();
    return () => controller.dispose();
  }, [controller]);

  const g = snap.game;
  const myTurn = controller.canAct();
  const examForCoach =
    snap.exam && g.exam ? { ...snap.exam, events: g.exam.events, success: g.exam.success } : null;
  const coach = tutorial && !snap.tutorialDone ? coachFor(snap.tutorialStep, examForCoach, myTurn) : null;
  const focus = (key: CoachFocus) => (coach?.focus === key ? 'focus' : '');
  const me = g.players[snap.human];

  return (
    <div className={`game ${chatOpen ? 'chat-open' : ''}`} onPointerDown={unlockAudio}>
      <main className="desk" style={{ backgroundImage: `url(${img.bg('desk')})` }}>
        <div className="lamp-glow" />
        <div className="grain" />
        <div className="desk-inner">
          <header className="desk-top">
            <div className="round-chip">
              <b>{tutorial ? '연습 판' : `${g.round}번째 판`}</b>
              <span>수능 D-1 · 밤</span>
            </div>
            <div className="top-actions">
              <button className="icon-btn" onClick={() => setRules(true)} aria-label="게임 방법" title="게임 방법">
                ?
              </button>
              <MuteButton />
              <button className="icon-btn" onClick={onExit} aria-label="나가기" title="로비로">
                ✕
              </button>
            </div>
          </header>

          {coach && <CoachCard coach={coach} onNext={() => controller.coachNext()} />}

          <section className={`friends ${focus('friends')}`} aria-label="참가자">
            {g.players.map((p, seat) => (
              <MiniTicket key={seat} snap={snap} seat={seat} />
            ))}
          </section>

          <section className="table">
            <div className={`piles ${focus('piles')}`}>
              <div className="pile deck-pile" aria-label={`예상 문제 ${g.deck.length}장`}>
                <div className="index-cards">
                  {Array.from({ length: Math.min(6, g.deck.length) }, (_, i) => (
                    <i key={i} style={{ transform: `translate(${i * 1.5}px, ${-i * 2}px) rotate(${(i % 3) - 1}deg)` }} />
                  ))}
                </div>
                <b>{g.deck.length}</b>
                <span>예상 문제</span>
              </div>
              <div className="pile paper-pile" aria-label={`시험지 ${g.paper.length}문항`}>
                <div className="paper-stack">
                  {g.paper.map((_, i) => (
                    <i
                      key={i}
                      style={{
                        transform: `translate(${(i % 2) * 2}px, ${-i * 3}px) rotate(${((i * 37) % 7) - 3}deg)`,
                        ['--by' as string]: colorOf(snap, g.paperBy[i]),
                      }}
                    />
                  ))}
                  <div className="paper-top">
                    <em>내일의 시험지</em>
                    <span>제 1~4 교시</span>
                  </div>
                </div>
                <b>{g.paper.length}</b>
                <span>문항</span>
              </div>
            </div>

            <div className={`student ${focus('student')}`}>
              <div className="student-card">
                <span className="student-label">공용 수험생</span>
                <div className="mental-num">
                  <em>멘탈</em>
                  <b>{startingMental(g.gear)}</b>
                </div>
                <span className="student-hint">기본 3 · 쉬는 시간 +1</span>
              </div>
              <GearShelf snap={snap} controller={controller} myTurn={myTurn} coach={coach} focused={focus('gear')} />
            </div>
          </section>

          <section className={`my-zone ${focus('actions')}`} aria-label="내 행동">
            {snap.game.pending && myTurn ? (
              <DrawnSlip snap={snap} controller={controller} coach={coach} />
            ) : (
              <ActionBar snap={snap} controller={controller} myTurn={myTurn} tutorial={tutorial} meAsleep={me.asleep} />
            )}
          </section>
        </div>
      </main>

      <Phone snap={snap} controller={controller} focused={focus('chat')} onClose={() => setChatOpen(false)} />
      <button className="chat-fab" onClick={() => setChatOpen((v) => !v)} aria-label="단톡방 열기">
        💬 <span>{snap.chat.filter((m) => m.seat >= 0).length}</span>
      </button>

      {snap.exam && g.exam && (
        <ExamHall
          snap={snap}
          coach={coach}
          onAdvance={() => controller.advance()}
          onCoachNext={() => controller.coachNext()}
        />
      )}

      {g.phase === 'gameOver' && !snap.exam && <GameOver snap={snap} onRestart={onRestart} onExit={onExit} />}
      {snap.tutorialDone && <TutorialDone onExit={onExit} onRestart={onRestart} />}
      {rules && <RulesModal onClose={() => setRules(false)} />}
    </div>
  );
}

function colorOf(snap: Snapshot, seat: number): string {
  const p = snap.game.players[seat];
  return p?.charId ? CHARACTER_BY_ID[p.charId].color : '#f2c27a';
}

function MiniTicket({ snap, seat }: { snap: Snapshot; seat: number }) {
  const g = snap.game;
  const p = g.players[seat];
  const isTurn = g.phase === 'night' && g.turn === seat && !p.asleep;
  const char = p.charId ? CHARACTER_BY_ID[p.charId] : null;
  const status = p.out ? '재수 확정' : p.asleep ? '💤 잠' : snap.peeking === seat ? '문제 보는 중…' : snap.thinking === seat ? '입력 중…' : isTurn ? '차례' : '깨어 있음';
  return (
    <div
      className={`mini-ticket ${isTurn ? 'turn' : ''} ${p.asleep ? 'asleep' : ''} ${p.out ? 'out' : ''} ${seat === snap.human ? 'mine' : ''}`}
      style={{ ['--accent' as string]: colorOf(snap, seat) }}
    >
      <Face charId={p.charId} name={p.name} emotion={snap.faces[seat]} className="mini-photo" />
      <div className="mini-info">
        <b>
          {p.name}
          {seat === snap.human && <small> (나)</small>}
        </b>
        <span className="mini-title">{char ? char.title : '오늘 밤의 주인공'}</span>
        <span className={`mini-status ${snap.thinking === seat ? 'typing' : ''}`}>{status}</span>
        <StampSlots passes={p.passes} fails={p.fails} />
      </div>
    </div>
  );
}

function GearShelf({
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
  const choosing = myTurn && g.pending !== null;
  return (
    <div className={`gear-shelf ${choosing ? 'choosing' : ''} ${focused}`}>
      {GEAR_ORDER.map((id) => {
        const present = g.gear.includes(id);
        const removed = g.removed.find((r) => r.gear === id);
        const allowed = !coach || coach.expect !== 'drop' || coach.gear === id;
        const hinted = coach?.expect === 'drop' && coach.gear === id;
        return (
          <button
            key={id}
            className={`gear ${present ? '' : 'gone'} ${hinted ? 'hint' : ''}`}
            disabled={!present || !choosing || !allowed}
            onClick={() => controller.humanDrop(id)}
            title={`${GEARS[id].name} — ${GEARS[id].desc}`}
          >
            <img src={img.gear(id)} alt="" draggable={false} />
            <b>{GEARS[id].short}</b>
            <span>{present ? GEARS[id].desc : `${g.players[removed!.by].name}이(가) 가방에서 뺌`}</span>
          </button>
        );
      })}
    </div>
  );
}

function ActionBar({
  snap,
  controller,
  myTurn,
  tutorial,
  meAsleep,
}: {
  snap: Snapshot;
  controller: GameController;
  myTurn: boolean;
  tutorial: boolean;
  meAsleep: boolean;
}) {
  const g = snap.game;
  const pct = Math.round(snap.odds * 100);
  const waitingName = g.phase === 'night' ? g.players[g.turn].name : '';
  return (
    <div className="action-bar">
      <div className="hunch" title="지금 실전을 치르면 통과할 가능성을 어림한 값">
        <span>합격 예감</span>
        <div className="pencil-meter">
          <i style={{ width: `${pct}%` }} className={pct < 35 ? 'low' : pct < 60 ? 'mid' : ''} />
        </div>
        <b>{g.paper.length === 0 ? '—' : `${pct}%`}</b>
      </div>
      {meAsleep ? (
        <p className="waiting">{snap.game.players[snap.human].out ? '재수 확정… 남은 친구들을 지켜보는 중' : '💤 먼저 잤습니다. 친구들의 밤을 지켜보는 중'}</p>
      ) : myTurn ? (
        <div className="actions">
          <button className="btn lamp big" onClick={() => controller.humanDraw()} disabled={g.deck.length === 0}>
            예상 문제 뽑기
          </button>
          <button
            className="btn ghost big"
            onClick={() => {
              play('click');
              controller.humanSleep();
            }}
            disabled={tutorial}
          >
            먼저 잘게 💤
          </button>
        </div>
      ) : (
        <p className="waiting">{waitingName ? `${waitingName}의 차례…` : ''}</p>
      )}
    </div>
  );
}

function DrawnSlip({ snap, controller, coach }: { snap: Snapshot; controller: GameController; coach: Coach | null }) {
  const card = snap.game.pending!;
  const t = THREATS[card];
  const canAdd = !coach || coach.expect === 'add';
  return (
    <div className="drawn-slip" role="dialog" aria-label="뽑은 예상 문제">
      <div className="slip-paper">
        <div className="slip-head">
          <span>예상 문제 · 나만 보는 중</span>
          <em>{periodLabel(card)}</em>
        </div>
        <div className="slip-body">
          <img src={img.threat(card)} alt="" />
          <div>
            <h3>{t.name}</h3>
            <b className={`power p${Math.max(0, t.power)}`}>{powerLabel(card)}</b>
            <p>{t.desc}</p>
          </div>
        </div>
      </div>
      <div className="slip-actions">
        <button className="btn lamp big" onClick={() => controller.humanAdd()} disabled={!canAdd}>
          시험지에 넣기
        </button>
        <p className="slip-or">또는 위 준비물 하나를 눌러 <b>가방에서 빼면서 버리기</b></p>
        <div className="drop-chips">
          {snap.game.gear.map((id: GearId) => {
            const allowed = !coach || (coach.expect === 'drop' && coach.gear === id);
            return (
              <button key={id} className="chip" disabled={!allowed} onClick={() => controller.humanDrop(id)}>
                {GEARS[id].short} 빼기
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Phone({
  snap,
  controller,
  focused,
  onClose,
}: {
  snap: Snapshot;
  controller: GameController;
  focused: string;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const g = snap.game;
  const awake = g.players.filter((p) => !p.asleep).length;

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [snap.chat.length, snap.thinking]);

  const send = () => {
    if (!text.trim()) return;
    controller.sendChat(text);
    setText('');
  };

  const typing = snap.thinking !== null ? g.players[snap.thinking] : null;

  return (
    <aside className={`phone ${focused}`} aria-label="단톡방">
      <div className="phone-frame">
        <div className="phone-status">
          <span>23:41</span>
          <i className="notch" />
          <span>▮▮▮ 82%</span>
        </div>
        <header className="phone-head">
          <button className="phone-back" onClick={onClose} aria-label="단톡방 닫기">
            ‹
          </button>
          <div>
            <b>3학년 2반 D-1 🔥</b>
            <span>
              {g.players.length}명 · 깨어 있음 {awake}
            </span>
          </div>
          {snap.aiMode === 'offline' && <em className="offline" title="AI 서버에 연결되지 않아 기본 대사를 씁니다">오프라인</em>}
        </header>
        <div className="phone-list" ref={listRef}>
          <div className="day-divider">11월 셋째 주 수요일</div>
          {snap.chat.map((m) => {
            if (m.seat < 0) {
              return (
                <div key={m.id} className="sys">
                  {m.text}
                </div>
              );
            }
            const p = g.players[m.seat];
            const mine = m.seat === snap.human;
            const char = p.charId ? CHARACTER_BY_ID[p.charId] : null;
            return (
              <div key={m.id} className={`msg ${mine ? 'mine' : ''}`}>
                {!mine && <Face charId={p.charId} name={p.name} face={faceOf(m.emotion)} className="msg-face" />}
                <div className="msg-col">
                  {!mine && <span className="msg-name">{char?.nick ?? p.name}</span>}
                  <div className="msg-row">
                    <p className="bubble">{m.text}</p>
                    {m.unread > 0 && <span className="unread">{m.unread}</span>}
                  </div>
                </div>
              </div>
            );
          })}
          {typing && typing.charId && (
            <div className="msg typing-row">
              <Face charId={typing.charId} name={typing.name} className="msg-face" />
              <p className="bubble dots">
                <i />
                <i />
                <i />
              </p>
            </div>
          )}
        </div>
        <form
          className="phone-input"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="떠보기, 허세, 겁주기…"
            maxLength={120}
            aria-label="메시지 입력"
          />
          <button type="submit" disabled={!text.trim()}>
            전송
          </button>
        </form>
      </div>
    </aside>
  );
}

function GameOver({ snap, onRestart, onExit }: { snap: Snapshot; onRestart: () => void; onExit: () => void }) {
  const g = snap.game;
  const winner = g.players[g.winner!];
  const iWon = g.winner === snap.human;
  const ranking = g.players
    .map((p, i) => ({ p, i }))
    .sort((a, b) => b.p.passes - a.p.passes || a.p.fails - b.p.fails);
  return (
    <div className="veil morning" style={{ backgroundImage: `url(${img.bg('gate')})` }}>
      <div className="notice paper-sheet" role="dialog" aria-label="최종 결과">
        <span className="notice-tag">최종 결과 통지</span>
        <h2>{iWon ? '수능 대박!' : `${winner.name}의 수능 대박`}</h2>
        <div className="notice-hero">
          <Face charId={winner.charId} name={winner.name} face="smug" className="notice-face" />
          <span className="big-stamp pass">
            수능
            <br />
            대박
          </span>
        </div>
        <p className="lead">
          {iWon
            ? '끝까지 버틴 멘탈이 결국 해냈습니다. 이제 진짜 자러 가요.'
            : g.players[snap.human].out
              ? '재수 확정… 하지만 이건 연습이었으니까. 다시 한 판?'
              : '아쉽게도 합격 도장이 모자랐어요.'}
        </p>
        <ol className="standings">
          {ranking.map(({ p, i }) => (
            <li key={i} className={p.out ? 'out' : ''}>
              <Face charId={p.charId} name={p.name} face={i === g.winner ? 'smug' : p.out ? 'panic' : 'base'} className="standing-face" />
              <b>{p.name}</b>
              <StampSlots passes={p.passes} fails={p.fails} />
              {p.out && <em>재수 확정</em>}
            </li>
          ))}
        </ol>
        <div className="notice-buttons">
          <button className="btn lamp big" onClick={onRestart}>
            같은 친구들과 한 판 더
          </button>
          <button className="btn ink" onClick={onExit}>
            친구 다시 고르기
          </button>
        </div>
      </div>
    </div>
  );
}

function TutorialDone({ onExit, onRestart }: { onExit: () => void; onRestart: () => void }) {
  return (
    <div className="veil">
      <div className="notice paper-sheet" role="dialog" aria-label="튜토리얼 완료">
        <span className="notice-tag">연습 완료</span>
        <h2>이제 실전이야!</h2>
        <div className="notice-hero">
          <img className="notice-face" src={img.char(TUTORIAL_GUIDE, 'smug')} alt="" />
          <span className="big-stamp pass">
            참
            <br />
            잘함
          </span>
        </div>
        <ul className="recap">
          <li>센 문제는 준비물을 빼면서 버리고, 약한 문제는 시험지에 넣는다.</li>
          <li>실전은 1→4교시 순서. 쉬는 시간마다 멘탈 +1, 도시락은 점심에 +3.</li>
          <li>친구 말은 반쯤만 믿을 것. 합격 예감이 낮아지면 먼저 자자.</li>
        </ul>
        <div className="notice-buttons">
          <button className="btn lamp big" onClick={onExit}>
            친구 고르러 가기
          </button>
          <button className="btn ink" onClick={onRestart}>
            한 번 더 연습
          </button>
        </div>
      </div>
    </div>
  );
}
