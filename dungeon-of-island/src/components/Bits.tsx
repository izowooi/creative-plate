import type { ReactNode } from 'react';
import type { Emotion } from '../shared/characters.ts';
import {
  BASE_HP,
  GEARS,
  GEAR_ORDER,
  KIND_LABEL,
  MONSTERS,
  MONSTER_ORDER,
  TREASURES_TO_WIN,
  WOUNDS_TO_OUT,
  type GearId,
  type MonsterId,
} from '../shared/rules.ts';

export const img = {
  char: (id: string) => `/images/char/${id}.jpg`,
  mon: (id: MonsterId) => `/images/mon/${id}.jpg`,
  gear: (id: GearId) => `/images/gear/${id}.jpg`,
  hero: '/images/ui/hero.jpg',
  back: '/images/ui/back.jpg',
  table: '/images/ui/table.jpg',
  title: '/images/ui/title.jpg',
};

export const EMOJI: Record<Emotion, string> = {
  calm: '🙂',
  smug: '😏',
  nervous: '😰',
  happy: '😄',
  angry: '😠',
  shock: '😱',
};

const COUNTER: Partial<Record<MonsterId, GearId>> = {
  crab: 'harpoon',
  siren: 'harpoon',
  kraken: 'harpoon',
  wisp: 'bell',
  captain: 'bell',
};

export function MonsterCard({ id, size = 'md', stamp }: { id: MonsterId; size?: 'sm' | 'md' | 'lg'; stamp?: ReactNode }) {
  const m = MONSTERS[id];
  return (
    <div className={`mcard mcard-${size} kind-${m.kind}`}>
      <img src={img.mon(id)} alt={m.name} draggable={false} />
      <div className="mcard-power">{m.power}</div>
      <div className="mcard-foot">
        <span className="mcard-name">{m.name}</span>
        <span className="mcard-kind">{KIND_LABEL[m.kind]}</span>
      </div>
      {stamp}
    </div>
  );
}

export function CardBack({ size = 'md', className = '' }: { size?: 'xs' | 'sm' | 'md' | 'lg'; className?: string }) {
  return (
    <div className={`mcard mcard-${size} mcard-back ${className}`}>
      <img src={img.back} alt="" draggable={false} />
    </div>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="modal-veil" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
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
    <Modal title="게임 방법" onClose={onClose}>
      <p className="lead">
        안개섬 선술집의 담력 내기. <b>탐험가 한 명과 장비 6개</b>를 모두가 함께 쓰고, 마지막까지 버틴 한 사람이 그 탐험가로 던전에
        들어갑니다.
      </p>
      <ol className="rules">
        <li>
          내 차례에는 <b>패스</b>하거나 <b>카드를 한 장 뽑습니다</b>. 뽑은 몬스터는 나만 봅니다.
        </li>
        <li>
          뽑은 카드는 <b>던전에 넣거나</b>(던전이 위험해짐), <b>장비 하나와 함께 치웁니다</b>(탐험가가 약해짐).
        </li>
        <li>패스하면 그 라운드에는 돌아올 수 없습니다. 한 명만 남으면 그 사람이 던전에 들어갑니다.</li>
        <li>
          던전 카드는 마지막에 넣은 것부터 뒤집습니다. 맞는 장비가 없으면 공격력만큼 체력을 잃고, 체력이 0 이하면 실패입니다.
          (기본 체력 {BASE_HP})
        </li>
        <li>
          성공하면 보물 1개, 실패하면 상처 1개. <b>보물 {TREASURES_TO_WIN}개면 우승</b>, 상처 {WOUNDS_TO_OUT}개면 탈락입니다.
        </li>
      </ol>
      <p className="lead">
        핵심은 <b>말싸움</b>입니다. 내가 뭘 넣었는지 솔직히 말해도, 속여도 됩니다. 상대의 말도 믿을지 말지는 당신 몫!
      </p>
      <Codex />
    </Modal>
  );
}

export function Codex() {
  return (
    <div className="codex">
      <h3>장비</h3>
      <div className="codex-gear">
        {GEAR_ORDER.map((id) => (
          <div key={id} className="codex-gear-row">
            <img src={img.gear(id)} alt="" />
            <div>
              <b>{GEARS[id].name}</b>
              <span>{GEARS[id].desc}</span>
            </div>
          </div>
        ))}
      </div>
      <h3>몬스터 13장</h3>
      <div className="codex-mon">
        {MONSTER_ORDER.map((id) => {
          const m = MONSTERS[id];
          const counter = COUNTER[id];
          return (
            <div key={id} className="codex-mon-row">
              <img src={img.mon(id)} alt="" />
              <div className="codex-mon-text">
                <b>
                  {m.name} <i>×{m.count}</i>
                </b>
                <span>
                  공격력 {m.power} · {KIND_LABEL[m.kind]}
                  {counter ? ` · ${GEARS[counter].name}로 처치` : m.power >= 6 ? ' · 연막탄으로만 회피' : ' · 막을 장비 없음'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
