import { fullDeck, type GearId, type MonsterId } from '../shared/rules.ts';

/** 사람이 이 단계에서 해야 하는 행동. next는 안내만 읽고 넘어가는 단계 */
export type CoachExpect = 'next' | 'draw' | 'add' | 'sacrifice' | 'run';
export type CoachFocus = 'explorer' | 'piles' | 'me' | 'chat' | 'opponents';

export interface CoachStep {
  text: string;
  expect: CoachExpect;
  focus?: CoachFocus;
  /** sacrifice 단계에서 치워야 하는 장비 */
  gear?: GearId;
}

export interface Coach extends CoachStep {
  index: number;
  total: number;
}

export const TUTORIAL_GUIDE = 'seraphine';

/** 뽑히는 순서: 나 → 세라핀 → 나 → 세라핀 → 나 */
const DRAW_ORDER: MonsterId[] = ['slime', 'wisp', 'dragon', 'crab', 'captain'];

/** 덱은 뒤에서부터 뽑으므로, 정해진 순서가 맨 뒤에 오도록 쌓는다 */
export function tutorialDeck(): MonsterId[] {
  const rest = fullDeck();
  for (const m of DRAW_ORDER) rest.splice(rest.indexOf(m), 1);
  return [...rest, ...[...DRAW_ORDER].reverse()];
}

/** 세라핀이 차례마다 하는 행동 */
export const GUIDE_TURNS: { action: 'add' | 'pass'; say: string }[] = [
  { action: 'add', say: '저는 도깨비불을 뽑았어요. 은빛 종이 있으면 다치지 않으니까 던전에 넣을게요!' },
  { action: 'add', say: '이번엔 집게 달린 녀석이에요. 조금 아플 수도 있지만… 넣을게요.' },
  { action: 'pass', say: '저는 여기까지 할게요. 무리는 금물이니까요. 힘내세요!' },
];

export const TUTORIAL_STEPS: CoachStep[] = [
  {
    expect: 'next',
    text: '환영합니다! 견습 성기사 세라핀과 연습 한 판을 해볼게요. 이 게임은 "누가 끝까지 버티나"를 겨루는 담력 내기입니다.',
    focus: 'opponents',
  },
  {
    expect: 'next',
    text: '가운데의 탐험가와 장비 6개는 모두가 함께 씁니다. 마지막까지 패스하지 않은 한 사람이 이 탐험가로 던전에 들어가요. 장비에 마우스를 올리면 효과가 보입니다.',
    focus: 'explorer',
  },
  {
    expect: 'next',
    text: '왼쪽은 몬스터 덱, 그 옆이 던전입니다. 차례가 오면 카드를 한 장 뽑거나 패스합니다. 던전에 카드가 쌓일수록 위험해져요.',
    focus: 'piles',
  },
  { expect: 'draw', text: '당신 차례입니다. [카드 뽑기]를 눌러 보세요.', focus: 'me' },
  {
    expect: 'add',
    text: '이끼 슬라임(공격력 1)이네요. 이 카드는 당신만 봤습니다. 약한 몬스터니까 [던전에 넣기]를 누르세요.',
    focus: 'me',
  },
  {
    expect: 'next',
    text: '세라핀도 카드를 넣고 한마디 합니다. 상대의 말은 진짜일 수도, 거짓일 수도 있어요. 오른쪽 채팅창에서 당신도 말을 걸어 떠보거나 허풍을 칠 수 있습니다.',
    focus: 'chat',
  },
  { expect: 'draw', text: '다시 당신 차례입니다. 카드를 뽑으세요.', focus: 'me' },
  {
    expect: 'sacrifice',
    gear: 'amulet',
    text: '안개 고룡(공격력 9)! 던전에 넣기엔 너무 위험합니다. 이럴 땐 장비 하나와 함께 치울 수 있어요. 위에서 [산호 부적]을 눌러 함께 치우세요. 고룡이 사라진 건 당신만 압니다.',
    focus: 'explorer',
  },
  {
    expect: 'next',
    text: '아래 "직감" 게이지는 지금 들어가면 성공할 가능성을 어림한 값입니다. 많이 낮아지면 패스할 때예요. 패스하면 이번 라운드에서 빠지고, 남은 사람이 던전에 들어갑니다.',
    focus: 'me',
  },
  { expect: 'draw', text: '아직 해볼 만합니다. 한 장 더 뽑아 보세요.', focus: 'me' },
  {
    expect: 'add',
    text: '망령 선장(공격력 5). 하지만 [은빛 종]이 있으면 망령은 피해 없이 처치됩니다. 던전에 넣으세요.',
    focus: 'me',
  },
  { expect: 'run', text: '' },
];

/** 던전 돌파 중에는 뒤집은 장수에 따라 설명이 바뀐다 */
const RUN_TEXTS = [
  '세라핀이 패스해서 당신이 탐험가가 됐습니다! 던전은 마지막에 넣은 카드부터 뒤집어요. 버튼을 눌러 들어가 보세요.',
  '망령 선장은 은빛 종으로 처치! 체력은 그대로입니다. 다음 카드를 뒤집으세요.',
  '산호 집게게는 막을 장비가 없어서 체력이 3 줄었습니다. 체력이 0 이하가 되면 실패예요.',
  '도깨비불도 은빛 종으로 처치!',
  '이끼 슬라임에게 1 피해. 그래도 살아남았습니다!',
];
const RUN_DONE_TEXT =
  '돌파 성공! 보물 1개를 얻었습니다. 보물 2개를 모으면 우승, 돌파에 실패해 상처가 2개가 되면 탈락입니다. [계속]을 눌러 주세요.';
const WAITING_TEXT = '세라핀의 차례입니다. 무슨 말을 하는지 지켜보세요.';

export function coachFor(step: number, run: { revealed: number; finished: boolean } | null, myTurn: boolean): Coach | null {
  const base = TUTORIAL_STEPS[step];
  if (!base) return null;
  const meta = { index: step, total: TUTORIAL_STEPS.length };
  if (base.expect === 'run') {
    if (!run) return { ...base, ...meta, text: WAITING_TEXT, focus: 'opponents' };
    return { ...base, ...meta, text: run.finished ? RUN_DONE_TEXT : (RUN_TEXTS[run.revealed] ?? '') };
  }
  // 행동이 필요한 단계인데 아직 상대 차례면 기다리라고 안내한다
  if (base.expect !== 'next' && !myTurn) return { ...base, ...meta, text: WAITING_TEXT, focus: 'opponents' };
  return { ...base, ...meta };
}
