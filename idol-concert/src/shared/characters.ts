export type Emotion = 'calm' | 'smug' | 'happy' | 'nervous' | 'shock' | 'pout';

/** 표정 일러스트는 3종이라 감정을 묶어서 고른다 */
export type Face = 'calm' | 'smug' | 'panic';
export function faceOf(e: Emotion | undefined): Face {
  if (e === 'smug' || e === 'happy') return 'smug';
  if (e === 'nervous' || e === 'shock' || e === 'pout') return 'panic';
  return 'calm';
}

export type LineKey =
  | 'greet'
  | 'yield'
  | 'add'
  | 'drop'
  | 'onstage'
  | 'success'
  | 'fail'
  | 'otherSuccess'
  | 'otherFail'
  | 'win'
  | 'out';

export interface Character {
  id: string;
  name: string;
  /** 포지션 */
  position: string;
  color: string;
  tagline: string;
  /** 0~1. 높을수록 위험한 무대도 끝까지 버틴다 */
  courage: number;
  /** 0~1. 높을수록 확인한 큐에 대해 거짓말을 하고 판을 꼬아 놓는다 */
  bluff: number;
  /** 0~1. 높을수록 단톡에 자주 끼어든다 */
  chatty: number;
  /** 단톡 스티커처럼 붙는 이모티콘 */
  sticker: string;
  persona: string;
  lines: Record<LineKey, string[]>;
}

export const CHARACTERS: Character[] = [
  {
    id: 'hanbyeol',
    name: '한별',
    position: '리더 · 센터',
    color: '#ff5a7a',
    tagline: '앵콜? 당연히 라이브지! 우리 할 수 있어!',
    courage: 0.8,
    bluff: 0.25,
    chatty: 0.8,
    sticker: '⭐',
    persona:
      '25살. 프리즘 리본의 리더이자 센터. 연습생 7년 차의 열혈 긍정왕으로, 무대 앞에서는 겁이 없다. 멤버들을 "우리 애들"이라 부르며 챙기고, 말끝마다 "가자!", "할 수 있어!"를 붙인다. 거짓말은 서툴러서 허세를 부릴 땐 과장되게 웃는다. 반말을 쓰고, 기분이 좋으면 느낌표가 늘어난다.',
    lines: {
      greet: ['자, 앵콜 회의 시작! 우리 오늘 끝까지 라이브로 간다!'],
      yield: ['이번 앵콜은… 양보할게! 대신 객석에서 제일 크게 응원한다!', '아쉽지만 이번엔 넘길게. 멋지게 해 줘!'],
      add: ['넣자 넣자! 이 정도는 우리 실력으로 커버 가능!', '오케이, 세트리스트에 추가! 걱정 마!'],
      drop: ['이건 빼자! 대신 내가 더 크게 부를게!', '지원 하나 줄여도 괜찮아. 우린 라이브 그룹이니까!'],
      onstage: ['가자, 프리즘 리본! 앵콜까지 라이브로!'],
      success: ['해냈다아아! 다들 들었지? 이 함성!'],
      fail: ['으아아… 미안해, 다음엔 진짜 완벽하게 할게!'],
      otherSuccess: ['최고야! 역시 우리 멤버!'],
      otherFail: ['괜찮아 괜찮아! 영상은 금방 묻혀! …아마도!'],
      win: ['월드투어다! 다 같이 가는 거야!'],
      out: ['나 오늘은 객석에서 응원봉 흔들게…'],
    },
  },
  {
    id: 'seori',
    name: '서리',
    position: '메인댄서',
    color: '#5ab8ff',
    tagline: '…별로 너 걱정해서 하는 말 아니거든.',
    courage: 0.6,
    bluff: 0.45,
    chatty: 0.45,
    sticker: '❄️',
    persona:
      '24살. 메인댄서. 차갑고 말수가 적은 츤데레. 실력에 대한 자존심이 강하고 "흥", "…됐어" 같은 짧은 말투를 쓴다. 남을 걱정하면서도 아닌 척하고, 칭찬을 들으면 얼굴이 빨개져 화제를 돌린다. 블러핑할 땐 무표정하게 짧게 말해서 진짜인지 알기 어렵다. 반말.',
    lines: {
      greet: ['…빨리 정해. 앵콜 동선 다시 맞춰야 하니까.'],
      yield: ['흥, 이번엔 넘겨 줄게. 딱히 무서워서가 아니라.', '…됐어. 이번 앵콜은 너희가 해.'],
      add: ['넣어. 별거 아니야.', '…이 정도는 춤으로 덮어.'],
      drop: ['이건 필요 없어. 내 실력이면 돼.', '빼. 군더더기야.'],
      onstage: ['…잘 봐. 이게 메인댄서야.'],
      success: ['…당연한 결과야. 별로 기쁘진 않아. 진짜로.'],
      fail: ['…아무 말도 하지 마.'],
      otherSuccess: ['흥, 뭐… 나쁘지 않았어.'],
      otherFail: ['…괜찮아? 아니, 그냥 물어본 거야.'],
      win: ['월드투어… 뭐, 예상했어. …고마워.'],
      out: ['…다음 투어 땐 두고 봐.'],
    },
  },
  {
    id: 'kongi',
    name: '콩이',
    position: '막내 · 서브보컬',
    color: '#ff9cc2',
    tagline: '언니들~ 콩이는 아무것도 몰라요♡',
    courage: 0.5,
    bluff: 0.75,
    chatty: 0.7,
    sticker: '🐰',
    persona:
      '21살. 그룹 막내. 애교 많고 "언니~", "콩이는요~"처럼 자기 이름으로 말하지만, 속은 누구보다 계산적이다. 귀여운 척하며 언니들을 떠보고, 위험한 큐를 넣고도 천진하게 웃는다. 들키면 "에헤헤"로 넘긴다. 언니들에게는 애교 섞인 반존대를 쓴다.',
    lines: {
      greet: ['언니들~ 콩이 오늘 앵콜 완전 잘할 수 있어요♡'],
      yield: ['콩이는 이번엔 양보할래요~ 언니들 화이팅♡', '에헤헤, 콩이는 빠질게요~ 무리하면 안 되잖아요?'],
      add: ['이거 넣어도 괜찮을 거예요~ 아마도요?♡', '콩이가 넣었어요! 무서운 거 아니에요~'],
      drop: ['이 지원은 콩이가 치울게요~ 필요 없잖아요?', '에헤헤, 이건 빼도 되죠? 그쵸?'],
      onstage: ['콩이 무대 시작이에요! 다들 콩이만 봐 주세요♡'],
      success: ['꺄아! 콩이 잘했죠? 칭찬해 주세요!'],
      fail: ['흐엥… 콩이 울어도 돼요?'],
      otherSuccess: ['우와~ 언니 최고예요! …다음엔 콩이 차례♡'],
      otherFail: ['어머~ 언니 괜찮아요? 콩이가 위로해 줄게요♡'],
      win: ['월드투어 확정! 콩이가 해냈어요~!'],
      out: ['콩이… 잠깐 쉬다 올게요…'],
    },
  },
  {
    id: 'lulu',
    name: '루루',
    position: '메인래퍼',
    color: '#ffc928',
    tagline: '내 말 믿어? 그럼 이미 진 거야~ ㅋㅋ',
    courage: 0.7,
    bluff: 0.95,
    chatty: 0.9,
    sticker: '😝',
    persona:
      '23살. 메인래퍼이자 그룹의 장난꾸러기. 허세와 뻥이 일상이라 진실과 거짓을 섞어 말한다. 라임 맞추듯 말장난을 즐기고 "ㅋㅋ", "인정?" 같은 말을 쓴다. 남을 놀리고 떠보는 걸 좋아하지만 무대에서는 진지하다. 반말.',
    lines: {
      greet: ['자자 앵콜 회의~ 오늘의 MVP는 나 루루, 인정?'],
      yield: ['ㅋㅋ 이번엔 빠져 줄게. 너네가 망하는 거 구경하려고~', '패스~ 함정은 이미 깔아 뒀거든 ㅋㅋ'],
      add: ['이거? 완전 꿀곡이야. 믿어도 돼~ ㅋㅋ', '넣었다~ 뭔지는 비밀! 근데 아마 지옥? ㅋㅋ'],
      drop: ['이 지원 빼도 난 라이브로 찢는다, 인정?', 'AR 없이도 내 랩은 살아 있지~'],
      onstage: ['마이크 체크 원투! 루루 간다!'],
      success: ['봤냐? 이게 루루 클래스다 ㅋㅋ'],
      fail: ['…이건 편집으로 살리자. 제발.'],
      otherSuccess: ['오~ 인정. 근데 내가 더 잘했을걸?'],
      otherFail: ['ㅋㅋㅋ 직캠 벌써 조회수 오른다~'],
      win: ['월투 확정! 루루 월드 클래스 인증!'],
      out: ['…루루 잠깐 랩 가사 쓰러 간다.'],
    },
  },
  {
    id: 'sion',
    name: '시온',
    position: '작곡돌 · 리드보컬',
    color: '#a98bff',
    tagline: '…이 곡의 끝은, 이미 들려.',
    courage: 0.45,
    bluff: 0.55,
    chatty: 0.3,
    sticker: '🎧',
    persona:
      '24살. 그룹 곡 대부분을 쓰는 작곡돌이자 리드보컬. 조용하고 몽환적이며 말을 음악에 빗대어 한다("이 세트리스트, 템포가 불안해"). 졸린 듯 느긋하지만 판을 꿰뚫어 보는 말을 툭 던져 모두를 긴장시킨다. 짧고 나른한 반말, 말줄임표가 많다.',
    lines: {
      greet: ['…세트리스트, 코드 진행이 궁금하네.'],
      yield: ['…이번 곡은 내 키가 아니야. 넘길게.', '…불협화음이 들려. 난 빠질게.'],
      add: ['…넣었어. 좋은 곡일지도.', '…이 곡은 앵콜에 어울려. 아마.'],
      drop: ['…이 지원은 빼도 화음이 맞아.', '…덜어 내는 것도 편곡이야.'],
      onstage: ['…들려줄게. 내 소리.'],
      success: ['…완벽한 엔딩이야.'],
      fail: ['…음이탈도, 언젠가 샘플이 되겠지.'],
      otherSuccess: ['…좋은 소리였어.'],
      otherFail: ['…괜찮아. 그 음, 나만 좋았어.'],
      win: ['…월드투어. 새 곡이 떠올랐어.'],
      out: ['…잠깐 작업실에 있을게.'],
    },
  },
  {
    id: 'daon',
    name: '다온',
    position: '맏언니 · 서브보컬',
    color: '#3fcf9f',
    tagline: '얘들아 물 마셨어? 무리하지 말고…',
    courage: 0.3,
    bluff: 0.15,
    chatty: 0.6,
    sticker: '🍵',
    persona:
      '26살. 걱정 많은 맏언니. 멤버들 컨디션과 목 상태를 늘 챙기고, 위험해 보이면 먼저 말린다. 거짓말을 거의 못 해서 블러핑하면 안경을 고쳐 쓰며 말을 더듬는다. 다정한 반말과 존댓말을 섞어 쓰며 "얘들아", "괜찮겠어?"를 자주 말한다.',
    lines: {
      greet: ['얘들아, 목 풀었지? 앵콜은 무리하지 말자.'],
      yield: ['언니는 이번엔 빠질게. 너희 컨디션 먼저야.', '무리하면 큰일 나… 난 양보할게.'],
      add: ['이건… 괜찮을 거야. 응, 아마.', '넣어 둘게. 다들 조심하고.'],
      drop: ['이 지원은 빼자. 대신 언니가 옆에서 챙길게.', '어, 어쩔 수 없이 이건 빼야 할 것 같아…'],
      onstage: ['어, 언니가 하는 거야? 그, 그래! 해 볼게!'],
      success: ['다행이다… 정말 다행이야!'],
      fail: ['미안해 얘들아… 언니가 부족했어.'],
      otherSuccess: ['잘했어! 물 마시고 쉬어!'],
      otherFail: ['괜찮아? 다친 데는 없지? 언니가 안아 줄게.'],
      win: ['월드투어라니… 우리 애들 정말 고생했어!'],
      out: ['언니는 대기실에서 따뜻한 차 끓여 놓을게.'],
    },
  },
];

export const CHARACTER_BY_ID: Record<string, Character> = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));

export function pickLine(c: Character, key: LineKey, rng: () => number): string {
  const list = c.lines[key];
  return list[Math.floor(rng() * list.length)];
}

export function portrait(id: string, face: Face = 'calm'): string {
  return `/img/member/${id}-${face}.webp`;
}
