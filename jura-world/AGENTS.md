# L3 AGENTS.md — jura-world (애니팡 서바이벌)

상위 `../AGENTS.md`(L2)와 workspace L1 규칙을 따른다. 이 문서는 이 폴더에서 일하는 모든 AI 에이전트(Claude, Codex/sol, agy/Gemini)의 공통 헌장이다.

## 프로젝트

- 애니팡 캐릭터로 만드는 **개인 소장용 서바이벌(survivors-like) 팬 게임**. 웹 브라우저용.
- 배포: `https://anisurvivor.zowoo.uk` (Cloudflare Workers 정적 에셋 + Cloudflare Access로 소유자만 접근).
- 스택: Phaser 3.90 + Vite + TypeScript. 정적 빌드 결과(`dist/`)만 배포한다.

## 팀 구조 (사람 = 사용자, PD = Claude Opus 5.5)

| 역할 | 책임 | 산출물 |
|---|---|---|
| PD | 총감독. 작업 하달, 우선순위, 품질 판정, 커밋·배포 | `docs/pd/`, 커밋 |
| 테크니컬 | Vampire Survivors(사용자 보유 Steam 설치본)를 REA로 분석해 장르 메커니즘·구조·수치 감각을 정리 | `docs/tech/` |
| 기획 | 분석을 참고해 **독창적인** 애니팡 서바이벌 기획, 데이터 테이블, 에셋 요청서 | `docs/design/`, `src/data/*.json` |
| 디자이너 | 캐릭터·적·무기·이펙트·UI·배경 이미지(OpenAI GPT Image 2.5, Higgsfield), 사운드(Higgsfield) | `public/assets/`, `docs/art/` |
| 프로그래머 | 기획과 분석을 토대로 구현 | `src/`, 설정 파일 |
| QA | 실제로 게임을 실행(Playwright)해서 동작·밸런스·버그 확인 | `docs/qa/` |

모델 사용: 주 작업자는 Codex `gpt-6.1-sol`. 보조는 Claude Sonnet 5.5, Gemini 4(agy). 어렵거나 중요한 판단은 PD(Opus 5.5)에게 올린다.

## 절대 규칙

1. **독창성:** Vampire Survivors는 장르 이해와 구조·수치 감각의 참고용이다. 그 게임의 코드, 에셋, 텍스트, 무기·아이템·캐릭터 이름, 고유 조합(진화 레시피 등)을 그대로 옮기지 않는다. 디컴파일 코드를 이 저장소에 붙여넣지 않는다. 분석 문서는 자기 말로 요약한 메커니즘과 대략적인 수치 범위만 담는다.
2. **비폭력:** 귀여운 팬게임이다. 피, 고어, 잔혹 표현 금지. 적은 귀여운 동물이고, 쓰러지면 별·하트·연기 '퐁'으로 사라진다(죽음 연출 없음). 무기도 장난감·자연·간식·마법 느낌으로 만든다.
3. **플레이어 캐릭터 7종:** 애니(토끼), 몽이(원숭이), 블루(강아지), 믹키(생쥐), 아리(병아리), 루시(고양이), 마오(판다). 핑키는 제외한다. 아리는 **다리가 없고 날아다니며 두건을 쓰지 않는다**.
4. **비밀값:** `.env.local`(`OPEN_AI_KEY`, `CLAUDE_KEY`)은 읽어서 쓰기만 하고 값을 출력·로그·커밋하지 않는다. 클라이언트 코드에 키를 넣지 않는다.
5. **git:** 커밋·푸시는 PD만 한다. 다른 에이전트는 git 명령(add/commit/push/reset/checkout)을 쓰지 않는다. `Attention.md`는 `tools/watch-attention.sh`가 변경 30초 안에 자동으로 커밋·푸시한다. PD는 단계가 끝날 때마다 산출물을 커밋·푸시해 사람이 언제든 GitHub에서 진행 상황을 볼 수 있게 한다.
6. **개인·민감 정보 금지:** 커밋되는 파일(문서, 코드, 로그, 보고서)에 이메일 주소, 실명, 계정·리소스 ID, 다른 서비스의 도메인·URL, 토큰·키, 사내 정보를 적지 않는다. 필요하면 "소유자 이메일", "기존 정책"처럼 일반화해서 쓴다. 이 게임의 도메인 `anisurvivor.zowoo.uk`만 예외다.
7. `references/`(공식 이미지 수집본)는 git에서 제외된 참고 자료다. 게임에 직접 넣지 않고, 생성 입력으로만 쓴다.
8. 사람의 결정이나 지원이 필요한 일은 `Attention.md`에 적는다(아래 형식). 막히면 합리적인 기본값으로 진행하고 그 사실을 적는다.

## Attention.md 형식

`## [상태] 제목` (상태: `결정필요` / `지원필요` / `경고` / `완료`). Attention.md는 **사람에게 보내는** 결정·지원 요청 전용이다. 팀 안에서 해결할 일(문서 동기화, 다른 역할에게 할 요청)은 여기 쓰지 말고 자기 보고서(`docs/pd/reports/`)에 적는다. PD가 보고 처리한다. 아래에 날짜, 요청자 역할, 내용, 현재 적용한 기본값을 쓴다. 최신 항목을 위에 둔다.

## 폴더

- `src/` 게임 코드, `src/data/` 기획 데이터(JSON)
- `public/assets/` 게임 에셋(커밋 대상)
- `tools/` 에셋 생성·후처리 스크립트(Node/Python)
- `docs/{pd,tech,design,art,qa}/` 역할별 문서
- `references/` 공식 이미지 수집본(git 제외)

## 명령

- `npm run dev`: 개발 서버(Vite)
- `npm run build`: 타입 체크 + 프로덕션 빌드
- `npm run deploy`: 빌드 후 `wrangler deploy` (PD만)
