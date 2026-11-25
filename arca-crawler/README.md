# arca-crawler

arca.live `AI 채팅 채널`의 **에셋·모듈봇** 글과 RisuRealm 카드를 매핑해 원본 파일을 보관하고, 카드가 어떤 것인지 훑어볼 리포트와 주간 AI 추천을 만드는 개인 R&D 도구.

## 구조

```
arca 에셋·모듈봇 목록 ──▶ 글 본문 ──▶ Realm 링크 추출(없으면 같은 채널 글을 한 단계 따라감)
                                            │
Realm 최신 목록(메타데이터) ─────────────────┤
                                            ▼
                         카드 다운로드(charx/png/json) ──▶ 요약 추출 ──▶ HTML 리포트
                                                                     └▶ 주간 AI 추천
```

| 모듈 | 역할 |
| --- | --- |
| `arca.py` | 로그인된 전용 Chrome 프로필로 목록·본문 수집, Realm 카드 ID 추출 |
| `realm.py` | Realm 목록·상세(`__data.json`)와 다운로드 API |
| `card.py` | charx/png/json에서 설정·첫 메시지·로어북·에셋 요약 추출 |
| `pipeline.py` | 일일 수집 흐름 |
| `report.py` | `data/reports/index.html` 생성 |
| `recommend.py` | 최근 카드 요약을 AI CLI에 넘겨 추천 순위 저장 |

## 사이트 분석 결과 (2026-11-25 실측)

**RisuRealm** — 로그인 불필요, 단순 HTTP로 충분하다.

- 목록: `GET /__data.json?sort=latest&page=N` (페이지당 30개, SvelteKit devalue 형식). `date`는 epoch 분 단위.
- 상세: `GET /character/{id}/__data.json`. 목록의 `type`은 항상 `normal`이라 상세의 `type`(`charx`/`normal`)을 써야 한다.
- 다운로드: `GET /api/v1/download/{charx-v3|png-v3|json-v3}/{id}`. 카드 type과 맞지 않는 포맷은 403.
- 공개 최신 목록은 하루 약 9개로 arca 업로드보다 적다. 그래서 Realm 목록만으로는 부족하고 arca 글에서 링크를 따라가야 한다.

**arca.live** — 실제 브라우저와 로그인 세션이 모두 필요하다.

- 단순 HTTP 요청은 Cloudflare 챌린지로 403. 창을 띄운 실제 Chrome은 통과한다.
- 비로그인 상태에서는 목록에 공지만 보이고 게시글은 HTTP 451이다.
- 그래서 사용자가 한 번 로그인한 전용 프로필(`data/browser-profile/`)을 재사용한다. 비밀번호와 2FA는 코드가 다루지 않는다.
- 글이 Realm 링크를 직접 담지 않고 원본 글을 가리키는 경우가 있어(업데이트 공지 등) 같은 채널 글 링크를 한 단계 따라간다.

## 사용법

```bash
uv sync
uv run arca-crawler login        # 최초 1회, 또는 세션 만료 시. 뜨는 Chrome 창에서 직접 로그인
uv run arca-crawler collect      # 일일 수집(최근 2일을 겹쳐 훑는다)
uv run arca-crawler status
uv run arca-crawler recommend    # 최근 7일 카드 AI 추천
open data/reports/index.html
```

- 기본은 arca 글에 걸린 카드만 내려받는다. Realm 최신 카드까지 받으려면 `--include-realm-latest`.
- `collect`는 arca 수집에 실패하면(로그인 만료 등) 종료 코드 1을 돌려준다. 스케줄러 알림은 이 값을 본다.
- 추천 취향은 `data/preferences.md`에 자유롭게 적으면 프롬프트에 포함된다.

## 환경변수

| 이름 | 기본값 | 설명 |
| --- | --- | --- |
| `ARCA_CRAWLER_DATA` | `./data` | DB·카드·리포트·브라우저 프로필 위치. 외장하드 경로로 지정한다 |
| `ARCA_CATEGORIES` | `감정봇` | 수집할 말머리의 `category` 값(쉼표 구분). `에셋·모듈봇` 탭의 실제 값이 `감정봇`이다 |
| `ARCA_AI_CMD` | `claude -p` | 표준입력으로 프롬프트를 받는 AI CLI |

## 다른 머신(.173)으로 옮길 때

1. 저장소를 받고 `uv sync`. Google Chrome이 설치돼 있어야 한다.
2. `ARCA_CRAWLER_DATA`를 외장하드 경로로 지정한다.
3. 로그인은 둘 중 하나로 한다.
   - 화면 공유로 접속해 `uv run arca-crawler login`.
   - 또는 이미 로그인된 머신에서 쿠키만 옮긴다(프로필 폴더 자체는 키체인 암호화 때문에 복사해도 쓸 수 없다).
     ```bash
     uv run arca-crawler session-export /tmp/arca-session.json
     scp /tmp/arca-session.json user@host:/tmp/ && rm /tmp/arca-session.json
     ssh user@host 'cd <repo>/arca-crawler && uv run arca-crawler session-import /tmp/arca-session.json; rm /tmp/arca-session.json'
     ```
     `session-import`도 Chrome 창을 띄우므로 GUI 세션에서 실행해야 한다.
4. 매일 한 번 `collect`, 매주 한 번 `recommend`를 건다. 창을 띄우는 Chrome이 필요하므로 **로그인된 GUI 세션**에서 실행해야 한다(launchd LaunchAgent, 또는 해당 사용자 세션으로 붙는 Jenkins agent).

## 데이터와 커밋

`data/` 아래(카드 원본, DB, 리포트, 로그인 쿠키가 든 브라우저 프로필)는 전부 `.gitignore` 대상이다. 코드만 커밋한다.

## 한계

- 로그인을 유지하는 쿠키는 `arca.at`(발급 후 7일)이다. 하루짜리 `arca.session2`는 지워도 로그인이 유지된다(2026-11-25 실험). `arca.at`가 사용 중에 자동 연장되는지는 확인되지 않았다. `collect`가 매번 남은 일수를 출력하고 2일 미만이면 경고한다.
- Realm이 아닌 곳(다른 파일 호스트)에 올린 카드는 받지 않고 리포트의 "Realm 링크를 찾지 못한 arca 글"에 남긴다.
- 추천 카드를 RisuAI에 자동으로 넣는 단계는 아직 없다.
