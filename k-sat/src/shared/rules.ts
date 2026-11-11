/** 수험생의 기본 멘탈 */
export const BASE_MENTAL = 3;
export const PASSES_TO_WIN = 2;
export const FAILS_TO_OUT = 2;
/** 매 판 덱에 섞는 스페셜 카드 수 */
export const SPECIALS_PER_ROUND = 2;

export type Period = 1 | 2 | 3 | 4;
export const PERIODS: { n: Period; subject: string; start: string; end: string }[] = [
  { n: 1, subject: '국어', start: '08:40', end: '10:00' },
  { n: 2, subject: '수학', start: '10:30', end: '12:10' },
  { n: 3, subject: '영어', start: '13:10', end: '14:20' },
  { n: 4, subject: '탐구', start: '14:50', end: '17:00' },
];

/** env: 시험장 환경(교시 무작위), subject: 과목(교시 고정), special: 스페셜 */
export type ThreatKind = 'env' | 'subject' | 'special';

export type ThreatId =
  | 'leg'
  | 'heels'
  | 'omr'
  | 'nonfic'
  | 'panic'
  | 'math'
  | 'blank'
  | 'timeout'
  | 'lucky'
  | 'prayer'
  | 'listening';

export interface Threat {
  id: ThreatId;
  name: string;
  /** 강도. 듣기평가 방송 사고는 실전에서 정해지므로 -1 */
  power: number;
  kind: ThreatKind;
  /** null이면 실전 시작 때 무작위 교시에 배정 */
  period: Period | null;
  count: number;
  desc: string;
}

export const THREATS: Record<ThreatId, Threat> = {
  leg: { id: 'leg', name: '다리 떠는 옆자리', power: 1, kind: 'env', period: null, count: 2, desc: '책상이 미세하게 흔들린다. 신경 쓰기 시작하면 끝이 없다.' },
  heels: { id: 'heels', name: '감독관 구두 소리', power: 2, kind: 'env', period: null, count: 2, desc: '또각, 또각. 내 자리 옆에서 멈춘다.' },
  omr: { id: 'omr', name: 'OMR 마킹 한 칸씩 밀림', power: 3, kind: 'env', period: null, count: 1, desc: '17번부터 한 칸씩 밀려 있었다.' },
  nonfic: { id: 'nonfic', name: '과학기술 비문학 지문', power: 4, kind: 'subject', period: 1, count: 2, desc: '양자역학과 보험 약관이 한 지문에 나온다.' },
  panic: { id: 'panic', name: '1교시 멘붕', power: 8, kind: 'subject', period: 1, count: 1, desc: '첫 교시부터 무너지면 하루가 통째로 흔들린다.' },
  math: { id: 'math', name: '수학 고난도 주관식', power: 5, kind: 'subject', period: 2, count: 2, desc: '30번. 손이 움직이지 않는다.' },
  blank: { id: 'blank', name: '영어 빈칸 추론', power: 6, kind: 'subject', period: 3, count: 1, desc: '해석은 다 되는데 답이 없다.' },
  timeout: { id: 'timeout', name: '4교시 탐구 시간 부족', power: 6, kind: 'subject', period: 4, count: 1, desc: '두 과목을 30분씩. 시계가 너무 빠르다.' },
  lucky: { id: 'lucky', name: '찍은 게 맞음', power: 0, kind: 'special', period: null, count: 1, desc: '피해 없음. 오히려 멘탈 +1.' },
  prayer: { id: 'prayer', name: '엄마의 기도', power: 0, kind: 'special', period: null, count: 1, desc: '다음에 나오는 위협 1장을 무시한다.' },
  listening: { id: 'listening', name: '듣기평가 방송 사고', power: -1, kind: 'special', period: 3, count: 1, desc: '3교시 고정. 강도 = 그때까지 나온 문항 수.' },
};

export const NORMAL_ORDER: ThreatId[] = ['leg', 'heels', 'omr', 'nonfic', 'panic', 'math', 'blank', 'timeout'];
export const SPECIAL_ORDER: ThreatId[] = ['lucky', 'prayer', 'listening'];
export const THREAT_ORDER: ThreatId[] = [...NORMAL_ORDER, ...SPECIAL_ORDER];

export type GearId = 'lunch' | 'pill' | 'mock' | 'even' | 'guess' | 'seal';

export interface Gear {
  id: GearId;
  name: string;
  short: string;
  desc: string;
}

export const GEARS: Record<GearId, Gear> = {
  lunch: { id: 'lunch', name: '엄마표 도시락과 보온병 보리차', short: '도시락', desc: '멘탈 +2. 점심시간에 멘탈 +3 회복 (상한 초과 가능)' },
  pill: { id: 'pill', name: '우황청심환', short: '청심환', desc: '멘탈 +3' },
  mock: { id: 'mock', name: '실전 모의고사 50회분', short: '모의고사', desc: '시험장 환경 위협(옆자리·구두·OMR)을 모두 무시' },
  even: { id: 'even', name: '짝수형 문제지', short: '짝수형', desc: '짝수 교시(2교시 수학·4교시 탐구)마다 첫 위협 하나를 무시' },
  guess: { id: 'guess', name: '찍기 신공', short: '연필 굴리기', desc: '처음으로 멘탈이 0 이하가 될 때 연필을 굴려 짝수가 나오면 그 위협을 무효로' },
  seal: { id: 'seal', name: '가채점 봉인 각오', short: '가채점 봉인', desc: '「1교시 멘붕」을 무시' },
};

export const GEAR_ORDER: GearId[] = ['lunch', 'pill', 'mock', 'even', 'guess', 'seal'];

export function startingMental(gear: readonly GearId[]): number {
  return BASE_MENTAL + (gear.includes('lunch') ? 2 : 0) + (gear.includes('pill') ? 3 : 0);
}

/** 일반 위협 12장 */
export function normalCards(): ThreatId[] {
  const out: ThreatId[] = [];
  for (const id of NORMAL_ORDER) for (let i = 0; i < THREATS[id].count; i++) out.push(id);
  return out;
}

/** 덱에 들어갈 수 있는 모든 카드 (스페셜 3종 포함). 남이 넣은 카드를 추정할 때 쓴다 */
export function fullPool(): ThreatId[] {
  return [...normalCards(), ...SPECIAL_ORDER];
}

export type CardOutcome =
  /** 준비물로 무시 */
  | 'blocked'
  /** 엄마의 기도로 무시 */
  | 'prayed'
  | 'hit'
  | 'lucky'
  | 'prayer'
  /** 연필 굴리기 성공으로 무효 */
  | 'guessed'
  /** 멘탈 0 이하로 실패 */
  | 'down';

export type ExamEvent =
  | { type: 'period'; period: Period; mental: number }
  | {
      type: 'card';
      /** 문항 번호 (1부터) */
      no: number;
      card: ThreatId;
      period: Period;
      power: number;
      outcome: CardOutcome;
      gear?: GearId;
      /** 연필 굴리기 결과 (1~6) */
      roll?: number;
      mental: number;
    }
  | { type: 'break'; after: Period; rest: number; lunch: number; mental: number };

export interface ExamResult {
  events: ExamEvent[];
  success: boolean;
  startMental: number;
  finalMental: number;
}

/** 튜토리얼처럼 결과를 고정해야 할 때 쓰는 값 */
export interface ExamFix {
  /** 무작위 교시 카드의 배정 (놓인 순서대로, 해당 카드에만 쓰임) */
  assign: Period[];
  rolls: number[];
}

/**
 * 시험지(놓인 순서)를 교시 순서대로 풀어 본다.
 * 무작위 교시 배정과 연필 굴리기에 rng를 쓴다.
 */
export function simulateExam(
  paper: readonly ThreatId[],
  gear: readonly GearId[],
  rng: () => number,
  fix?: ExamFix,
): ExamResult {
  let assignAt = 0;
  let rollAt = 0;
  const placed = paper.map((card, index) => {
    const fixed = THREATS[card].period;
    const period: Period = fixed ?? (fix ? fix.assign[assignAt++] : ((1 + Math.floor(rng() * 4)) as Period));
    return { card, index, period };
  });
  placed.sort((a, b) => a.period - b.period || a.index - b.index);

  const has = (g: GearId) => gear.includes(g);
  const start = startingMental(gear);
  let mental = start;
  let prayerPending = false;
  let guessUsed = false;
  const evenUsed = new Set<Period>();
  let revealed = 0;
  const events: ExamEvent[] = [];

  for (const { n: period } of PERIODS) {
    events.push({ type: 'period', period, mental });
    for (const { card } of placed.filter((p) => p.period === period)) {
      const t = THREATS[card];
      const no = ++revealed;
      const power = card === 'listening' ? no - 1 : t.power;
      const base = { type: 'card' as const, no, card, period, power };
      if (card === 'lucky') {
        mental += 1;
        events.push({ ...base, outcome: 'lucky', mental });
        continue;
      }
      if (card === 'prayer') {
        prayerPending = true;
        events.push({ ...base, outcome: 'prayer', mental });
        continue;
      }
      if (prayerPending) {
        prayerPending = false;
        events.push({ ...base, outcome: 'prayed', mental });
        continue;
      }
      const blocker: GearId | null =
        card === 'panic' && has('seal')
          ? 'seal'
          : t.kind === 'env' && has('mock')
            ? 'mock'
            : (period === 2 || period === 4) && has('even') && !evenUsed.has(period) && power > 0
              ? 'even'
              : null;
      if (blocker) {
        if (blocker === 'even') evenUsed.add(period);
        events.push({ ...base, outcome: 'blocked', gear: blocker, mental });
        continue;
      }
      mental -= power;
      if (mental <= 0 && has('guess') && !guessUsed) {
        guessUsed = true;
        const roll = fix ? (fix.rolls[rollAt++] ?? 2) : 1 + Math.floor(rng() * 6);
        if (roll % 2 === 0) {
          mental += power;
          events.push({ ...base, outcome: 'guessed', gear: 'guess', roll, mental });
          continue;
        }
        events.push({ ...base, outcome: 'down', gear: 'guess', roll, mental });
        return { events, success: false, startMental: start, finalMental: mental };
      }
      if (mental <= 0) {
        events.push({ ...base, outcome: 'down', mental });
        return { events, success: false, startMental: start, finalMental: mental };
      }
      events.push({ ...base, outcome: 'hit', mental });
    }
    if (period < 4) {
      const rest = mental < start ? 1 : 0;
      mental += rest;
      const lunch = period === 2 && has('lunch') ? 3 : 0;
      mental += lunch;
      events.push({ type: 'break', after: period, rest, lunch, mental });
    }
  }
  return { events, success: true, startMental: start, finalMental: mental };
}
