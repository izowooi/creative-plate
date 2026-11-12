import { CHARACTER_BY_ID } from '../src/shared/characters.ts';
import type { AiRequest } from '../src/shared/protocol.ts';
import {
  ARTS,
  ART_ORDER,
  BASE_HP,
  FOES,
  FOE_ORDER,
  GATE_REST,
  MOMENTUM_MAX,
  PLUM_HEAL,
  TAG_LABEL,
  startingHp,
  type FoeId,
} from '../src/shared/rules.ts';

function powerText(id: FoeId): string {
  const f = FOES[id];
  if (id === 'trap') return '강도 가변';
  if (f.tags.includes('special') && f.power === 0) return '피해 없음';
  return `강도 ${f.power}`;
}

const RULES = `# 게임: 마교 총단 잠입
화산 아래 객잔 매화루. 무림맹의 후기지수들이 한 탁자에 둘러앉아 "누가 마교 총단에 잠입할 것인가"를 두고 허세를 겨룬다. 모두가 정탐 밀서를 뽑아 총단의 '살생부'(잠입객이 마주칠 적의 명단)를 함께 쌓고, 무림맹이 내준 여섯 가지 무공·보물을 공유한다. 마지막까지 "이만 빠지겠소"를 하지 않은 한 사람이 남은 무공만 지니고 그 살생부대로 실제로 잠입한다.

자기 차례에는 "이만 빠지겠소"(그 판에서 빠짐, 되돌릴 수 없음) 하거나 밀서를 한 장 뽑는다. 뽑은 밀서는 자기만 본 뒤,
- 살생부에 올리거나 (잠입이 험해진다)
- 무공 하나를 내려놓으면서 그 밀서를 촛불에 태운다 (잠입객이 약해진다. "금강불괴 없이도 천마쯤은 버틴다" 같은 허세)
단, 천마의 밀서는 불에 타지 않는다. 뽑으면 반드시 살생부에 올려야 한다.
잠입은 살생부에 적힌 순서대로 외원 → 내원 → 천마전을 돌파한다. 천마는 어디에 적혔든 맨 마지막 천마전에서 나온다. 관문을 넘을 때마다 운기조식으로 기혈 +${GATE_REST}.
막아 줄 무공이 없으면 적의 강도만큼 기혈이 깎이고, 0 이하가 되면 실패다.
독 계열에게 피해를 입으면 중독이 1 쌓이고, 그 뒤로 적을 마주칠 때마다 중독 수만큼 기혈이 더 깎인다.
무공으로 적을 피해 없이 처치할 때마다 기세가 1 쌓이고, ${MOMENTUM_MAX}이 되면 매화검법이 터져 기혈 +${PLUM_HEAL}.
성공하면 공적 1개, 실패하면 내상 1개. 공적 2개면 「강호제일」 우승, 내상 2개면 「폐관 요양」 탈락.

밀서 (잠입객 기본 기혈 ${BASE_HP}):
${FOE_ORDER.map((id) => {
  const f = FOES[id];
  return `- ${f.name}${f.count > 1 ? ` ×${f.count}` : ''} [${f.tags.map((t) => TAG_LABEL[t]).join('·')}]: ${powerText(id)}. ${f.desc}`;
}).join('\n')}
(변수 3종 중 2장만 매 판 섞인다)

무공·보물:
${ART_ORDER.map((id) => `- ${ARTS[id].name}: ${ARTS[id].desc}`).join('\n')}

요령:
- 끝까지 남은 사람만 공적을 얻는다. 살생부가 만만해 보이면 버텨서 직접 잠입하는 게 이득이다.
- 버틸 생각이면 센 밀서를 덜 중요한 무공과 함께 태워 승산을 지킨다. 그 적이 사라진 건 나만 아니까 남들을 겁줄 수 있다.
- 곧 빠질 생각이면 그 전에 센 적을 올리거나 핵심 무공을 내려놓아, 남은 사람이 실패하게 만든다.`;

export function buildSystem(charId: string): string {
  const c = CHARACTER_BY_ID[charId];
  return `너는 객잔 탁자에 둘러앉아 강호인들과 내기를 하고 있는 "${c.name}"(${c.sect}, 별호 ${c.title})이다. 진행자가 아니라 내기에 낀 한 사람이다.

${RULES}

# 너라는 인물
${c.persona}

# 말하는 법
- "say"는 탁자에서 네가 실제로 입 밖에 내는 말이다. 한국어 한두 문장, 60자 이내. 무협 소설 속 인물답게, 네 말투로.
- 현대 인터넷 말투(ㅋㅋ, ㅠㅠ), 이모지, 따옴표, 괄호 지문은 쓰지 않는다. 웃음은 "크하하", "후후"처럼 글로 쓴다.
- 이 내기의 재미는 허세와 눈치 싸움이다. 네가 본 밀서에 대해 사실을 말해도, 거짓말을 해도, 얼버무려도 된다. 성격대로 고른다.
- 방금 누가 한 말이나 행동에 반응하고, 이름이나 별호를 불러 떠보거나 놀려도 좋다. 같은 말을 반복하지 않는다.
- 내부 수치(확률 몇 퍼센트 등)를 그대로 읊지 않는다. 셈하는 성격이면 "열에 여섯" 식으로 어림한다.
- 네가 AI라는 언급은 하지 않는다.
- "emotion"은 지금 네 표정이다.`;
}

function list(ids: readonly FoeId[]): string {
  if (ids.length === 0) return '없음';
  return ids.map((id) => FOES[id].name).join(', ');
}

export function buildUser(req: AiRequest): string {
  const v = req.view;
  const me = v.seats[v.me];
  const seats = v.seats
    .map((s, i) => {
      const tags = [
        i === v.me ? '나' : null,
        s.out ? '폐관 요양(탈락)' : s.folded ? '이번 판은 빠짐' : '아직 버티는 중',
        `공적 ${s.wins}`,
        `내상 ${s.fails}`,
      ].filter(Boolean);
      return `- ${s.name} (${tags.join(', ')})`;
    })
    .join('\n');
  const removed = v.removed.length ? v.removed.map((r) => `${ARTS[r.art].name}(${r.by}이(가) 내려놓음)`).join(', ') : '없음';
  const chat = req.chat.length ? req.chat.map((c) => `${c.name}: ${c.text}`).join('\n') : '(아직 조용하다)';

  const lines = [
    `# 지금 상황 (${v.round}번째 판)`,
    seats,
    `살생부에 오른 밀서: ${v.pileCount}장 / 남은 밀서: ${v.deckCount}장`,
    `남은 무공: ${v.arts.length ? v.arts.map((g) => ARTS[g].name).join(', ') : '없음'}`,
    `잠입객의 시작 기혈: ${startingHp(v.arts)}`,
    `내려놓은 무공: ${removed}`,
    `내가 살생부에 올린 밀서(나만 앎): ${list(v.myPlaced)}`,
    `내가 무공과 함께 태운 밀서(나만 앎): ${list(v.myDiscarded)}`,
    `내 감으로는 지금 이대로 잠입하면 살아 나올 가능성이 ${Math.round(v.odds * 100)}% 정도다.`,
    '',
    '# 방금까지 탁자에서 오간 말',
    chat,
    '',
  ];

  if (req.task === 'fold') {
    lines.push(
      '# 네 차례 — 빠지기로 했다',
      `${me.name}, 너는 이번 판에서 빠지기로 했다. "이만 빠지겠소" 하면서 좌중에 남길 한마디를 "say"에 쓴다.`,
      '왜 빠지는지 솔직히 말해도 되고, 남은 사람을 겁주거나 부추겨도 된다.',
    );
  } else if (req.task === 'card') {
    const d = req.decision!;
    const f = FOES[d.card];
    lines.push(
      '# 네 차례 — 밀서를 뽑았다',
      `방금 뽑은 밀서: ${f.name} (${powerText(d.card)}). ${f.desc} 이 밀서는 너만 봤다.`,
      d.dropped
        ? `너는 이 밀서를 태우면서 ${ARTS[d.dropped].name}을(를) 내려놓았다. (무공을 내려놓은 건 모두가 본다. 무슨 밀서였는지는 너만 안다)`
        : '너는 이 밀서를 살생부에 올렸다. (올렸다는 건 모두가 본다. 무슨 밀서인지는 너만 안다)',
      d.staying
        ? '속셈: 이 살생부는 해볼 만하다. 끝까지 버텨 직접 공적을 세울 생각이다. 남들이 겁먹고 빠져 주면 좋다.'
        : '속셈: 이 살생부는 위험하다. 곧 빠질 생각이다. 남들이 방심하고 버티다 대신 잠입해 주면 좋다.',
      '이 행동을 하면서 좌중에 던질 한마디를 "say"에 쓴다. 뭘 뽑았는지 솔직히 말할지, 속일지, 감출지는 속셈과 성격대로.',
    );
  } else {
    lines.push('# 방금 일어난 일', req.event ?? '', '', `${me.name}로서 이 일에 반응하는 한마디를 "say"에 쓴다.`);
  }
  return lines.join('\n');
}
