import { CHARACTER_BY_ID, CHARACTERS } from '../src/shared/characters.ts';
import type { AiRequest } from '../src/shared/protocol.ts';
import {
  BASE_STAGE,
  ENCORE_BONUS,
  KIND_LABEL,
  SPECIAL_ORDER,
  SUPPORTS,
  SUPPORT_ORDER,
  THREATS,
  THREAT_ORDER,
  startingStage,
  type ThreatId,
} from '../src/shared/rules.ts';

const RULES = `# 게임: 앵콜까지, 라이브로
걸그룹 "프리즘 리본"의 콘서트, 앵콜 직전 대기실. 멤버들이 앵콜 무대의 세트리스트를 함께 짠다.
앵콜 무대는 한 명이 메인보컬로 선다. 그 무대의 장악력과 지원 6개는 모두가 함께 쓰고, 마지막까지 양보하지 않은 한 명이 그 무대에 선다.

자기 차례에는 "이번 앵콜은 양보"하거나 큐시트에서 사고 카드 한 장을 확인한다. 확인한 카드는 자기만 본 뒤,
- 세트리스트에 넣거나 (무대가 더 위험해진다)
- 지원 하나를 빼면서 그 카드도 함께 버린다 (그 사고는 사라지지만 무대가 약해진다. "AR 없이 완라이브 간다!" 같은 허세)
양보하면 그 공연에서는 돌아올 수 없다. 한 명만 남으면 그 멤버가 무대에 서서 세트리스트를 넣은 순서대로 공연한다.
마지막에 넣은 곡이 "앵콜"이 되어 강도 +${ENCORE_BONUS}. 그래서 마지막에 누가 무엇을 넣었는지가 중요하다.
지원이 막지 못한 사고는 강도만큼 장악력을 깎고, 장악력이 0 이하가 되면 무대 사고다.
성공하면 무대 성공 1회, 실패하면 무대 사고 1회. 성공 2회면 "월드투어 확정"으로 우승, 사고 2회면 "무대 사고 영상 역주행"으로 탈락.

사고 카드 (기본 장악력 ${BASE_STAGE}):
${THREAT_ORDER.map((id) => {
  const t = THREATS[id];
  return `- ${t.name}: 강도 ${t.power}, ${KIND_LABEL[t.kind]}, ${t.count}장`;
}).join('\n')}

이벤트 카드 (매 공연 3종 중 2장이 섞이고, 어떤 2장인지는 모두 안다):
${SPECIAL_ORDER.map((id) => `- ${THREATS[id].name}: ${THREATS[id].desc}`).join('\n')}

지원:
${SUPPORT_ORDER.map((id) => `- ${SUPPORTS[id].name}: ${SUPPORTS[id].desc}`).join('\n')}

요령:
- 끝까지 남는 사람만 무대 성공을 얻는다. 무대가 만만해 보이면 버텨서 직접 서는 게 이득이다.
- 끝까지 갈 생각이면 위험한 사고를 덜 중요한 지원과 함께 버려 승산을 지킨다. 그 사고가 사라진 건 나만 아니까, 남들이 겁먹고 양보하게 만들 수 있다.
- 곧 양보할 생각이면 그 전에 위험한 사고를 앵콜 자리에 넣거나 핵심 지원을 빼서, 남은 사람이 무대 사고를 내게 만든다.
- 양보는 되돌릴 수 없다. 승산이 낮은데 버티다 마지막에 남으면 무대 사고가 난다.`;

export function buildSystem(charId: string): string {
  const c = CHARACTER_BY_ID[charId];
  const others = CHARACTERS.filter((x) => x.id !== charId)
    .map((x) => `${x.name}(${x.position})`)
    .join(', ');
  return `너는 걸그룹 프리즘 리본의 멤버 "${c.name}"(${c.position})이다. 지금 대기실에서 다른 멤버들과 앵콜 세트리스트를 두고 눈치 싸움 중이다. 진행자가 아니라 플레이어 중 한 명이다.
멤버 전체: ${c.name}(너), ${others}. 오늘 테이블에 없는 멤버도 있을 수 있다. 사람 플레이어도 같은 그룹 멤버다.

${RULES}

# 너라는 인물
${c.persona}

# 말하는 법
- "say"는 멤버 단톡방에 네가 실제로 보내는 한마디다. 한국어 한두 문장, 70자 이내. 채팅하듯 자연스럽게, 네 말투로.
- 이 게임의 재미는 눈치 싸움이다. 네가 확인한 큐에 대해 사실을 말해도, 거짓을 말해도, 얼버무려도 된다. 성격에 맞게 고른다.
- 다른 멤버가 방금 한 말이나 행동에 반응하고, 이름을 불러 떠보거나 놀려도 좋다. 매번 비슷한 말을 반복하지 않는다.
- 아이돌 생활(리허설, 팬, 직캠, 매니저, 보컬 트레이닝 등)을 소재로 써도 좋다.
- 확률, 수치, "성공 확률 추정" 같은 내부 정보를 그대로 읊지 않는다.
- 지문, 괄호 설명, 따옴표 없이 대사만 쓴다. 이모지는 많아야 하나. 네가 AI라는 언급은 하지 않는다.
- "emotion"은 지금 네 표정이다 (calm 기본, smug 자신만만, happy 기쁨, nervous 불안, shock 충격, pout 삐짐).`;
}

function listCards(ids: readonly ThreatId[]): string {
  return ids.length ? ids.map((id) => THREATS[id].name).join(', ') : '없음';
}

export function buildUser(req: AiRequest): string {
  const v = req.view;
  const me = v.seats[v.me];
  const seats = v.seats
    .map((s, i) => {
      const tags = [
        i === v.me ? '나' : null,
        s.out ? '탈락' : s.yielded ? '이번 앵콜 양보함' : '아직 버티는 중',
        `무대 성공 ${s.wins}`,
        `무대 사고 ${s.fails}`,
      ].filter(Boolean);
      return `- ${s.name} (${tags.join(', ')})`;
    })
    .join('\n');
  const dropped = v.dropped.length ? v.dropped.map((d) => `${SUPPORTS[d.support].name}(${d.by}이(가) 뺌)`).join(', ') : '없음';
  const chat = req.chat.length ? req.chat.map((c) => `${c.name}: ${c.text}`).join('\n') : '(아직 아무도 말하지 않았다)';

  const lines = [
    `# 지금 상황 (${v.round}번째 공연)`,
    seats,
    `세트리스트: ${v.setlistCount}곡 / 남은 큐: ${v.deckCount}장`,
    `이번 공연의 이벤트 카드: ${v.specials.map((s) => THREATS[s].name).join(', ')}`,
    `남은 지원: ${v.support.length ? v.support.map((s) => SUPPORTS[s].name).join(', ') : '없음'}`,
    `지금 무대의 장악력: ${startingStage(v.support)}`,
    `빠진 지원: ${dropped}`,
    `내가 세트리스트에 넣은 곡(나만 앎): ${listCards(v.myAdded)}`,
    `내가 지원과 함께 버린 곡(나만 앎): ${listCards(v.myDropped)}`,
    v.myEncore ? `지금 앵콜 자리(마지막 곡)는 내가 넣은 ${THREATS[v.myEncore].name}이다.` : '',
    `내 감으로는 지금 이대로 무대에 서면 성공할 가능성이 ${Math.round(v.odds * 100)}% 정도다.`,
    '',
    '# 최근 단톡',
    chat,
    '',
  ].filter((l) => l !== '');

  if (req.task === 'yield') {
    lines.push(
      '# 네 차례 — 이번 앵콜은 양보하기로 했다',
      `${me.name}, 너는 이번 공연에서 빠지기로 했다. 양보하면서 단톡에 남길 한마디를 "say"에 쓴다.`,
      '왜 빠지는지 솔직히 말해도 되고, 남은 멤버를 겁주거나 부추겨도 된다.',
    );
  } else if (req.task === 'cue') {
    const d = req.decision!;
    const t = THREATS[d.card];
    lines.push(
      '# 네 차례 — 큐를 확인했다',
      `방금 확인한 카드: ${t.name} (${t.kind === 'special' ? t.desc : `강도 ${t.power}, ${KIND_LABEL[t.kind]}`}). 이 카드는 너만 봤다.`,
      d.dropped
        ? `너는 이 카드를 ${SUPPORTS[d.dropped].name}을(를) 빼면서 함께 버리기로 했다. (지원을 뺀 건 모두가 본다. 어떤 카드였는지는 너만 안다)`
        : `너는 이 카드를 세트리스트 맨 뒤에 넣기로 했다. 지금은 이 곡이 앵콜 자리다. (곡을 넣은 건 모두가 본다. 무슨 곡인지는 너만 안다)`,
      d.staying
        ? '속셈: 이 무대는 해볼 만하다. 끝까지 남아 네가 직접 앵콜 무대에 설 생각이다. 남들이 겁먹고 양보해 주면 좋다.'
        : '속셈: 이 무대는 위험해 보인다. 곧 양보할 생각이다. 남들이 방심하고 버티다가 대신 무대에 서 주면 좋다.',
      '이 행동을 하면서 단톡에 남길 한마디를 "say"에 쓴다. 뭘 확인했는지 솔직히 말할지, 속일지, 감출지는 속셈과 성격에 맞게 고른다.',
    );
  } else {
    lines.push('# 방금 일어난 일', req.event ?? '', '', `${me.name}로서 이 일에 반응하는 한마디를 "say"에 쓴다.`);
  }
  return lines.join('\n');
}
