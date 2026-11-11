import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { GameController, josa, type ChatMsg, type Snapshot } from '../game/controller.ts';
import { isMuted, play, setMuted, unlockAudio } from '../game/sound.ts';
import { TUTORIAL_GUIDE, coachFor, type Coach } from '../game/tutorial.ts';
import { CHARACTER_BY_ID, portrait } from '../shared/characters.ts';
import type { Seat } from '../shared/engine.ts';
import { ENCORE_BONUS, SUPPORTS, SUPPORT_ORDER, THREATS, startingStage, type SupportId } from '../shared/rules.ts';
import { CueCard, Face, Hearts, RulesModal, img, memberColor } from './Bits.tsx';
import StageShow from './StageShow.tsx';

interface Props {
  seats: Seat[];
  tutorial: boolean;
  onRestart: () => void;
  onExit: () => void;
}

export default function Backstage(props: Props) {
  const [ctl, setCtl] = useState<GameController | null>(null);
  // 컨트롤러는 타이머와 진행 루프를 가지므로 effect 안에서 만들고 정리한다 (StrictMode 이중 실행 대비)
  useEffect(() => {
    const c = new GameController(props.seats, { tutorial: props.tutorial });
    setCtl(c);
    c.start();
    return () => c.dispose();
  }, [props.seats, props.tutorial]);
  return ctl ? <BackstageView ctl={ctl} {...props} /> : null;
}

function BackstageView({ ctl, tutorial, onRestart, onExit }: Props & { ctl: GameController }) {
  const snap = useSyncExternalStore(ctl.subscribe, ctl.getSnapshot);
  const [rules, setRules] = useState(false);
  const [muted, setMutedState] = useState(isMuted());
  const [info, setInfo] = useState<SupportId | null>(null);

  const g = snap.game;
  const me = g.members[snap.human];
  const myTurn = ctl.canAct();
  const coach = tutorial ? coachFor(snap.tutorialStep, snap.stage, myTurn) : null;
  const pendingMine = myTurn && g.pending !== null;

  const clickSupport = (id: SupportId) => {
    unlockAudio();
    if (pendingMine && g.support.includes(id)) ctl.humanDrop(id);
    else {
      play('click');
      setInfo((cur) => (cur === id ? null : id));
    }
  };

  return (
    <div className="backstage" data-focus={coach?.focus ?? ''} style={{ backgroundImage: `url(${img.backstage})` }}>
      <div className="bs-tint" />
      <header className="topbar">
        <div className="tb-left">
          <span className="tb-logo">PRISM RIBBON</span>
          <span className="tb-round">{tutorial ? '리허설' : `${g.round}번째 공연`} · 앵콜 회의</span>
        </div>
        <div className="tb-events" title="이번 공연 큐시트에 섞인 이벤트 카드">
          <span>오늘의 이벤트</span>
          {g.specials.map((s) => (
            <b key={s} className="event-chip">
              <img src={img.threat(s)} alt="" />
              {THREATS[s].name}
            </b>
          ))}
        </div>
        <div className="tb-right">
          {snap.aiMode === 'offline' && <span className="offline">오프라인 대사</span>}
          <button className="icon-btn" onClick={() => setRules(true)} aria-label="게임 방법">
            ?
          </button>
          <button
            className="icon-btn"
            onClick={() => {
              setMuted(!muted);
              setMutedState(!muted);
            }}
            aria-label={muted ? '소리 켜기' : '소리 끄기'}
          >
            {muted ? '🔇' : '🔊'}
          </button>
          <button className="icon-btn" onClick={onExit} aria-label="나가기">
            ⏏
          </button>
        </div>
      </header>

      <div className="bs-grid">
        <div className="bs-main">
          <MemberStrip snap={snap} />

          <div className="bs-mid">
            <section className="mirror zone" data-zone="mirror">
              <div className="bulbs" aria-hidden>
                {Array.from({ length: 14 }, (_, i) => (
                  <i key={i} style={{ animationDelay: `${(i % 7) * 0.2}s` }} />
                ))}
              </div>
              <div className="mirror-glass">
                <div className="mirror-head">
                  <span className="mirror-title">ENCORE STAGE</span>
                  <Hearts value={startingStage(g.support)} max={7} />
                </div>
                <p className="mirror-note">
                  {g.support.includes('lightsea')
                    ? '응원봉 떼창이 남아 있어 앵콜 보너스 없음'
                    : `떼창이 빠져서 마지막 곡(앵콜)은 강도 +${ENCORE_BONUS}`}
                </p>
                <div className={`supports ${pendingMine ? 'droppable' : ''}`}>
                  {SUPPORT_ORDER.map((id) => {
                    const dropped = g.dropped.find((d) => d.support === id);
                    const expected = coach?.expect === 'drop' && coach.support === id;
                    return (
                      <button
                        key={id}
                        className={`support ${dropped ? 'gone' : ''} ${expected ? 'expected' : ''} ${info === id ? 'open' : ''}`}
                        onClick={() => clickSupport(id)}
                        disabled={Boolean(dropped) && !pendingMine}
                        title={SUPPORTS[id].desc}
                      >
                        <img src={img.support(id)} alt="" draggable={false} />
                        <span>{SUPPORTS[id].name}</span>
                        {dropped && (
                          <em className="torn" style={{ ['--mc' as string]: memberColor(g.members[dropped.by].charId) }}>
                            {g.members[dropped.by].name} 뺌
                          </em>
                        )}
                      </button>
                    );
                  })}
                </div>
                <p className="support-info">
                  {pendingMine
                    ? '빼고 싶은 지원을 누르면 확인한 큐와 함께 버려요.'
                    : info
                      ? `${SUPPORTS[info].name} — ${SUPPORTS[info].desc}`
                      : '지원을 누르면 효과를 볼 수 있어요.'}
                </p>
              </div>
            </section>

            <section className="clipboard zone" data-zone="cue">
              <div className="clip" aria-hidden />
              <h3 className="clip-title">CUE SHEET</h3>
              <div className="deck-stack" title="남은 큐">
                <div className="deck-paper" />
                <div className="deck-paper" />
                <div className="deck-paper">
                  <b>{g.deck.length}</b>
                  <span>남은 큐</span>
                </div>
              </div>
              <ol className="setlist">
                {g.setlist.length === 0 && <li className="track empty">아직 세트리스트가 비었어요</li>}
                {g.setlist.map((card, i) => {
                  const by = g.setlistBy[i];
                  const encore = i === g.setlist.length - 1;
                  const mine = by === snap.human;
                  return (
                    <li
                      key={i}
                      className={`track ${encore ? 'encore' : ''}`}
                      style={{ ['--mc' as string]: memberColor(g.members[by].charId) }}
                    >
                      <span className="track-no">{encore ? 'ENCORE' : `TRACK ${String(i + 1).padStart(2, '0')}`}</span>
                      <span className="track-name">{mine ? THREATS[card].name : '???'}</span>
                      <span className="track-by">{g.members[by].name}</span>
                      {encore && <b className="encore-tag">{g.support.includes('lightsea') ? '떼창' : `+${ENCORE_BONUS}`}</b>}
                    </li>
                  );
                })}
              </ol>
            </section>
          </div>

          <section className="dock zone" data-zone="me" style={{ ['--mc' as string]: '#ff5fa2' }}>
            {g.phase === 'backstage' && pendingMine && g.pending ? (
              <div className="dock-pending">
                <CueCard id={g.pending} size="lg" hint={THREATS[g.pending].desc} />
                <div className="dock-choice">
                  <p className="dock-q">이 큐, 어떻게 할까?</p>
                  <button
                    className={`btn hot big ${coach?.expect === 'add' ? 'pulse' : ''}`}
                    onClick={() => ctl.humanAdd()}
                    disabled={Boolean(coach) && coach!.expect !== 'add'}
                  >
                    세트리스트에 넣기 ♪
                  </button>
                  <p className="dock-or">또는 거울에서 뺄 지원을 고르기</p>
                </div>
              </div>
            ) : (
              <div className="dock-idle">
                <div className="dock-me">
                  <Face charId={null} name={me.name} className="dock-face" />
                  <div>
                    <strong>{me.name}</strong>
                    <span className="score">
                      {'★'.repeat(me.wins)}
                      {'✖'.repeat(me.fails)}
                      {me.out ? ' 탈락' : me.yielded ? ' 이번엔 양보함' : ''}
                    </span>
                  </div>
                </div>
                <div className="confidence" title="지금 무대에 서면 성공할 가능성 어림값">
                  <span>자신감</span>
                  <i>
                    <b style={{ width: `${Math.round(snap.odds * 100)}%` }} className={snap.odds < 0.4 ? 'low' : ''} />
                  </i>
                  <em>{Math.round(snap.odds * 100)}%</em>
                </div>
                <div className="dock-actions">
                  <button
                    className={`btn hot big ${coach?.expect === 'check' && myTurn ? 'pulse' : ''}`}
                    disabled={!myTurn || g.deck.length === 0 || (Boolean(coach) && coach!.expect !== 'check')}
                    onClick={() => {
                      unlockAudio();
                      ctl.humanCheck();
                    }}
                  >
                    큐 확인
                  </button>
                  <button
                    className="btn soft big"
                    disabled={!myTurn || g.setlist.length === 0 || tutorial}
                    onClick={() => ctl.humanYield()}
                  >
                    이번 앵콜은 양보
                  </button>
                </div>
                <p className="turn-hint">
                  {g.phase !== 'backstage'
                    ? '무대 진행 중…'
                    : myTurn
                      ? '내 차례!'
                      : me.yielded
                        ? '이번 공연은 객석에서 응원 중'
                        : `${g.members[g.turn].name}의 차례`}
                </p>
              </div>
            )}
          </section>
        </div>

        <ChatPhone snap={snap} onSend={(t) => ctl.sendChat(t)} />
      </div>

      {coach && !snap.tutorialDone && (
        <CoachCard
          coach={coach}
          place={!snap.stage && coach.focus === 'members' ? 'bottom' : 'top'}
          onNext={() => ctl.coachNext()}
        />
      )}
      {snap.stage && <StageShow snap={snap} ctl={ctl} tutorial={tutorial} />}
      {g.phase === 'gameOver' && <Finale snap={snap} onRestart={onRestart} onExit={onExit} />}
      {snap.tutorialDone && <TutorialDone onRestart={onRestart} onExit={onExit} />}
      {rules && <RulesModal onClose={() => setRules(false)} />}
    </div>
  );
}

/** 마지막 대사를 자리별로 */
function lastLines(chat: ChatMsg[]): Record<number, ChatMsg> {
  const out: Record<number, ChatMsg> = {};
  for (const m of chat.slice(-8)) if (m.seat >= 0) out[m.seat] = m;
  return out;
}

function MemberStrip({ snap }: { snap: Snapshot }) {
  const g = snap.game;
  const lines = lastLines(snap.chat);
  return (
    <section className="members zone" data-zone="members">
      {g.members.map((m, i) => {
        const turn = g.phase === 'backstage' && g.turn === i;
        const line = lines[i];
        return (
          <div
            key={i}
            className={`member ${turn ? 'turn' : ''} ${m.yielded ? 'yielded' : ''} ${m.out ? 'out' : ''} ${i === snap.human ? 'human' : ''}`}
            style={{ ['--mc' as string]: memberColor(m.charId) }}
          >
            {line && i !== snap.human && (
              <p className="bubble" key={line.id}>
                {line.text}
              </p>
            )}
            <div className="member-card">
              <Face charId={m.charId} emotion={snap.faces[i]} name={m.name} />
              {snap.peeking === i && <span className="peek">큐 확인 중…</span>}
              {snap.thinking === i && snap.peeking !== i && <span className="typing">···</span>}
              {m.yielded && !m.out && <span className="stamp">양보</span>}
              {m.out && <span className="stamp out">탈락</span>}
              {turn && <span className="turn-tag">차례</span>}
            </div>
            <div className="member-name">
              <strong>{m.name}</strong>
              <span>
                {'★'.repeat(m.wins)}
                {'✖'.repeat(m.fails)}
              </span>
            </div>
          </div>
        );
      })}
    </section>
  );
}

function ChatPhone({ snap, onSend }: { snap: Snapshot; onSend: (text: string) => void }) {
  const [text, setText] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const g = snap.game;
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [snap.chat.length]);
  const submit = () => {
    if (!text.trim()) return;
    unlockAudio();
    onSend(text);
    setText('');
  };
  return (
    <aside className="phone zone" data-zone="chat">
      <div className="phone-notch" aria-hidden />
      <header className="phone-head">
        <span>💖 프리즘 리본 단톡</span>
        <em>{g.members.filter((m) => !m.out).length}</em>
      </header>
      <div className="phone-list" ref={list}>
        {snap.chat.map((m) => {
          if (m.seat < 0) {
            return (
              <p key={m.id} className="notice">
                {m.text}
              </p>
            );
          }
          const member = g.members[m.seat];
          const mine = m.seat === snap.human;
          const char = member.charId ? CHARACTER_BY_ID[member.charId] : null;
          return (
            <div key={m.id} className={`msg ${mine ? 'mine' : ''}`} style={{ ['--mc' as string]: memberColor(member.charId) }}>
              {!mine && char && <img className="msg-avatar" src={portrait(char.id, 'calm')} alt="" />}
              <div>
                {!mine && (
                  <span className="msg-name">
                    {member.name} {char?.sticker}
                  </span>
                )}
                <p className="msg-text">{m.text}</p>
              </div>
            </div>
          );
        })}
      </div>
      <form
        className="phone-input"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={200}
          placeholder="멤버를 떠보거나 허세 부리기…"
          aria-label="단톡 메시지"
        />
        <button className="send" type="submit" aria-label="보내기">
          ➤
        </button>
      </form>
    </aside>
  );
}

function CoachCard({ coach, place, onNext }: { coach: Coach; place: 'top' | 'bottom'; onNext: () => void }) {
  return (
    <div className={`coach ${place}`} role="status">
      <img className="coach-face" src={portrait(TUTORIAL_GUIDE, 'smug')} alt="한별" />
      <div className="coach-body">
        <span className="coach-step">
          리허설 {Math.min(coach.index + 1, coach.total)} / {coach.total}
        </span>
        <p>{coach.text}</p>
        {coach.expect === 'next' && (
          <button className="btn hot" onClick={onNext}>
            다음 ▶
          </button>
        )}
      </div>
    </div>
  );
}

function Finale({ snap, onRestart, onExit }: { snap: Snapshot; onRestart: () => void; onExit: () => void }) {
  const g = snap.game;
  const w = g.members[g.winner!];
  const iWon = g.winner === snap.human;
  const iOut = g.members[snap.human].out;
  return (
    <div className="finale" style={{ backgroundImage: `url(${img.tour})` }}>
      <div className="finale-card">
        <p className="hero-kicker">{iWon ? 'CONGRATULATIONS' : iOut ? '사고 영상 역주행 중…' : 'WORLD TOUR'}</p>
        <h2 className="finale-title">월드투어 확정!</h2>
        <div className="finale-who" style={{ ['--mc' as string]: memberColor(w.charId) }}>
          <Face charId={w.charId} emotion="happy" name={w.name} />
          <strong>{w.name}</strong>
        </div>
        <p>
          {iWon
            ? '앵콜 무대를 두 번 지켜 낸 당신이 월드투어의 센터!'
            : `${josa(w.name, '이', '가')} 앵콜 무대 두 번을 성공시켜 월드투어 센터를 차지했어요.`}
        </p>
        <div className="sheet-buttons">
          <button className="btn hot big" onClick={onRestart}>
            같은 멤버로 한 번 더
          </button>
          <button className="btn soft big" onClick={onExit}>
            로비로
          </button>
        </div>
      </div>
    </div>
  );
}

function TutorialDone({ onRestart, onExit }: { onRestart: () => void; onExit: () => void }) {
  return (
    <div className="veil">
      <div className="sheet welcome">
        <img className="welcome-face" src={portrait(TUTORIAL_GUIDE, 'smug')} alt="한별" />
        <h2 className="sheet-title">리허설 끝!</h2>
        <ul className="recap">
          <li>차례마다 큐 확인 → 세트리스트에 넣기 / 지원 빼며 버리기, 아니면 양보.</li>
          <li>마지막 곡은 앵콜 +2. 떼창이 있으면 사라져. 분류별 지원과 멤버 커버를 기억해!</li>
          <li>단톡의 말은 진짜일 수도 거짓일 수도. 마지막까지 버틴 한 명만 무대에 서.</li>
        </ul>
        <div className="sheet-buttons">
          <button className="btn hot big" onClick={onExit}>
            멤버 고르러 가기
          </button>
          <button className="btn soft big" onClick={onRestart}>
            다시 보기
          </button>
        </div>
      </div>
    </div>
  );
}
