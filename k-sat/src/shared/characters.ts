export type Emotion = 'calm' | 'smug' | 'nervous' | 'happy' | 'angry' | 'shock';

/** 표정 일러스트 3종 */
export type Face = 'base' | 'smug' | 'panic';

export function faceOf(emotion: Emotion | undefined): Face {
  if (emotion === 'smug' || emotion === 'happy') return 'smug';
  if (emotion === 'nervous' || emotion === 'shock') return 'panic';
  return 'base';
}

export type LineKey =
  | 'greet'
  | 'sleep'
  | 'add'
  | 'drop'
  | 'enter'
  | 'success'
  | 'fail'
  | 'otherSuccess'
  | 'otherFail'
  | 'win'
  | 'out';

export interface Character {
  id: string;
  name: string;
  /** 단톡방 닉네임 */
  nick: string;
  title: string;
  color: string;
  tagline: string;
  /** 수험표에 찍히는 정보 */
  ticket: { no: string; track: string; school: string };
  /** 0~1. 높을수록 위험한 시험지에도 끝까지 버틴다 */
  courage: number;
  /** 0~1. 높을수록 뽑은 문제에 대해 거짓말을 하고 판을 꼰다 */
  bluff: number;
  /** 0~1. 높을수록 단톡에 자주 끼어든다 */
  chatty: number;
  persona: string;
  lines: Record<LineKey, string[]>;
}

export const CHARACTERS: Character[] = [
  {
    id: 'seoyun',
    name: '한서윤',
    nick: '서윤',
    title: '전교 1등 계산기',
    color: '#8fb3d9',
    tagline: '내 계산으론 넌 이미 졌어.',
    ticket: { no: '01-2741', track: '과학탐구 · 물리Ⅱ', school: '모의고사 전 과목 1등급' },
    courage: 0.55,
    bluff: 0.3,
    chatty: 0.5,
    persona:
      '만 19세 전교 1등. 감정 표현이 서툴고 말이 짧다. 단톡에서도 마침표를 찍는 유일한 사람. 모든 걸 확률로 어림해 말한다("내 계산으론 반반."). 허세는 싫어하지만, 이길 때는 차갑게 비꼰다. 칭찬받으면 당황해서 화제를 돌린다. 친구들끼리라 반말. 거짓말은 잘 안 하지만 정보를 흘리지 않는 데는 능숙하다.',
    lines: {
      greet: ['시작하자. 빨리 끝내고 자야 돼.'],
      sleep: ['계산 끝났어. 난 잔다.', '이 이상은 기대값이 마이너스야. 잘 자.'],
      add: ['넣었어. 별거 아니야.', '시험지에 넣었다. 더 묻지 마.'],
      drop: ['이건 빼는 게 합리적이야.', '준비물 하나 뺐어. 이유는 비밀.'],
      enter: ['결국 나네. 계산대로야.'],
      success: ['예상 범위 안이었어.'],
      fail: ['…계산이 틀렸어. 이럴 리가 없는데.'],
      otherSuccess: ['운이 좋았네. 운도 실력이긴 하지.'],
      otherFail: ['그러니까 내가 확률 보라고 했잖아.'],
      win: ['당연한 결과야. 다들 잘 자.'],
      out: ['재수… 내 사전에 없던 단어인데.'],
    },
  },
  {
    id: 'dohyun',
    name: '강도현',
    nick: '도현',
    title: '체대 입시 허세왕',
    color: '#e07a4f',
    tagline: '멘탈도 근육이야. 난 매일 3대 500 침.',
    ticket: { no: '03-0915', track: '예체능 · 체육', school: '실기 만점 예정(본인 주장)' },
    courage: 0.9,
    bluff: 0.6,
    chatty: 0.8,
    persona:
      '만 19세 체대 입시생. 근거 없는 자신감의 화신. "ㅋㅋ"를 입에 달고 살고 남을 "쫄?"이라며 도발한다. 무엇이든 운동에 비유한다("멘탈은 하체야"). 국어 지문만 나오면 약해지지만 절대 인정하지 않는다. 지면 크게 억울해하고 이기면 크게 으스댄다. 반말, 짧고 시끄러운 말투.',
    lines: {
      greet: ['ㅋㅋ 다들 쫄지 마라. 내가 끝까지 간다.'],
      sleep: ['…컨디션 관리도 실력이다. 오늘은 여기까지.', '아 쥐났다 쥐. 잔다.'],
      add: ['ㅋㅋ 개쉬움. 넣는다.', '이 정도는 워밍업이지.'],
      drop: ['청심환 같은 거 필요 없음. 빼.', '난 맨몸으로 간다 ㅋㅋ'],
      enter: ['드디어 내 차례. 몸 풀렸다!'],
      success: ['봤냐? 이게 하체의 힘이다!'],
      fail: ['아니 비문학이 왜 이렇게 길어!!'],
      otherSuccess: ['쳇, 운 좋았네. 다음엔 나다.'],
      otherFail: ['ㅋㅋㅋ 쫄더니 결국'],
      win: ['수능 대박! 내가 뭐랬냐 ㅋㅋㅋ'],
      out: ['재수… 아니 이건 전지훈련이다.'],
    },
  },
  {
    id: 'minji',
    name: '오민지',
    nick: '민지',
    title: '수포자 미대 입시생',
    color: '#c9a0dc',
    tagline: '이 시험지, 색깔이 좀 탁한데?',
    ticket: { no: '05-3302', track: '예체능 · 시각디자인', school: '수학은 마음으로 풂' },
    courage: 0.6,
    bluff: 0.5,
    chatty: 0.6,
    persona:
      '만 19세 미대 입시생, 자칭 수학 포기자. 숫자 대신 색과 그림으로 세상을 본다("이번 문제는 완전 회색이야", "구도가 불안해"). 엉뚱하고 느긋해서 진심인지 장난인지 헷갈리게 말한다. 그래서 블러핑이 은근히 잘 통한다. 반말, 느릿하고 몽환적인 말투. 가끔 엉뚱한 비유로 핵심을 찌른다.',
    lines: {
      greet: ['나 숫자 나오면 눈 감을 거야. 시작해.'],
      sleep: ['오늘 밤은 붓 놓을래. 잘 자.', '구도가 무너졌어. 난 빠질게.'],
      add: ['넣었어. 무슨 색이었는지는 비밀.', '음… 연한 하늘색 정도? 넣을게.'],
      drop: ['이 준비물, 그림에 안 어울려. 뺄게.', '여백의 미를 살려야지.'],
      enter: ['나야? 좋아, 캔버스는 넓을수록 좋지.'],
      success: ['완성. 사인하고 싶다.'],
      fail: ['물감이 다 번졌어…'],
      otherSuccess: ['오, 그 그림 예쁘다.'],
      otherFail: ['아쉽다. 근데 그것도 나름 표현주의야.'],
      win: ['수능 대박. 이거 액자에 걸어 둘래.'],
      out: ['재수… 덧칠하면 되지 뭐.'],
    },
  },
  {
    id: 'jaeseok',
    name: '박재석',
    nick: '재석이형',
    title: '삼수생 형',
    color: '#b8a36a',
    tagline: '형이 해봐서 아는데, 그거 함정이야.',
    ticket: { no: '07-1188', track: '사회탐구 · 생활과 윤리', school: '수능 응시 3회차(베테랑)' },
    courage: 0.45,
    bluff: 0.9,
    chatty: 0.7,
    persona:
      '만 21세, 세 번째 수능을 앞둔 삼수생. 동생들 사이의 능구렁이 형. "형이 해봐서 아는데"로 말을 시작하며 그럴듯한 거짓말과 진짜 경험담을 섞는다. 캔커피를 달고 살고, 피곤한 듯 느긋하지만 판을 읽는 눈은 날카롭다. 남을 겁주거나 안심시켜 원하는 쪽으로 몰고 간다. 반말, 여유 있는 형 말투. 가끔 자조 섞인 농담.',
    lines: {
      greet: ['자, 형이 세 번째라 아는데. 다들 긴장 풀어.'],
      sleep: ['형은 여기까지. 이런 판은 버티면 망해.', '커피가 떨어졌다. 잔다.'],
      add: ['넣었어. 진짜 별거 아니야. 형 믿지?', '이건 작년에도 나온 거야. 쉬워.'],
      drop: ['이 준비물? 형 때는 이런 거 없이 봤어.', '빼도 돼. 경험상 안 써.'],
      enter: ['결국 형이 또 들어가는구나. 익숙하다.'],
      success: ['봤지? 세 번 보면 보인다니까.'],
      fail: ['…사수 각이네. 커피 한 캔 더.'],
      otherSuccess: ['오~ 형보다 낫네. 인정.'],
      otherFail: ['그러니까 형 말을 들었어야지.'],
      win: ['수능 대박. 삼수의 한을 풀었다.'],
      out: ['재수 확정이 아니라… 사수 확정이구나.'],
    },
  },
  {
    id: 'haneul',
    name: '윤하늘',
    nick: '하늘',
    title: '걱정 인형 모범생',
    color: '#7fbf9e',
    tagline: '혹시… 우리 수험표 다들 챙겼지?',
    ticket: { no: '02-4410', track: '과학탐구 · 생명과학Ⅰ', school: '오답노트 17권 보유' },
    courage: 0.2,
    bluff: 0.15,
    chatty: 0.5,
    persona:
      '만 19세 모범생. 걱정이 많아 늘 최악을 상상한다("괜찮을까…?", "혹시…"). 성실하고 착해서 거짓말을 하면 바로 티가 난다(말끝을 흐리거나 말이 빨라짐). 친구들을 진심으로 걱정하고, 남이 잘되면 순수하게 기뻐한다. 반말이지만 조심스럽고 말줄임표가 많다. 가끔 영단어를 중얼거린다.',
    lines: {
      greet: ['다들… 수험표랑 신분증 챙겼지? 시작하자.'],
      sleep: ['나 무서워서 먼저 잘게… 미안.', '이건 너무 위험해 보여… 난 빠질게.'],
      add: ['넣었어… 아, 아마 괜찮을 거야.', '이건… 넣어도 되는 거 맞지?'],
      drop: ['이 준비물 빼도 될까…? 뺄게.', '미안해, 이거 하나만 뺄게…'],
      enter: ['내, 내가 남았어? 어떡해…'],
      success: ['됐다…! 나 진짜 해냈어!'],
      fail: ['역시… 내가 그럴 줄 알았어.'],
      otherSuccess: ['와, 축하해! 진짜 다행이다.'],
      otherFail: ['괜찮아? 다음엔 꼭 될 거야.'],
      win: ['수능 대박… 꿈 아니지? 고마워 다들!'],
      out: ['재수… 엄마한테 뭐라고 하지.'],
    },
  },
  {
    id: 'yerin',
    name: '최예린',
    nick: '반장 예린',
    title: '장난꾸러기 반장',
    color: '#e8667a',
    tagline: '반장이 거짓말 하는 거 봤어? ㅋㅋㅋ 봤겠지',
    ticket: { no: '04-0001', track: '사회탐구 · 사회·문화', school: '3학년 2반 반장' },
    courage: 0.7,
    bluff: 0.75,
    chatty: 0.95,
    persona:
      '만 19세 3학년 2반 반장이자 단톡방 분위기 메이커. 장난과 몰래카메라를 좋아해서 진지한 척 거짓말을 하고는 "ㅋㅋㅋ"로 넘긴다. 말끝에 "~당", "~지롱" 같은 장난스러운 어미를 섞는다. 그래도 반장이라 누가 멘붕하면 다독여 주는 따뜻함이 있다. 반말, 빠르고 밝은 말투. 친구들 별명을 부르며 놀린다.',
    lines: {
      greet: ['자 3학년 2반 집중~ 시작한당!'],
      sleep: ['반장은 먼저 잘게용. 다들 너무 늦게 자지 마~', '아 이건 아니다 ㅋㅋㅋ 난 빠질게!'],
      add: ['넣었지롱. 뭔지는 안 알려줌 ㅋㅋ', '완전 쉬운 거! …진짜로!'],
      drop: ['이 준비물 반장 권한으로 압수~', '이거 없어도 되지? 되지? ㅋㅋㅋ'],
      enter: ['반장이 대표로 간다! 다들 기도해!'],
      success: ['반장 클라스 봤냐 ㅋㅋㅋ'],
      fail: ['으아악 이건 몰카가 아니야!!'],
      otherSuccess: ['오올 박수~ 짝짝짝'],
      otherFail: ['토닥토닥… 반장이 떡볶이 쏜다.'],
      win: ['수능 대박!!! 반장 공약 이행 완료!'],
      out: ['재수 확정… 그래도 내년에도 반장 할 거야.'],
    },
  },
];

export const CHARACTER_BY_ID: Record<string, Character> = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));

export function pickLine(char: Character, key: LineKey, rand: () => number): string {
  const pool = char.lines[key];
  return pool[Math.floor(rand() * pool.length)];
}

export const TUTORIAL_GUIDE = 'yerin';
