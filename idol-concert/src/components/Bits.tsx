import { useEffect, useState, type ReactNode } from 'react';
import { CHARACTER_BY_ID, faceOf, portrait, type Emotion } from '../shared/characters.ts';
import {
  BASE_STAGE,
  ENCORE_BONUS,
  KIND_LABEL,
  SPECIAL_ORDER,
  SUPPORTS,
  SUPPORT_ORDER,
  THREATS,
  THREAT_ORDER,
  type SupportId,
  type ThreatId,
} from '../shared/rules.ts';

export const img = {
  lineup: '/img/bg/lineup.webp',
  backstage: '/img/bg/backstage.webp',
  stage: '/img/bg/stage.webp',
  tour: '/img/bg/tour.webp',
  arena: '/video/arena.mp4',
  threat: (id: ThreatId) => `/img/threat/${id}.webp`,
  support: (id: SupportId) => `/img/support/${id}.webp`,
};

/** 사람 플레이어는 포토카드 대신 이니셜 카드 */
export function Face({
  charId,
  emotion,
  name,
  className = '',
}: {
  charId: string | null;
  emotion?: Emotion;
  name: string;
  className?: string;
}) {
  if (!charId) {
    return (
      <div className={`face me-face ${className}`}>
        <span>{name.slice(0, 1)}</span>
      </div>
    );
  }
  const face = faceOf(emotion);
  return (
    <div className={`face ${className}`} data-face={face}>
      <img src={portrait(charId, face)} alt={CHARACTER_BY_ID[charId].name} draggable={false} />
    </div>
  );
}

export function memberColor(charId: string | null): string {
  return charId ? CHARACTER_BY_ID[charId].color : '#ff5fa2';
}

export function Hearts({ value, max }: { value: number; max?: number }) {
  const total = Math.max(value, max ?? value, 0);
  return (
    <span className="hearts" aria-label={`장악력 ${value}`}>
      {Array.from({ length: Math.min(total, 12) }, (_, i) => (
        <i key={i} className={i < value ? 'on' : ''}>
          ♥
        </i>
      ))}
      <b>{value}</b>
    </span>
  );
}

export function KindChip({ id }: { id: ThreatId }) {
  const t = THREATS[id];
  return <span className={`kind kind-${t.kind}`}>{KIND_LABEL[t.kind]}</span>;
}

export function CueCard({ id, size = 'md', hint }: { id: ThreatId; size?: 'sm' | 'md' | 'lg'; hint?: string }) {
  const t = THREATS[id];
  return (
    <div className={`cue-card cue-${size} kind-bg-${t.kind}`}>
      <img src={img.threat(id)} alt="" draggable={false} />
      <div className="cue-meta">
        <KindChip id={id} />
        <strong>{t.name}</strong>
        <span className="cue-power">{t.kind === 'special' ? '이벤트' : `강도 ${t.power}`}</span>
      </div>
      {hint && <p className="cue-hint">{hint}</p>}
    </div>
  );
}

export function Modal({ onClose, children, label }: { onClose: () => void; children: ReactNode; label: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="veil" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={label} onClick={(e) => e.stopPropagation()}>
        <button className="sheet-x" onClick={onClose} aria-label="닫기">
          ✕
        </button>
        {children}
      </div>
    </div>
  );
}

export function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal onClose={onClose} label="게임 방법">
      <h2 className="sheet-title">앵콜 회의 규칙</h2>
      <div className="rules">
        <section>
          <h3>🎤 목표</h3>
          <p>
            앵콜 무대에 설 메인보컬은 단 한 명. 마지막까지 양보하지 않은 멤버가 모두가 함께 짠 세트리스트로 무대에 섭니다.
            무대 성공 2번이면 <b>「월드투어 확정」</b> 우승, 무대 사고 2번이면 <b>「사고 영상 역주행」</b>으로 탈락.
          </p>
        </section>
        <section>
          <h3>📋 내 차례</h3>
          <ul>
            <li>
              <b>이번 앵콜은 양보</b> — 이번 공연에서 빠집니다. 되돌릴 수 없어요.
            </li>
            <li>
              <b>큐 확인</b> — 큐시트에서 카드 1장을 혼자 보고, ① 세트리스트 맨 뒤에 넣거나 ② 지원 하나를 빼면서 그 카드를
              버립니다. ("AR 없이 완라이브 간다!")
            </li>
          </ul>
        </section>
        <section>
          <h3>✨ 무대</h3>
          <p>
            기본 장악력 {BASE_STAGE}. 세트리스트는 <b>넣은 순서대로</b> 공연하고, <b>마지막 곡은 앵콜</b>이라 강도 +{ENCORE_BONUS}.
            지원이 못 막은 사고는 강도만큼 장악력을 깎고, 0 이하가 되면 무대 사고!
          </p>
        </section>
        <section>
          <h3>🚨 사고 카드 (13장)</h3>
          <div className="rule-grid">
            {THREAT_ORDER.map((id) => (
              <div key={id} className="rule-row">
                <img src={img.threat(id)} alt="" />
                <span>
                  <b>{THREATS[id].name}</b> <KindChip id={id} /> 강도 {THREATS[id].power} × {THREATS[id].count}
                </span>
              </div>
            ))}
          </div>
        </section>
        <section>
          <h3>🎁 이벤트 카드 (매 공연 3종 중 2장, 공개)</h3>
          <div className="rule-grid">
            {SPECIAL_ORDER.map((id) => (
              <div key={id} className="rule-row">
                <img src={img.threat(id)} alt="" />
                <span>
                  <b>{THREATS[id].name}</b> {THREATS[id].desc}
                </span>
              </div>
            ))}
          </div>
        </section>
        <section>
          <h3>💖 지원 (6개)</h3>
          <div className="rule-grid">
            {SUPPORT_ORDER.map((id) => (
              <div key={id} className="rule-row">
                <img src={img.support(id)} alt="" />
                <span>
                  <b>{SUPPORTS[id].name}</b> {SUPPORTS[id].desc}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </Modal>
  );
}

/** 무대 성공 화면의 컨페티 */
export function Confetti({ count = 70 }: { count?: number }) {
  const [pieces] = useState(() =>
    Array.from({ length: count }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 1.6,
      dur: 2.4 + Math.random() * 2,
      hue: [340, 200, 50, 270, 160, 20][i % 6],
      rot: Math.random() * 360,
      w: 6 + Math.random() * 8,
    })),
  );
  return (
    <div className="confetti" aria-hidden>
      {pieces.map((p, i) => (
        <i
          key={i}
          style={{
            left: `${p.left}%`,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.dur}s`,
            background: `hsl(${p.hue} 95% 65%)`,
            width: p.w,
            height: p.w * 0.45,
            transform: `rotate(${p.rot}deg)`,
          }}
        />
      ))}
    </div>
  );
}

/** 조회수가 치솟는 카운터 (역주행 연출) */
export function ViewCounter({ from = 3_200, to = 1_870_000, ms = 3200 }: { from?: number; to?: number; ms?: number }) {
  const [n, setN] = useState(from);
  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      setN(Math.round(from + (to - from) * t * t));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [from, to, ms]);
  return <span className="views">{n.toLocaleString('ko-KR')}</span>;
}
