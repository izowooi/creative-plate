import { josa, type Snapshot } from '../game/controller.ts';
import { GEARS, MONSTERS, type GearId, type RunStep } from '../shared/rules.ts';
import { CardBack, MonsterCard, img } from './Bits.tsx';
import type { Coach } from '../game/tutorial.ts';
import { CoachPanel, seatColor } from './GameScreen.tsx';

function stampText(step: RunStep): string {
  switch (step.outcome) {
    case 'slain':
      return `${GEARS[step.gear!].name} 처치!`;
    case 'evaded':
      return '연막탄 회피!';
    case 'hit':
      return `-${step.hpBefore - step.hpAfter}`;
    case 'revived':
      return '열매로 부활!';
    case 'dead':
      return '쓰러짐…';
  }
}

interface Props {
  snap: Snapshot;
  onAdvance: () => void;
  coach?: Coach | null;
}

export default function RunOverlay({ snap, onAdvance, coach }: Props) {
  const { game } = snap;
  const view = snap.run!;
  const run = game.run!;
  const challenger = game.players[game.challenger!];
  const shown = run.steps.slice(0, view.revealed);
  const last = shown[shown.length - 1];
  const hp = last ? last.hpAfter : run.startHp;
  const total = game.dungeon.length;
  const usedOnce = new Set<GearId>(shown.filter((s) => s.outcome === 'evaded' || s.outcome === 'revived').map((s) => s.gear!));
  // 던전은 마지막에 놓인 카드부터 뒤집으므로 i번째로 뒤집힌 카드를 넣은 사람은 뒤에서 i번째
  const placer = (i: number) => game.players[game.dungeonBy[total - 1 - i]];
  // 결과가 미리 드러나지 않도록, 끝나기 전에는 던전 전체 장수를 기준으로 보여 준다
  const remaining = total - view.revealed;

  return (
    <div className={`run ${last && !view.finished ? `fx-${last.outcome}` : ''}`} key="run">
      <div className="run-bg" style={{ backgroundImage: `url(${img.hero})` }} />
      {/* 입장 순간에는 던전 문으로 다가가는 영상을 또렷하게 보여 주고, 첫 카드를 뒤집으면 뒤로 물린다 */}
      <video
        className={`bg-video run-video ${view.revealed === 0 ? 'intro' : ''}`}
        src={img.gateVideo}
        autoPlay
        muted
        loop
        playsInline
      />
      <div className="run-inner">
        <header className="run-head">
          <p className="eyebrow">던전 돌파</p>
          <h2>
            <span style={{ color: seatColor(challenger) }}>{challenger.name}</span>의 도전
          </h2>
          <div className="run-status">
            <div className="hearts" aria-label={`체력 ${hp}`}>
              {Array.from({ length: run.startHp }, (_, i) => (
                <i key={i} className={i < hp ? 'on' : ''} />
              ))}
              <b key={hp} className="hp-num">
                {hp}
              </b>
            </div>
            <div className="run-gear">
              {game.gear.length === 0 && <span className="hint">맨몸</span>}
              {game.gear.map((g) => (
                <img key={g} src={img.gear(g)} alt={GEARS[g].name} title={GEARS[g].desc} className={usedOnce.has(g) ? 'used' : ''} />
              ))}
            </div>
          </div>
        </header>

        <div className="run-stage">
          {last ? (
            <div className={`spot outcome-${last.outcome}`} key={view.revealed}>
              <MonsterCard id={last.monster} size="lg" stamp={<span className="stamp">{stampText(last)}</span>} />
              <p className="spot-by">
                넣은 사람: <b style={{ color: seatColor(placer(view.revealed - 1)) }}>{placer(view.revealed - 1).name}</b>
              </p>
            </div>
          ) : (
            <div className="spot idle">
              <CardBack size="lg" />
              <p className="spot-by">카드 {total}장이 기다립니다…</p>
            </div>
          )}
        </div>

        <div className="run-track">
          {Array.from({ length: total }, (_, i) => {
            const step = i < view.revealed ? run.steps[i] : null;
            return step ? (
              <div key={i} className={`track-card done outcome-${step.outcome}`} title={MONSTERS[step.monster].name}>
                <MonsterCard id={step.monster} size="sm" />
              </div>
            ) : (
              <div key={i} className={`track-card ${view.finished ? 'ghost' : ''}`}>
                {/* 실패로 끝나면 끝내 만나지 못한 카드도 공개한다 */}
                {view.finished ? <MonsterCard id={game.dungeon[total - 1 - i]} size="sm" /> : <CardBack size="sm" />}
              </div>
            );
          })}
        </div>

        {coach && <CoachPanel coach={coach} />}

        <div className="run-foot">
          {view.finished ? (
            <div className={`verdict ${run.success ? 'good' : 'bad'}`}>
              <h3>{run.success ? '돌파 성공!' : '돌파 실패…'}</h3>
              <p>
                {run.success
                  ? `${josa(challenger.name, '이', '가')} 보물을 손에 넣었습니다.`
                  : `${MONSTERS[last!.monster].name}에게 당했습니다. 상처 +1`}
              </p>
              {snap.awaitingContinue ? (
                <button className="btn primary big" onClick={onAdvance}>
                  계속
                </button>
              ) : (
                <p className="hint">다들 한마디씩 하는 중…</p>
              )}
            </div>
          ) : view.manual ? (
            <button className="btn primary big pulse" onClick={onAdvance}>
              {view.revealed === 0 ? '던전에 들어간다' : `다음 카드 뒤집기 (${remaining}장 남음)`}
            </button>
          ) : (
            <p className="hint">{josa(challenger.name, '이', '가')} 던전을 헤쳐 나가는 중…</p>
          )}
        </div>

        <div className="run-chat">
          {snap.chat
            .filter((m) => m.seat >= 0)
            .slice(-3)
            .map((m) => (
              <p key={m.id}>
                <b style={{ color: seatColor(game.players[m.seat]) }}>{m.name}</b> {m.text}
              </p>
            ))}
        </div>
      </div>
    </div>
  );
}
