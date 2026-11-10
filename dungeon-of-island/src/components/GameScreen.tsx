import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { GameController, josa, type Snapshot } from '../game/controller.ts';
import { isMuted, play, setMuted } from '../game/sound.ts';
import { coachFor, type Coach } from '../game/tutorial.ts';
import { CHARACTER_BY_ID } from '../shared/characters.ts';
import type { PlayerState, Seat } from '../shared/engine.ts';
import { GEARS, GEAR_ORDER, MONSTERS, TREASURES_TO_WIN, WOUNDS_TO_OUT, startingHp, type GearId } from '../shared/rules.ts';
import { CardBack, EMOJI, MonsterCard, RulesModal, img } from './Bits.tsx';
import RunOverlay from './RunOverlay.tsx';

interface Props {
  seats: Seat[];
  tutorial?: boolean;
  onRestart: () => void;
  onExit: () => void;
}

const HUMAN_COLOR = '#f1e3c2';

export function seatColor(p: PlayerState): string {
  return p.charId ? CHARACTER_BY_ID[p.charId].color : HUMAN_COLOR;
}

export default function GameScreen(props: Props) {
  const [controller, setController] = useState<GameController | null>(null);

  // 컨트롤러는 타이머와 진행 루프를 가지므로 effect 안에서 만들고 정리한다 (StrictMode 이중 실행 대비)
  useEffect(() => {
    const c = new GameController(props.seats, { tutorial: props.tutorial });
    setController(c);
    c.start();
    return () => c.dispose();
  }, [props.seats, props.tutorial]);

  return controller ? <GameView controller={controller} {...props} /> : null;
}

function GameView({ controller, onRestart, onExit }: Props & { controller: GameController }) {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const [rules, setRules] = useState(false);
  const [muted, setMutedState] = useState(isMuted());

  const { game, human } = snap;
  const me = game.players[human];
  const myTurn = controller.canAct();
  const pending = myTurn ? game.pending : null;
  const current = game.players[game.turn];
  const coach = snap.tutorialStep >= 0 ? coachFor(snap.tutorialStep, snap.run, myTurn) : null;

  return (
    <div className={`game ${coach ? 'has-coach' : ''} ${coach?.focus ? `focus-${coach.focus}` : ''}`} style={{ backgroundImage: `url(${img.table})` }}>
      <div className="game-shade" />

      <header className="topbar">
        <div className="brand">던전 오브 아일랜드</div>
        <div className="round">{coach ? '튜토리얼' : `${game.round}라운드`}</div>
        <div className="top-actions">
          {snap.aiMode === 'offline' && <span className="badge warn" title="서버에 연결되지 않아 기본 대사로 진행합니다">기본 대사 모드</span>}
          <button className="btn ghost sm" onClick={() => setRules(true)}>
            도감·규칙
          </button>
          <button
            className="btn ghost sm"
            onClick={() => {
              setMuted(!muted);
              setMutedState(!muted);
            }}
            aria-label={muted ? '소리 켜기' : '소리 끄기'}
          >
            {muted ? '🔇' : '🔊'}
          </button>
          <button className="btn ghost sm" onClick={onExit}>
            나가기
          </button>
        </div>
      </header>

      <main className="board">
        <section className="opponents">
          {game.players.map((p, seat) =>
            seat === human ? null : <OpponentSeat key={seat} snap={snap} seat={seat} />,
          )}
        </section>

        <section className="center">
          <div className="pile">
            <div className="pile-stack">
              {game.deck.length > 0 ? <CardBack size="md" /> : <div className="pile-empty">덱 소진</div>}
              {game.deck.length > 1 && <CardBack size="md" className="under" />}
            </div>
            <div className="pile-label">
              덱 <b>{game.deck.length}</b>
            </div>
          </div>

          <div className="pile dungeon">
            <div className="pile-stack fan">
              {game.dungeon.length === 0 && <div className="pile-empty">빈 던전</div>}
              {game.dungeon.map((_, i) => (
                <CardBack key={i} size="md" className="fan-card" />
              ))}
            </div>
            <div className="pile-label">
              던전 <b>{game.dungeon.length}</b>
            </div>
            <div className="placers" title="누가 넣은 카드인지 (아래에서 위 순서)">
              {game.dungeonBy.map((by, i) => (
                <i key={i} style={{ background: seatColor(game.players[by]) }} title={game.players[by].name} />
              ))}
            </div>
          </div>

          <ExplorerPanel
            snap={snap}
            canSacrifice={pending !== null && (!coach || coach.expect === 'sacrifice')}
            onlyGear={coach?.gear}
            onSacrifice={(g) => controller.humanSacrifice(g)}
          />
        </section>

        {coach && !snap.run && (
          <div className="coach-row">
            <CoachPanel coach={coach} onNext={() => controller.coachNext()} />
          </div>
        )}

        <section className={`me ${myTurn ? 'my-turn' : ''}`}>
          <div className="me-info">
            <div className="me-name">
              {me.name}
              <Tokens p={me} />
            </div>
            <div className="me-memory">
              {me.placed.length > 0 && (
                <span>
                  내가 넣은 카드:{' '}
                  {me.placed.map((m, i) => (
                    <b key={i} className="chip">
                      {MONSTERS[m].name} {MONSTERS[m].power}
                    </b>
                  ))}
                </span>
              )}
              {me.discarded.length > 0 && (
                <span>
                  내가 치운 카드:{' '}
                  {me.discarded.map((m, i) => (
                    <b key={i} className="chip out">
                      {MONSTERS[m].name}
                    </b>
                  ))}
                </span>
              )}
            </div>
            {game.phase === 'bidding' && !me.passed && game.dungeon.length > 0 && (
              <div className="odds" title="내가 아는 정보만으로 어림한 값입니다">
                직감: 지금 들어가면 성공 가능성 <b>{Math.round(snap.odds * 100)}%</b>
                <i>
                  <u style={{ width: `${Math.round(snap.odds * 100)}%` }} />
                </i>
              </div>
            )}
          </div>

          <div className="me-actions">
            {game.phase === 'gameOver' ? null : me.eliminated ? (
              <p className="hint">탈락했습니다. 남은 승부를 구경하세요.</p>
            ) : pending ? (
              <div className="pending">
                <div className="pending-card flip-in">
                  <MonsterCard id={pending} size="lg" />
                </div>
                <div className="pending-choices">
                  <p>
                    <b>{MONSTERS[pending].name}</b>
                    {josa(MONSTERS[pending].name, '을', '를').slice(MONSTERS[pending].name.length)} 뽑았습니다. 나만 봤어요.
                  </p>
                  <button
                    className="btn primary"
                    onClick={() => controller.humanAdd()}
                    disabled={coach?.expect === 'sacrifice'}
                  >
                    던전에 넣기
                  </button>
                  {coach?.expect !== 'add' && (
                    <p className="hint">
                      {game.gear.length > 0 ? '또는 위의 장비를 눌러 이 카드와 함께 치우기' : '남은 장비가 없어 던전에 넣어야 합니다'}
                    </p>
                  )}
                </div>
              </div>
            ) : myTurn ? (
              <div className="turn-buttons">
                <button className="btn primary big" onClick={() => controller.humanDraw()}>
                  카드 뽑기
                </button>
                <button
                  className="btn danger big"
                  onClick={() => controller.humanPass()}
                  disabled={Boolean(coach)}
                  title={coach ? '연습에서는 안내를 따라 진행합니다' : undefined}
                >
                  패스
                </button>
              </div>
            ) : me.passed && game.phase === 'bidding' ? (
              <p className="hint">이번 라운드는 패스했습니다. 채팅으로 훈수를 두세요.</p>
            ) : game.phase === 'bidding' ? (
              <p className="hint">
                <b style={{ color: seatColor(current) }}>{current.name}</b>의 차례…
              </p>
            ) : null}
          </div>
        </section>
      </main>

      <ChatPanel snap={snap} onSend={(t) => controller.sendChat(t)} />

      {snap.run && <RunOverlay snap={snap} coach={coach} onAdvance={() => controller.advance()} />}
      {snap.tutorialDone && <TutorialDone onRestart={onRestart} onExit={onExit} />}
      {game.phase === 'gameOver' && <GameOver snap={snap} onRestart={onRestart} onExit={onExit} />}
      {rules && <RulesModal onClose={() => setRules(false)} />}
    </div>
  );
}

export function CoachPanel({ coach, onNext }: { coach: Coach; onNext?: () => void }) {
  return (
    <div className="coach" key={`${coach.index}-${coach.text}`} role="status">
      <img src={img.char('seraphine')} alt="" />
      <div className="coach-body">
        <span className="coach-step">
          튜토리얼 {coach.index + 1}/{coach.total}
        </span>
        <p>{coach.text}</p>
      </div>
      {coach.expect === 'next' && onNext && (
        <button className="btn primary sm" onClick={onNext}>
          다음
        </button>
      )}
    </div>
  );
}

function TutorialDone({ onRestart, onExit }: { onRestart: () => void; onExit: () => void }) {
  return (
    <div className="over-veil">
      <div className="over won">
        <p className="eyebrow">튜토리얼 완료</p>
        <img className="over-face" src={img.char('seraphine')} alt="세라핀" />
        <h2>이제 실전입니다</h2>
        <ul className="recap">
          <li>차례마다 카드를 뽑아 던전에 넣거나, 장비와 함께 치우거나, 패스합니다.</li>
          <li>마지막까지 버틴 사람이 남은 장비로 던전에 들어갑니다.</li>
          <li>보물 2개면 우승, 상처 2개면 탈락. 상대의 말은 믿어도, 의심해도 됩니다.</li>
        </ul>
        <div className="over-buttons">
          <button className="btn primary big" onClick={onExit}>
            상대 고르러 가기
          </button>
          <button className="btn ghost big" onClick={onRestart}>
            다시 보기
          </button>
        </div>
      </div>
    </div>
  );
}

export function Tokens({ p }: { p: PlayerState }) {
  return (
    <span className="tokens">
      {Array.from({ length: TREASURES_TO_WIN }, (_, i) => (
        <i key={`t${i}`} className={`tok treasure ${i < p.treasures ? 'on' : ''}`} title="보물" />
      ))}
      {Array.from({ length: WOUNDS_TO_OUT }, (_, i) => (
        <i key={`w${i}`} className={`tok wound ${i < p.wounds ? 'on' : ''}`} title="상처" />
      ))}
    </span>
  );
}

function OpponentSeat({ snap, seat }: { snap: Snapshot; seat: number }) {
  const { game } = snap;
  const p = game.players[seat];
  const c = CHARACTER_BY_ID[p.charId!];
  const bubble = snap.bubbles[seat];
  const isTurn = game.phase === 'bidding' && game.turn === seat;
  const thinking = snap.thinking === seat;
  const status = p.eliminated ? '탈락' : p.passed && game.phase === 'bidding' ? '패스' : thinking ? '고민 중' : isTurn ? '차례' : '';

  return (
    <div
      className={`seat ${isTurn ? 'turn' : ''} ${p.passed ? 'passed' : ''} ${p.eliminated ? 'out' : ''} emo-${bubble?.emotion ?? 'calm'}`}
      style={{ ['--accent' as string]: c.color }}
    >
      <div className="seat-portrait">
        <img src={img.char(c.id)} alt={c.name} draggable={false} />
        {bubble && <span className="seat-emoji" key={bubble.id}>{EMOJI[bubble.emotion]}</span>}
        {snap.peeking === seat && (
          <span className="seat-peek">
            <CardBack size="xs" />
          </span>
        )}
        {status && <span className={`seat-status ${thinking ? 'dots' : ''}`}>{status}</span>}
      </div>
      <div className="seat-name">
        <strong>{c.name}</strong>
        <Tokens p={p} />
      </div>
      {bubble && (
        <div className="bubble" key={bubble.id}>
          {bubble.text}
        </div>
      )}
    </div>
  );
}

function ExplorerPanel({
  snap,
  canSacrifice,
  onlyGear,
  onSacrifice,
}: {
  snap: Snapshot;
  canSacrifice: boolean;
  /** 튜토리얼에서 이 장비만 고를 수 있게 한다 */
  onlyGear?: GearId;
  onSacrifice: (gear: GearId) => void;
}) {
  const { game } = snap;
  return (
    <div className={`explorer ${canSacrifice ? 'choosing' : ''}`}>
      <div className="explorer-hero">
        <img src={img.hero} alt="탐험가" draggable={false} />
        <div className="hp">
          <span>체력</span>
          <b key={startingHp(game.gear)}>{startingHp(game.gear)}</b>
        </div>
      </div>
      <div className="gear-rack">
        {GEAR_ORDER.map((id) => {
          const removed = game.removed.find((r) => r.gear === id);
          const g = GEARS[id];
          return (
            <button
              key={id}
              className={`gear ${removed ? 'gone' : ''} ${canSacrifice && onlyGear && onlyGear !== id ? 'locked' : ''}`}
              disabled={!canSacrifice || Boolean(removed) || (onlyGear !== undefined && onlyGear !== id)}
              onClick={() => onSacrifice(id)}
              title={g.desc}
            >
              <img src={img.gear(id)} alt="" draggable={false} />
              <span className="gear-name">{g.name}</span>
              <span className="gear-short">{removed ? `${josa(game.players[removed.by].name, '이', '가')} 치움` : g.short}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ChatPanel({ snap, onSend }: { snap: Snapshot; onSend: (text: string) => void }) {
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const { game } = snap;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [snap.chat.length]);

  const submit = () => {
    if (!text.trim()) return;
    onSend(text);
    setText('');
  };

  const quick = ['방금 뭐 넣었어?', '나 드래곤 넣었다?', '이건 무조건 성공이지', '다들 쫄았네~'];

  return (
    <aside className="chat">
      <div className="chat-log" aria-live="polite">
        {snap.chat.map((m) =>
          m.seat < 0 ? (
            <div key={m.id} className="chat-sys">
              {m.text}
            </div>
          ) : (
            <div key={m.id} className={`chat-msg ${m.seat === snap.human ? 'mine' : ''}`}>
              {m.seat !== snap.human && (
                <img className="chat-face" src={img.char(game.players[m.seat].charId!)} alt="" />
              )}
              <div>
                <span className="chat-name" style={{ color: seatColor(game.players[m.seat]) }}>
                  {m.name}
                </span>
                <p>{m.text}</p>
              </div>
            </div>
          ),
        )}
        <div ref={endRef} />
      </div>
      <div className="chat-quick">
        {quick.map((q) => (
          <button
            key={q}
            onClick={() => {
              play('click');
              onSend(q);
            }}
          >
            {q}
          </button>
        ))}
      </div>
      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="말을 걸어 떠보거나 블러핑하세요"
          maxLength={200}
          aria-label="채팅 입력"
        />
        <button className="btn primary sm" type="submit" disabled={!text.trim()}>
          보내기
        </button>
      </form>
    </aside>
  );
}

function GameOver({ snap, onRestart, onExit }: { snap: Snapshot; onRestart: () => void; onExit: () => void }) {
  const { game, human } = snap;
  const winner = game.players[game.winner!];
  const won = game.winner === human;
  return (
    <div className="over-veil">
      <div className={`over ${won ? 'won' : ''}`}>
        <p className="eyebrow">{won ? '안개섬의 보물은 당신 것!' : '이번 승부의 주인공'}</p>
        {winner.charId ? (
          <img className="over-face" src={img.char(winner.charId)} alt={winner.name} />
        ) : (
          <img className="over-face" src={img.hero} alt="탐험가" />
        )}
        <h2>
          {winner.name} <span>우승</span>
        </h2>
        <ul className="scores">
          {game.players.map((p, i) => (
            <li key={i} className={i === game.winner ? 'top' : ''}>
              <span style={{ color: seatColor(p) }}>{p.name}</span>
              <Tokens p={p} />
              {p.eliminated && <em>탈락</em>}
            </li>
          ))}
        </ul>
        <div className="over-buttons">
          <button className="btn primary big" onClick={onRestart}>
            같은 멤버로 다시
          </button>
          <button className="btn ghost big" onClick={onExit}>
            멤버 바꾸기
          </button>
        </div>
      </div>
    </div>
  );
}
