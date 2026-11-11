import { useState } from 'react';
import { TUTORIAL_GUIDE, faceOf, type Emotion, type Face } from '../shared/characters.ts';
import type { Coach } from '../game/tutorial.ts';
import { isMuted, setMuted } from '../game/sound.ts';
import { BASE_MENTAL, GEARS, GEAR_ORDER, THREATS, THREAT_ORDER, type GearId, type ThreatId } from '../shared/rules.ts';

export const img = {
  char: (id: string, face: Face = 'base') => `/images/char/${id}${face === 'base' ? '' : `-${face}`}.webp`,
  threat: (id: ThreatId) => `/images/threat/${id}.webp`,
  gear: (id: GearId) => `/images/gear/${id}.webp`,
  bg: (id: 'desk' | 'hall' | 'gate' | 'hallway') => `/images/bg/${id}.webp`,
  hallway: '/video/hallway.mp4',
};

/** 캐릭터 얼굴. 사람 자리(charId 없음)는 이름 첫 글자로 */
export function Face({
  charId,
  name,
  emotion,
  face,
  className = '',
}: {
  charId: string | null;
  name: string;
  emotion?: Emotion;
  face?: Face;
  className?: string;
}) {
  if (!charId) {
    return (
      <span className={`face me-face ${className}`} aria-label={name}>
        {name.slice(0, 1)}
      </span>
    );
  }
  return <img className={`face ${className}`} src={img.char(charId, face ?? faceOf(emotion))} alt={name} draggable={false} />;
}

/** OMR 마킹처럼 채워진 칸 */
export function Bubbles({ value, total = 5, label }: { value: number; total?: number; label?: string }) {
  const filled = Math.round(value * total);
  return (
    <span className="bubbles" aria-label={label ? `${label} ${filled}/${total}` : undefined}>
      {label && <em>{label}</em>}
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i < filled ? 'on' : ''}>
          {i + 1}
        </i>
      ))}
    </span>
  );
}

/** 합격(빨강)·재수(파랑) 도장 칸 */
export function StampSlots({ passes, fails }: { passes: number; fails: number }) {
  return (
    <span className="stamp-slots">
      {[0, 1].map((i) => (
        <i key={`p${i}`} className={`slot pass ${i < passes ? 'on' : ''}`} title="합격 도장">
          합
        </i>
      ))}
      {[0, 1].map((i) => (
        <i key={`f${i}`} className={`slot fail ${i < fails ? 'on' : ''}`} title="재수 도장">
          재
        </i>
      ))}
    </span>
  );
}

export function MuteButton() {
  const [muted, set] = useState(isMuted());
  return (
    <button
      className="icon-btn"
      onClick={() => {
        setMuted(!muted);
        set(!muted);
      }}
      aria-label={muted ? '소리 켜기' : '소리 끄기'}
      title={muted ? '소리 켜기' : '소리 끄기'}
    >
      {muted ? '🔇' : '🔊'}
    </button>
  );
}

export function powerLabel(id: ThreatId): string {
  const t = THREATS[id];
  if (id === 'listening') return '강도 ?';
  return `강도 ${t.power}`;
}

export function periodLabel(id: ThreatId): string {
  const t = THREATS[id];
  if (t.period === null) return t.kind === 'env' ? '시험장 환경 · 교시 무작위' : '교시 무작위';
  return `${t.period}교시 ${['', '국어', '수학', '영어', '탐구'][t.period]}`;
}

export function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="veil" onClick={onClose}>
      <div className="rules paper-sheet" role="dialog" aria-label="게임 방법" onClick={(e) => e.stopPropagation()}>
        <header>
          <span className="rules-tag">수험생 유의사항</span>
          <h2>게임 방법</h2>
        </header>
        <ol className="rules-list">
          <li>
            수능 전날 밤, 단톡방 친구들이 <b>내일의 시험지</b>를 함께 쌓습니다. 수험생(기본 멘탈 {BASE_MENTAL})과
            준비물 6개는 모두가 함께 씁니다.
          </li>
          <li>
            내 차례에는 <b>예상 문제 뽑기</b> 또는 <b>먼저 잘게</b>(이번 판에서 빠짐, 되돌릴 수 없음).
          </li>
          <li>
            뽑은 문제는 나만 봅니다. <b>시험지에 넣거나</b>, <b>준비물 하나를 가방에서 빼면서 버립니다</b>.
          </li>
          <li>
            마지막까지 안 잔 한 사람이 그 시험지로 <b>실전</b>을 치릅니다. 문제는 <b>1→2→3→4교시</b> 순서로 나오고,
            시험장 환경 위협은 무작위 교시에 배정됩니다.
          </li>
          <li>
            <b>쉬는 시간</b>마다 멘탈 +1 (시작 멘탈까지). 멘탈이 0 이하가 되면 실패.
          </li>
          <li>
            통과하면 합격 도장, 실패하면 재수 도장. <b>합격 2개 = 수능 대박(우승)</b>, <b>재수 2개 = 재수 확정(탈락)</b>.
          </li>
        </ol>
        <div className="rules-grid">
          <section>
            <h3>위협 (12장 + 스페셜 2장)</h3>
            <table>
              <tbody>
                {THREAT_ORDER.map((id) => (
                  <tr key={id}>
                    <td>{THREATS[id].name}</td>
                    <td className="num">{id === 'listening' ? '?' : THREATS[id].power}</td>
                    <td className="dim">{THREATS[id].kind === 'special' ? THREATS[id].desc : periodLabel(id)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section>
            <h3>준비물</h3>
            <ul className="gear-rules">
              {GEAR_ORDER.map((id) => (
                <li key={id}>
                  <img src={img.gear(id)} alt="" />
                  <div>
                    <b>{GEARS[id].name}</b>
                    <span>{GEARS[id].desc}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <button className="btn ink" onClick={onClose}>
          확인했습니다
        </button>
      </div>
    </div>
  );
}

export function CoachCard({ coach, onNext }: { coach: Coach; onNext: () => void }) {
  return (
    <div className="coach" role="status">
      <img src={img.char(TUTORIAL_GUIDE, 'smug')} alt="" />
      <div className="coach-body">
        <span className="coach-step">
          반장의 과외 · {coach.index + 1}/{coach.total}
        </span>
        <p>{coach.text}</p>
      </div>
      {coach.expect === 'next' && (
        <button className="btn lamp" onClick={onNext}>
          다음
        </button>
      )}
    </div>
  );
}

