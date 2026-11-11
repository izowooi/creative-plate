/** 무대 사고의 분류. 지원마다 막을 수 있는 분류가 다르다 */
export type Kind = 'costume' | 'tech' | 'condition' | 'special';

export type ThreatId =
  | 'extension'
  | 'howl'
  | 'zipper'
  | 'lift'
  | 'throat'
  | 'blackout'
  | 'stamina'
  | 'crack'
  | 'fanservice'
  | 'guest'
  | 'reroute';

export type SpecialId = 'fanservice' | 'guest' | 'reroute';

export interface Threat {
  id: ThreatId;
  name: string;
  /** 강도. 스페셜은 무대에서 따로 계산한다 */
  power: number;
  kind: Kind;
  count: number;
  desc: string;
}

export const THREATS: Record<ThreatId, Threat> = {
  extension: { id: 'extension', name: '붙임머리 풀림', power: 1, kind: 'costume', count: 2, desc: '턴 하는 순간 붙임머리가 날아간다.' },
  howl: { id: 'howl', name: '인이어 하울링', power: 2, kind: 'tech', count: 2, desc: '귀를 찢는 삐— 소리. 반주가 안 들린다.' },
  zipper: { id: 'zipper', name: '의상 지퍼 고장', power: 3, kind: 'costume', count: 2, desc: '등 뒤 지퍼가 툭. 안무를 반만 춘다.' },
  lift: { id: 'lift', name: '리프트 오작동', power: 4, kind: 'tech', count: 2, desc: '등장 리프트가 반쯤 올라오다 멈췄다.' },
  throat: { id: 'throat', name: '고음 직전 목 잠김', power: 6, kind: 'condition', count: 2, desc: '하이라이트 직전, 목이 꽉 막힌다.' },
  blackout: { id: 'blackout', name: '전광판 블랙아웃', power: 7, kind: 'tech', count: 1, desc: '메인 전광판이 통째로 꺼졌다.' },
  stamina: { id: 'stamina', name: '앵콜 체력 고갈', power: 7, kind: 'condition', count: 1, desc: '다리가 후들거리고 숨이 안 쉬어진다.' },
  crack: { id: 'crack', name: '생방송 음이탈, 직캠 박제', power: 9, kind: 'condition', count: 1, desc: '삑— 그리고 수십만 개의 카메라.' },
  fanservice: { id: 'fanservice', name: '팬서비스 타임', power: 0, kind: 'special', count: 1, desc: '강도 0. 객석이 녹아내려 장악력 +1.' },
  guest: { id: 'guest', name: '깜짝 게스트 선배', power: 0, kind: 'special', count: 1, desc: '선배 등장! 다음 사고 1개를 대신 막아 준다.' },
  reroute: { id: 'reroute', name: '리허설과 다른 동선', power: 0, kind: 'special', count: 1, desc: '강도 = 남은 지원 수. 지원이 많을수록 더 헷갈린다.' },
};

export const THREAT_ORDER: ThreatId[] = ['extension', 'howl', 'zipper', 'lift', 'throat', 'blackout', 'stamina', 'crack'];
export const SPECIAL_ORDER: SpecialId[] = ['fanservice', 'guest', 'reroute'];
export const ALL_CARDS: ThreatId[] = [...THREAT_ORDER, ...SPECIAL_ORDER];

export const KIND_LABEL: Record<Kind, string> = {
  costume: '의상',
  tech: '기술',
  condition: '컨디션',
  special: '이벤트',
};

export type SupportId = 'lightsea' | 'ar' | 'rehearsal' | 'director' | 'cover' | 'coach';

export interface Support {
  id: SupportId;
  name: string;
  short: string;
  desc: string;
}

export const SUPPORTS: Record<SupportId, Support> = {
  lightsea: { id: 'lightsea', name: '응원봉 바다 떼창', short: '떼창', desc: '장악력 +2. 팬들이 앵콜을 같이 불러 줘서 앵콜 보너스(+2)가 사라진다.' },
  ar: { id: 'ar', name: 'AR 가이드 보컬', short: 'AR', desc: '장악력 +2. 뒤에서 깔리는 가이드 보컬.' },
  rehearsal: { id: 'rehearsal', name: '풀 리허설 3회', short: '리허설', desc: '의상 사고를 모두 막는다.' },
  director: { id: 'director', name: '베테랑 음향·무대 감독', short: '감독', desc: '기술 사고를 모두 막는다.' },
  cover: { id: 'cover', name: '멤버 커버', short: '커버', desc: '처음 나오는 컨디션 사고 1개를 멤버가 대신 불러 막는다.' },
  coach: { id: 'coach', name: '보컬 코치의 목 풀기 루틴', short: '목 풀기', desc: '「생방송 음이탈, 직캠 박제」를 막는다.' },
};

export const SUPPORT_ORDER: SupportId[] = ['lightsea', 'ar', 'rehearsal', 'director', 'cover', 'coach'];

export const BASE_STAGE = 3;
export const ENCORE_BONUS = 2;
export const LIGHTSEA_BONUS = 2;
export const AR_BONUS = 2;
export const SPECIALS_PER_ROUND = 2;
export const WINS_TO_TOUR = 2;
export const FAILS_TO_OUT = 2;

/** 이번 공연에 쓰는 카드 묶음 (사고 12장 + 이번 공연의 이벤트 2장) */
export function roundDeck(specials: readonly SpecialId[]): ThreatId[] {
  const deck: ThreatId[] = [];
  for (const id of THREAT_ORDER) for (let i = 0; i < THREATS[id].count; i++) deck.push(id);
  return [...deck, ...specials];
}

export function startingStage(support: readonly SupportId[]): number {
  return BASE_STAGE + (support.includes('lightsea') ? LIGHTSEA_BONUS : 0) + (support.includes('ar') ? AR_BONUS : 0);
}

export type Outcome =
  | 'boost' // 팬서비스: 장악력 회복
  | 'guest' // 게스트 등장
  | 'saved' // 게스트가 대신 막음
  | 'blocked' // 지원이 막음
  | 'hit' // 장악력 감소
  | 'down'; // 장악력 0 이하, 무대 실패

export interface StageStep {
  card: ThreatId;
  /** 실제로 적용된 강도 (앵콜 보너스 포함) */
  power: number;
  encore: boolean;
  outcome: Outcome;
  by?: SupportId;
  /** 이 곡이 끝난 뒤 장악력 */
  stage: number;
}

export interface StageResult {
  steps: StageStep[];
  success: boolean;
  startStage: number;
  finalStage: number;
}

/**
 * 세트리스트를 넣은 순서대로 공연한다. 마지막 곡이 앵콜이 되어 강도 +2.
 * 실패하면 그 곡에서 멈춘다.
 */
export function performStage(setlist: readonly ThreatId[], support: readonly SupportId[]): StageResult {
  const start = startingStage(support);
  let stage = start;
  let guestReady = false;
  let coverUsed = false;
  const steps: StageStep[] = [];
  const encoreBonus = support.includes('lightsea') ? 0 : ENCORE_BONUS;

  for (let i = 0; i < setlist.length; i++) {
    const card = setlist[i];
    const t = THREATS[card];
    const encore = i === setlist.length - 1;
    const push = (outcome: Outcome, power: number, by?: SupportId) =>
      steps.push({ card, power, encore, outcome, by, stage });

    if (card === 'fanservice') {
      stage += 1;
      push('boost', 0);
      continue;
    }
    if (card === 'guest') {
      guestReady = true;
      push('guest', 0);
      continue;
    }
    const base = card === 'reroute' ? support.length : t.power;
    const power = base + (encore ? encoreBonus : 0);
    let by: SupportId | undefined;
    if (t.kind === 'costume' && support.includes('rehearsal')) by = 'rehearsal';
    else if (t.kind === 'tech' && support.includes('director')) by = 'director';
    else if (card === 'crack' && support.includes('coach')) by = 'coach';
    if (by) {
      push('blocked', power, by);
      continue;
    }
    // 게스트는 지원으로 못 막는 사고에만 나선다
    if (guestReady && power > 0) {
      guestReady = false;
      push('saved', power);
      continue;
    }
    if (t.kind === 'condition' && support.includes('cover') && !coverUsed) {
      coverUsed = true;
      push('blocked', power, 'cover');
      continue;
    }
    stage -= power;
    if (stage <= 0) {
      push('down', power);
      return { steps, success: false, startStage: start, finalStage: stage };
    }
    push('hit', power);
  }
  return { steps, success: true, startStage: start, finalStage: stage };
}
