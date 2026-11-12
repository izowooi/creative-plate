import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { GameController, roundName, type Snapshot, type TableFx } from '../game/controller.ts';
import { demoController } from '../game/demo.ts';
import { play, unlockAudio } from '../game/sound.ts';
import { coachFor, type Coach, type CoachFocus } from '../game/tutorial.ts';
import { CHARACTER_BY_ID } from '../shared/characters.ts';
import { canBurn, type Seat } from '../shared/engine.ts';
import { ARTS, ART_ORDER, FOES, startingHp, type ArtId } from '../shared/rules.ts';
import { CoachCard, Kinetic, MuteButton, Portrait, RollingNumber, RulesModal, TagChips, img, powerLabel } from './Bits.tsx';
import { burstAt, reducedMotion, setAmbient } from './Particles.tsx';
import RaidStage from './RaidStage.tsx';

interface Props {
  seats: Seat[];
  tutorial: boolean;
  demo: string | null;
  onRestart: () => void;
  onExit: () => void;
}

/** CSS의 --spring 과 같은 곡선. 날아가는 패도 같은 탄성으로 움직인다 */
const SPRING =
  'linear(0, 0.009, 0.035 2.1%, 0.141 4.4%, 0.723 12.9%, 0.938 16.7%, 1.017, 1.077, 1.121, 1.149 24.3%, 1.159, 1.163, 1.161, 1.154 29.9%, 1.129 32.8%, 1.051 39.6%, 1.017 43.1%, 0.991, 0.977 51%, 0.974 53.8%, 0.975 57.1%, 0.997 69.8%, 1.003 76.9%, 1.004 83.8%, 1)';


function colorOf(snap: Snapshot, seat: number): string {
  const id = snap.game.players[seat]?.charId;
  return id ? CHARACTER_BY_ID[id].color : '#7fa8ff';
}

/** from 한가운데에서 to 한가운데로 패 하나를 포물선으로 날린다 */
function fly(from: Element | null, to: Element | null, cls: string, opts: { duration?: number; spin?: number; fade?: boolean } = {}): Promise<void> {
  if (!from || !to || reducedMotion()) return Promise.resolve();
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const ghost = document.createElement('div');
  ghost.className = `fx-ghost ${cls}`;
  document.body.appendChild(ghost);
  const x0 = a.left + a.width / 2;
  const y0 = a.top + a.height / 2;
  const x1 = b.left + b.width / 2;
  const y1 = b.top + b.height / 2;
  const spin = opts.spin ?? 200;
  const lift = Math.min(140, 40 + Math.hypot(x1 - x0, y1 - y0) * 0.25);
  const anim = ghost.animate(
    [
      { transform: `translate(${x0}px, ${y0}px) translate(-50%, -50%) rotate(0deg) scale(0.6)`, opacity: 0.2 },
      { transform: `translate(${(x0 + x1) / 2}px, ${(y0 + y1) / 2 - lift}px) translate(-50%, -50%) rotate(${spin * 0.6}deg) scale(1.25)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${x1}px, ${y1}px) translate(-50%, -50%) rotate(${spin}deg) scale(${opts.fade ? 0.5 : 0.9})`, opacity: opts.fade ? 0 : 1 },
    ],
    { duration: opts.duration ?? 560, easing: 'cubic-bezier(.3,.9,.4,1)', fill: 'forwards' },
  );
  return anim.finished.then(
    () => ghost.remove(),
    () => ghost.remove(),
  );
}

/** 요소를 한 번 튕긴다 (눌린 뒤 스프링으로 돌아옴) */
function punch(el: Element | null, scale = 1.12): void {
  if (!el || reducedMotion()) return;
  el.animate([{ transform: `scale(${scale})` }, { transform: 'scale(1)' }], { duration: 620, easing: SPRING });
}

export default function GameScreen({ seats, tutorial, demo, onRestart, onExit }: Props) {
  const controller = useMemo(() => (demo ? demoController(demo) : new GameController(seats, { tutorial })), [seats, tutorial, demo]);
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const [rules, setRules] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [banner, setBanner] = useState<{ id: number; round: number; first: string } | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!demo) controller.start();
    return () => controller.dispose();
  }, [controller, demo]);

  const g = snap.game;
  const inRaid = snap.raid !== null;
  useEffect(() => setAmbient(inRaid ? 'embers' : 'petals'), [inRaid]);

  // 잠입에서 객잔으로 돌아올 때도 컷하지 않고 먹 붓질로 넘긴다
  const [wipe, setWipe] = useState(0);
  const wasRaid = useRef(false);
  useEffect(() => {
    if (wasRaid.current && !inRaid) setWipe((n) => n + 1);
    wasRaid.current = inRaid;
  }, [inRaid]);

  // 탁자 위 사건 → 패 날리기·먹물·불티
  const lastFx = useRef(0);
  useEffect(() => {
    const fx = snap.fx;
    if (!fx || fx.id === lastFx.current) return;
    lastFx.current = fx.id;
    runFx(fx, root.current, snap.human);
    if (fx.kind === 'round') {
      setBanner({ id: fx.id, round: g.round, first: g.players[fx.seat].name });
      const timer = setTimeout(() => setBanner((b) => (b?.id === fx.id ? null : b)), 2300);
      return () => clearTimeout(timer);
    }
  }, [snap.fx]); // eslint-disable-line react-hooks/exhaustive-deps

  const myTurn = controller.canAct();
  const raidForCoach = snap.raid && g.raid ? { ...snap.raid, events: g.raid.events, success: g.raid.success } : null;
  const coach = tutorial && !snap.tutorialDone ? coachFor(snap.tutorialStep, raidForCoach, myTurn) : null;
  const focus = (key: CoachFocus) => (coach?.focus === key ? 'focus' : '');
  const pending = g.phase === 'inn' && g.turn === snap.human ? g.pending : null;
  const turnName = g.players[g.turn]?.name ?? '';

  return (
    <div className={`inn ${logOpen ? 'log-open' : ''} ${inRaid ? 'in-raid' : ''}`} ref={root} onPointerDown={unlockAudio}>
      <div className="inn-bg" style={{ backgroundImage: `url(${img.bg('inn')})` }} />
      <div className="candle-glow" />
      <div className="inn-vignette" />

      <div className="inn-layout">
        <header className="topbar">
          <div className="round-chip">
            <b>{tutorial ? '연습 판' : roundName(g.round)}</b>
            <span>객잔 매화루 · 술시</span>
          </div>
          <div className="top-actions">
            <button className="icon-btn log-toggle" onClick={() => setLogOpen((v) => !v)} aria-label="전서구 쪽지" title="전서구 쪽지">
              信
            </button>
            <button className="icon-btn" onClick={() => setRules(true)} aria-label="게임 방법" title="게임 방법">
              ?
            </button>
            <MuteButton />
            <button className="icon-btn" onClick={onExit} aria-label="나가기" title="로비로">
              ✕
            </button>
          </div>
        </header>

        <section className={`seats seats-${g.players.length} ${focus('seats')}`} aria-label="좌중">
          {g.players.map((_, seat) => (
            <SeatCard key={seat} snap={snap} seat={seat} />
          ))}
        </section>

        <div className={`bubble-lane seats-${g.players.length} ${focus('chat')}`} aria-live="polite">
          {g.players.map((_, seat) => {
            const b = snap.bubbles[seat];
            return (
              <div key={seat} className="bubble-slot">
                {b && (
                  <p key={b.id} className={`bubble ${isNewest(snap, b.id) ? 'newest' : ''}`} style={{ ['--aura' as string]: colorOf(snap, seat) } as CSSProperties}>
                    <b>{b.name}</b>
                    {b.text}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {coach && !inRaid && <CoachCard coach={coach} onNext={() => controller.coachNext()} />}

        <section className="board">
          <div className={`map-panel ${focus('piles')}`}>
            <div className="map-art" style={{ backgroundImage: `url(${img.bg('map')})` }} />
            <div className="map-zones" aria-hidden>
              <span>天魔殿</span>
              <span>內院</span>
              <span>外院</span>
            </div>
            <div className="deck" data-fx="deck" aria-label={`남은 밀서 ${g.deck.length}장`}>
              <div className="scroll-stack">
                {Array.from({ length: Math.min(5, g.deck.length) }, (_, i) => (
                  <i key={i} style={{ transform: `translate(${i * 2}px, ${-i * 5}px) rotate(${(i % 3) - 1}deg)` }} />
                ))}
              </div>
              <RollingNumber value={g.deck.length} />
              <span>정탐 밀서</span>
            </div>
            <div className="roster" aria-label={`살생부 ${g.pile.length}장`}>
              <h3>
                <em>殺生簿</em> 살생부 <RollingNumber value={g.pile.length} />
              </h3>
              <ol data-fx="roster">
                {g.pile.map((card, i) => {
                  const mine = g.pileBy[i] === snap.human;
                  return (
                    <li
                      key={i}
                      className={`seal ${mine ? 'mine' : ''}`}
                      style={{ ['--by' as string]: colorOf(snap, g.pileBy[i]), ['--tilt' as string]: `${((i * 37) % 9) - 4}deg` } as CSSProperties}
                      title={mine ? `내가 올린 ${FOES[card].name}` : `${g.players[g.pileBy[i]].name}이(가) 올린 밀서`}
                    >
                      {mine ? <img src={img.foe(card)} alt="" /> : <span>?</span>}
                      {mine && <small>{FOES[card].name}</small>}
                    </li>
                  );
                })}
                {g.pile.length === 0 && <li className="seal-empty">아직 아무도 적히지 않았다</li>}
              </ol>
            </div>
            {pending && <PendingScroll card={pending} />}
          </div>

          <StatusWindow snap={snap} controller={controller} myTurn={myTurn} coach={coach} focusHud={focus('hud')} focusArts={focus('arts')} />
        </section>

        <footer className={`actions ${focus('actions')}`}>
          {g.phase !== 'inn' ? (
            <p className="turn-note">…</p>
          ) : !myTurn ? (
            <p className="turn-note" key={`${g.turn}-${snap.peeking}`}>
              {g.turn === snap.human ? '좌중의 말을 듣는 중…' : snap.peeking === g.turn ? `${turnName}, 밀서를 훑어보는 중…` : `${turnName}의 차례…`}
            </p>
          ) : pending ? (
            <>
              <button className="btn btn-primary" onClick={() => controller.humanAdd()}>
                살생부에 올린다
              </button>
              <p className="turn-hint">{canBurn(pending) ? '또는 무공 패를 골라 내려놓고 이 밀서를 태운다' : '천마의 밀서는 불에 타지 않는다'}</p>
            </>
          ) : (
            <>
              <button className="btn btn-primary" data-fx="draw-btn" onClick={() => controller.humanDraw()}>
                밀서 뽑기
              </button>
              <button className="btn btn-ghost" disabled={tutorial} onClick={() => controller.humanFold()}>
                이만 빠지겠소
              </button>
            </>
          )}
        </footer>
      </div>

      <PigeonLog snap={snap} controller={controller} onClose={() => setLogOpen(false)} />

      {banner && !inRaid && (
        <div className="round-banner" key={banner.id} aria-hidden>
          <i className="banner-ink" />
          <Kinetic className="banner-hanja" text={`第${'一二三四五六七八九十'[banner.round - 1] ?? banner.round}局`} step={110} />
          <Kinetic className="banner-text" text={tutorial ? '연습 판' : roundName(banner.round)} step={60} delay={260} />
          <span className="banner-sub">{banner.first}부터</span>
        </div>
      )}

      {snap.raid && <RaidStage snap={snap} controller={controller} />}

      {coach && inRaid && <CoachCard coach={coach} onNext={() => controller.coachNext()} floating />}

      {snap.tutorialDone && (
        <div className="over">
          <div className="over-card">
            <Kinetic className="over-hanja" text="出師" step={140} />
            <h2>연습 끝. 이제 진짜 강호로.</h2>
            <p>실전에서는 좌중이 훨씬 능청스럽게 허세를 부립니다. 누가 진짜를 말하는지 가려 보세요.</p>
            <div className="over-actions">
              <button className="btn btn-primary" onClick={onExit}>
                객잔으로
              </button>
            </div>
          </div>
        </div>
      )}

      {g.phase === 'gameOver' && g.winner !== null && <GameOver snap={snap} onRestart={onRestart} onExit={onExit} />}
      {rules && <RulesModal onClose={() => setRules(false)} />}
      <div className="ink-open" key={wipe} aria-hidden>
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}

function isNewest(snap: Snapshot, id: number): boolean {
  let newest = 0;
  for (const b of Object.values(snap.bubbles)) if (b && b.id > newest) newest = b.id;
  return newest === id;
}

function runFx(fx: TableFx, root: HTMLElement | null, human: number): void {
  if (!root) return;
  const q = (sel: string) => root.querySelector(sel);
  const seat = q(`[data-seat="${fx.seat}"]`);
  const mine = fx.seat === human;
  if (fx.kind === 'draw') {
    void fly(q('[data-fx="deck"]'), mine ? q('.map-panel') : seat, 'ghost-scroll', { spin: mine ? 12 : 260 });
    punch(q('[data-fx="deck"]'), 0.9);
  } else if (fx.kind === 'add') {
    const roster = q('[data-fx="roster"]');
    const target = roster?.lastElementChild ?? roster;
    void fly(mine ? q('.map-panel') : seat, target, 'ghost-scroll', { spin: -200, duration: 480, fade: true }).then(() => {
      burstAt(target, 'ink', 14, 0.5);
      punch(q('.roster h3'), 1.18);
    });
  } else if (fx.kind === 'drop') {
    const tile = q(`[data-art="${fx.art}"]`);
    burstAt(tile, 'spark', 16, 0.5);
    void fly(tile, seat, 'ghost-tablet', { spin: 540, duration: 620, fade: true });
    void fly(mine ? q('.map-panel') : seat, mine ? q('.map-panel') : seat, 'ghost-burn', { duration: 700, spin: 20, fade: true });
    setTimeout(() => burstAt(mine ? q('.map-panel') : seat, 'ember', 26, 0.8), 240);
    punch(q('.status-window'), 0.97);
  } else if (fx.kind === 'fold') {
    burstAt(seat, 'ink', 10, 0.4);
    punch(seat, 0.9);
  }
}

function SeatCard({ snap, seat }: { snap: Snapshot; seat: number }) {
  const g = snap.game;
  const p = g.players[seat];
  const char = p.charId ? CHARACTER_BY_ID[p.charId] : null;
  const active = g.phase === 'inn' && g.turn === seat;
  const raider = g.phase === 'raid' && g.raider === seat;
  const cls = ['seat', active ? 'active' : '', p.folded && !p.out ? 'folded' : '', p.out ? 'out' : '', raider ? 'raider' : '', seat === snap.human ? 'me' : '']
    .filter(Boolean)
    .join(' ');
  return (
    <article className={cls} data-seat={seat} style={{ ['--aura' as string]: char?.color ?? '#7fa8ff' } as CSSProperties}>
      <div className="seat-art">
        <Portrait charId={p.charId} emotion={snap.faces[seat]} />
        {snap.thinking === seat && (
          <span className="thinking" aria-label="생각 중">
            <i />
            <i />
            <i />
          </span>
        )}
        {snap.peeking === seat && <span className="peeking" aria-hidden />}
        {p.out ? <span className="seat-stamp">閉關</span> : p.folded ? <span className="seat-stamp">退</span> : null}
      </div>
      <div className="seat-info">
        <b>{p.name}</b>
        <i>{char ? char.title : '무명의 잠입객'}</i>
        <span className="tokens" aria-label={`공적 ${p.wins}, 내상 ${p.fails}`}>
          {[0, 1].map((i) => (
            <u key={`w${i}`} className={`tok win ${i < p.wins ? 'on' : ''}`} />
          ))}
          {[0, 1].map((i) => (
            <u key={`f${i}`} className={`tok wound ${i < p.fails ? 'on' : ''}`} />
          ))}
        </span>
      </div>
    </article>
  );
}

function PendingScroll({ card }: { card: NonNullable<Snapshot['game']['pending']> }) {
  const f = FOES[card];
  return (
    <div className={`pending tagged-${f.tags[0]}`} key={card}>
      <div className="pending-art">
        <img src={img.foe(card)} alt="" />
        <span className="pending-hanja" aria-hidden>
          {f.hanja}
        </span>
      </div>
      <div className="pending-info">
        <span className="pending-eyebrow">그대만 본 밀서</span>
        <h3>
          <Kinetic text={f.name} step={45} />
        </h3>
        <div className="pending-meta">
          <TagChips tags={f.tags} />
          <i className="pow">
            강도 <b>{powerLabel(card)}</b>
          </i>
        </div>
        <p>{f.desc}</p>
      </div>
    </div>
  );
}

function StatusWindow({
  snap,
  controller,
  myTurn,
  coach,
  focusHud,
  focusArts,
}: {
  snap: Snapshot;
  controller: GameController;
  myTurn: boolean;
  coach: Coach | null;
  focusHud: string;
  focusArts: string;
}) {
  const g = snap.game;
  const [picked, setPicked] = useState<ArtId | null>(null);
  const pending = g.phase === 'inn' && g.turn === snap.human ? g.pending : null;
  const canDrop = myTurn && pending !== null && canBurn(pending);
  const hp = startingHp(g.arts);
  const odds = Math.round(snap.odds * 100);
  const shown = picked ?? coach?.art ?? null;
  const art = shown ? ARTS[shown] : null;
  const removedBy = (id: ArtId) => g.removed.find((r) => r.art === id);

  return (
    <div className={`status-window ${focusHud} ${canDrop ? 'can-drop' : ''}`}>
      <header>
        <span className="sw-title">
          <em>狀態窓</em> 잠입객
        </span>
        <span className="sw-sub">끝까지 버틴 자가 이 몸으로 들어간다</span>
      </header>
      <div className="sw-stats">
        <div className="sw-stat">
          <span>
            <em>氣血</em> 기혈
          </span>
          <RollingNumber value={hp} className="sw-hp" />
        </div>
        <div className="sw-stat sw-odds" title="지금 이대로 잠입하면 살아 나올 가능성의 어림값">
          <span>
            <em>勝算</em> 승산
          </span>
          <div className="gauge">
            <u style={{ width: `${odds}%` }} className={odds < 35 ? 'low' : odds < 60 ? 'mid' : ''} />
          </div>
          <b>
            <RollingNumber value={odds} />%
          </b>
        </div>
      </div>
      <div className={`arts ${focusArts}`}>
        {ART_ORDER.map((id) => {
          const gone = removedBy(id);
          const wanted = coach?.expect === 'drop' && coach.art === id;
          return (
            <button
              key={id}
              data-art={id}
              className={`art ${gone ? 'gone' : ''} ${shown === id ? 'picked' : ''} ${wanted ? 'wanted' : ''}`}
              style={gone ? ({ ['--by' as string]: colorOf(snap, gone.by) } as CSSProperties) : undefined}
              onClick={() => {
                play('click');
                setPicked(id);
              }}
              onMouseEnter={() => setPicked(id)}
              aria-label={`${ARTS[id].name}${gone ? ' (내려놓음)' : ''}`}
            >
              <img src={img.art(id)} alt="" draggable={false} />
              <span className="art-hanja" aria-hidden>
                {ARTS[id].hanja}
              </span>
              <b>{ARTS[id].short}</b>
              {gone && <span className="art-gone">封</span>}
            </button>
          );
        })}
      </div>
      <div className="art-detail" key={shown ?? 'none'}>
        {art ? (
          <>
            <p>
              <b>{art.name}</b> {art.desc}
              {removedBy(art.id) && <em> — {g.players[removedBy(art.id)!.by].name}이(가) 내려놓음</em>}
            </p>
            {canDrop && !removedBy(art.id) && (
              <button
                className="btn btn-danger btn-small"
                onClick={() => {
                  controller.humanDrop(art.id);
                  setPicked(null);
                }}
              >
                내려놓고 밀서를 태운다
              </button>
            )}
          </>
        ) : (
          <p className="dim">{canDrop ? '내려놓을 무공 패를 고르시오.' : '무공 패를 누르면 효과가 보입니다.'}</p>
        )}
      </div>
    </div>
  );
}

function PigeonLog({ snap, controller, onClose }: { snap: Snapshot; controller: GameController; onClose: () => void }) {
  const [text, setText] = useState('');
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [snap.chat.length]);
  const send = () => {
    if (!text.trim()) return;
    controller.sendChat(text);
    setText('');
  };
  return (
    <aside className="pigeon" aria-label="전서구 쪽지">
      <header>
        <span>
          <em>傳書鳩</em> 전서구 쪽지
        </span>
        <i className={`ai-dot ${snap.aiMode}`} title={snap.aiMode === 'live' ? '좌중이 직접 말하는 중' : '서버 없이 기본 대사로 진행 중'}>
          {snap.aiMode === 'live' ? '생동' : '기본 대사'}
        </i>
        <button className="icon-btn pigeon-close" onClick={onClose} aria-label="닫기">
          ✕
        </button>
      </header>
      <div className="pigeon-list" ref={list}>
        {snap.chat.map((m) =>
          m.seat < 0 ? (
            <p key={m.id} className="note-sys">
              {m.text}
            </p>
          ) : (
            <p key={m.id} className={`note ${m.seat === snap.human ? 'mine' : ''}`} style={{ ['--aura' as string]: colorOf(snap, m.seat) } as CSSProperties}>
              <b>{m.name}</b>
              {m.text}
            </p>
          ),
        )}
      </div>
      <form
        className="pigeon-form"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input value={text} maxLength={200} placeholder="좌중에 한마디 던진다…" onChange={(e) => setText(e.target.value)} aria-label="좌중에 할 말" />
        <button className="btn btn-small" type="submit">
          전하라
        </button>
      </form>
    </aside>
  );
}

function GameOver({ snap, onRestart, onExit }: { snap: Snapshot; onRestart: () => void; onExit: () => void }) {
  const g = snap.game;
  const winner = g.players[g.winner!];
  const mine = g.winner === snap.human;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const timer = setTimeout(() => burstAt(ref.current, mine ? 'petal' : 'ink', mine ? 90 : 30, 1.3), 500);
    return () => clearTimeout(timer);
  }, [mine]);
  return (
    <div className="over">
      <div className={`over-card ${mine ? 'won' : 'lost'}`} ref={ref} style={{ ['--aura' as string]: colorOf(snap, g.winner!) } as CSSProperties}>
        <Portrait charId={winner.charId} emotion="happy" className="over-portrait" />
        <Kinetic className="over-hanja" text="江湖第一" step={130} />
        <h2>
          <Kinetic text={mine ? '그대가 강호제일이오' : `${winner.name}, 강호제일`} step={45} delay={500} />
        </h2>
        <p>{mine ? '마교 총단의 담을 두 번 넘고도 살아 돌아왔다. 오늘 술값은 좌중이 낸다.' : '오늘의 허세 싸움은 여기까지. 술은 진 사람이 산다.'}</p>
        <ul className="over-list">
          {g.players.map((p, i) => (
            <li key={i} className={p.out ? 'out' : ''}>
              <b>{p.name}</b>
              <span>
                공적 {p.wins} · 내상 {p.fails}
                {p.out ? ' · 폐관 요양' : ''}
              </span>
            </li>
          ))}
        </ul>
        <div className="over-actions">
          <button className="btn btn-primary" onClick={onRestart}>
            한 판 더
          </button>
          <button className="btn btn-ghost" onClick={onExit}>
            객잔을 나선다
          </button>
        </div>
      </div>
    </div>
  );
}
