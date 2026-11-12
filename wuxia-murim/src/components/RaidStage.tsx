import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { raidHud, type GameController, type Snapshot } from '../game/controller.ts';
import { CHARACTER_BY_ID } from '../shared/characters.ts';
import { ARTS, ART_ORDER, FOES, GATE_REST, MOMENTUM_MAX, PLUM_HEAL, STAGES, type RaidEvent, type Stage } from '../shared/rules.ts';
import { Kinetic, Portrait, RollingNumber, TagChips, img } from './Bits.tsx';
import { burst, burstAt, reducedMotion } from './Particles.tsx';

type FoeEvent = Extract<RaidEvent, { type: 'foe' }>;
type Impact = '' | 'freeze' | 'shake';

const STAGE_BG: Record<Stage, string> = { 1: 'outer', 2: 'inner', 3: 'throne' };

function caption(ev: FoeEvent, beat: string): string {
  const name = FOES[ev.card].name;
  if (beat === 'enter') return ev.card === 'cheonma' ? '천마가 옥좌에서 일어선다' : ev.outcome === 'boon' || ev.outcome === 'alarm' || ev.card === 'trap' ? `${name}!` : `${name} 출현!`;
  if (beat === 'tick') return `몸에 퍼진 독이 끓는다… 기혈 -${ev.poisonTick}`;
  if (beat === 'plum') return `기세 충만 — 매화검법! 기혈 +${PLUM_HEAL}`;
  switch (ev.outcome) {
    case 'slain':
      if (ev.art === 'sword') return `이기어검 — ${name}, 일검에 베었다`;
      if (ev.art === 'staff') return `타구봉법! ${name}, 봉 끝에 쓸려 나갔다`;
      return ev.card === 'trap' ? '천잠보의가 함정의 살을 모두 튕겨 냈다' : `천잠보의가 ${name}의 암기를 튕겨 냈다`;
    case 'hit':
      return `${ev.damage}의 피해를 입고 돌파${ev.poisoned ? ' · 중독!' : ''}`;
    case 'graze':
      return ev.card === 'trap' ? '함정은 헛돌았다. 피해 없음' : `${name}의 일격을 흘려 냈다. 피해 없음`;
    case 'boon':
      return '은거 기인이 혈도를 짚어 주었다. 기혈 +2';
    case 'alarm':
      return '봉화가 올랐다! 이후 모든 적의 강도 +1';
    case 'down':
      return ev.byPoison ? '독이 심장에 닿았다…' : `${name}에게 쓰러졌다…`;
  }
}

export default function RaidStage({ snap, controller }: { snap: Snapshot; controller: GameController }) {
  const g = snap.game;
  const raid = g.raid!;
  const view = snap.raid!;
  const events = raid.events;
  const ev = events[view.index] as RaidEvent | undefined;
  const foe = ev?.type === 'foe' ? ev : null;
  const raider = g.players[g.raider!];
  const aura = raider.charId ? CHARACTER_BY_ID[raider.charId].color : '#7fa8ff';
  const hud = raidHud(events, view, raid.startHp);

  let stage: Stage = 1;
  for (let i = 0; i <= view.index; i++) {
    const e = events[i];
    if (e?.type === 'stage') stage = e.stage;
  }
  const stageEv = ev?.type === 'stage' ? ev : null;
  const total = events.filter((e) => e.type === 'foe').length || 1;
  const progress = foe ? foe.no / total : stage === 1 ? 0 : 0.5;

  const [impact, setImpact] = useState<Impact>('');
  const heroRef = useRef<HTMLDivElement>(null);
  const foeRef = useRef<HTMLDivElement>(null);
  const settled = view.beat === 'resolve' || view.beat === 'plum';

  // 격돌: 짧게 멈췄다가(히트스톱) 흑백 반전 한 컷, 그 뒤 흔들림과 입자
  useEffect(() => {
    if (!foe) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));
    const hero = heroRef.current;
    const enemy = foeRef.current;
    if (view.beat === 'tick') burstAt(hero, 'poison', 22);
    if (view.beat === 'plum') {
      burst('petal', window.innerWidth / 2, window.innerHeight / 2, 110, 1.5);
      burstAt(hero, 'gold', 24);
    }
    if (view.beat === 'resolve') {
      const o = foe.outcome;
      const delay = foe.art === 'sword' ? 1050 : 0;
      later(delay, () => {
        if (o === 'boon') return burstAt(hero, 'gold', 40);
        if (o === 'alarm') return burstAt(enemy, 'ember', 50, 1.4);
        if (!reducedMotion()) setImpact('freeze');
        later(90, () => {
          setImpact('shake');
          if (o === 'slain') {
            burstAt(enemy, foe.art === 'staff' ? 'spark' : 'qi', foe.art === 'sword' ? 90 : 40, foe.art === 'sword' ? 1.6 : 1);
            burstAt(enemy, 'ink', 26, 1.1);
          } else if (o === 'graze') {
            burstAt(hero, 'spark', 26);
          } else {
            burstAt(hero, 'blood', o === 'down' ? 60 : 26, o === 'down' ? 1.4 : 1);
            burstAt(hero, 'ink', o === 'down' ? 40 : 12, 1);
            if (foe.poisoned) burstAt(hero, 'poison', 18);
          }
        });
        later(560, () => setImpact(''));
      });
    }
    return () => {
      timers.forEach(clearTimeout);
      setImpact('');
    };
  }, [view.index, view.beat]); // eslint-disable-line react-hooks/exhaustive-deps

  const shownOutcome = foe && settled ? foe.outcome : '';
  const heroState = !foe || !settled ? (view.beat === 'tick' ? 'sick' : view.beat === 'enter' ? 'ready' : 'run') : foe.outcome === 'down' ? 'fallen' : foe.outcome === 'hit' ? 'hurt' : foe.outcome === 'slain' ? 'strike' : foe.outcome === 'graze' ? 'guard' : 'calm';
  const finished = view.finished;
  const last = [...events].reverse().find((e): e is FoeEvent => e.type === 'foe');

  return (
    <div
      className={`raid stage-${stage} beat-${view.beat} ${impact ? `impact-${impact}` : ''} ${finished ? 'finished' : ''} ${foe?.card === 'cheonma' ? 'vs-boss' : ''}`}
      style={{ ['--aura' as string]: aura, ['--pan' as string]: progress } as CSSProperties}
    >
      <div className="raid-cam">
        <div className="raid-bgs" aria-hidden>
          {STAGES.map((s) => (
            <div key={s.n} className={`raid-bg ${s.n === stage ? 'on' : ''}`} style={{ backgroundImage: `url(${img.bg(STAGE_BG[s.n])})` }} />
          ))}
        </div>
        <div className="fog fog-a" />
        <div className="fog fog-b" />
        <div className="speedlines" aria-hidden />

        <div className="duel">
          <div className={`panel panel-hero hero-${heroState}`} ref={heroRef}>
            <img src={img.foe('hero')} alt="" draggable={false} />
            <i className="panel-flash" />
            {foe && settled && foe.outcome === 'graze' && <i className="shield-ring" />}
          </div>

          {foe && view.beat !== 'omen' && (
            <div
              key={view.index}
              ref={foeRef}
              className={`panel panel-foe foe-${foe.card} ${shownOutcome ? `out-${shownOutcome}` : ''} ${settled && foe.art ? `by-${foe.art}` : ''} ${foe.card === 'cheonma' ? 'panel-boss' : ''}`}
            >
              <div className="half half-a" style={{ backgroundImage: `url(${img.foe(foe.card)})` }} />
              <div className="half half-b" style={{ backgroundImage: `url(${img.foe(foe.card)})` }} />
              <i className="cut-line" />
              <span className="foe-hanja" aria-hidden>
                {FOES[foe.card].hanja}
              </span>
            </div>
          )}

          <div className="floaters" aria-hidden>
            {foe && view.beat === 'tick' && (
              <b key={`t${view.index}`} className="floater poison at-hero">
                -{foe.poisonTick} <small>독</small>
              </b>
            )}
            {foe && view.beat === 'resolve' && foe.damage > 0 && (
              <b key={`d${view.index}`} className="floater dmg at-hero">
                -{foe.damage}
              </b>
            )}
            {foe && view.beat === 'resolve' && foe.poisoned && (
              <b key={`p${view.index}`} className="floater poison at-hero late">
                중독 +1
              </b>
            )}
            {foe && view.beat === 'resolve' && foe.outcome === 'boon' && (
              <b key={`b${view.index}`} className="floater heal at-hero">
                +2
              </b>
            )}
            {foe && view.beat === 'resolve' && foe.outcome === 'slain' && (
              <b key={`s${view.index}`} className={`floater slain at-foe ${foe.art === 'sword' ? 'later' : ''}`}>
                {foe.art === 'sword' ? '一劍' : foe.art === 'staff' ? '打' : '彈'}
              </b>
            )}
            {foe && view.beat === 'resolve' && foe.outcome === 'graze' && (
              <b key={`g${view.index}`} className="floater guard at-hero">
                無傷
              </b>
            )}
            {foe && view.beat === 'plum' && (
              <b key={`h${view.index}`} className="floater heal at-hero">
                +{PLUM_HEAL}
              </b>
            )}
          </div>
        </div>
      </div>

      {/* 푸른 상태창 */}
      <div className="raid-hud">
        <div className="hud-who">
          <Portrait charId={raider.charId} emotion={hud.hp <= 2 ? 'nervous' : 'calm'} />
          <span>
            <i>잠입객</i>
            <b>{raider.name}</b>
          </span>
        </div>
        <div className={`hud-hp ${hud.hp <= 2 ? 'danger' : ''}`}>
          <span>
            <em>氣血</em> 기혈
          </span>
          <RollingNumber value={Math.max(0, hud.hp)} sound />
          <div className="hp-pips">
            {Array.from({ length: Math.max(raid.startHp, hud.hp, 0) }, (_, i) => (
              <u key={i} className={i < hud.hp ? 'on' : ''} />
            ))}
          </div>
        </div>
        <div className="hud-row">
          <div className={`hud-momentum m${hud.momentum}`} title={`기세 ${hud.momentum}/${MOMENTUM_MAX}`}>
            <span>기세</span>
            {Array.from({ length: MOMENTUM_MAX }, (_, i) => (
              <u key={i} className={i < hud.momentum ? 'on' : ''} />
            ))}
          </div>
          <div className={`hud-poison ${hud.poison > 0 ? 'on' : ''}`} key={hud.poison}>
            <span>중독</span>
            <b>{hud.poison}</b>
          </div>
        </div>
        <div className="hud-arts">
          {ART_ORDER.map((id) => {
            const has = g.arts.includes(id);
            const firing = foe && settled && foe.art === id;
            const spent = id === 'sword' && hud.swordUsed && !firing;
            return (
              <span key={id} className={`hud-art ${has ? '' : 'gone'} ${spent ? 'spent' : ''} ${firing ? 'firing' : ''}`} title={`${ARTS[id].name}: ${ARTS[id].desc}`}>
                <img src={img.art(id)} alt={ARTS[id].short} />
              </span>
            );
          })}
        </div>
      </div>

      {/* 살생부: 지워 나가는 명단 */}
      <div className="raid-roster">
        <div className="stage-track" aria-label={`현재 ${STAGES[stage - 1].name}`}>
          {STAGES.map((s) => (
            <span key={s.n} className={s.n === stage ? 'on' : s.n < stage ? 'past' : ''}>
              <em>{s.hanja}</em>
              {s.name}
            </span>
          ))}
        </div>
        <ol>
          {g.pile.map((card, slot) => {
            const state = hud.cleared[slot];
            const current = foe?.slot === slot && !state;
            const known = state || current;
            const by = g.players[g.pileBy[slot]];
            return (
              <li
                key={slot}
                className={`node ${state ?? ''} ${current ? 'current' : ''}`}
                style={{ ['--by' as string]: by.charId ? CHARACTER_BY_ID[by.charId].color : '#7fa8ff' } as CSSProperties}
                title={known ? `${FOES[card].name} — ${by.name}이(가) 올림` : '아직 모른다'}
              >
                {known ? <img src={img.foe(card)} alt={FOES[card].name} /> : <span>?</span>}
              </li>
            );
          })}
        </ol>
      </div>

      {/* 적 이름: 붓글씨 키네틱 타이포 */}
      {foe && view.beat !== 'omen' && !finished && (
        <div className={`foe-plate ${foe.card === 'cheonma' ? 'boss' : ''}`} key={`n${view.index}`}>
          <Kinetic className="foe-name" text={FOES[foe.card].name} step={50} />
          <div className="foe-meta">
            <TagChips tags={FOES[foe.card].tags} />
            {foe.card !== 'hermit' && foe.card !== 'beacon' && (
              <i className="pow">
                강도 <b>{foe.power}</b>
              </i>
            )}
            <small>{g.players[g.pileBy[foe.slot]].name}의 밀서</small>
          </div>
        </div>
      )}

      {/* 장면 사이의 먹 붓질 와이프 */}
      {stageEv && (
        <div className="ink-wipe" key={`w${view.index}`} aria-hidden>
          <i />
          <i />
          <i />
        </div>
      )}
      {stageEv && (
        <div className={`stage-banner ${stageEv.empty && stageEv.stage === 3 ? 'empty' : ''}`} key={`s${view.index}`}>
          <Kinetic className="stage-hanja" text={STAGES[stageEv.stage - 1].hanja} step={160} delay={420} />
          <Kinetic className="stage-name" text={stageEv.empty && stageEv.stage === 3 ? '옥좌는 비어 있었다' : STAGES[stageEv.stage - 1].name} step={60} delay={700} />
          {stageEv.rest > 0 && <span className="stage-rest">운기조식 · 기혈 +{GATE_REST}</span>}
        </div>
      )}

      {view.beat === 'intro' && (
        <div className="raid-intro">
          <i className="intro-slash" />
          <Kinetic className="intro-hanja" text="潛入" step={220} delay={300} />
          <Kinetic className="intro-text" text="마교 총단 잠입" step={70} delay={800} />
          <p>
            {raider.name}, 살생부 {g.pile.length}장 · 남은 무공 {g.arts.length}종 · 기혈 {raid.startHp}
          </p>
        </div>
      )}

      {view.beat === 'omen' && (
        <div className="omen">
          <div className="omen-art" style={{ backgroundImage: `url(${img.foe('cheonma')})` }} />
          <i className="omen-bolt" />
          <div className="omen-type" aria-label="천마 강림">
            <span>天</span>
            <span>魔</span>
          </div>
          <Kinetic className="omen-sub" text="천마 강림" step={120} delay={1900} />
        </div>
      )}

      {foe && view.beat === 'resolve' && foe.art === 'sword' && (
        <div className="cutin cutin-sword" key={`c${view.index}`}>
          <div className="cutin-art" style={{ backgroundImage: `url(${img.bg('cut-sword')})` }} />
          <Kinetic className="cutin-hanja" text="以氣馭劍" step={90} delay={150} />
          <span className="cutin-name">이기어검</span>
          <i className="screen-slash" />
        </div>
      )}
      {foe && view.beat === 'plum' && (
        <div className="cutin cutin-plum" key={`m${view.index}`}>
          <div className="cutin-art" style={{ backgroundImage: `url(${img.bg('cut-plum')})` }} />
          <Kinetic className="cutin-hanja" text="梅花劍法" step={90} delay={150} />
          <span className="cutin-name">매화검법 · 기혈 +{PLUM_HEAL}</span>
        </div>
      )}

      <i className="impact-frame" aria-hidden />
      <i className="hurt-vignette" aria-hidden />

      <div className="raid-foot">
        {finished ? null : view.waiting ? (
          <button className="btn btn-primary btn-go" onClick={() => controller.advance()} autoFocus>
            {view.beat === 'intro' ? '총단의 담을 넘는다' : stageEv?.stage === 3 && stageEv.empty ? '옥좌를 지나간다' : '나아간다'}
          </button>
        ) : (
          foe && view.beat !== 'omen' && (
            <p className={`raid-caption ${shownOutcome}`} key={`${view.index}-${view.beat}`}>
              {caption(foe, view.beat)}
            </p>
          )
        )}
      </div>

      {finished && (
        <div className={`raid-finish ${raid.success ? 'win' : 'lose'}`}>
          <i className="finish-ink" />
          <Kinetic className="finish-hanja" text={raid.success ? '成功' : '失敗'} step={260} delay={200} />
          <Kinetic className="finish-text" text={raid.success ? '잠입 성공' : '잠입 실패'} step={70} delay={800} />
          <p>
            {raid.success
              ? `${raider.name}, 기혈 ${raid.finalHp}을 남기고 살아 돌아왔다. 공적 +1`
              : `${raider.name}, ${last?.byPoison ? '몸에 퍼진 독' : last ? FOES[last.card].name : '총단의 어둠'}에 쓰러졌다. 내상 +1`}
          </p>
          {snap.awaitingContinue && (
            <button className="btn btn-primary" onClick={() => controller.advance()} autoFocus>
              계속
            </button>
          )}
        </div>
      )}
    </div>
  );
}
