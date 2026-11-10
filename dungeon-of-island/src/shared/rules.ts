export type MonsterId =
  | 'slime'
  | 'wisp'
  | 'crab'
  | 'siren'
  | 'captain'
  | 'golem'
  | 'kraken'
  | 'dragon';

export type MonsterKind = 'beast' | 'spirit' | 'sea' | 'fey' | 'stone' | 'wyrm';

export type GearId = 'armor' | 'amulet' | 'harpoon' | 'bell' | 'smoke' | 'fruit';

export interface MonsterDef {
  id: MonsterId;
  name: string;
  power: number;
  kind: MonsterKind;
  count: number;
  flavor: string;
}

export interface GearDef {
  id: GearId;
  name: string;
  short: string;
  desc: string;
}

export const KIND_LABEL: Record<MonsterKind, string> = {
  beast: '야수',
  spirit: '망령',
  sea: '바다',
  fey: '요괴',
  stone: '거석',
  wyrm: '고룡',
};

export const MONSTERS: Record<MonsterId, MonsterDef> = {
  slime: { id: 'slime', name: '이끼 슬라임', power: 1, kind: 'beast', count: 2, flavor: '밟으면 미끄럽고, 안 밟으면 따라온다.' },
  wisp: { id: 'wisp', name: '도깨비불', power: 2, kind: 'spirit', count: 2, flavor: '길을 알려주는 척, 절벽으로 데려간다.' },
  crab: { id: 'crab', name: '산호 집게게', power: 3, kind: 'beast', count: 2, flavor: '집게 한 번에 노가 두 동강.' },
  siren: { id: 'siren', name: '세이렌', power: 4, kind: 'fey', count: 2, flavor: '노래가 끝날 즈음엔 이미 물속이다.' },
  captain: { id: 'captain', name: '망령 선장', power: 5, kind: 'spirit', count: 2, flavor: '백 년째 출항 명령만 기다리는 중.' },
  golem: { id: 'golem', name: '석상 파수꾼', power: 6, kind: 'stone', count: 1, flavor: '유적이 깨어 있는 한, 그도 깨어 있다.' },
  kraken: { id: 'kraken', name: '크라켄', power: 7, kind: 'sea', count: 1, flavor: '동굴 전체가 사실은 그의 식탁.' },
  dragon: { id: 'dragon', name: '안개 고룡', power: 9, kind: 'wyrm', count: 1, flavor: '섬의 안개는 전부 이 녀석의 한숨이다.' },
};

export const MONSTER_ORDER: MonsterId[] = ['slime', 'wisp', 'crab', 'siren', 'captain', 'golem', 'kraken', 'dragon'];

export const GEARS: Record<GearId, GearDef> = {
  armor: { id: 'armor', name: '거북 등껍질 갑주', short: '체력 +3', desc: '탐험가의 체력이 3 늘어난다.' },
  amulet: { id: 'amulet', name: '산호 부적', short: '체력 +2', desc: '탐험가의 체력이 2 늘어난다.' },
  harpoon: { id: 'harpoon', name: '고래잡이 작살', short: '크라켄 처치', desc: '바다 괴수 크라켄을 피해 없이 처치한다.' },
  bell: { id: 'bell', name: '은빛 종', short: '망령 처치', desc: '망령 몬스터(도깨비불·망령 선장)를 피해 없이 처치한다.' },
  smoke: { id: 'smoke', name: '연막탄', short: '강적 1회 회피', desc: '다른 장비로 못 막는 공격력 6 이상 몬스터(석상 파수꾼·안개 고룡 등)를 처음 만났을 때 한 번 따돌린다.' },
  fruit: { id: 'fruit', name: '생명의 열매', short: '1회 부활', desc: '체력이 0 이하가 되면 한 번, 체력 2로 되살아난다.' },
};

export const GEAR_ORDER: GearId[] = ['armor', 'amulet', 'harpoon', 'bell', 'smoke', 'fruit'];

export const BASE_HP = 3;
export const SMOKE_MIN_POWER = 6;
export const FRUIT_REVIVE_HP = 2;
export const TREASURES_TO_WIN = 2;
export const WOUNDS_TO_OUT = 2;

export function fullDeck(): MonsterId[] {
  return MONSTER_ORDER.flatMap((id) => Array<MonsterId>(MONSTERS[id].count).fill(id));
}

export function startingHp(gear: readonly GearId[]): number {
  return BASE_HP + (gear.includes('armor') ? 3 : 0) + (gear.includes('amulet') ? 2 : 0);
}

export type RunOutcome = 'slain' | 'evaded' | 'hit' | 'revived' | 'dead';

export interface RunStep {
  monster: MonsterId;
  outcome: RunOutcome;
  gear: GearId | null;
  hpBefore: number;
  hpAfter: number;
}

export interface RunResult {
  steps: RunStep[];
  success: boolean;
  startHp: number;
  finalHp: number;
}

function slayingGear(monster: MonsterId, gear: readonly GearId[]): GearId | null {
  const kind = MONSTERS[monster].kind;
  if (kind === 'sea' && gear.includes('harpoon')) return 'harpoon';
  if (kind === 'spirit' && gear.includes('bell')) return 'bell';
  return null;
}

/** 던전은 마지막에 놓인 카드부터 뒤집는다. `order`는 뒤집는 순서. */
export function simulateRun(order: readonly MonsterId[], gear: readonly GearId[]): RunResult {
  const startHp = startingHp(gear);
  let hp = startHp;
  let smokeLeft = gear.includes('smoke');
  let fruitLeft = gear.includes('fruit');
  const steps: RunStep[] = [];

  for (const monster of order) {
    const def = MONSTERS[monster];
    const slayer = slayingGear(monster, gear);
    if (slayer) {
      steps.push({ monster, outcome: 'slain', gear: slayer, hpBefore: hp, hpAfter: hp });
      continue;
    }
    if (smokeLeft && def.power >= SMOKE_MIN_POWER) {
      smokeLeft = false;
      steps.push({ monster, outcome: 'evaded', gear: 'smoke', hpBefore: hp, hpAfter: hp });
      continue;
    }
    const after = hp - def.power;
    if (after > 0) {
      steps.push({ monster, outcome: 'hit', gear: null, hpBefore: hp, hpAfter: after });
      hp = after;
      continue;
    }
    if (fruitLeft) {
      fruitLeft = false;
      steps.push({ monster, outcome: 'revived', gear: 'fruit', hpBefore: hp, hpAfter: FRUIT_REVIVE_HP });
      hp = FRUIT_REVIVE_HP;
      continue;
    }
    steps.push({ monster, outcome: 'dead', gear: null, hpBefore: hp, hpAfter: 0 });
    return { steps, success: false, startHp, finalHp: 0 };
  }
  return { steps, success: true, startHp, finalHp: hp };
}
