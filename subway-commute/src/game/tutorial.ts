import type { CommuteEvent, GearId, ThreatId } from '../shared/rules.ts';

/** 사람이 이 단계에서 해야 하는 행동. next는 읽고 넘기는 단계 */
export type CoachExpect = 'next' | 'draw' | 'add' | 'drop' | 'commute';
export type CoachFocus = 'team' | 'commuter' | 'route' | 'actions' | 'chat' | 'bag';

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

/** 확인하는 순서: 나 → 보람 → 나 → 보람 → 나 */
const DRAW_ORDER: ThreatId[] = ['manspread', 'gate', 'sindorim', 'stairs', 'skip'];
const FILLER: ThreatId[] = ['backpack', 'backpack', 'delay', 'manspread', 'door', 'stairs', 'gate', 'delay', 'backpack', 'express', 'seat'];

/** 제보함은 뒤에서부터 꺼내므로 정해진 순서가 맨 뒤에 오게 쌓는다 */
export function tutorialDeck(): ThreatId[] {
  return [...FILLER, ...[...DRAW_ORDER].reverse()];
}

export const GUIDE_TURNS: { action: 'add' | 'drop' | 'leave'; gear?: GearId; say: string }[] = [
  { action: 'add', say: '저는 개찰구 오류 올렸어용. 삑— 잔액이 부족합니다~ 그거요 ㅋㅋ' },
  { action: 'drop', gear: 'earphone', say: '이번 건 좀 세서 묻었어요. 대신 이어폰은 주임 권한으로 압수! 이어폰 없이도 버티시쥬?' },
  { action: 'leave', say: '주임은 여기까지! 저 내일 반차 쓸게용. 발표 화이팅입니당!!' },
];

export const TUTORIAL_STEPS: CoachStep[] = [
  {
    expect: 'next',
    focus: 'team',
    text: '순환상사 기획팀 단톡방입니다. 내일 아침 9시 전사 회의 발표자를 정해야 해요. 보람 주임과 연습 한 판 해 볼게요. "누가 끝까지 반차를 안 쓰고 버티나"를 겨루는 눈치 싸움입니다.',
  },
  {
    expect: 'next',
    focus: 'commuter',
    text: '가운데의 출근러와 가방 속 준비물 6개는 모두가 함께 씁니다. 자원은 둘이에요. 인파에 깎이는 [기력], 지연에 깎이는 [여유 시간]. 마지막까지 남은 사람이 이 출근러로 내일 출근길을 뚫습니다.',
  },
  {
    expect: 'next',
    focus: 'route',
    text: '초록 순환선이 내일의 출근길이에요. 차례가 오면 [제보 확인]으로 출근길 제보를 한 장 보거나, [반차]를 씁니다. 제보가 노선에 올라갈수록 출근길이 험해져요.',
  },
  { expect: 'draw', focus: 'actions', text: '당신 차례예요. [제보 확인]을 눌러 보세요.' },
  {
    expect: 'add',
    focus: 'actions',
    text: '「쩍벌남」(인파형, 기력 -1). 이 제보는 당신만 봤어요. 약한 데다 가방 속 [백팩 앞으로 메기]가 막아 줍니다. [노선에 올리기]를 누르세요.',
  },
  {
    expect: 'next',
    focus: 'chat',
    text: '보람 주임도 제보를 올리고 단톡에 한마디 했죠? 동료들의 말은 진짜일 수도, 거짓말일 수도 있어요. 단톡방에서 당신도 떠보거나 허세를 부릴 수 있습니다.',
  },
  { expect: 'draw', focus: 'actions', text: '다시 당신 차례예요. 한 장 더 확인하세요.' },
  {
    expect: 'drop',
    gear: 'app',
    focus: 'bag',
    text: '「신도림 러시아워」(기력 -5)! 노선에 올리기엔 너무 셉니다. 이럴 땐 준비물 하나를 가방에서 빼면서 이 제보를 묻을 수 있어요. 가방에서 [열차 도착 알림 앱]을 눌러 빼세요. 신도림이 사라진 건 당신만 압니다.',
  },
  {
    expect: 'next',
    focus: 'actions',
    text: '주임은 무언가를 묻으면서 [이어폰]을 뺐네요. 아래 "정시 도착 예감"은 지금 출근길에 오르면 9시 안에 도착할 가능성을 어림한 값이에요. 많이 낮아지면 반차를 쓸 때입니다.',
  },
  { expect: 'draw', focus: 'actions', text: '아직 해볼 만해요. 한 장 더 확인해 보세요.' },
  {
    expect: 'add',
    focus: 'actions',
    text: '「무정차 통과」(지연형, 7분 지연). 여유 시간은 5분뿐이지만, 가방에 [택시비 3만 원]이 있으면 지각이 확정되는 순간 한 번은 택시로 만회해요. 믿고 노선에 올려 보세요.',
  },
  { expect: 'commute', text: '' },
];

const WAITING_TEXT = '보람 주임의 차례예요. 단톡에 뭐라고 하는지 지켜보세요.';

/** 출근길에서는 방금 공개된 사건에 따라 설명이 바뀐다 */
function commuteText(event: CommuteEvent | undefined, finished: boolean, success: boolean): string {
  if (finished) {
    return success
      ? '정시 출근! 칼출근 도장 1개를 받았습니다. 도장 2개면 「이달의 우수사원」 우승, 실패해서 지각 도장이 2개가 되면 「시말서」 탈락이에요. [계속]을 눌러 주세요.'
      : '출근 실패.';
  }
  if (!event) return '주임이 반차를 써서 당신이 발표자가 됐어요! 출근길은 노선에 올라온 순서대로 역을 하나씩 지납니다. 교통카드를 찍고 출발하세요.';
  if (event.type === 'depart') return '출발! 역에 도착할 때마다 그 역에 올라온 제보가 공개됩니다. [다음 역]을 눌러 주세요.';
  if (event.type === 'arrive') return '회사 도착. 9시 전에 들어왔어요!';
  if (event.card === 'manspread') return '쩍벌남은 [백팩 앞으로 메기]가 막아 줬어요. 피해 없이 넘긴 역이 하나 쌓였습니다.';
  if (event.card === 'gate')
    return '개찰구 오류는 [교통카드 잔액 충전]으로 통과! 위협을 연속 2번 무사히 넘기면 "자리 났다!" 기력 +1이에요.';
  if (event.card === 'skip')
    return '무정차 통과로 7분 지연, 지각 확정…인 순간 [택시비 3만 원]이 자동으로 발동! 지연은 없던 일이 되고, 대신 멀미로 기력 -2.';
  return '다음 역으로 넘어가세요.';
}

export function coachFor(
  step: number,
  run: { revealed: number; finished: boolean; events: CommuteEvent[]; success: boolean } | null,
  myTurn: boolean,
): Coach | null {
  const base = TUTORIAL_STEPS[step];
  if (!base) return null;
  const meta = { index: step, total: TUTORIAL_STEPS.length };
  if (base.expect === 'commute') {
    if (!run) return { ...base, ...meta, text: WAITING_TEXT, focus: 'team' };
    return { ...base, ...meta, text: commuteText(run.events[run.revealed - 1], run.finished, run.success) };
  }
  if (base.expect !== 'next' && !myTurn) return { ...base, ...meta, text: WAITING_TEXT, focus: 'team' };
  return { ...base, ...meta };
}
