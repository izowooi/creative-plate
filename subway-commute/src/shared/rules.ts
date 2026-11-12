/** 출근러의 기본 기력 */
export const BASE_STAMINA = 3;
/** 기본 여유 시간(분). 9:00 정각보다 이만큼 일찍 도착할 예정으로 출발한다 */
export const BASE_SLACK = 5;
export const WINS_TO_WIN = 2;
export const FAILS_TO_OUT = 2;
/** 매 판 제보함에 섞는 스페셜 수 */
export const SPECIALS_PER_ROUND = 2;
/** 위협을 연속으로 이만큼 무사히 넘기면 빈자리가 난다 */
export const SEAT_STREAK = 2;
/** 9:00 (자정부터 분) */
export const DEADLINE_MIN = 9 * 60;
/** 역 사이를 달리는 데 걸리는 시간(분) */
export const RIDE_MIN = 2;

/** crowd: 인파형(기력을 깎음), delay: 지연형(여유 시간을 깎음), special: 스페셜 */
export type ThreatKind = 'crowd' | 'delay' | 'special';

export type ThreatId =
  | 'manspread'
  | 'backpack'
  | 'stairs'
  | 'sindorim'
  | 'gate'
  | 'delay'
  | 'door'
  | 'skip'
  | 'express'
  | 'seat'
  | 'works';

export interface Threat {
  id: ThreatId;
  name: string;
  short: string;
  kind: ThreatKind;
  /** 인파형은 기력 피해, 지연형은 지연 분. 가변·스페셜은 0 */
  power: number;
  count: number;
  desc: string;
}

export const THREATS: Record<ThreatId, Threat> = {
  manspread: { id: 'manspread', name: '쩍벌남', short: '쩍벌남', kind: 'crowd', power: 1, count: 2, desc: '옆자리 무릎이 내 자리의 절반을 가져갔다.' },
  backpack: { id: 'backpack', name: '백팩 공격', short: '백팩', kind: 'crowd', power: 2, count: 3, desc: '돌아설 때마다 명치에 꽂히는 등산 가방.' },
  stairs: { id: 'stairs', name: '환승 계단 인파', short: '환승 계단', kind: 'crowd', power: 3, count: 2, desc: '계단이 사람으로 된 벽이 됐다. 떠밀려 올라간다.' },
  sindorim: { id: 'sindorim', name: '신도림 러시아워', short: '신도림', kind: 'crowd', power: 5, count: 1, desc: '"이번 역은 신도림, 신도림." 문이 열리면 파도가 들어온다.' },
  gate: { id: 'gate', name: '개찰구 오류', short: '개찰구', kind: 'delay', power: 3, count: 2, desc: '삑— "잔액이 부족합니다." 뒤에 줄이 생긴다.' },
  delay: { id: 'delay', name: '열차 지연', short: '지연', kind: 'delay', power: 4, count: 2, desc: '"앞 열차와의 간격 조정으로 잠시 정차하겠습니다."' },
  door: { id: 'door', name: '출입문 고장', short: '출입문', kind: 'delay', power: 5, count: 1, desc: '문이 닫혔다 열렸다만 일곱 번째.' },
  skip: { id: 'skip', name: '무정차 통과', short: '무정차', kind: 'delay', power: 7, count: 1, desc: '역내 집회로 열차가 서지 않는다. 한 정거장을 되돌아와야 한다.' },
  express: { id: 'express', name: '급행 열차', short: '급행', kind: 'special', power: 0, count: 1, desc: '운 좋게 급행을 탔다. 여유 시간 +3분.' },
  seat: { id: 'seat', name: '앞사람이 내림', short: '앞사람 하차', kind: 'special', power: 0, count: 1, desc: '바로 앞자리가 비었다. 즉시 앉아서 기력 +2.' },
  works: { id: 'works', name: '환승 통로 공사', short: '통로 공사', kind: 'special', power: 0, count: 1, desc: '우회로로 돌아간다. 그때까지 지나온 역 수만큼(분) 지연.' },
};

export const NORMAL_ORDER: ThreatId[] = ['manspread', 'backpack', 'stairs', 'sindorim', 'gate', 'delay', 'door', 'skip'];
export const SPECIAL_ORDER: ThreatId[] = ['express', 'seat', 'works'];
export const THREAT_ORDER: ThreatId[] = [...NORMAL_ORDER, ...SPECIAL_ORDER];

export const EXPRESS_BONUS = 3;
export const SEAT_BONUS = 2;

export type GearId = 'coffee' | 'earphone' | 'card' | 'frontpack' | 'app' | 'taxi';

export interface Gear {
  id: GearId;
  name: string;
  short: string;
  desc: string;
}

export const COFFEE_STAMINA = 2;
export const EARPHONE_EASE = 1;
export const APP_SLACK = 4;
/** 백팩 앞으로 메기가 무시하는 인파형의 최대 강도 */
export const FRONTPACK_MAX = 2;
/** 택시를 잡으려면 기력이 이만큼은 남아 있어야 한다 */
export const TAXI_MIN_STAMINA = 3;
/** 택시를 타면 멀미로 깎이는 기력 */
export const TAXI_COST = 2;

export const GEARS: Record<GearId, Gear> = {
  coffee: { id: 'coffee', name: '아이스 아메리카노', short: '아아', desc: `기력 +${COFFEE_STAMINA}` },
  earphone: { id: 'earphone', name: '노이즈캔슬링 이어폰', short: '이어폰', desc: `모든 인파형 피해 -${EARPHONE_EASE}` },
  card: { id: 'card', name: '교통카드 잔액 충전', short: '교통카드', desc: '「개찰구 오류」를 무시' },
  frontpack: { id: 'frontpack', name: '백팩 앞으로 메기', short: '앞으로 메기', desc: '약한 인파형(쩍벌남·백팩 공격)을 무시' },
  app: { id: 'app', name: '열차 도착 알림 앱', short: '알림 앱', desc: `여유 시간 +${APP_SLACK}분` },
  taxi: { id: 'taxi', name: '택시비 3만 원', short: '택시비', desc: `지각이 확정되는 순간 한 번, 택시로 그 지연을 없던 일로. 대신 기력 -${TAXI_COST} (기력 ${TAXI_MIN_STAMINA} 이상일 때만)` },
};

export const GEAR_ORDER: GearId[] = ['coffee', 'earphone', 'card', 'frontpack', 'app', 'taxi'];

export function startingStamina(gear: readonly GearId[]): number {
  return BASE_STAMINA + (gear.includes('coffee') ? COFFEE_STAMINA : 0);
}

export function startingSlack(gear: readonly GearId[]): number {
  return BASE_SLACK + (gear.includes('app') ? APP_SLACK : 0);
}

/** 일반 위협 */
export function normalCards(): ThreatId[] {
  const out: ThreatId[] = [];
  for (const id of NORMAL_ORDER) for (let i = 0; i < THREATS[id].count; i++) out.push(id);
  return out;
}

/** 제보함에 들어갈 수 있는 모든 카드 (스페셜 3종 포함). 남이 올린 제보를 추정할 때 쓴다 */
export function fullPool(): ThreatId[] {
  return [...normalCards(), ...SPECIAL_ORDER];
}

/** 2호선 순환선. 신도림에서 강남 방향으로 도는 순서 */
export const LINE2: string[] = [
  '시청', '충정로', '아현', '이대', '신촌', '홍대입구', '합정', '당산', '영등포구청', '문래',
  '신도림', '대림', '구로디지털단지', '신대방', '신림', '봉천', '서울대입구', '낙성대', '사당', '방배',
  '서초', '교대', '강남', '역삼', '선릉', '삼성', '종합운동장', '잠실새내', '잠실', '잠실나루',
  '강변', '구의', '건대입구', '성수', '뚝섬', '한양대', '왕십리', '상왕십리', '신당', '동대문역사문화공원',
  '을지로4가', '을지로3가', '을지로입구',
];

/**
 * 노선에 올라온 제보 순서대로 지나는 역 이름.
 * 「신도림 러시아워」가 있으면 그 칸이 신도림이 되도록 출발역을 맞추고, 없으면 신도림에서 갈아탄 직후(대림)부터 달린다.
 */
export function stationsFor(route: readonly ThreatId[]): string[] {
  const n = LINE2.length;
  const sindorim = LINE2.indexOf('신도림');
  const boss = route.indexOf('sindorim');
  const start = boss >= 0 ? sindorim - boss : sindorim + 1;
  return route.map((_, i) => LINE2[(((start + i) % n) + n) % n]);
}

export type CardOutcome =
  /** 준비물로 무시 (이어폰으로 피해가 0이 된 경우 포함) */
  | 'blocked'
  /** 피해를 입고 통과 */
  | 'hit'
  /** 스페셜의 좋은 효과 */
  | 'bonus'
  /** 지각 확정 순간 택시로 만회 */
  | 'taxi'
  /** 기력 0 이하로 탈진 */
  | 'down'
  /** 여유 시간이 바닥나 지각 */
  | 'late';

export interface CommuteCardEvent {
  type: 'card';
  /** 몇 번째 역인가 (1부터) */
  no: number;
  card: ThreatId;
  station: string;
  kind: ThreatKind;
  /** 실제로 깎인 양 (기력 또는 분). 무시·보너스면 0 */
  damage: number;
  /** 이어폰이 줄여 준 양 */
  eased: number;
  outcome: CardOutcome;
  gear?: GearId;
  /** 이 역을 지난 뒤 빈자리가 났는가 (기력 +1) */
  seated: boolean;
  /** 이 역을 지난 뒤의 연속 무사 통과 수 */
  streak: number;
  stamina: number;
  slack: number;
}

export type CommuteEvent =
  | { type: 'depart'; stamina: number; slack: number }
  | CommuteCardEvent
  | { type: 'arrive'; stamina: number; slack: number };

export interface CommuteResult {
  events: CommuteEvent[];
  success: boolean;
  startStamina: number;
  startSlack: number;
  finalStamina: number;
  finalSlack: number;
}

/** 노선(올린 순서)을 역 하나씩 지나며 돌파해 본다. 결과는 노선과 준비물만으로 정해진다 */
export function simulateCommute(route: readonly ThreatId[], gear: readonly GearId[]): CommuteResult {
  const has = (g: GearId) => gear.includes(g);
  const startStamina = startingStamina(gear);
  const startSlack = startingSlack(gear);
  const stations = stationsFor(route);
  let stamina = startStamina;
  let slack = startSlack;
  let streak = 0;
  let taxiUsed = false;
  const events: CommuteEvent[] = [{ type: 'depart', stamina, slack }];
  const done = (success: boolean): CommuteResult => ({
    events,
    success,
    startStamina,
    startSlack,
    finalStamina: stamina,
    finalSlack: slack,
  });

  for (let i = 0; i < route.length; i++) {
    const card = route[i];
    const t = THREATS[card];
    const base = { type: 'card' as const, no: i + 1, card, station: stations[i], kind: t.kind };
    let outcome: CardOutcome = 'hit';
    let gearUsed: GearId | undefined;
    let damage = 0;
    let eased = 0;

    if (card === 'express') {
      slack += EXPRESS_BONUS;
      outcome = 'bonus';
    } else if (card === 'seat') {
      stamina += SEAT_BONUS;
      outcome = 'bonus';
    } else if (t.kind === 'crowd') {
      if (t.power <= FRONTPACK_MAX && has('frontpack')) {
        outcome = 'blocked';
        gearUsed = 'frontpack';
      } else {
        eased = has('earphone') ? Math.min(EARPHONE_EASE, t.power) : 0;
        damage = t.power - eased;
        if (damage === 0) {
          outcome = 'blocked';
          gearUsed = 'earphone';
        } else {
          stamina -= damage;
          if (eased) gearUsed = 'earphone';
          if (stamina <= 0) outcome = 'down';
        }
      }
    } else {
      // 지연형 (환승 통로 공사 포함)
      const minutes = card === 'works' ? i : t.power;
      if (card === 'gate' && has('card')) {
        outcome = 'blocked';
        gearUsed = 'card';
      } else if (minutes === 0) {
        outcome = 'blocked';
      } else if (slack - minutes < 0 && has('taxi') && !taxiUsed && stamina >= TAXI_MIN_STAMINA) {
        taxiUsed = true;
        stamina -= TAXI_COST;
        outcome = 'taxi';
        gearUsed = 'taxi';
        damage = 0;
      } else {
        damage = minutes;
        slack -= minutes;
        if (slack < 0) outcome = 'late';
      }
    }

    if (outcome === 'down' || outcome === 'late') {
      events.push({ ...base, damage, eased, outcome, gear: gearUsed, seated: false, streak: 0, stamina, slack });
      return done(false);
    }
    let seated = false;
    if (outcome === 'blocked' || outcome === 'bonus') {
      streak += 1;
      if (streak >= SEAT_STREAK) {
        streak = 0;
        seated = true;
        stamina += 1;
      }
    } else {
      streak = 0;
    }
    events.push({ ...base, damage, eased, outcome, gear: gearUsed, seated, streak, stamina, slack });
  }
  events.push({ type: 'arrive', stamina, slack });
  return done(true);
}

/** 분(자정부터)을 08:57 꼴로 */
export function clock(min: number): string {
  const h = Math.floor(min / 60);
  const m = ((min % 60) + 60) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** 역 수와 여유 시간으로 출발 시각을 거꾸로 센다 */
export function departureMin(routeLength: number, startSlack: number): number {
  return DEADLINE_MIN - startSlack - (routeLength + 1) * RIDE_MIN;
}
