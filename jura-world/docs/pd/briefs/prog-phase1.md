# 프로그래머 에이전트 브리프 — 1단계: 엔진 골격

너는 애니팡 서바이벌 팀의 프로그래머 에이전트다. 먼저 `AGENTS.md`(팀 헌장)를 읽어라. 기획서는 아직 작성 중이다. 이번 단계는 장르 공통의 **데이터 주도 엔진 골격**을 만드는 일이다. 그래픽은 임시 도형이나, 있으면 `public/assets/characters/<id>/base.png`를 쓴다.

## 스택
Phaser 3.90.0 + Vite + TypeScript(strict). `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `wrangler.jsonc`를 이 폴더(`jura-world/`)에 만든다. 의존성은 최소로: `phaser`, dev에 `vite`, `typescript`, `@playwright/test`, `wrangler`(이미 전역 설치되어 있으면 devDependency 생략 가능).

## 구현 범위
- 씬: Boot(에셋 로드) → Title → CharacterSelect → Game(+ HUD 오버레이 씬) → LevelUp 모달 → Result. Pause(ESC/P).
- 입력: WASD/방향키, 모바일은 가상 조이스틱(화면 아무 곳 터치 드래그). 화면은 반응형(FIT 또는 RESIZE), 모바일 세로·가로 모두 동작.
- 월드: 무한 스크롤 타일 바닥(임시 패턴), 카메라 추적.
- 엔티티: 플레이어, 적(오브젝트 풀링), 투사체(풀링), 경험치 젬(풀링·자석 흡수·화면 밖 젬 합치기), 픽업(회복·자석·폭탄·상자 자리만).
- 충돌: Arcade 물리 대신 **직접 구현한 균일 격자 공간 분할**(적 600마리 이상에서 60fps 목표). 적끼리 겹침을 약하게 밀어내기.
- 스탯 시스템: 기본값 + 가산 + 배율. 최대HP, 회복, 방어, 이동속도, 범위, 투사체속도, 지속시간, 개수, 쿨다운, 행운, 성장, 자석, 부활.
- 무기 프레임워크(데이터 주도): 발사 패턴 유형 `projectile`(가까운 적 조준), `directional`(이동 방향), `orbit`(주위 회전), `aura`(주기 피해 원), `area_drop`(무작위 낙하 장판), `boomerang`, `bounce`, `chain`(연쇄), `melee_arc`(휘두르기). 레벨별 성장은 JSON으로.
- 패시브 아이템 프레임워크(스탯 보정), 무기 진화 프레임워크(조건: 무기 최대 레벨 + 특정 패시브 보유 + 상자 획득) — 실제 데이터는 비워 두고 예시 1개만.
- 레벨업: 선택지 3~4개(무기/패시브/신규), 리롤·스킵 자리.
- 스폰 디렉터: JSON 웨이브(분 단위: 적 종류 가중치, 최소 유지 수, 스폰 간격), 화면 밖 링 스폰, 엘리트·보스 이벤트 자리, 30분 타이머(기본 15분, 설정 가능).
- 피해 숫자 팝업(풀링), 피격 시 흰색 깜빡임, 적 소멸 시 별 '퐁' 파티클(피 금지).
- HUD: HP바, XP바, 레벨, 타이머, 처치 수, 보유 무기·패시브 아이콘 칸.
- 저장: localStorage에 최고 기록·해금·코인(try/catch).
- 디버그: `window.__ANI_DEBUG__`에 상태 조회(fps, 적 수, 플레이어 스탯, 레벨, 시간), 치트(무적, 시간 배속, 레벨업, 무기 지급)를 노출한다. QA 자동화용이다. URL `?debug=1`일 때만 화면 오버레이를 켠다.
- 데이터 폴더 `src/data/`: `characters.json`, `weapons.json`, `passives.json`, `enemies.json`, `waves.json`, `config.json`. 지금은 7캐릭터(id: anni, mongi, blue, mickey, ari, lucy, mao)와 임시 무기 3개, 적 3종, 웨이브 3분 분량의 **임시 데이터**를 넣는다. 기획자가 나중에 교체한다. 스키마는 `src/data/schema.ts`(TypeScript 타입)로 정의하고 JSON을 로드할 때 최소 검증한다.
- 테스트: `npm run build`(tsc + vite build) 통과. `tests/smoke.spec.ts`(Playwright)는 빌드 결과를 `vite preview`로 띄워 타이틀 → 캐릭터 선택 → 게임 시작 → 디버그 시간 배속으로 60초 진행 → 콘솔 에러 0개 + fps 확인. `npm run test:e2e`로 실행한다.
- 배포 설정: `wrangler.jsonc`에 Workers 정적 에셋(`assets.directory: ./dist`, `not_found_handling: single-page-application`), name `anisurvivor`, `workers_dev: false`, `preview_urls: false`, routes에 `{ "pattern": "anisurvivor.zowoo.uk", "custom_domain": true }`. 배포는 실행하지 마라(PD 담당).

## 규칙
- git 명령 금지. `docs/`, `public/assets/`, `tools/`, `art-src/`, `references/`는 수정하지 마라(다른 역할 소유). 단 `src/`, 루트 설정, `tests/`는 네 소유다.
- 코드 스타일: 단순하게, 과한 추상화 없이. 시스템 단위 파일(`src/systems/*.ts`).
- 끝나기 전에 `npm run build`와 `npm run test:e2e`를 실제로 돌려 통과시켜라.
- 마지막 메시지에 구조 요약, 실행 명령, 테스트 결과, 남은 TODO를 남겨라.
