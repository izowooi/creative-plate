import { roundDeck, type SpecialId, type SupportId, type ThreatId } from '../shared/rules.ts';

/** 사람이 이 단계에서 해야 하는 행동. next는 안내만 읽고 넘기는 단계 */
export type CoachExpect = 'next' | 'check' | 'add' | 'drop' | 'stage';
export type CoachFocus = 'members' | 'mirror' | 'cue' | 'me' | 'chat';

export interface CoachStep {
  text: string;
  expect: CoachExpect;
  focus?: CoachFocus;
  support?: SupportId;
}

export interface Coach extends CoachStep {
  index: number;
  total: number;
}

export const TUTORIAL_GUIDE = 'hanbyeol';
export const TUTORIAL_SPECIALS: SpecialId[] = ['fanservice', 'guest'];

/** 확인 순서: 나 → 한별 → 나 → 한별 → 나 */
const DRAW_ORDER: ThreatId[] = ['howl', 'fanservice', 'stamina', 'throat', 'extension'];

/** 큐시트는 뒤에서부터 뽑으므로 정해진 순서가 맨 뒤에 오도록 쌓는다 */
export function tutorialDeck(): ThreatId[] {
  const rest = roundDeck(TUTORIAL_SPECIALS);
  for (const c of DRAW_ORDER) rest.splice(rest.indexOf(c), 1);
  return [...rest, ...[...DRAW_ORDER].reverse()];
}

export const GUIDE_TURNS: { action: 'add' | 'yield'; say: string }[] = [
  { action: 'add', say: '나는 좋은 거 뽑았어! 진짜야, 이건 믿어도 돼. 세트리스트에 넣을게!' },
  { action: 'add', say: '음… 이건 좀 무섭긴 한데, 컨디션 사고라서 넣어 볼게!' },
  { action: 'yield', say: '좋아, 이번 앵콜은 너한테 양보할게! 가자, 메인보컬!' },
];

export const TUTORIAL_STEPS: CoachStep[] = [
  {
    expect: 'next',
    text: '프리즘 리본 대기실에 온 걸 환영해! 나는 리더 한별. 앵콜 직전에 "누가 앵콜 무대에 설지" 눈치 싸움을 하는 게임이야.',
    focus: 'members',
  },
  {
    expect: 'next',
    text: '거울에 보이는 게 앵콜 무대야. 장악력 하트와 지원 6개는 다 같이 써. 마지막까지 양보하지 않은 한 명이 이 무대에 서. 지원을 누르면 효과가 보여.',
    focus: 'mirror',
  },
  {
    expect: 'next',
    text: '오른쪽 클립보드가 큐시트와 세트리스트야. 차례마다 큐를 하나 확인하거나 양보해. 위의 "오늘의 이벤트" 2장도 큐시트에 섞여 있어.',
    focus: 'cue',
  },
  { expect: 'check', text: '네 차례야! [큐 확인]을 눌러 봐.', focus: 'me' },
  {
    expect: 'add',
    text: '인이어 하울링(기술 2). 이 카드는 너만 봤어. 기술 사고는 [베테랑 음향·무대 감독]이 다 막아 줘. [세트리스트에 넣기]!',
    focus: 'me',
  },
  {
    expect: 'next',
    text: '내가 곡을 넣고 단톡에 한마디 했지? 진짜일 수도, 거짓말일 수도 있어. 너도 아래 단톡에서 멤버를 떠보거나 허세를 부릴 수 있어.',
    focus: 'chat',
  },
  { expect: 'check', text: '다시 네 차례. 큐를 확인해!', focus: 'me' },
  {
    expect: 'drop',
    support: 'rehearsal',
    text: '앵콜 체력 고갈(컨디션 7)! 넣기엔 너무 세. 이럴 땐 지원 하나를 빼면서 이 카드를 같이 버릴 수 있어. 의상 사고는 약하니까 거울에서 [풀 리허설 3회]를 눌러 빼자.',
    focus: 'mirror',
  },
  {
    expect: 'next',
    text: '아래 "자신감" 게이지는 지금 무대에 서면 성공할 가능성이야. 많이 낮아지면 [이번 앵콜은 양보]할 때야. 양보하면 이번 공연에선 돌아올 수 없어.',
    focus: 'me',
  },
  { expect: 'check', text: '아직 해볼 만해. 큐를 하나 더 확인해 봐.', focus: 'me' },
  {
    expect: 'add',
    text: '붙임머리 풀림(의상 1). 중요한 규칙! 마지막에 넣은 곡은 "앵콜"이 되어 강도 +2야. 그런데 [응원봉 바다 떼창]이 남아 있으면 팬들이 같이 불러 줘서 보너스가 사라져. 넣자!',
    focus: 'me',
  },
  { expect: 'stage', text: '' },
];

const STAGE_TEXTS = [
  '내가 양보해서 네가 앵콜 무대에 서! 세트리스트는 넣은 순서대로 공연해. [다음 곡]을 눌러 봐.',
  '하울링! 하지만 베테랑 감독이 바로 잡았어. 지원으로 막으면 객석 FEVER가 올라가.',
  '내가 넣은 건 진짜 팬서비스 타임이었어! 장악력 +1.',
  '목 잠김(컨디션 6)… 그런데 [멤버 커버]! 처음 나온 컨디션 사고 하나는 멤버가 대신 불러 줘.',
  '앵콜 곡 붙임머리 풀림! 리허설을 뺐으니 막을 순 없지만, 떼창 덕분에 앵콜 +2 없이 1 피해만 받았어.',
];
const STAGE_DONE_TEXT =
  '무대 성공! 성공 2번이면 「월드투어 확정」으로 우승, 무대 사고 2번이면 「역주행」으로 탈락이야. [계속]을 눌러 줘.';
const WAITING_TEXT = '내 차례야. 내가 뭐라고 하는지 단톡을 봐 줘.';

export function coachFor(step: number, stage: { shown: number; finished: boolean } | null, myTurn: boolean): Coach | null {
  const base = TUTORIAL_STEPS[step];
  if (!base) return null;
  const meta = { index: step, total: TUTORIAL_STEPS.length };
  if (base.expect === 'stage') {
    if (!stage) return { ...base, ...meta, text: WAITING_TEXT, focus: 'members' };
    return { ...base, ...meta, text: stage.finished ? STAGE_DONE_TEXT : (STAGE_TEXTS[stage.shown] ?? '') };
  }
  if (base.expect !== 'next' && !myTurn) return { ...base, ...meta, text: WAITING_TEXT, focus: 'members' };
  return { ...base, ...meta };
}
