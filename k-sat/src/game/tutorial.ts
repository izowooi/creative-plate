import type { ExamFix, GearId, ThreatId } from '../shared/rules.ts';
import type { ExamEvent } from '../shared/rules.ts';

/** 사람이 이 단계에서 해야 하는 행동. next는 읽고 넘기는 단계 */
export type CoachExpect = 'next' | 'draw' | 'add' | 'drop' | 'exam';
export type CoachFocus = 'friends' | 'student' | 'piles' | 'actions' | 'chat' | 'gear';

export interface CoachStep {
  text: string;
  expect: CoachExpect;
  focus?: CoachFocus;
  gear?: GearId;
}

export interface Coach extends CoachStep {
  index: number;
  total: number;
}

/** 뽑히는 순서: 나 → 예린 → 나 → 예린 → 나 */
const DRAW_ORDER: ThreatId[] = ['leg', 'nonfic', 'panic', 'blank', 'math'];
const FILLER: ThreatId[] = ['heels', 'heels', 'omr', 'leg', 'nonfic', 'math', 'timeout', 'lucky', 'prayer'];

/** 덱은 뒤에서부터 뽑으므로 정해진 순서가 맨 뒤에 오게 쌓는다 */
export function tutorialDeck(): ThreatId[] {
  return [...FILLER, ...[...DRAW_ORDER].reverse()];
}

/** 시험지의 옆자리는 1교시에, 연필 굴리기는 4(짝수)가 나오게 고정 */
export const TUTORIAL_FIX: ExamFix = { assign: [1], rolls: [4] };

export const GUIDE_TURNS: { action: 'add' | 'drop' | 'sleep'; gear?: GearId; say: string }[] = [
  { action: 'add', say: '나는 비문학 지문 뽑았당. 1교시에 나오는 거! 그냥 시험지에 넣을게~' },
  { action: 'drop', gear: 'mock', say: '이번 건 좀 세서 버렸어. 대신 모의고사 50회분은 반장 권한으로 압수~ ㅋㅋ' },
  { action: 'sleep', say: '반장은 여기까지! 먼저 잘게. 내일 실전 화이팅!!' },
];

export const TUTORIAL_STEPS: CoachStep[] = [
  {
    expect: 'next',
    focus: 'friends',
    text: '수능 전날 밤, 3학년 2반 단톡방입니다. 반장 예린과 연습 한 판을 해 볼게요. 이 게임은 "누가 끝까지 안 자고 버티나"를 겨루는 멘탈 내기예요.',
  },
  {
    expect: 'next',
    focus: 'student',
    text: '가운데의 수험생과 준비물 6개는 모두가 함께 씁니다. 마지막까지 "먼저 잘게"를 안 한 사람이 이 수험생으로 내일 실전을 치러요. 준비물을 누르거나 올리면 효과가 보입니다.',
  },
  {
    expect: 'next',
    focus: 'piles',
    text: '왼쪽은 예상 문제 더미, 그 옆이 내일의 시험지입니다. 차례가 오면 예상 문제를 한 장 뽑거나 먼저 잡니다. 시험지에 문제가 쌓일수록 실전이 어려워져요.',
  },
  { expect: 'draw', focus: 'actions', text: '당신 차례예요. [예상 문제 뽑기]를 눌러 보세요.' },
  {
    expect: 'add',
    focus: 'actions',
    text: '「다리 떠는 옆자리」(강도 1). 시험장 환경 위협이라 실전에서 무작위 교시에 나옵니다. 이 문제는 당신만 봤어요. 약하니까 [시험지에 넣기]를 누르세요.',
  },
  {
    expect: 'next',
    focus: 'chat',
    text: '예린도 문제를 넣고 단톡에 한마디 했죠? 친구들 말은 진짜일 수도, 거짓말일 수도 있어요. 오른쪽 단톡방에서 당신도 떠보거나 허세를 부릴 수 있습니다.',
  },
  { expect: 'draw', focus: 'actions', text: '다시 당신 차례예요. 한 장 뽑으세요.' },
  {
    expect: 'drop',
    gear: 'pill',
    focus: 'gear',
    text: '「1교시 멘붕」(강도 8)! 시험지에 넣기엔 너무 셉니다. 이럴 땐 준비물 하나를 가방에서 빼면서 이 문제도 버릴 수 있어요. 준비물 중 [우황청심환]을 누르세요. 멘붕이 사라진 건 당신만 압니다.',
  },
  {
    expect: 'next',
    focus: 'actions',
    text: '예린은 무언가를 버리면서 [모의고사 50회분]을 뺐네요. 아래 "합격 예감"은 지금 실전을 치르면 통과할 가능성을 어림한 값이에요. 많이 낮아지면 먼저 잘 때입니다.',
  },
  { expect: 'draw', focus: 'actions', text: '아직 해볼 만해요. 한 장 더 뽑아 보세요.' },
  {
    expect: 'add',
    focus: 'actions',
    text: '「수학 고난도 주관식」(강도 5, 2교시). 그런데 [짝수형 문제지]가 짝수 교시(2·4교시)의 첫 위협을 막아 줘요. 시험지에 넣으세요.',
  },
  { expect: 'exam', text: '' },
];

const WAITING_TEXT = '예린의 차례예요. 단톡에 뭐라고 하는지 지켜보세요.';

/** 실전 중에는 방금 공개된 사건에 따라 설명이 바뀐다 */
function examText(event: ExamEvent | undefined, finished: boolean, success: boolean): string {
  if (finished) {
    return success
      ? '실전 통과! 합격 도장 1개를 받았습니다. 합격 도장 2개면 「수능 대박」 우승, 실패해서 재수 도장이 2개가 되면 「재수 확정」 탈락이에요. [계속]을 눌러 주세요.'
      : '실전 실패.';
  }
  if (!event) return '예린이 먼저 자서 당신이 수험생이 됐어요! 실전은 1교시부터 4교시까지 교시 순서대로 문제를 풉니다. 버튼을 눌러 시험장에 들어가세요.';
  if (event.type === 'period') return `${event.period}교시 시작. 이 교시에 배정된 문제가 차례로 나옵니다.`;
  if (event.type === 'break') {
    if (event.lunch) return '점심시간! 쉬는 시간 회복에 더해, 엄마표 도시락이 멘탈을 3 올려 줍니다. 이건 시작 멘탈을 넘어도 돼요.';
    return event.rest
      ? '쉬는 시간에는 멘탈이 1 회복됩니다. 단, 시작할 때의 멘탈보다 높아지진 않아요.'
      : '쉬는 시간. 멘탈이 이미 가득이라 회복할 게 없네요.';
  }
  if (event.card === 'leg') return '다리 떠는 옆자리가 1교시에 배정됐어요. 막아 줄 모의고사가 빠져서 멘탈 -1.';
  if (event.card === 'nonfic' && event.outcome === 'guessed')
    return `비문학 지문(-4)에 멘탈이 0이 됐지만, [찍기 신공]이 발동! 연필을 굴려 ${event.roll}, 짝수라 이 문제는 무효예요. 홀수였다면 실패였습니다.`;
  if (event.card === 'math') return '2교시 첫 위협은 [짝수형 문제지]가 막아 줍니다. 멘탈 그대로!';
  return '다음 문항으로 넘어가세요.';
}

export function coachFor(
  step: number,
  exam: { revealed: number; finished: boolean; events: ExamEvent[]; success: boolean } | null,
  myTurn: boolean,
): Coach | null {
  const base = TUTORIAL_STEPS[step];
  if (!base) return null;
  const meta = { index: step, total: TUTORIAL_STEPS.length };
  if (base.expect === 'exam') {
    if (!exam) return { ...base, ...meta, text: WAITING_TEXT, focus: 'friends' };
    return { ...base, ...meta, text: examText(exam.events[exam.revealed - 1], exam.finished, exam.success) };
  }
  if (base.expect !== 'next' && !myTurn) return { ...base, ...meta, text: WAITING_TEXT, focus: 'friends' };
  return { ...base, ...meta };
}
