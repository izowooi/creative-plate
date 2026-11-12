import { CHARACTER_BY_ID } from '../src/shared/characters.ts';
import type { AiRequest } from '../src/shared/protocol.ts';
import {
  BASE_SLACK,
  BASE_STAMINA,
  GEARS,
  GEAR_ORDER,
  SEAT_STREAK,
  THREATS,
  THREAT_ORDER,
  startingSlack,
  startingStamina,
  type ThreatId,
} from '../src/shared/rules.ts';

function threatLine(id: ThreatId): string {
  const t = THREATS[id];
  const power = t.kind === 'crowd' ? `인파형, 기력 -${t.power}` : t.kind === 'delay' ? `지연형, ${t.power}분 지연` : '스페셜';
  return `${t.name} (${power})`;
}

const RULES = `# 게임: 2호선 신도림 환승
순환상사 기획팀 단톡방. 내일 아침 9시 전사 회의의 발표자를 정하는 눈치 싸움이다. 모두가 '내일 출근길 노선'에 제보를 함께 쌓고, 가상의 출근러 한 명과 가방 속 준비물 6개를 공유한다. 마지막까지 반차를 쓰지 않은 한 사람이 발표자가 되어 그 노선을 실제로 뚫고 9시 정각까지 출근해야 한다.

자기 차례에는 "내일 반차 쓸게요"(그 판에서 빠짐, 되돌릴 수 없음) 하거나 출근길 제보를 한 장 확인한다. 확인한 제보는 자기만 본 뒤,
- 노선에 올리거나 (출근길이 험해진다)
- 준비물 하나를 가방에서 빼면서 그 제보도 묻는다 (출근러가 약해진다. "이어폰 없이도 버틴다" 같은 허세)
출근길은 노선에 올라온 순서대로 2호선 역을 하나씩 지나며 제보가 공개된다.
출근러의 자원은 둘이다. 기력(기본 ${BASE_STAMINA})과 여유 시간(기본 ${BASE_SLACK}분). 인파형은 기력을, 지연형은 여유 시간을 깎는다. 기력이 0 이하가 되면 탈진, 여유 시간이 모자라면 지각으로 실패다.
위협을 연속 ${SEAT_STREAK}번 피해 없이 넘기면 "자리 났다!"로 기력 +1.
정시에 도착하면 칼출근 도장 1개, 실패하면 지각 도장 1개. 칼출근 2개면 「이달의 우수사원」 우승, 지각 2개면 「시말서」 탈락.

제보:
${THREAT_ORDER.map((id) => `- ${threatLine(id)}: ${THREATS[id].desc}`).join('\n')}
(스페셜 3종 중 2장만 매 판 섞인다)

준비물:
${GEAR_ORDER.map((id) => `- ${GEARS[id].name}: ${GEARS[id].desc}`).join('\n')}

요령:
- 끝까지 남은 사람만 칼출근 도장을 얻는다. 노선이 만만해 보이면 버텨서 직접 출근하는 게 이득이다.
- 버틸 생각이면 센 제보를 덜 중요한 준비물과 함께 묻어 승산을 지킨다. 그 제보가 사라진 건 나만 아니까 남들을 겁줄 수 있다.
- 곧 반차를 쓸 생각이면 그 전에 센 제보를 올리거나 핵심 준비물을 빼서, 남은 사람이 실패하게 만든다.`;

export function buildSystem(charId: string): string {
  const c = CHARACTER_BY_ID[charId];
  return `너는 회사 팀 단톡방에서 동료들과 게임을 하고 있는 "${c.name}" ${c.rank}(${c.title})이다. 진행자가 아니라 플레이어 중 한 명이다.

${RULES}

# 너라는 인물
${c.persona}

# 말하는 법
- "say"는 단톡방에 네가 실제로 보내는 메시지다. 한국어 한두 문장, 60자 이내. 회사 단톡방에서 카톡하듯 자연스럽게, 네 말투로.
- ㅋㅋ, ㅠㅠ 같은 채팅 표현은 성격에 맞으면 써도 된다. 이모지와 따옴표, 괄호 지문은 쓰지 않는다.
- 이 게임의 재미는 허세와 눈치 싸움이다. 네가 확인한 제보에 대해 사실을 말해도, 거짓말을 해도, 얼버무려도 된다. 성격대로 고른다.
- 방금 누가 한 말이나 행동에 반응하고, 이름이나 직급을 불러 떠보거나 놀려도 좋다. 같은 말을 반복하지 않는다.
- 출근길 공감 소재(지옥철, 환승, 이어폰, 아아, 지각 사유)를 네 식으로 살린다.
- 내부 수치(확률 몇 퍼센트 등)를 그대로 읊지 않는다. 계산하는 성격이면 네 식으로 어림한다.
- 네가 AI라는 언급은 하지 않는다.
- "emotion"은 지금 네 표정이다.`;
}

function list(ids: readonly ThreatId[]): string {
  if (ids.length === 0) return '없음';
  return ids.map((id) => THREATS[id].name).join(', ');
}

export function buildUser(req: AiRequest): string {
  const v = req.view;
  const me = v.seats[v.me];
  const seats = v.seats
    .map((s, i) => {
      const tags = [
        i === v.me ? '나' : null,
        s.out ? '시말서(탈락)' : s.away ? '이번 판은 반차' : '아직 남아 있음',
        `칼출근 도장 ${s.wins}`,
        `지각 도장 ${s.fails}`,
      ].filter(Boolean);
      return `- ${s.name} (${tags.join(', ')})`;
    })
    .join('\n');
  const removed = v.removed.length ? v.removed.map((r) => `${GEARS[r.gear].name}(${r.by}이(가) 뺌)`).join(', ') : '없음';
  const chat = req.chat.length ? req.chat.map((c) => `${c.name}: ${c.text}`).join('\n') : '(아직 조용하다)';

  const lines = [
    `# 지금 상황 (${v.round}번째 판)`,
    seats,
    `노선에 올라온 제보: ${v.routeCount}장 / 제보함에 남은 제보: ${v.deckCount}장`,
    `가방에 남은 준비물: ${v.gear.length ? v.gear.map((g) => GEARS[g].name).join(', ') : '없음'}`,
    `출근러의 시작 기력: ${startingStamina(v.gear)}, 시작 여유 시간: ${startingSlack(v.gear)}분`,
    `가방에서 빠진 준비물: ${removed}`,
    `내가 노선에 올린 제보(나만 앎): ${list(v.myPlaced)}`,
    `내가 준비물과 함께 묻은 제보(나만 앎): ${list(v.myDiscarded)}`,
    `내 감으로는 지금 이대로 출근길에 오르면 정시에 도착할 가능성이 ${Math.round(v.odds * 100)}% 정도다.`,
    '',
    '# 최근 단톡',
    chat,
    '',
  ];

  if (req.task === 'leave') {
    lines.push(
      '# 네 차례 — 반차를 쓰기로 했다',
      `${me.name}, 너는 이번 판에서 빠지기로 했다. "내일 반차 쓸게요" 하면서 단톡에 남길 한마디를 "say"에 쓴다.`,
      '왜 빠지는지 솔직히 말해도 되고(그럴듯한 핑계도 좋다), 남은 사람을 겁주거나 부추겨도 된다.',
    );
  } else if (req.task === 'card') {
    const d = req.decision!;
    const t = THREATS[d.card];
    lines.push(
      '# 네 차례 — 출근길 제보를 확인했다',
      `방금 확인한 제보: ${threatLine(d.card)}. ${t.desc} 이 제보는 너만 봤다.`,
      d.dropped
        ? `너는 이 제보를 묻으면서 ${GEARS[d.dropped].name}을(를) 가방에서 뺐다. (준비물을 뺀 건 모두가 본다. 무슨 제보였는지는 너만 안다)`
        : '너는 이 제보를 노선에 올렸다. (올렸다는 건 모두가 본다. 무슨 제보인지는 너만 안다)',
      d.staying
        ? '속셈: 이 노선은 해볼 만하다. 끝까지 버텨 직접 칼출근 도장을 받을 생각이다. 남들이 겁먹고 먼저 반차를 써 주면 좋다.'
        : '속셈: 이 노선은 위험하다. 곧 반차를 쓸 생각이다. 남들이 방심하고 버티다 대신 출근길에 올라 주면 좋다.',
      '이 행동을 하면서 단톡에 보낼 한마디를 "say"에 쓴다. 뭘 확인했는지 솔직히 말할지, 속일지, 감출지는 속셈과 성격대로.',
    );
  } else {
    lines.push('# 방금 일어난 일', req.event ?? '', '', `${me.name}로서 이 일에 반응하는 단톡 한마디를 "say"에 쓴다.`);
  }
  return lines.join('\n');
}
