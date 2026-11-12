import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { TUTORIAL_GUIDE, faceOf, type Emotion, type Face as FaceKind } from '../shared/characters.ts';
import type { Coach } from '../game/tutorial.ts';
import { isMuted, setMuted } from '../game/sound.ts';
import { attachCanvas, resize } from '../fx/particles.ts';
import {
  BASE_SLACK,
  BASE_STAMINA,
  GEARS,
  GEAR_ORDER,
  SEAT_STREAK,
  THREATS,
  THREAT_ORDER,
  type GearId,
  type ThreatId,
} from '../shared/rules.ts';

export const img = {
  char: (id: string, face: FaceKind = 'base') => `/images/char/${id}${face === 'base' ? '' : `-${face}`}.webp`,
  threat: (id: ThreatId) => `/images/threat/${id}.webp`,
  gear: (id: GearId) => `/images/gear/${id}.webp`,
  bg: (id: 'platform' | 'car' | 'bag' | 'office' | 'late') => `/images/bg/${id}.webp`,
};

/** 스프링 커브. CSS의 --spring 토큰과 같은 값 (Web Animations API용) */
export const SPRING =
  'linear(0, 0.009, 0.035 2.1%, 0.141, 0.281 6.7%, 0.723 12.9%, 0.938 16.7%, 1.017, 1.077, 1.121, 1.149 24.3%, 1.159, 1.163, 1.161, 1.154 29.9%, 1.129 32.8%, 1.051 39.6%, 1.017 43.1%, 0.991, 0.977 51%, 0.974 53.8%, 0.975 57.1%, 0.997 69.8%, 1.003 76.9%, 1.004 83.8%, 1)';

export function reducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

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
  face?: FaceKind;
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

/** 글자 단위로 쪼개 스태거+스프링으로 등장시키는 키네틱 타이포 */
export function Kinetic({ text, className = '', step = 45 }: { text: string; className?: string; step?: number }) {
  return (
    <span className={`kinetic ${className}`} aria-label={text}>
      {[...text].map((ch, i) => (
        <span key={i} aria-hidden style={{ ['--d' as string]: `${i * step}ms` }}>
          {ch === ' ' ? ' ' : ch}
        </span>
      ))}
    </span>
  );
}

/** 숫자가 바뀌면 자릿수마다 세로로 굴러간다 */
export function Rolling({ value, className = '' }: { value: string | number; className?: string }) {
  const text = String(value);
  return (
    <span className={`rolling ${className}`} aria-label={text}>
      {[...text].map((ch, i) => {
        const at = text.length - i;
        if (ch < '0' || ch > '9') {
          return (
            <span key={`s${at}`} className="roll-static" aria-hidden>
              {ch}
            </span>
          );
        }
        return (
          <span key={`d${at}`} className="roll-col" aria-hidden>
            <span className="roll-strip" style={{ transform: `translateY(${-Number(ch) * 10}%)` }}>
              {'0123456789'.split('').map((d) => (
                <i key={d}>{d}</i>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** 2호선풍 노선 배지 (특정 기관 로고가 아닌 중립 디자인) */
export function LineBadge({ size = 28 }: { size?: number }) {
  return (
    <span className="line-badge" style={{ width: size, height: size, fontSize: size * 0.62 }} aria-label="2호선">
      2
    </span>
  );
}

/** 칼출근(초록)·지각(빨강) 도장 칸 */
export function Stamps({ wins, fails }: { wins: number; fails: number }) {
  return (
    <span className="stamps">
      {[0, 1].map((i) => (
        <i key={`w${i}`} className={`stamp-slot win ${i < wins ? 'on' : ''}`} title="칼출근 도장">
          칼
        </i>
      ))}
      {[0, 1].map((i) => (
        <i key={`f${i}`} className={`stamp-slot fail ${i < fails ? 'on' : ''}`} title="지각 도장">
          지
        </i>
      ))}
    </span>
  );
}

/** 사원증의 성향 게이지: 노선도 역 점처럼 */
export function StatLine({ label, value, total = 5 }: { label: string; value: number; total?: number }) {
  const filled = Math.round(value * total);
  return (
    <span className="stat-line" aria-label={`${label} ${filled}/${total}`}>
      <em>{label}</em>
      <span className="stat-track">
        {Array.from({ length: total }, (_, i) => (
          <i key={i} className={i < filled ? 'on' : ''} />
        ))}
      </span>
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
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="none" />
        {muted ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M16.5 8.5a5 5 0 010 7M19.5 5.5a9 9 0 010 13" />}
      </svg>
    </button>
  );
}

export function threatEffect(id: ThreatId): string {
  const t = THREATS[id];
  if (t.kind === 'crowd') return `기력 -${t.power}`;
  if (t.kind === 'delay') return `${t.power}분 지연`;
  if (id === 'express') return '여유 +3분';
  if (id === 'seat') return '기력 +2';
  return '지나온 역 수만큼 지연';
}

export function kindLabel(id: ThreatId): string {
  const k = THREATS[id].kind;
  return k === 'crowd' ? '인파형' : k === 'delay' ? '지연형' : '스페셜';
}

/** 화면 전환: 스크린도어가 닫혔다 열린다 */
export function ScreenDoors({ closed, label }: { closed: boolean; label?: string }) {
  return (
    <div className={`doors ${closed ? 'closed' : ''}`} aria-hidden>
      <div className="door left">
        <span className="door-glass" />
        <span className="door-band" />
        <span className="door-sticker">기대지 마세요</span>
      </div>
      <div className="door right">
        <span className="door-glass" />
        <span className="door-band" />
        <span className="door-sticker">발 빠짐 주의</span>
      </div>
      <div className="door-head">
        <LineBadge size={22} />
        <span>{label ?? '출입문이 닫힙니다'}</span>
      </div>
    </div>
  );
}

/** 파티클 canvas. 앱에 하나만 둔다 */
export function ParticleLayer() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    attachCanvas(ref.current);
    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('resize', resize);
      attachCanvas(null);
    };
  }, []);
  return <canvas ref={ref} className="particles" aria-hidden />;
}

export function Modal({ label, onClose, children, className = '' }: { label: string; onClose: () => void; children: ReactNode; className?: string }) {
  return (
    <div className="veil" onClick={onClose}>
      <div className={`modal ${className}`} role="dialog" aria-label={label} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

export function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal label="게임 방법" onClose={onClose} className="rules">
      <header className="rules-head">
        <LineBadge size={34} />
        <div>
          <span className="rules-tag">이용 안내</span>
          <h2>게임 방법</h2>
        </div>
      </header>
      <ol className="rules-list">
        <li>
          내일 아침 9시 전사 회의, 발표자를 정하는 단톡방 눈치 싸움입니다. 출근러 한 명(기력 {BASE_STAMINA}, 여유 {BASE_SLACK}분)과
          가방 속 <b>준비물 6개</b>는 모두가 함께 씁니다.
        </li>
        <li>
          내 차례에는 <b>제보 확인</b>(한 장 보기) 또는 <b>반차</b>(이번 판에서 빠짐, 되돌릴 수 없음).
        </li>
        <li>
          확인한 제보는 나만 봅니다. <b>노선에 올리거나</b>, <b>준비물 하나를 가방에서 빼면서 묻습니다</b>.
        </li>
        <li>
          마지막까지 남은 한 사람이 그 노선으로 <b>출근</b>합니다. 올라온 순서대로 역을 하나씩 지나며 제보가 공개됩니다.
        </li>
        <li>
          <b>인파형</b>은 기력을, <b>지연형</b>은 여유 시간을 깎습니다. 기력이 0 이하면 탈진, 여유 시간이 모자라면 지각.
        </li>
        <li>
          위협을 <b>연속 {SEAT_STREAK}번</b> 피해 없이 넘기면 <b>자리 났다!</b> 기력 +1.
        </li>
        <li>
          정시 도착이면 칼출근 도장, 실패하면 지각 도장. <b>칼출근 2개 = 이달의 우수사원(우승)</b>, <b>지각 2개 = 시말서(탈락)</b>.
        </li>
      </ol>
      <div className="rules-grid">
        <section>
          <h3>출근길 제보 (14장 + 스페셜 2장)</h3>
          <ul className="threat-rules">
            {THREAT_ORDER.map((id) => (
              <li key={id} data-kind={THREATS[id].kind}>
                <img src={img.threat(id)} alt="" loading="lazy" />
                <div>
                  <b>
                    {THREATS[id].name}
                    {THREATS[id].count > 1 && <small>×{THREATS[id].count}</small>}
                  </b>
                  <span>
                    {kindLabel(id)} · {threatEffect(id)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3>가방 속 준비물</h3>
          <ul className="gear-rules">
            {GEAR_ORDER.map((id) => (
              <li key={id}>
                <img src={img.gear(id)} alt="" loading="lazy" />
                <div>
                  <b>{GEARS[id].name}</b>
                  <span>{GEARS[id].desc}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <button className="btn primary" onClick={onClose}>
        확인했습니다
      </button>
    </Modal>
  );
}

export function CoachCard({ coach, onNext }: { coach: Coach; onNext: () => void }) {
  return (
    <div className="coach" role="status" key={coach.text}>
      <img src={img.char(TUTORIAL_GUIDE, 'smug')} alt="" />
      <div className="coach-body">
        <span className="coach-step">
          보람 주임의 출근 과외 · {coach.index + 1}/{coach.total}
        </span>
        <p>{coach.text}</p>
      </div>
      {coach.expect === 'next' && (
        <button className="btn primary" onClick={onNext}>
          다음
        </button>
      )}
    </div>
  );
}

export function css(vars: Record<string, string | number>): CSSProperties {
  return vars as CSSProperties;
}
