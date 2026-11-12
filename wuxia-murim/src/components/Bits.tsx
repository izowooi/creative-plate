import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { isMuted, play, setMuted } from '../game/sound.ts';
import type { Coach } from '../game/tutorial.ts';
import { CHARACTER_BY_ID, faceOf, type Emotion } from '../shared/characters.ts';
import {
  ARTS,
  ART_ORDER,
  BASE_HP,
  FOES,
  FOE_ORDER,
  GATE_REST,
  MOMENTUM_MAX,
  PLUM_HEAL,
  TAG_LABEL,
  type ArtId,
  type FoeId,
  type Tag,
} from '../shared/rules.ts';

export const img = {
  char: (id: string, emotion?: Emotion) => {
    const face = faceOf(emotion);
    return `/images/char/${id}${face === 'base' ? '' : `-${face}`}.webp`;
  },
  foe: (id: FoeId | 'hero') => `/images/foe/${id}.webp`,
  art: (id: ArtId) => `/images/art/${id}.webp`,
  bg: (id: string) => `/images/bg/${id}.webp`,
};

export function powerLabel(id: FoeId): string {
  const f = FOES[id];
  if (id === 'trap') return '?';
  if (f.tags.includes('special')) return '—';
  return String(f.power);
}

/** 글자 단위로 쪼개 스태거+스프링으로 등장시키는 붓글씨 타이포 */
export function Kinetic({ text, className = '', step = 55, delay = 0 }: { text: string; className?: string; step?: number; delay?: number }) {
  return (
    <span className={`kinetic ${className}`} aria-label={text}>
      {[...text].map((ch, i) => (
        <span key={i} aria-hidden style={{ animationDelay: `${delay + i * step}ms` }}>
          {ch === ' ' ? ' ' : ch}
        </span>
      ))}
    </span>
  );
}

/** 값이 바뀌면 한 칸씩 굴러가며 따라가는 숫자 */
export function RollingNumber({ value, className = '', sound = false }: { value: number; className?: string; sound?: boolean }) {
  const [shown, setShown] = useState(value);
  const [dir, setDir] = useState<'up' | 'down' | ''>('');
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    setDir(value > start ? 'up' : 'down');
    const steps = Math.abs(value - start);
    const each = Math.max(45, Math.min(110, 420 / steps));
    let i = 0;
    const timer = setInterval(() => {
      i++;
      const now = start + Math.sign(value - start) * i;
      from.current = now;
      setShown(now);
      if (sound) play('tick');
      if (i >= steps) {
        clearInterval(timer);
        setTimeout(() => setDir(''), 500);
      }
    }, each);
    return () => clearInterval(timer);
  }, [value, sound]);
  return (
    <b className={`rolling ${dir} ${className}`}>
      <span key={shown}>{shown}</span>
    </b>
  );
}

export function TagChips({ tags }: { tags: readonly Tag[] }) {
  return (
    <span className="tags">
      {tags.map((t) => (
        <i key={t} className={`tag tag-${t}`}>
          {TAG_LABEL[t]}
        </i>
      ))}
    </span>
  );
}

/** 좌중 한 사람의 얼굴. 사람(나)은 잠입객 그림을 쓴다 */
export function Portrait({ charId, emotion, className = '' }: { charId: string | null; emotion?: Emotion; className?: string }) {
  const color = charId ? CHARACTER_BY_ID[charId].color : '#7fa8ff';
  const style = { ['--aura' as string]: color } as CSSProperties;
  return (
    <span className={`portrait ${charId ? '' : 'portrait-me'} ${className}`} style={style}>
      <img src={charId ? img.char(charId, emotion) : img.foe('hero')} alt="" draggable={false} />
    </span>
  );
}

export function MuteButton() {
  const [muted, setMutedState] = useState(isMuted());
  return (
    <button
      className="icon-btn"
      aria-label={muted ? '소리 켜기' : '소리 끄기'}
      title={muted ? '소리 켜기' : '소리 끄기'}
      onClick={() => {
        setMuted(!muted);
        setMutedState(!muted);
        if (muted) play('click');
      }}
    >
      {muted ? '默' : '音'}
    </button>
  );
}

export function CoachCard({ coach, onNext, floating }: { coach: Coach; onNext: () => void; floating?: boolean }) {
  return (
    <div className={`coach ${floating ? 'coach-raid' : ''}`} key={coach.text} role="status">
      <span className="coach-step">
        길잡이 {coach.index + 1}/{coach.total}
      </span>
      <p>{coach.text}</p>
      {coach.expect === 'next' && (
        <button className="btn btn-small" onClick={onNext}>
          다음
        </button>
      )}
    </div>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="닫기">
            ✕
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="강호의 법도" onClose={onClose}>
      <p>
        객잔에 모인 강호인들이 <b>정탐 밀서</b>를 뽑아 마교 총단의 <b>살생부</b>를 함께 쌓습니다. 마지막까지 빠지지 않은 한 사람이 남은 무공만 지니고 그 살생부대로 잠입합니다.
      </p>
      <ol>
        <li>
          차례가 오면 <b>밀서를 뽑거나</b> <b>"이만 빠지겠소"</b>(그 판에서 빠짐) 합니다.
        </li>
        <li>
          뽑은 밀서는 나만 봅니다. <b>살생부에 올리거나</b>, <b>무공 하나를 내려놓으며 밀서를 태웁니다</b>.
        </li>
        <li>
          <b>천마의 밀서는 타지 않습니다.</b> 뽑으면 반드시 살생부에 올려야 합니다.
        </li>
        <li>
          잠입은 적힌 순서대로 <b>외원 → 내원 → 천마전</b>. 천마는 어디 적혔든 맨 마지막에 나옵니다. 관문을 넘을 때마다 기혈 +{GATE_REST}.
        </li>
        <li>
          막아 줄 무공이 없으면 적의 강도만큼 <b>기혈</b>이 깎입니다(기본 {BASE_HP}). 0 이하가 되면 실패.
        </li>
        <li>
          <b>중독</b>: 독 계열에게 피해를 입으면 1 쌓이고, 이후 적을 만날 때마다 그만큼 기혈이 더 깎입니다.
        </li>
        <li>
          <b>기세</b>: 무공으로 적을 피해 없이 처치할 때마다 1. {MOMENTUM_MAX}이 되면 <b>매화검법</b>이 터져 기혈 +{PLUM_HEAL}.
        </li>
        <li>
          성공하면 공적, 실패하면 내상. <b>공적 2개면 「강호제일」 우승</b>, 내상 2개면 「폐관 요양」 탈락.
        </li>
      </ol>
      <h3>무공 · 보물</h3>
      <ul className="rule-list">
        {ART_ORDER.map((id) => (
          <li key={id}>
            <img src={img.art(id)} alt="" />
            <span>
              <b>
                {ARTS[id].name} <em>{ARTS[id].hanja}</em>
              </b>
              {ARTS[id].desc}
            </span>
          </li>
        ))}
      </ul>
      <h3>밀서</h3>
      <ul className="rule-list">
        {FOE_ORDER.map((id) => (
          <li key={id}>
            <img src={img.foe(id)} alt="" />
            <span>
              <b>
                {FOES[id].name}
                {FOES[id].count > 1 ? ` ×${FOES[id].count}` : ''} <TagChips tags={FOES[id].tags} /> <i className="pow">강도 {powerLabel(id)}</i>
              </b>
              {FOES[id].desc}
            </span>
          </li>
        ))}
      </ul>
      <p className="fine">기연·변수 3종(은거 기인·기관 함정·봉화)은 매 판 2장만 섞입니다.</p>
    </Modal>
  );
}
