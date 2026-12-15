# arca-crawler

arca.live `AI 채팅 채널`의 **에셋·모듈봇** 글과 RisuRealm 카드를 매핑해 원본 파일을 보관하고, 카드가 어떤 것인지 훑어볼 리포트와 주간 AI 추천을 만드는 개인 R&D 도구.

## 구조

### 전체 흐름

```mermaid
flowchart LR
    subgraph SRC["바깥 사이트"]
        ARCA["arca.live<br/>에셋·모듈봇 글"]
        REALM["RisuRealm<br/>카드 파일"]
    end

    subgraph M173[".173 Mac (PM2)"]
        SCHED["arca-scheduler<br/>매일 07:30 수집<br/>월요일 08:30 추천"]
        CHROME["전용 Chrome 프로필<br/>(로그인 세션)"]
        DATA[("외장하드 데이터<br/>SQLite · 카드 · 홍보글 이미지")]
        AI["AI CLI<br/>주간 추천 3~5개"]
        WEB["arca-catalog<br/>카탈로그 웹 :5120"]
        RISU["RisuAI :6001"]
    end

    SLACK["Slack 알림"]
    USER(["사용자"])

    SCHED --> CHROME --> ARCA
    ARCA -- "글 본문의 Realm 링크" --> SCHED
    SCHED -- "카드 다운로드" --> REALM
    SCHED --> DATA
    DATA --> AI --> DATA
    DATA --> WEB
    WEB -- "Risu에 올리기 (#import=)" --> RISU
    SCHED -- "로그인 만료 임박 · 수집 실패 · 추천 결과" --> SLACK
    USER -- "내부망 / Cloudflare Tunnel" --> WEB
```

### 매일 수집 한 번

```mermaid
flowchart TD
    A["07:30 collect 시작"] --> B["arca 목록에서 최근 2일 글 읽기"]
    B --> C{"글에 Realm 링크가 있나"}
    C -- "있음" --> E["카드 ID 매핑"]
    C -- "없음" --> D["같은 채널 글을 한 단계 따라감"]
    D -- "찾음" --> E
    D -- "못 찾음" --> F["'링크 없는 글' 탭에 남김"]
    E --> G["Realm에서 charx / png / json 다운로드"]
    G --> H["요약 추출 · 홍보글 이미지 저장"]
    H --> I["과거 보충: 계획의 다음 이틀 구간 수집"]
    I --> J{"arca 로그인 2일 이내 만료?"}
    J -- "예" --> K["Slack 알림"]
    J -- "아니오" --> L["끝"]
    K --> L
```

### 카탈로그 접속 판정

```mermaid
flowchart TD
    R["요청"] --> T{"Cloudflare Tunnel을<br/>거쳤나 (Cf 헤더)"}
    T -- "아니오" --> P{"보낸 곳이 이 머신 또는<br/>내부망(사설 IP)인가"}
    P -- "예" --> OK["허용"]
    P -- "아니오" --> NO["403"]
    T -- "예" --> B{"접속 IP가 통과 목록에 있나<br/>(Access Bypass + web_bypass_ips)"}
    B -- "예" --> OK
    B -- "아니오" --> G["Access: Google 로그인"]
    G --> E{"이메일이 허용 목록에 있나<br/>(Access Allow + web_allowed_email)"}
    E -- "예" --> OK
    E -- "아니오" --> NO
```

통과 IP와 허용 이메일은 Cloudflare Access와 카탈로그 서버가 각각 한 번씩 확인한다.

| 모듈 | 역할 |
| --- | --- |
| `arca.py` | 로그인된 전용 Chrome 프로필로 목록·본문 수집, Realm 카드 ID 추출 |
| `realm.py` | Realm 목록·상세(`__data.json`)와 다운로드 API |
| `card.py` | charx/png/json에서 설정·첫 메시지·로어북·에셋 요약 추출 |
| `pipeline.py` | 일일 수집 흐름 |
| `report.py` | `data/reports/index.html` 생성 |
| `recommend.py` | 최근 카드 요약을 AI CLI에 넘겨 추천 순위 저장 |
| `web.py` | 카탈로그 웹 서버와 접속 판정 |
| `risu.py` | 고른 카드를 RisuAI에 올리기 |
| `scheduler.py` | PM2 아래에서 일일 수집·주간 추천 실행 |
| `notify.py` | Slack 알림 |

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

- 매일 조금씩 과거를 따라잡으려면 `backfill-plan --from-date 2026-11-03 --to-date 2026-11-23 --step 2`. 이후 매일 `collect`가 최근분을 받은 뒤 그 계획의 다음 구간을 받고, 성공했을 때만 다음으로 넘어간다.
- 과거 날짜를 보충하려면 `collect --from-date 2026-11-01 --to-date 2026-11-02`(KST, 양 끝 포함).
- 기본은 arca 글에 걸린 카드만 내려받는다. Realm 최신 카드까지 받으려면 `--include-realm-latest`.
- `collect`는 arca 수집에 실패하면(로그인 만료 등) 종료 코드 1을 돌려준다. 스케줄러 알림은 이 값을 본다.
- 추천 취향은 `data/preferences.md`에 자유롭게 적으면 프롬프트에 포함된다.

## 환경변수

| 이름 | 기본값 | 설명 |
| --- | --- | --- |
| `ARCA_CRAWLER_DATA` | `./data` | DB·카드·리포트·브라우저 프로필 위치. 외장하드 경로로 지정한다 |
| `ARCA_CATEGORIES` | `감정봇` | 수집할 말머리의 `category` 값(쉼표 구분). `에셋·모듈봇` 탭의 실제 값이 `감정봇`이다 |
| `ARCA_AI_CMD` | `claude -p` | 표준입력으로 프롬프트를 받는 AI CLI |

같은 값들을 데이터 폴더의 `settings.json`에 적어도 된다(환경변수가 우선).

## 카탈로그 웹

```bash
uv run arca-crawler serve        # http://127.0.0.1:5120
```

- 보관한 카드 전체를 날짜별로 보여주고, 상세에서 내장 에셋 전부와 arca 홍보글(본문·이미지)을 설치 없이 볼 수 있다.
- 이번 주 추천, 즐겨찾기(☆), "Risu에 올리기"를 제공한다.
- "추천" 탭은 지난 주까지의 주간 추천을 최신 주부터 보여 준다(처음 8주, "이전 주 더 보기"로 8주씩). 카드 상세에는 그 카드가 추천된 모든 주의 순위와 이유가 나온다. 데이터는 `GET /api/recommendations`.
- 폭 760px 이하(모바일)에서는 아래로 스크롤하면 헤더가 위로 숨고 위로 올리면 다시 나온다. 탭 줄은 가로로 넘겨 본다.
- 동그라미 **N**은 그 카드의 이미지에 NovelAI 생성 정보(프롬프트·설정)가 남아 있다는 표시다. 초록색으로 채운 N은 이미지의 절반 이상, 테두리만 초록인 옅은 N은 절반 미만에 있다는 뜻이고 마우스를 올리면 장수가 나온다. NovelAI가 알파 채널 최하위 비트에 심는 표식(`stealth_pngcomp`)을 카드의 모든 에셋 이미지에서 확인한다(장당 수 ms). 새 카드는 수집 때 자동으로 검사하고, 다시 돌리려면 `arca-crawler nai-scan --rescan`. 이미지 디코딩에 Pillow를 쓴다(표준 라이브러리로는 WebP를 풀 수 없다).
- 기본은 `127.0.0.1`에만 붙는다. `settings.json`의 `web_host`를 `0.0.0.0`으로 두면 내부망에서도 열린다(.173은 `http://192.168.50.173:5120`). 터널을 거치지 않은 요청은 사설 IP에서 온 것만 받고 로그인은 없다. 외부 공개는 Cloudflare Tunnel + Access가 맡는다.
- 터널을 거쳐 온 요청은 Access가 붙인 이메일이 `settings.json`의 `web_allowed_email`(쉼표로 여러 개)에 있을 때만 받는다. 값이 비어 있으면 외부 요청은 전부 403이다.
- `web_bypass_ips`(쉼표로 구분한 공인 IP/CIDR)에서 온 터널 요청은 로그인 없이 받는다. Access의 Bypass 정책과 같은 목록을 넣는다.

## RisuAI에 올리기

RisuAI의 `#import=<URL>` 진입점으로 카탈로그 서버의 원본 파일을 가져오게 한다. Risu 저장 파일을 직접 고치지 않는다.

```bash
uv run arca-crawler risu-login               # 최초 1회: 뜨는 창에서 Risu 비밀번호를 직접 입력
uv run arca-crawler risu-upload --favorites  # 아직 안 올린 즐겨찾기를 모두 올린다
```

- 웹의 "Risu에 올리기" 버튼도 같은 동작을 한다.
- charx·png만 가능하다. 같은 카드를 두 번 올리지 않도록 올린 카드는 기록한다.
- 올리는 동안 다른 브라우저에서 Risu를 열어 두었다면 올린 뒤 새로고침한다. Risu는 열려 있는 탭이 가진 상태로 저장을 덮어쓸 수 있다.

## Slack 알림

Incoming Webhook 주소를 데이터 폴더의 `slack-webhook-url` 파일(권한 600)에 넣는다. Git에 넣지 않는다.

```bash
uv run arca-crawler notify-test
```

보내는 알림: arca 로그인 만료 2일 이내(매일 수집 때 확인), 수집 실패, 주간 추천 결과.

## .173 운영

| 항목 | 값 |
| --- | --- |
| 코드 | `/Volumes/sn850x/git/creative-plate/arca-crawler` |
| 데이터 | `/Volumes/sn850x/arca-crawler-data` (Git 밖) |
| 머신 설정 | 데이터 폴더의 `settings.json` (`ai_command`, `risu_url`, `public_url`, `web_allowed_email`, `web_bypass_ips`) |
| 카탈로그 | PM2 `arca-catalog`, 내부망 `http://192.168.50.173:5120`, 외부는 터널 호스트 |
| 스케줄러 | PM2 `arca-scheduler`: 매일 07:30 수집, 월요일 08:30 추천(시각을 놓치면 켜진 뒤 따라잡는다) |
| 로그 | `pm2 logs arca-scheduler`, `pm2 logs arca-catalog` |

설치·업데이트:

```bash
cd /Volumes/sn850x/git/creative-plate && git pull --ff-only
cd arca-crawler && ~/.local/bin/uv sync
pm2 startOrRestart deploy/ecosystem.config.cjs && pm2 save
```

- 수집을 launchd로 돌리면 외장 볼륨 접근 제한에 걸려 시작 단계에서 멈춘다. 그래서 스케줄도 PM2 아래에서 돌린다.
- ssh 세션에서는 키체인을 읽지 못해 `git pull`(GitHub 자격)과 `claude` CLI가 동작하지 않는다. 화면의 터미널에서 pull하거나 다른 머신에서 `git bundle`로 넘긴다. 추천 AI는 그래서 `codex exec`를 쓴다.
- .173은 공인 IP가 달라 arca 접속 때 Cloudflare 대기 화면이 몇 초 뜬다. 창을 띄운 Chrome이 자동으로 통과한다.
- arca 로그인 갱신은 화면에서 `arca-crawler login`을 하거나, 다른 머신에서 쿠키를 옮긴다(프로필 폴더 자체는 키체인 암호화 때문에 복사해도 쓸 수 없다).
- 만료 전에 미리 갱신할 때는 `login --fresh`를 쓴다. 아직 로그인된 프로필은 로그인 화면을 건너뛰어 토큰이 새로 발급되지 않기 때문에, 이 프로필의 arca 쿠키를 지우고 다시 로그인하게 한다. 평소 쓰는 브라우저에서 로그인하는 것은 수집기 프로필에 반영되지 않는다.
  ```bash
  uv run arca-crawler login --fresh && uv run arca-crawler session-export /tmp/arca-session.json   # 로그인할 머신
  scp /tmp/arca-session.json izowooi@192.168.50.173:/tmp/ && rm /tmp/arca-session.json
  ssh izowooi@192.168.50.173 'cd /Volumes/sn850x/git/creative-plate/arca-crawler && ARCA_CRAWLER_DATA=/Volumes/sn850x/arca-crawler-data .venv/bin/python -m arca_crawler.cli session-import /tmp/arca-session.json; rm /tmp/arca-session.json'
  ```

### Cloudflare Tunnel + Access

.173에 로그인된 `cf` CLI(`access:write` 권한)로 설정했다. 터널은 대시보드 관리형(`open`)이고, 다른 서비스와 같은 관례(`<이름>.<도메인>`, Google 로그인, 소유자 이메일만 Allow)를 따른다.

순서가 중요하다. **Access 애플리케이션을 먼저 만들고** 그 다음 터널과 DNS를 붙인다.

1. `cf zero-trust access applications create --body '{...}'` — self_hosted, 정책은 소유자 이메일 Allow 하나.
2. `cf tunnels config get <tunnel-id>`로 현재 설정을 받아 ingress의 catch-all 앞에 `http://127.0.0.1:5120` 규칙을 추가한 뒤 `cf tunnels config update`. 이 API는 설정 전체를 교체하므로 기존 규칙을 그대로 실어 보낸다. 변경 전 설정은 `~/Library/Application Support/arca-crawler/tunnel-config-backup-*.json`에 있다.
3. `cf dns records create --zone <도메인>` — `<tunnel-id>.cfargotunnel.com`을 가리키는 proxied CNAME.
4. 데이터 폴더 `settings.json`의 `web_allowed_email`과 `public_url`을 채우고 `pm2 restart arca-catalog`.

특정 공인 IP를 로그인 없이 통과시키려면 Access에 Bypass 정책(include: ip)을 추가하고 **같은 IP를 `web_bypass_ips`에도** 넣는다. Bypass로 들어온 요청에는 Access 이메일 헤더가 없어, 서버 쪽 목록에 없으면 403이다.

## 데이터와 커밋

`data/` 아래(카드 원본, DB, 리포트, 로그인 쿠키가 든 브라우저 프로필)는 전부 `.gitignore` 대상이다. 코드만 커밋한다.

## 한계

- 로그인을 유지하는 쿠키는 `arca.at`(발급 후 7일)이다. 하루짜리 `arca.session2`는 지워도 로그인이 유지된다(2026-11-25 실험). `arca.at`가 사용 중에 자동 연장되는지는 확인되지 않았다. `collect`가 매번 남은 일수를 출력하고 2일 미만이면 경고한다.
- Realm이 아닌 곳(다른 파일 호스트)에 올린 카드는 받지 않고 리포트의 "Realm 링크를 찾지 못한 arca 글"에 남긴다.
- RisuAI 올리기는 임시 RisuAI 인스턴스(2026.10.295)에서 검증했다. RisuAI가 `#import=` 진입점을 바꾸면 동작하지 않는다.
