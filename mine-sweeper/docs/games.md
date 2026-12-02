# 게임 서비스 (Game Center · Play Games Services)

앱에서만 움직인다. 화면 코드는 `web/src/games.ts`, 네이티브 코드는 `mobile/plugins/games` 에 있다.
앱을 켜면 조용히 로그인해 보고, 기록이 바뀔 때마다 점수와 업적을 올린다. 타이틀에 `🏆 업적`, `📊 순위` 버튼이 생긴다.

## 스토어에 만들어야 하는 것

아래 표의 **이름(key)** 은 코드와 맞물려 있다.

- **iOS (App Store Connect > 앱 > Game Center)**: 리더보드 ID 는 `kmine_lb_<key>`, 업적 ID 는 `kmine_ach_<key>` 로 만든다. 코드는 더 고칠 것이 없다.
- **Android (Play Console > Play 게임즈 서비스)**: 만들면 Play Console 이 ID 를 정해 준다. 그 값을 `mobile/android/app/src/main/res/values/games_ids.xml` 의 `game_services_project_id`, `leaderboard_<key>`, `achievement_<key>` 에 넣는다. 비워 둔 항목은 건너뛰고, 프로젝트 ID 가 비어 있으면 버튼이 안 보인다.

### 리더보드 5개

| key | 이름 | 점수 | 차례 |
|---|---|---|---|
| `scenes` | 찾은 그림 | 깬 판 수 (정수) | 높은 순 |
| `stars` | 모은 별 | 별 수 (정수) | 높은 순 |
| `daily_streak` | 오늘의 판 연속 기록 | 가장 길게 이은 날 수 (정수) | 높은 순 |
| `free_normal_time` | 자유 판 중급 최고 기록 | 시간 | 낮은 순 |
| `free_hard_time` | 자유 판 고급 최고 기록 | 시간 | 낮은 순 |

시간 리더보드의 형식: Game Center 는 "경과 시간 - 100분의 1초까지", Play Games 는 "시간"(밀리초).

### 업적 21개

| key | 이름 | 조건 |
|---|---|---|
| `first_scene` | 첫 그림 | 판 1개를 깬다 |
| `scenes_10` | 꼬마 탐험가 | 판 10개 |
| `scenes_50` | 역사 길잡이 | 판 50개 |
| `scenes_100` | 문화 지킴이 | 판 100개 |
| `scenes_200` | 겨레의 이야기꾼 | 판 200개 |
| `scenes_all` | 우리 문화 박사 | 모든 판 |
| `figure_1` | 첫 완주 | 위인 1명의 장면을 다 찾는다 |
| `figure_3` | 세 분을 만나다 | 위인 3명 완주 |
| `figure_12` | 열두 위인 | 위인 12명 완주 |
| `figure_36` | 절반의 길 | 위인 36명 완주 |
| `figure_all` | 위인의 길 완주 | 위인 72명 완주 |
| `perfect_1` | 별 셋 | 목숨을 잃지 않고 길잡이 없이 판을 깬다 |
| `stars_100` | 별 백 개 | 별 100개 |
| `stars_300` | 별 삼백 개 | 별 300개 |
| `bonus_1` | 숨은 보물 | 숨은 판 1개를 깬다 |
| `bonus_all` | 보물 사냥꾼 | 숨은 판을 모두 깬다 |
| `daily_1` | 오늘의 판 | 오늘의 판을 처음 깬다 |
| `daily_7` | 이레 연속 | 오늘의 판을 7일 이어서 깬다 |
| `quiz_perfect` | 퀴즈 만점 | 그림 퀴즈 10문제를 다 맞힌다 |
| `coop_clear` | 함께라서 | 협동으로 판을 깬다 |
| `free_hard` | 고급 통과 | 자유 판 고급을 깬다 |

업적은 모두 한 번에 이루는 꼴(단계 없음)이다. 업적이나 리더보드를 더할 때는 `web/src/games.ts` 의 표 뒤에 덧붙이고 `games_ids.xml` 에 자리를 만든다. 이미 있는 key 는 바꾸지 않는다.

## 그 밖의 설정

- iOS: Xcode > Signing & Capabilities 에 Game Center 가 켜져 있어야 한다(`App.entitlements` 에 넣어 두었다). 서명 팀을 고르면 반영된다.
- Android: Play 게임즈 서비스에 OAuth 클라이언트(앱 서명 키의 SHA-1)를 등록해야 로그인이 된다. 시험할 계정은 테스터로 올린다.
