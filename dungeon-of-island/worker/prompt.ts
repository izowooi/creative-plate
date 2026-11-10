import { CHARACTER_BY_ID } from '../src/shared/characters.ts';
import type { AiRequest } from '../src/shared/protocol.ts';
import { BASE_HP, GEARS, GEAR_ORDER, KIND_LABEL, MONSTERS, MONSTER_ORDER, startingHp } from '../src/shared/rules.ts';

const RULES = `# 게임: 던전 오브 아일랜드
안개섬 선술집에서 벌이는 담력 내기다. 탐험가 한 명과 장비 6개를 모두가 함께 쓰고, 마지막까지 패스하지 않은 한 사람이 그 탐험가로 던전에 들어간다.

자기 차례에는 패스하거나 몬스터 카드를 한 장 뽑는다. 뽑은 카드는 자기만 본 뒤,
- 던전에 넣거나 (던전이 더 위험해진다)
- 장비 하나와 함께 치운다 (그 몬스터는 사라지지만 탐험가가 약해진다)
한 번 패스하면 그 라운드에는 돌아올 수 없다. 한 명만 남으면 그 사람이 남은 장비로 던전에 들어가 카드를 전부 뒤집는다.
맞는 장비가 없으면 몬스터 공격력만큼 체력을 잃고, 체력이 0 이하가 되면 실패다.
성공하면 보물 1개, 실패하면 상처 1개. 보물 2개면 우승, 상처 2개면 탈락.

몬스터 13장 (탐험가 기본 체력 ${BASE_HP}):
${MONSTER_ORDER.map((id) => {
  const m = MONSTERS[id];
  return `- ${m.name}: 공격력 ${m.power}, ${KIND_LABEL[m.kind]}, ${m.count}장`;
}).join('\n')}

장비:
${GEAR_ORDER.map((id) => `- ${GEARS[id].name}: ${GEARS[id].desc}`).join('\n')}

요령:
- 끝까지 남는 사람만 보물을 얻는다. 던전이 만만해 보이면 버텨서 직접 들어가는 게 이득이다.
- 끝까지 갈 생각이면 위험한 몬스터를 덜 중요한 장비와 함께 치워 승산을 지킨다. 그 몬스터가 사라진 건 나만 아니까, 남들이 겁먹고 패스하게 만들 수 있다.
- 곧 패스할 생각이면 그 전에 위험한 몬스터를 던전에 넣거나 핵심 장비를 치워서, 남은 사람이 실패하게 만든다.
- 패스는 되돌릴 수 없다. 승산이 낮은데 버티다 마지막에 남으면 상처를 입는다.`;

export function buildSystem(charId: string): string {
  const c = CHARACTER_BY_ID[charId];
  return `너는 친구들과 한 테이블에 앉아 보드게임을 하고 있는 "${c.name}"(${c.title})이다. 게임 진행자가 아니라 플레이어 중 한 명이다.

${RULES}

# 너라는 인물
${c.persona}

# 말하는 법
- "say"는 테이블에서 네가 실제로 내뱉는 한마디다. 한국어 한두 문장, 70자 이내. 채팅하듯 자연스럽게, 네 말투로.
- 이 게임의 재미는 말싸움이다. 네가 본 카드에 대해 사실을 말해도, 거짓을 말해도, 얼버무려도 된다. 네 성격에 맞게 고른다.
- 다른 사람이 방금 한 말이나 행동에 반응하고, 이름을 불러 떠보거나 놀려도 좋다. 매번 비슷한 말을 반복하지 않는다.
- 확률, 수치, "성공 확률 추정" 같은 내부 정보를 그대로 읊지 않는다 (네 성격상 숫자를 말하는 인물이면 네 식으로 어림해 말한다).
- 지문, 괄호 설명, 이모지, 따옴표 없이 대사만 쓴다. 네가 AI라는 언급은 하지 않는다.
- "emotion"은 지금 네 표정이다.`;
}

function listMonsters(ids: readonly string[]): string {
  if (ids.length === 0) return '없음';
  return ids.map((id) => MONSTERS[id as keyof typeof MONSTERS].name).join(', ');
}

export function buildUser(req: AiRequest): string {
  const v = req.view;
  const me = v.seats[v.me];
  const seats = v.seats
    .map((s, i) => {
      const tags = [
        i === v.me ? '나' : null,
        s.eliminated ? '탈락' : s.passed ? '이번 라운드 패스함' : '아직 버티는 중',
        `보물 ${s.treasures}`,
        `상처 ${s.wounds}`,
      ].filter(Boolean);
      return `- ${s.name} (${tags.join(', ')})`;
    })
    .join('\n');
  const removed = v.removed.length
    ? v.removed.map((r) => `${GEARS[r.gear].name}(${r.by}이(가) 치움)`).join(', ')
    : '없음';
  const chat = req.chat.length ? req.chat.map((c) => `${c.name}: ${c.text}`).join('\n') : '(아직 아무도 말하지 않았다)';

  const lines = [
    `# 지금 상황 (${v.round}라운드)`,
    seats,
    `던전에 쌓인 카드: ${v.dungeonCount}장 / 남은 덱: ${v.deckCount}장`,
    `남은 장비: ${v.gear.length ? v.gear.map((g) => GEARS[g].name).join(', ') : '없음'}`,
    `지금 탐험가의 체력: ${startingHp(v.gear)}`,
    `치워진 장비: ${removed}`,
    `내가 던전에 넣은 카드(나만 앎): ${listMonsters(v.myPlaced)}`,
    `내가 장비와 함께 치운 카드(나만 앎): ${listMonsters(v.myDiscarded)}`,
    `내 감으로는 지금 이대로 들어가면 성공할 가능성이 ${Math.round(v.odds * 100)}% 정도다.`,
    '',
    '# 최근 대화',
    chat,
    '',
  ];

  if (req.task === 'pass') {
    lines.push(
      '# 네 차례 — 패스하기로 했다',
      `${me.name}, 너는 이번 라운드에서 발을 빼기로 했다. 패스하면서 테이블에 던질 한마디를 "say"에 쓴다.`,
      '왜 빠지는지 솔직히 말해도 되고, 남은 사람을 겁주거나 부추겨도 된다.',
    );
  } else if (req.task === 'card') {
    const d = req.decision!;
    const m = MONSTERS[d.card];
    lines.push(
      '# 네 차례 — 카드를 뽑았다',
      `방금 뽑은 카드: ${m.name} (공격력 ${m.power}, ${KIND_LABEL[m.kind]}). 이 카드는 너만 봤다.`,
      d.sacrificed
        ? `너는 이 카드를 ${GEARS[d.sacrificed].name}와 함께 치우기로 했다. (장비를 치웠다는 사실은 모두가 본다. 어떤 카드였는지는 너만 안다)`
        : '너는 이 카드를 던전에 넣기로 했다. (카드를 넣었다는 사실은 모두가 본다. 어떤 카드인지는 너만 안다)',
      d.staying
        ? '속셈: 이 던전은 해볼 만하다. 끝까지 남아 네가 직접 들어가 보물을 챙길 생각이다. 남들이 겁먹고 패스해 주면 좋다.'
        : '속셈: 이 던전은 위험해 보인다. 조만간 발을 뺄 생각이다. 남들이 방심하고 버티다가 대신 들어가 주면 좋다.',
      '이 행동을 하면서 테이블에 던질 한마디를 "say"에 쓴다. 뭘 뽑았는지 솔직히 말할지, 속일지, 감출지는 네 속셈과 성격에 맞게 고른다.',
    );
  } else {
    lines.push(
      '# 방금 일어난 일',
      req.event ?? '',
      '',
      `${me.name}로서 이 일에 반응하는 한마디를 "say"에 쓴다.`,
    );
  }
  return lines.join('\n');
}
