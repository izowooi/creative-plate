import { useEffect, useRef, useState } from 'react';
import { BOSS_REVEAL_MS, REVEAL_MS, SEAT_MS, type Snapshot } from '../game/controller.ts';
import type { Coach } from '../game/tutorial.ts';
import { burst, centerOf } from '../fx/particles.ts';
import { CHARACTER_BY_ID, type Face as FaceKind } from '../shared/characters.ts';
import {
  BASE_SLACK,
  BASE_STAMINA,
  DEADLINE_MIN,
  GEARS,
  RIDE_MIN,
  SEAT_STREAK,
  TAXI_COST,
  THREATS,
  clock,
  departureMin,
  type CommuteCardEvent,
  type CommuteEvent,
} from '../shared/rules.ts';
import { CoachCard, Face, Kinetic, LineBadge, Rolling, css, img, kindLabel, reducedMotion } from './Bits.tsx';

interface Props {
  snap: Snapshot;
  coach: Coach | null;
  onAdvance: () => void;
  onCoachNext: () => void;
}

function isCard(e: CommuteEvent | undefined): e is CommuteCardEvent {
  return e?.type === 'card';
}

function outcomeText(ev: CommuteCardEvent): { tone: 'good' | 'bad' | 'warn' | 'dead'; main: string; sub?: string } {
  const unit = ev.kind === 'crowd' ? '기력' : '분';
  switch (ev.outcome) {
    case 'blocked':
      return { tone: 'good', main: ev.gear ? `${GEARS[ev.gear].short} 방어!` : '피해 없음', sub: '무사 통과' };
    case 'bonus':
      return { tone: 'good', main: ev.card === 'express' ? '여유 +3분' : '기력 +2', sub: THREATS[ev.card].name };
    case 'taxi':
      return { tone: 'warn', main: '택시 탑승!', sub: `지연은 없던 일로 · 멀미로 기력 -${TAXI_COST}` };
    case 'down':
      return { tone: 'dead', main: `기력 -${ev.damage}`, sub: '탈진… 더는 못 버틴다' };
    case 'late':
      return { tone: 'dead', main: `${ev.damage}분 지연`, sub: '지각 확정' };
    default:
      return {
        tone: 'bad',
        main: ev.kind === 'crowd' ? `${unit} -${ev.damage}` : `${ev.damage}${unit} 지연`,
        sub: ev.eased ? `이어폰이 ${ev.eased} 줄여 줌` : undefined,
      };
  }
}

export default function CommuteScene({ snap, coach, onAdvance, onCoachNext }: Props) {
  const g = snap.game;
  const run = g.run!;
  const view = snap.run!;
  const events = run.events;
  const who = g.players[g.commuter!];
  const char = who.charId ? CHARACTER_BY_ID[who.charId] : null;
  const root = useRef<HTMLDivElement>(null);

  /** 결과까지 화면에 반영된 사건 수. 역에 들어선 뒤 제보가 뒤집히는 순간에 따라잡는다 */
  const [applied, setApplied] = useState(view.revealed);
  const [seatShown, setSeatShown] = useState(view.revealed);
  const [impact, setImpact] = useState<{ id: number; kind: string } | null>(null);

  useEffect(() => {
    if (view.revealed <= applied) return;
    const ev = events[view.revealed - 1];
    const target = view.revealed;
    if (!isCard(ev)) {
      setApplied(target);
      setSeatShown(target);
      if (ev.type === 'depart' && g.gear.includes('coffee')) {
        const c = centerOf(root.current?.querySelector('[data-gear="coffee"]') ?? null);
        setTimeout(() => burst('ice', c.x, c.y, 16), 250);
      }
      return;
    }
    const quick = reducedMotion();
    const boss = ev.card === 'sindorim';
    const timers: number[] = [];
    if (boss && !quick) {
      timers.push(window.setTimeout(() => burst('crowd', 0, window.innerHeight * 0.62, 26), 1250));
      timers.push(window.setTimeout(() => burst('crowd', 0, window.innerHeight * 0.7, 18), 1900));
    }
    timers.push(
      window.setTimeout(
        () => {
          setApplied(target);
          setImpact({ id: target, kind: ev.outcome === 'hit' ? `hit-${ev.kind === 'crowd' ? 'crowd' : 'delay'}` : ev.outcome });
          const stage = centerOf(root.current?.querySelector('.run-card') ?? null);
          if (ev.outcome === 'hit' || ev.outcome === 'down') {
            if (ev.kind === 'crowd') burst('crowd', 0, stage.y + 40, ev.outcome === 'down' ? 22 : 8 + ev.damage * 3);
            else burst('spark', stage.x, stage.y, 26);
          } else if (ev.outcome === 'late') {
            const c = centerOf(root.current?.querySelector('.run-clock') ?? null);
            burst('spark', c.x, c.y, 40, { color: '#ff5a4d' });
          } else if (ev.outcome === 'blocked' || ev.outcome === 'bonus') {
            burst('ring', stage.x, stage.y, 3);
            burst('spark', stage.x, stage.y, 14, { color: '#4dff8a' });
          } else if (ev.outcome === 'taxi') {
            burst('spark', stage.x, stage.y, 30, { color: '#ffd23f' });
          }
          if (ev.seated) {
            timers.push(
              window.setTimeout(() => {
                setSeatShown(target);
                const c = centerOf(root.current?.querySelector('.rg-stamina') ?? null);
                burst('ring', c.x, c.y, 2);
              }, SEAT_MS),
            );
          } else {
            setSeatShown(target);
          }
        },
        (boss ? BOSS_REVEAL_MS : REVEAL_MS) + 260,
      ),
    );
    return () => timers.forEach(clearTimeout);
    // 새로 공개된 사건이 있을 때만 실행한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.revealed]);

  useEffect(() => {
    if (!view.finished || !run.success) return;
    const t = setTimeout(() => {
      burst('confetti', window.innerWidth * 0.25, window.innerHeight * 0.8, 46);
      burst('confetti', window.innerWidth * 0.75, window.innerHeight * 0.8, 46);
    }, 1200);
    return () => clearTimeout(t);
  }, [view.finished, run.success]);

  const cur = events[view.revealed - 1];
  const shown = events[applied - 1];
  const approaching = view.revealed > applied;
  const cards = events.filter(isCard);
  const total = g.route.length;
  const doneCards = events.slice(0, applied).filter(isCard).length;

  // 화면에 보이는 자원. 출발 전에는 준비물 보정 전의 기본값에서 시작해 굴러 올라간다
  let stamina = shown ? shown.stamina : BASE_STAMINA;
  const slack = shown ? shown.slack : BASE_SLACK;
  const seatPending = isCard(shown) && shown.seated && seatShown < applied;
  if (seatPending) stamina -= 1;
  const streak = isCard(shown) ? (seatPending ? SEAT_STREAK : shown.streak) : 0;
  const seatBanner = isCard(shown) && shown.seated && seatShown === applied && !view.finished;

  const depart = departureMin(total, run.startSlack);
  const legs = shown?.type === 'arrive' ? total + 1 : doneCards;
  const now = shown ? depart + legs * RIDE_MIN + (run.startSlack - slack) : depart;
  const eta = DEADLINE_MIN - slack;

  const failed = isCard(shown) && (shown.outcome === 'down' || shown.outcome === 'late');
  const boss = isCard(cur) && cur.card === 'sindorim' && approaching;
  const taxi = isCard(shown) && shown.outcome === 'taxi' && applied === view.revealed && !view.finished;
  const moving = approaching || shown?.type === 'depart';
  const lastCard = cards[Math.min(cards.length, doneCards) - 1];
  const mood: FaceKind =
    failed || (isCard(shown) && shown.outcome === 'hit' && (stamina <= 2 || slack <= 1))
      ? 'panic'
      : isCard(shown) && (shown.outcome === 'blocked' || shown.outcome === 'bonus')
        ? 'smug'
        : view.finished && run.success
          ? 'smug'
          : 'base';

  const stationLabel = !cur ? '승강장' : cur.type === 'depart' ? '출발' : cur.type === 'arrive' ? '회사' : cur.station;
  const cta = view.finished
    ? snap.awaitingContinue
      ? '계속'
      : null
    : view.manual && view.waiting
      ? view.revealed === 0
        ? null
        : doneCards >= total
          ? '회사로'
          : '다음 역'
      : null;

  return (
    <div
      ref={root}
      className={`run ${moving ? 'moving' : 'stopped'} ${boss ? 'boss-on' : ''} ${failed ? 'failed' : ''} ${view.finished ? 'finished' : ''}`}
      data-impact={impact?.kind}
      onPointerMove={(e) => {
        if (e.pointerType === 'touch') return;
        e.currentTarget.style.setProperty('--px', String(e.clientX / window.innerWidth - 0.5));
        e.currentTarget.style.setProperty('--py', String(e.clientY / window.innerHeight - 0.5));
      }}
    >
      <div className="run-cam" key={impact?.id ?? 0}>
        <div className="scene-photo run-photo">
          <img src={img.bg('car')} alt="" draggable={false} />
          {[0, 1, 2].map((i) => (
            <div key={i} className={`car-window w${i}`}>
              <span className="tunnel" />
              <span className="station-light" />
            </div>
          ))}
        </div>
      </div>
      <div className="run-shade" />
      <div className="run-flash" key={`f${impact?.id ?? 0}`} />

      <header className="run-hud">
        <div className="led-board run-led">
          <LineBadge size={30} />
          <div className="run-station">
            <small>{!cur ? '탑승 대기' : cur.type === 'arrive' ? '종착' : approaching ? '이번 역은' : '이번 역'}</small>
            <Kinetic key={stationLabel} text={stationLabel} className="station-name" step={40} />
          </div>
          <div className={`run-clock ${slack < 0 ? 'over' : slack <= 1 ? 'tight' : ''}`}>
            <small>현재 시각</small>
            <b>
              <Rolling value={clock(now)} />
            </b>
            <span>
              도착 예정 <Rolling value={clock(eta)} /> / 09:00
            </span>
          </div>
        </div>
        <RouteStrip cards={cards} total={total} done={doneCards} arrived={shown?.type === 'arrive'} approaching={approaching} />
      </header>

      <div className="run-stage">
        {coach && !view.finished && <CoachCard coach={coach} onNext={onCoachNext} />}

        {view.revealed === 0 && (
          <div className="boarding">
            <span className="boarding-tag">내일의 발표자</span>
            <div className="boarding-who">
              <Face charId={who.charId} name={who.name} face="base" />
              <div>
                <b>
                  {who.name}
                  {char && <small>{char.rank}</small>}
                </b>
                <span>
                  {total}개 역 · 준비물 {g.gear.length}개 · 9시 정각까지
                </span>
              </div>
            </div>
            {view.manual ? (
              <button className={`tag-pad ${view.waiting ? '' : 'tagged'}`} disabled={!view.waiting} onClick={onAdvance}>
                <span className="tag-ring" aria-hidden>
                  <span className="tag-card" />
                </span>
                <span className="tag-text">
                  <small>교통카드를 대 주세요</small>
                  <b>삑— 출발</b>
                </span>
              </button>
            ) : (
              <p className="boarding-wait">개찰구를 통과하는 중…</p>
            )}
          </div>
        )}

        {cur?.type === 'depart' && (
          <div className="depart-note" key="depart">
            <Kinetic text="출입문 닫습니다" className="depart-title" step={50} />
            <div className="loadout">
              {g.gear.includes('coffee') && <span className="load-chip good">아아 · 기력 +2</span>}
              {g.gear.includes('app') && <span className="load-chip good">알림 앱 · 여유 +4분</span>}
              {g.gear.length === 0 && <span className="load-chip bad">맨몸 출근</span>}
            </div>
          </div>
        )}

        {isCard(cur) && (
          <div className={`run-card ${approaching ? 'approach' : 'revealed'}`} key={view.revealed} data-kind={cur.kind} data-outcome={approaching ? '' : cur.outcome}>
            <div className="rc-inner">
              <div className="rc-back">
                <LineBadge size={46} />
                <b>{cur.no}번째 역</b>
                <span>누군가 올린 제보</span>
              </div>
              <div className="rc-front">
                <img src={img.threat(cur.card)} alt="" draggable={false} />
                <div className="rc-meta">
                  <span className="kind-chip" data-kind={cur.kind}>
                    {kindLabel(cur.card)}
                  </span>
                  <h3>{THREATS[cur.card].name}</h3>
                  <p>{THREATS[cur.card].desc}</p>
                </div>
                {!approaching && <Outcome ev={cur} />}
              </div>
            </div>
          </div>
        )}

        {cur?.type === 'arrive' && !view.finished && (
          <div className="depart-note" key="arrive">
            <Kinetic text="회사가 보인다" className="depart-title" step={50} />
          </div>
        )}

        {seatBanner && (
          <div className="seat-banner" key={`seat${applied}`} role="status">
            <Kinetic text="자리 났다!" step={55} />
            <span>연속 {SEAT_STREAK}번 무사 통과 · 기력 +1</span>
          </div>
        )}
      </div>

      <footer className="run-foot">
        <div className="run-who" style={css({ '--accent': char?.color ?? '#19a04b' })}>
          <Face charId={who.charId} name={who.name} face={mood} />
          <div>
            <b>{who.name}</b>
            <span>{view.manual ? '내가 출근 중' : '출근 중 · 구경'}</span>
          </div>
        </div>

        <div className="run-gauges">
          <div className={`rg rg-stamina ${stamina <= 1 ? 'danger' : ''}`}>
            <em>기력</em>
            <b>
              <Rolling value={Math.max(0, stamina)} />
            </b>
            <span className="pips">
              {Array.from({ length: Math.max(6, stamina) }, (_, i) => (
                <i key={i} className={i < stamina ? 'on' : ''} />
              ))}
            </span>
            {isCard(shown) && applied === view.revealed && <Floater ev={shown} kind="crowd" seat={shown.seated && !seatPending} k={applied} />}
          </div>
          <div className={`rg rg-slack ${slack < 0 ? 'over' : slack <= 1 ? 'danger' : ''}`}>
            <em>여유 시간</em>
            <b>
              <Rolling value={slack < 0 ? `-${-slack}` : slack} />
              <small>분</small>
            </b>
            <span className="slack-bar">
              <i style={{ width: `${Math.max(0, Math.min(1, slack / 12)) * 100}%` }} />
            </span>
            {isCard(shown) && applied === view.revealed && <Floater ev={shown} kind="delay" seat={false} k={applied} />}
          </div>
          <div className="rg rg-streak" title={`위협을 연속 ${SEAT_STREAK}번 무사히 넘기면 자리가 납니다`}>
            <em>빈자리</em>
            <span className="seat-dots">
              {Array.from({ length: SEAT_STREAK }, (_, i) => (
                <i key={i} className={i < streak ? 'on' : ''} />
              ))}
            </span>
          </div>
        </div>

        <div className="run-gear">
          {g.gear.map((id) => (
            <span key={id} className={`rgear ${isCard(shown) && shown.gear === id && applied === view.revealed ? 'used' : ''}`} data-gear={id} title={`${GEARS[id].name}: ${GEARS[id].desc}`}>
              <img src={img.gear(id)} alt={GEARS[id].short} />
            </span>
          ))}
          {g.gear.length === 0 && <span className="rgear-none">준비물 없음</span>}
        </div>

        {cta && !view.finished && (
          <button className="btn primary big next" onClick={onAdvance}>
            {cta}
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden>
              <path d="M8 5l11 7-11 7z" />
            </svg>
          </button>
        )}
        {!cta && !view.finished && view.revealed > 0 && <span className="run-auto">{approaching ? '역으로 진입 중…' : view.manual ? '…' : '다음 역으로 이동 중…'}</span>}
      </footer>

      {boss && (
        <div className="boss" role="status">
          <div className="boss-stripes" />
          <span className="boss-pre">이번 역은</span>
          <Kinetic text="신도림" className="boss-name" step={170} />
          <span className="boss-sub">신도림, 신도림입니다 · 러시아워 · 기력 -5</span>
        </div>
      )}

      {taxi && (
        <div className="taxi-sweep" key={`taxi${applied}`} role="status">
          <span className="taxi-light" />
          <Kinetic text="택시!" step={90} />
          <em>기사님, 회사까지요. 제일 빠른 길로요.</em>
        </div>
      )}

      {view.finished && (
        <Finish
          success={run.success}
          late={isCard(lastCard) && lastCard.outcome === 'late'}
          station={lastCard?.station ?? ''}
          threat={lastCard ? THREATS[lastCard.card].name : ''}
          arrive={clock(DEADLINE_MIN - run.finalSlack)}
          slack={run.finalSlack}
          stamina={run.finalStamina}
          cta={cta}
          onAdvance={onAdvance}
        />
      )}
      {view.finished && coach && (
        <div className="finish-coach">
          <CoachCard coach={coach} onNext={onCoachNext} />
        </div>
      )}
    </div>
  );
}

function Outcome({ ev }: { ev: CommuteCardEvent }) {
  const o = outcomeText(ev);
  return (
    <div className={`rc-outcome ${o.tone}`}>
      {ev.gear && (ev.outcome === 'blocked' || ev.outcome === 'taxi') && <img src={img.gear(ev.gear)} alt="" />}
      <div>
        <b>{o.main}</b>
        {o.sub && <span>{o.sub}</span>}
      </div>
    </div>
  );
}

/** 게이지 위로 떠오르는 변화량 */
function Floater({ ev, kind, seat, k }: { ev: CommuteCardEvent; kind: 'crowd' | 'delay'; seat: boolean; k: number }) {
  let text: string | null = null;
  let good = false;
  if (kind === 'crowd') {
    if (ev.outcome === 'taxi') text = `-${TAXI_COST}`;
    else if (ev.kind === 'crowd' && ev.damage > 0) text = `-${ev.damage}`;
    else if (ev.card === 'seat') {
      text = '+2';
      good = true;
    }
    if (seat) {
      text = text ? `${text} +1` : '+1';
      good = !text.startsWith('-');
    }
  } else if (ev.kind !== 'crowd') {
    if (ev.card === 'express') {
      text = '+3분';
      good = true;
    } else if (ev.damage > 0) text = `-${ev.damage}분`;
  }
  if (!text) return null;
  return (
    <span className={`floater ${good ? 'good' : 'bad'}`} key={`${k}${text}`}>
      {text}
    </span>
  );
}

function RouteStrip({
  cards,
  total,
  done,
  arrived,
  approaching,
}: {
  cards: CommuteCardEvent[];
  total: number;
  done: number;
  arrived: boolean;
  approaching: boolean;
}) {
  // 열차 위치: 0 = 출발, total + 1 = 회사
  const at = arrived ? total + 1 : done + (approaching ? 1 : 0);
  const span = total + 1;
  return (
    <div className="strip" aria-label={`노선 진행 ${done}/${total}`}>
      <span className="strip-rail" />
      <span className="strip-fill" style={{ width: `${(at / span) * 100}%` }} />
      {Array.from({ length: total }, (_, i) => {
        const ev = i < done ? cards[i] : null;
        return (
          <span key={i} className={`strip-dot ${ev ? `done ${ev.outcome}` : ''} ${i === done && approaching ? 'coming' : ''}`} style={{ left: `${((i + 1) / span) * 100}%` }}>
            {ev && <em>{ev.station}</em>}
          </span>
        );
      })}
      <span className="strip-office" style={{ left: '100%' }}>
        회사
      </span>
      <span className="strip-train" style={{ left: `${(at / span) * 100}%` }}>
        <i />
      </span>
    </div>
  );
}

function Finish({
  success,
  late,
  station,
  threat,
  arrive,
  slack,
  stamina,
  cta,
  onAdvance,
}: {
  success: boolean;
  late: boolean;
  station: string;
  threat: string;
  arrive: string;
  slack: number;
  stamina: number;
  cta: string | null;
  onAdvance: () => void;
}) {
  const title = success ? '정시 출근' : late ? '지각' : '탈진';
  return (
    <div className={`finish ${success ? 'ok' : 'ng'}`} role="status">
      <div className="finish-photo">
        <img src={img.bg(success ? 'office' : 'late')} alt="" draggable={false} />
      </div>
      <div className="finish-door left" />
      <div className="finish-door right" />
      <div className="finish-body">
        <span className="finish-time">
          <small>{success ? '회사 도착' : late ? '도착 예정' : '멈춘 곳'}</small>
          <b>{success || late ? <Rolling value={arrive} /> : `${station}역`}</b>
        </span>
        <div className="finish-stamp">
          <Kinetic text={title} step={90} />
        </div>
        <p className="finish-line">
          {success
            ? `${slack === 0 ? '9시 정각, 문을 열고 들어섰다' : `9시 ${slack}분 전에 도착`} · 남은 기력 ${stamina}`
            : late
              ? `${station}역 「${threat}」에 발이 묶였다 · ${-slack}분 지각`
              : `${station}역 「${threat}」에서 쓰러졌다 · 기력 0`}
        </p>
        <span className={`finish-seal ${success ? 'win' : 'fail'}`}>{success ? '칼출근 도장 +1' : '지각 도장 +1'}</span>
        {cta && (
          <button className="btn primary big" onClick={onAdvance}>
            {cta}
          </button>
        )}
      </div>
    </div>
  );
}
