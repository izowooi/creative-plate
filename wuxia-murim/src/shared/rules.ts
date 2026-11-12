/** 잠입객의 기본 기혈 */
export const BASE_HP = 3;
/** 금강불괴가 더해 주는 기혈 */
export const VAJRA_HP = 3;
/** 이기어검이 반응하는 최소 강도 */
export const SWORD_MIN = 6;
/** 매화검법이 터지는 기세 */
export const MOMENTUM_MAX = 3;
/** 매화검법 발동 시 회복하는 기혈 */
export const PLUM_HEAL = 2;
/** 관문을 넘을 때 운기조식으로 회복하는 기혈 */
export const GATE_REST = 1;
export const WINS_TO_WIN = 2;
export const FAILS_TO_OUT = 2;
/** 매 판 밀서 더미에 섞는 기연·변수 수 */
export const SPECIALS_PER_ROUND = 2;

export type Tag = 'grunt' | 'poison' | 'hidden' | 'master' | 'boss' | 'special';

export const TAG_LABEL: Record<Tag, string> = {
  grunt: '잡졸',
  poison: '독',
  hidden: '암기',
  master: '고수',
  boss: '보스',
  special: '변수',
};

export type FoeId =
  | 'ronin'
  | 'guard'
  | 'cultist'
  | 'assassin'
  | 'tangmun'
  | 'elder'
  | 'villain'
  | 'guardian'
  | 'bloodsword'
  | 'cheonma'
  | 'hermit'
  | 'trap'
  | 'beacon';

export interface Foe {
  id: FoeId;
  name: string;
  /** 한자 병기 (연출용) */
  hanja: string;
  /** 강도. 함정은 잠입 중에 정해지므로 -1, 기연은 0 */
  power: number;
  tags: Tag[];
  count: number;
  desc: string;
}

export const FOES: Record<FoeId, Foe> = {
  ronin: { id: 'ronin', name: '흑도 낭인', hanja: '黑道浪人', power: 2, tags: ['grunt'], count: 2, desc: '돈에 팔려 온 칼잡이. 하나는 우습지만 여럿이면 귀찮다.' },
  guard: { id: 'guard', name: '마교 수문위사', hanja: '守門衛士', power: 3, tags: ['grunt'], count: 2, desc: '총단 문을 지키는 창잡이. 눈은 흐려도 창끝은 맵다.' },
  cultist: { id: 'cultist', name: '오독교 교도', hanja: '五毒敎徒', power: 2, tags: ['poison'], count: 3, desc: '다섯 독물을 부린다. 스치기만 해도 독이 몸에 남는다.' },
  assassin: { id: 'assassin', name: '살막 자객', hanja: '殺幕刺客', power: 3, tags: ['hidden'], count: 2, desc: '어둠 속에서 비수가 먼저 날아온다.' },
  tangmun: { id: 'tangmun', name: '당문 독수', hanja: '唐門毒手', power: 4, tags: ['poison', 'hidden'], count: 1, desc: '독 바른 암기를 비처럼 뿌린다. 독이자 암기다.' },
  elder: { id: 'elder', name: '혈교 장로', hanja: '血敎長老', power: 4, tags: ['master'], count: 1, desc: '핏빛 장력을 쓰는 노괴. 한 대만 맞아도 뼈가 운다.' },
  villain: { id: 'villain', name: '사대악인', hanja: '四大惡人', power: 5, tags: ['master'], count: 1, desc: '강호에 악명 높은 네 흉수 가운데 하나. 이기어검이 반응하기엔 한 끗 모자라 더 골치다.' },
  guardian: { id: 'guardian', name: '마교 호법', hanja: '魔敎護法', power: 6, tags: ['master'], count: 1, desc: '교주의 옥좌를 지키는 네 호법 중 하나.' },
  bloodsword: { id: 'bloodsword', name: '혈마검', hanja: '血魔劍', power: 7, tags: ['master'], count: 1, desc: '주인을 삼킨 마검. 검이 사람을 휘두른다.' },
  cheonma: { id: 'cheonma', name: '천마', hanja: '天魔', power: 8, tags: ['boss'], count: 1, desc: '이 밀서는 불에 타지 않는다(반드시 살생부에 올린다). 어디에 적혔든 맨 마지막 천마전에서 기다린다.' },
  hermit: { id: 'hermit', name: '은거 기인의 조언', hanja: '隱居奇人', power: 0, tags: ['special'], count: 1, desc: '피해 없음. 혈도를 짚어 주어 기혈 +2.' },
  trap: { id: 'trap', name: '기관 함정', hanja: '機關陷穽', power: -1, tags: ['special', 'hidden'], count: 1, desc: '강도 = 그때까지 쓰러뜨린 적의 수. 암기로 친다.' },
  beacon: { id: 'beacon', name: '봉화', hanja: '烽火', power: 0, tags: ['special'], count: 1, desc: '경보가 울린다. 이후 나오는 모든 적의 강도 +1.' },
};

export const ENEMY_ORDER: FoeId[] = ['ronin', 'guard', 'cultist', 'assassin', 'tangmun', 'elder', 'villain', 'guardian', 'bloodsword', 'cheonma'];
export const SPECIAL_ORDER: FoeId[] = ['hermit', 'trap', 'beacon'];
export const FOE_ORDER: FoeId[] = [...ENEMY_ORDER, ...SPECIAL_ORDER];

export type ArtId = 'vajra' | 'aegis' | 'antidote' | 'staff' | 'silk' | 'sword';

export interface Art {
  id: ArtId;
  name: string;
  hanja: string;
  short: string;
  desc: string;
}

export const ARTS: Record<ArtId, Art> = {
  vajra: { id: 'vajra', name: '금강불괴 내공', hanja: '金剛不壞', short: '금강불괴', desc: `기혈 +${VAJRA_HP}` },
  aegis: { id: 'aegis', name: '호신강기', hanja: '護身罡氣', short: '호신강기', desc: '받는 피해를 매번 1씩 줄인다 (중독 피해는 못 줄인다)' },
  antidote: { id: 'antidote', name: '독경 해독환', hanja: '毒經解毒丸', short: '해독환', desc: '중독되지 않는다. 독 계열 적의 피해도 절반(내림)' },
  staff: { id: 'staff', name: '타구봉법', hanja: '打狗棒法', short: '타구봉법', desc: '잡졸(낭인·수문위사)을 모두 피해 없이 쓸어버린다' },
  silk: { id: 'silk', name: '천잠보의', hanja: '天蠶寶衣', short: '천잠보의', desc: '암기 계열(자객·당문 독수·기관 함정)을 모두 튕겨 낸다' },
  sword: { id: 'sword', name: '이기어검', hanja: '以氣馭劍', short: '이기어검', desc: `처음 만나는 강도 ${SWORD_MIN} 이상의 적 하나를 일검에 벤다 (한 번뿐, 저절로 발동)` },
};

export const ART_ORDER: ArtId[] = ['vajra', 'aegis', 'antidote', 'staff', 'silk', 'sword'];

export function startingHp(arts: readonly ArtId[]): number {
  return BASE_HP + (arts.includes('vajra') ? VAJRA_HP : 0);
}

/** 적 15장 */
export function enemyCards(): FoeId[] {
  const out: FoeId[] = [];
  for (const id of ENEMY_ORDER) for (let i = 0; i < FOES[id].count; i++) out.push(id);
  return out;
}

/** 밀서 더미에 들어갈 수 있는 모든 패 (변수 3종 포함). 남이 올린 패를 추정할 때 쓴다 */
export function fullPool(): FoeId[] {
  return [...enemyCards(), ...SPECIAL_ORDER];
}

export type Stage = 1 | 2 | 3;
export const STAGES: { n: Stage; name: string; hanja: string }[] = [
  { n: 1, name: '외원', hanja: '外院' },
  { n: 2, name: '내원', hanja: '內院' },
  { n: 3, name: '천마전', hanja: '天魔殿' },
];

export type FoeOutcome =
  /** 무공으로 피해 없이 처치 */
  | 'slain'
  /** 피해를 입고 돌파 */
  | 'hit'
  /** 피해가 0이라 그냥 돌파 */
  | 'graze'
  /** 은거 기인 */
  | 'boon'
  /** 봉화 */
  | 'alarm'
  /** 기혈이 다해 쓰러짐 */
  | 'down';

export type RaidEvent =
  | { type: 'stage'; stage: Stage; rest: number; hp: number; empty: boolean }
  | {
      type: 'foe';
      /** 살생부에서 지워 나가는 순번 (1부터) */
      no: number;
      /** 살생부에 적힌 자리 (0부터) */
      slot: number;
      card: FoeId;
      stage: Stage;
      /** 봉화까지 반영한 강도 */
      power: number;
      outcome: FoeOutcome;
      art?: ArtId;
      /** 마주치자마자 중독으로 깎인 기혈 */
      poisonTick: number;
      /** 이 적에게 실제로 입은 피해 */
      damage: number;
      /** 이 적 때문에 새로 쌓인 중독 */
      poisoned: boolean;
      /** 매화검법이 발동했는가 */
      plum: boolean;
      /** 중독만으로 쓰러졌는가 */
      byPoison: boolean;
      hp: number;
      poison: number;
      momentum: number;
    };

export interface RaidResult {
  events: RaidEvent[];
  success: boolean;
  startHp: number;
  finalHp: number;
}

/**
 * 살생부(적힌 순서)대로 총단을 돌파해 본다.
 * 천마는 어디에 적혔든 맨 마지막 천마전에서 나온다. 나머지는 앞 절반이 외원, 뒤 절반이 내원.
 */
export function simulateRaid(pile: readonly FoeId[], arts: readonly ArtId[]): RaidResult {
  const has = (a: ArtId) => arts.includes(a);
  const placed = pile.map((card, slot) => ({ card, slot }));
  const boss = placed.filter((p) => p.card === 'cheonma');
  const rest = placed.filter((p) => p.card !== 'cheonma');
  const outerCount = Math.ceil(rest.length / 2);
  const byStage: Record<Stage, { card: FoeId; slot: number }[]> = {
    1: rest.slice(0, outerCount),
    2: rest.slice(outerCount),
    3: boss,
  };

  const start = startingHp(arts);
  let hp = start;
  let poison = 0;
  let momentum = 0;
  let swordUsed = false;
  let alert = 0;
  let felled = 0;
  let no = 0;
  const events: RaidEvent[] = [];

  for (const { n: stage } of STAGES) {
    const restHeal = stage === 1 ? 0 : GATE_REST;
    hp += restHeal;
    events.push({ type: 'stage', stage, rest: restHeal, hp, empty: byStage[stage].length === 0 });
    for (const { card, slot } of byStage[stage]) {
      const foe = FOES[card];
      const base = { type: 'foe' as const, no: ++no, slot, card, stage };
      const still = { poisonTick: 0, damage: 0, poisoned: false, plum: false, byPoison: false };

      if (card === 'hermit') {
        hp += 2;
        events.push({ ...base, ...still, power: 0, outcome: 'boon', hp, poison, momentum });
        continue;
      }
      if (card === 'beacon') {
        alert += 1;
        events.push({ ...base, ...still, power: 0, outcome: 'alarm', hp, poison, momentum });
        continue;
      }

      const isEnemy = card !== 'trap';
      const power = isEnemy ? foe.power + alert : felled;
      let poisonTick = 0;
      if (isEnemy && poison > 0) {
        poisonTick = poison;
        hp -= poisonTick;
        if (hp <= 0) {
          events.push({ ...base, ...still, power, outcome: 'down', poisonTick, byPoison: true, hp, poison, momentum });
          return { events, success: false, startHp: start, finalHp: hp };
        }
      }

      const blocker: ArtId | null =
        foe.tags.includes('grunt') && has('staff')
          ? 'staff'
          : foe.tags.includes('hidden') && has('silk')
            ? 'silk'
            : isEnemy && power >= SWORD_MIN && has('sword') && !swordUsed
              ? 'sword'
              : null;

      if (blocker) {
        if (blocker === 'sword') swordUsed = true;
        if (isEnemy) felled += 1;
        momentum += 1;
        let plum = false;
        if (momentum >= MOMENTUM_MAX) {
          momentum = 0;
          hp += PLUM_HEAL;
          plum = true;
        }
        events.push({ ...base, ...still, power, outcome: 'slain', art: blocker, poisonTick, plum, hp, poison, momentum });
        continue;
      }

      const toxic = foe.tags.includes('poison');
      let damage = power;
      if (toxic && has('antidote')) damage = Math.floor(damage / 2);
      if (has('aegis')) damage = Math.max(0, damage - 1);
      hp -= damage;
      const poisoned = toxic && damage > 0 && !has('antidote');
      if (poisoned) poison += 1;
      if (hp <= 0) {
        events.push({ ...base, ...still, power, outcome: 'down', poisonTick, damage, poisoned, hp, poison, momentum });
        return { events, success: false, startHp: start, finalHp: hp };
      }
      if (isEnemy) felled += 1;
      events.push({ ...base, ...still, power, outcome: damage > 0 ? 'hit' : 'graze', poisonTick, damage, poisoned, hp, poison, momentum });
    }
  }
  return { events, success: true, startHp: start, finalHp: hp };
}
