import { useEffect } from 'react';
import type { GameController, Snapshot } from '../game/controller.ts';
import type { Emotion } from '../shared/characters.ts';
import { SUPPORTS, THREATS, type StageStep } from '../shared/rules.ts';
import { Confetti, Face, Hearts, KindChip, ViewCounter, img, memberColor } from './Bits.tsx';

function caption(step: StageStep): { big: string; small: string; tone: 'good' | 'bad' | 'info' } {
  const t = THREATS[step.card];
  switch (step.outcome) {
    case 'boost':
      return { big: '팬서비스 타임 ♡', small: '객석이 녹아내렸다! 장악력 +1', tone: 'good' };
    case 'guest':
      return { big: '깜짝 게스트 선배 등장!', small: '다음 사고 하나는 선배가 막아 준다', tone: 'good' };
    case 'saved':
      return { big: '선배가 커버!', small: `${t.name} — 피해 없음`, tone: 'good' };
    case 'blocked':
      return {
        big: step.by === 'cover' ? '멤버 커버!' : `${SUPPORTS[step.by!].short} 덕분에 해결!`,
        small: `${t.name}${t.kind === 'tech' ? ' — FEVER UP ♪' : ' — 피해 없음'}`,
        tone: 'good',
      };
    case 'hit':
      return { big: `장악력 -${step.power}`, small: `${t.name}${step.encore ? ' (앵콜 +2)' : ''}`, tone: 'bad' };
    case 'down':
      return { big: '무대 사고!', small: `${t.name} -${step.power}`, tone: 'bad' };
  }
}

function faceFor(step: StageStep | undefined, finished: boolean, success: boolean): Emotion {
  if (finished) return success ? 'happy' : 'shock';
  if (!step) return 'calm';
  if (step.outcome === 'hit' || step.outcome === 'down') return 'nervous';
  return 'smug';
}

export default function StageShow({ snap, ctl, tutorial }: { snap: Snapshot; ctl: GameController; tutorial: boolean }) {
  const g = snap.game;
  const view = snap.stage!;
  const result = g.result!;
  const who = g.performer!;
  const performer = g.members[who];
  const shown = result.steps.slice(0, view.shown);
  const current = shown[shown.length - 1];
  const stageNow = current ? current.stage : result.startStage;
  const fever = shown.filter((s) => s.outcome === 'blocked' || s.outcome === 'saved' || s.outcome === 'boost').length;
  const nextIsEncore = !view.finished && view.shown < g.setlist.length && view.shown === g.setlist.length - 1;
  const canNext = view.manual && !view.finished && !snap.awaitingContinue;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        ctl.advance();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ctl]);

  const cap = current ? caption(current) : null;
  return (
    <div className={`stage-show ${view.finished ? (result.success ? 'won' : 'lost') : ''}`}>
      <video className="stage-video" src={img.arena} poster={img.stage} autoPlay muted loop playsInline />
      <div className="stage-shade" />
      {current && (current.outcome === 'hit' || current.outcome === 'down') && <div className="hit-flash" key={`flash-${view.shown}`} />}

      <header className="stage-head">
        <div className="performer" style={{ ['--mc' as string]: memberColor(performer.charId) }}>
          <Face
            charId={performer.charId}
            emotion={faceFor(current, view.finished, result.success)}
            name={performer.name}
            className="performer-face"
          />
          <div>
            <span className="live-dot">● LIVE</span>
            <strong>{performer.name}</strong>
            <em>앵콜 메인보컬</em>
          </div>
        </div>
        <div className="stage-meters">
          <div className="meter-row">
            <span>장악력</span>
            <Hearts value={Math.max(stageNow, 0)} max={result.startStage} />
          </div>
          <div className="meter-row">
            <span>FEVER</span>
            <i className="fever">
              <b style={{ width: `${Math.min(100, (fever / Math.max(1, g.setlist.length)) * 100)}%` }} />
            </i>
          </div>
        </div>
      </header>

      <div className="stage-tracks">
        {g.setlist.map((card, i) => {
          const step = result.steps[i];
          const revealed = i < view.shown;
          const encore = i === g.setlist.length - 1;
          const skipped = !step && view.finished;
          return (
            <div
              key={i}
              className={`stage-track ${revealed ? 'on' : ''} ${i === view.shown - 1 ? 'now' : ''} ${encore ? 'encore' : ''} ${
                step ? `out-${step.outcome}` : ''
              } ${skipped ? 'skipped' : ''}`}
            >
              <span className="st-no">{encore ? 'ENCORE' : `TRACK ${i + 1}`}</span>
              {revealed ? (
                <>
                  <img src={img.threat(card)} alt="" />
                  <strong>{THREATS[card].name}</strong>
                  <KindChip id={card} />
                </>
              ) : (
                <div className="st-back">{skipped ? '공연 중단' : '♪'}</div>
              )}
            </div>
          );
        })}
        {g.setlist.length === 0 && <p className="empty-stage">세트리스트가 비었다! 인사만 하고 내려와도 성공.</p>}
      </div>

      {nextIsEncore && view.shown > 0 && <div className="encore-call">앵콜! 앵콜!</div>}
      {cap && !view.finished && (
        <div className={`caption ${cap.tone}`} key={`cap-${view.shown}`}>
          <strong>{cap.big}</strong>
          <span>{cap.small}</span>
        </div>
      )}

      {view.finished &&
        (result.success ? (
          <>
            <Confetti />
            <div className="result-card good">
              <p className="hero-kicker">ENCORE CLEAR</p>
              <h2>앵콜 무대 성공!</h2>
              <p>
                {performer.name} · 남은 장악력 {result.finalStage} · 무대 성공 {performer.wins + 1}회째
              </p>
            </div>
          </>
        ) : (
          <div className="result-card bad">
            <div className="fancam">
              <span className="rec">● REC 직캠</span>
              <Face charId={performer.charId} emotion="shock" name={performer.name} className="fancam-face" />
              <p className="fancam-title">[직캠] {performer.name} 앵콜 무대 사고 순간…</p>
              <p className="fancam-views">
                조회수 <ViewCounter /> 회 · 실시간 급상승 1위
              </p>
            </div>
            <h2>무대 사고… 영상 역주행 중</h2>
            <p>
              {THREATS[current!.card].name}에서 장악력이 바닥났다. ({performer.fails + 1}번째 사고)
            </p>
          </div>
        ))}

      <footer className="stage-foot">
        {canNext && (
          <button className="btn hot big pulse" onClick={() => ctl.advance()}>
            {view.shown === 0 ? '무대 시작 ▶' : nextIsEncore ? '앵콜 곡 ▶' : '다음 곡 ▶'}
          </button>
        )}
        {snap.awaitingContinue && (
          <button className="btn hot big" onClick={() => ctl.advance()}>
            {tutorial ? '계속' : g.members.some((m, i) => i !== who && !m.out) ? '대기실로 ▶' : '계속'}
          </button>
        )}
        {!view.manual && !view.finished && <span className="auto-hint">{performer.name}의 무대를 지켜보는 중…</span>}
      </footer>
    </div>
  );
}
