import type { Snapshot } from '../game/controller.ts';
import type { Coach } from '../game/tutorial.ts';
import type { Face as FaceKind } from '../shared/characters.ts';
import { GEARS, PERIODS, THREATS, type ExamEvent } from '../shared/rules.ts';
import { CoachCard, Face, img } from './Bits.tsx';

interface Props {
  snap: Snapshot;
  coach: Coach | null;
  onAdvance: () => void;
  onCoachNext: () => void;
}

const VOICE_TEXT: Record<number, string> = {
  1: '지금부터 1교시, 국어 영역 시험을 시작하겠습니다.',
  2: '2교시, 수학 영역 시험을 시작하겠습니다.',
  3: '3교시, 영어 영역 시험을 시작하겠습니다. 먼저 듣기 평가가 있겠습니다.',
  4: '4교시, 한국사 및 탐구 영역 시험을 시작하겠습니다.',
};

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/** 지금 보여 주는 사건에 맞춰 벽시계가 가리킬 시각(분) */
function clockMinutes(shown: ExamEvent[]): number {
  const last = shown[shown.length - 1];
  if (!last) return toMinutes('08:10');
  const period = [...shown].reverse().find((e) => e.type === 'period');
  const p = PERIODS[(period && period.type === 'period' ? period.period : 1) - 1];
  if (last.type === 'break') return toMinutes(PERIODS[last.after - 1].end) + 5;
  if (last.type === 'period') return toMinutes(p.start);
  const inPeriod = shown.filter((e) => e.type === 'card' && e.period === p.n).length;
  return Math.min(toMinutes(p.end) - 5, toMinutes(p.start) + inPeriod * 17);
}

function outcomeText(ev: Extract<ExamEvent, { type: 'card' }>): { stamp: string; tone: string; delta: string } {
  switch (ev.outcome) {
    case 'blocked':
      return { stamp: `${GEARS[ev.gear!].short}로 무시`, tone: 'blue', delta: '±0' };
    case 'prayed':
      return { stamp: '엄마의 기도로 무시', tone: 'blue', delta: '±0' };
    case 'lucky':
      return { stamp: '찍은 게 맞음!', tone: 'gold', delta: '+1' };
    case 'prayer':
      return { stamp: '다음 위협 무시', tone: 'gold', delta: '±0' };
    case 'guessed':
      return { stamp: `연필 ${ev.roll} · 정답!`, tone: 'gold', delta: '±0' };
    case 'down':
      return { stamp: ev.roll ? `연필 ${ev.roll} · 오답…` : '멘붕', tone: 'red', delta: `−${ev.power}` };
    default:
      return { stamp: `멘탈 −${ev.power}`, tone: 'red', delta: `−${ev.power}` };
  }
}

export default function ExamHall({ snap, coach, onAdvance, onCoachNext }: Props) {
  const g = snap.game;
  const exam = g.exam!;
  const view = snap.exam!;
  const who = g.examinee!;
  const examinee = g.players[who];
  const shown = exam.events.slice(0, view.revealed);
  const current = shown[shown.length - 1];
  const mental = current ? current.mental : exam.startMental;
  const cap = Math.max(exam.startMental, mental);
  const ratio = Math.max(0, mental) / Math.max(1, exam.startMental);
  const periodEv = [...shown].reverse().find((e) => e.type === 'period');
  const period = periodEv && periodEv.type === 'period' ? periodEv.period : 0;
  const answered = shown.filter((e): e is Extract<ExamEvent, { type: 'card' }> => e.type === 'card');
  const minutes = clockMinutes(shown);

  let face: FaceKind = 'base';
  if (view.finished) face = exam.success ? 'smug' : 'panic';
  else if (current?.type === 'card') face = current.outcome === 'hit' || current.outcome === 'down' ? 'panic' : 'smug';

  const pulse = ratio <= 0.25 ? 0.45 : ratio <= 0.5 ? 0.7 : 1.1;
  const tone = ratio <= 0.25 ? 'red' : ratio <= 0.5 ? 'amber' : 'green';

  return (
    <div className="hall" role="dialog" aria-label="실전 시험장">
      <div className="hall-bg" style={{ backgroundImage: `url(${img.bg('hall')})` }} />
      <div className="grain" />
      <div className="hall-inner">
        {coach && <CoachCard coach={coach} onNext={onCoachNext} />}

        <header className="board">
          {PERIODS.map((p) => (
            <div key={p.n} className={`board-cell ${p.n === period && !view.finished ? 'now' : ''} ${p.n < period || view.finished ? 'done' : ''}`}>
              <b>{p.n}교시</b>
              <span>{p.subject}</span>
              <em>{p.start}</em>
            </div>
          ))}
          <Clock minutes={minutes} />
        </header>

        <section className="hall-stage">
          <aside className="answer-log" aria-label="지나간 문항">
            <h4>답안지</h4>
            <ol>
              {answered.map((e) => {
                const o = outcomeText(e);
                return (
                  <li key={e.no} className={o.tone}>
                    <span className="log-no">{e.no}</span>
                    <span className="log-name">{THREATS[e.card].name}</span>
                    <b>{o.delta}</b>
                  </li>
                );
              })}
            </ol>
          </aside>

          <div className="stage-center">
            {!current && (
              <div className="announce">
                <p className="announce-tag">시험장 입실 완료</p>
                <h2>{examinee.name}의 실전</h2>
                <p>시험지 {g.paper.length}문항 · 시작 멘탈 {exam.startMental}</p>
              </div>
            )}
            {current?.type === 'period' && (
              <div className="announce" key={`p${current.period}`}>
                <p className="announce-tag">
                  {current.period}교시 · {PERIODS[current.period - 1].subject} 영역
                </p>
                <h2>
                  {answeredInPeriod(exam.events, current.period)}문항
                </h2>
                <p className="pa">📢 {VOICE_TEXT[current.period]}</p>
              </div>
            )}
            {current?.type === 'break' && (
              <div className="announce break" key={`b${current.after}`}>
                <p className="announce-tag">{current.after === 2 ? '점심시간' : '쉬는 시간'}</p>
                <h2>
                  {current.rest + current.lunch > 0 ? `멘탈 +${current.rest + current.lunch}` : '숨 고르기'}
                </h2>
                <p>
                  {current.rest ? '창밖을 보며 심호흡. ' : ''}
                  {current.lunch ? '엄마표 도시락과 따뜻한 보리차. 힘이 난다.' : ''}
                  {!current.rest && !current.lunch ? '멘탈은 이미 가득하다.' : ''}
                </p>
              </div>
            )}
            {current?.type === 'card' && <QuestionCard ev={current} />}
          </div>
        </section>

        <footer className="hall-foot">
          <div className="examinee">
            <Face charId={examinee.charId} name={examinee.name} face={face} className="examinee-face" />
            <div>
              <span>수험생</span>
              <b>{examinee.name}</b>
            </div>
          </div>
          <div className={`ecg ${tone}`} style={{ ['--pulse' as string]: `${pulse}s` }}>
            <div className="ecg-head">
              <span>멘탈</span>
              <b>
                {Math.max(0, mental)}
                <small> / {cap}</small>
              </b>
              <i className="heart">♥</i>
            </div>
            <svg viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden>
              <path d="M0 20 H70 L78 20 L84 6 L92 34 L98 20 H170 L178 20 L184 6 L192 34 L198 20 H300" />
            </svg>
            <div className="ecg-bar">
              <i style={{ width: `${Math.min(100, ratio * 100)}%` }} />
            </div>
          </div>
          <div className="hall-cta">
            {view.manual && view.waiting && !view.finished && (
              <button className="btn lamp big" onClick={onAdvance}>
                {view.revealed === 0 ? '시험지 펼치기' : '다음 문항 ▶'}
              </button>
            )}
            {!view.manual && !view.finished && <span className="watching">관전 중…</span>}
          </div>
        </footer>
      </div>

      {view.finished && <ReportCard snap={snap} onContinue={onAdvance} />}
    </div>
  );
}

function answeredInPeriod(events: ExamEvent[], period: number): number {
  return events.filter((e) => e.type === 'card' && e.period === period).length;
}

function QuestionCard({ ev }: { ev: Extract<ExamEvent, { type: 'card' }> }) {
  const t = THREATS[ev.card];
  const o = outcomeText(ev);
  return (
    <div className={`question ${o.tone}`} key={ev.no}>
      <div className="q-head">
        <b>{ev.no}.</b>
        <span>
          {ev.period}교시 · {t.kind === 'env' ? '시험장 환경' : t.kind === 'special' ? '돌발 상황' : PERIODS[ev.period - 1].subject}
        </span>
        <em>[{ev.card === 'listening' ? ev.power : t.power}점]</em>
      </div>
      <img src={img.threat(ev.card)} alt="" />
      <h3>{t.name}</h3>
      <p>{t.desc}</p>
      {ev.roll !== undefined && (
        <div className="pencil-roll" aria-label={`연필 굴리기 ${ev.roll}`}>
          <div className="pencil-body">
            <span>{ev.roll}</span>
          </div>
          <p>찍기 신공 발동 — 연필을 굴린다… 짝수면 정답!</p>
        </div>
      )}
      <span className={`result-stamp ${o.tone} ${ev.roll !== undefined ? 'late' : ''}`}>{o.stamp}</span>
    </div>
  );
}

function Clock({ minutes }: { minutes: number }) {
  const h = (minutes / 60) % 12;
  const m = minutes % 60;
  return (
    <div className="wall-clock" aria-label={`${Math.floor(minutes / 60)}시 ${m}분`}>
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="46" className="clock-face" />
        {Array.from({ length: 12 }, (_, i) => (
          <line key={i} x1="50" y1="8" x2="50" y2={i % 3 === 0 ? 15 : 12} transform={`rotate(${i * 30} 50 50)`} />
        ))}
        <line className="hand-h" x1="50" y1="50" x2="50" y2="28" style={{ transform: `rotate(${h * 30}deg)` }} />
        <line className="hand-m" x1="50" y1="50" x2="50" y2="16" style={{ transform: `rotate(${m * 6}deg)` }} />
        <circle cx="50" cy="50" r="2.5" className="clock-pin" />
      </svg>
    </div>
  );
}

function ReportCard({ snap, onContinue }: { snap: Snapshot; onContinue: () => void }) {
  const g = snap.game;
  const exam = g.exam!;
  const who = g.players[g.examinee!];
  const cards = exam.events.filter((e): e is Extract<ExamEvent, { type: 'card' }> => e.type === 'card');
  const byPeriod = PERIODS.map((p) => {
    const list = cards.filter((c) => c.period === p.n);
    const lost = list.reduce((sum, c) => sum + (c.outcome === 'hit' || c.outcome === 'down' ? c.power : 0), 0);
    const reached = exam.success || list.length > 0 || cards.some((c) => c.period > p.n);
    return { p, count: list.length, lost, reached };
  });
  return (
    <div className="report-veil">
      <div className="report paper-sheet" role="dialog" aria-label="실전 성적표">
        <header>
          <span>실전 성적 통지표</span>
          <b>{who.name}</b>
        </header>
        <table>
          <thead>
            <tr>
              <th>교시</th>
              <th>영역</th>
              <th>문항</th>
              <th>멘탈 손실</th>
            </tr>
          </thead>
          <tbody>
            {byPeriod.map(({ p, count, lost, reached }) => (
              <tr key={p.n} className={reached ? '' : 'skip'}>
                <td>{p.n}</td>
                <td>{p.subject}</td>
                <td>{reached ? count : '—'}</td>
                <td>{reached ? (lost ? `−${lost}` : '0') : '응시 못 함'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="report-final">
          최종 멘탈 <b>{Math.max(0, exam.finalMental)}</b>
        </p>
        <span className={`big-stamp ${exam.success ? 'pass' : 'fail'}`}>
          {exam.success ? (
            <>
              합격
              <br />
              도장
            </>
          ) : (
            <>
              재수
              <br />
              도장
            </>
          )}
        </span>
        {snap.awaitingContinue && (
          <button className="btn ink big" onClick={onContinue}>
            계속
          </button>
        )}
      </div>
    </div>
  );
}
