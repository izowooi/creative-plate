# 지표 (GameAnalytics)

`web/src/track.ts` 가 보낸다. 웹과 앱이 같은 코드라 같은 이벤트가 나간다. 어디서 켰는지는 맞춤 구분 01(`web`, `ios`, `android`)로 가른다.
개발 서버(`npm run dev`)에서는 보내지 않고 브라우저 콘솔에 `[track]` 으로 찍힌다.

## 첫 방문 퍼널 (design event `funnel:NN_이름`)

한 사람이 단계마다 한 번만 보낸다. 퍼널을 심기 전부터 하던 사람은 빠진다. 단계는 뒤에만 덧붙인다.

| 이벤트 | 뜻 |
|---|---|
| `funnel:01_boot` | 앱을 켰다 |
| `funnel:02_title` | 로딩이 끝나 타이틀을 봤다 |
| `funnel:03_play_tap` | 타이틀에서 놀이 버튼을 눌렀다 |
| `funnel:04_map` | 위인의 지도를 봤다 |
| `funnel:05_stage1_start` | 첫 판에 들어갔다 |
| `funnel:06_first_open` | 처음으로 칸을 열었다 |
| `funnel:07_stage1_clear` | 첫 판을 깼다 |
| `funnel:08_stage2_start` · `09_stage2_clear` | 둘째 판 |
| `funnel:10_stage3_start` · `11_stage3_clear` | 셋째 판 |
| `funnel:12_figure1_done` | 위인 한 명의 장면을 다 찾았다 |
| `funnel:13_figure2_start` · `14_figure2_done` | 둘째 위인 |
| `funnel:15_figure3_done` | 셋째 위인 |
| `funnel:16_scenes_25` · `17_scenes_50` · `18_scenes_100` | 찾은 판 수 |

## 판마다의 퍼널 (progression event)

`지역 : 그림 : 판` 세 마디로 Start / Complete(점수 = 별 수) / Fail 이 나간다. 예: `sejong:sejong_s1:r1_6x9`.
지역은 위인 이름, `daily`, `free_easy|normal|hard` 이다. 같은 판을 몇 번째 시도하는지는 GameAnalytics 가 센다.

## 판의 내용 (design event)

| 이벤트 | 값 | 뜻 |
|---|---|---|
| `stage:clear_seconds:WxH` · `stage:fail_seconds:WxH` | 초 | 걸린 시간 |
| `stage:clear_moves:WxH` · `stage:fail_moves:WxH` | 횟수 | 칸을 누른 횟수 |
| `stage:guide_on\|off:clear\|fail:갈래` | | 길잡이를 켰는지와 결과 |
| `stage:stars_N:갈래:WxH` | | 받은 별 |
| `stage:hearts_lost:갈래:WxH` | 개 | 깼을 때 잃은 목숨 |
| `stage:fail_progress:갈래:WxH` | % | 졌을 때 밝혀낸 넓이 |
| `stage:quit:갈래:WxH` | % | 하다 말고 나갔을 때 밝혀낸 넓이 |
| `stage:quit_moves:갈래` | 횟수 | 나가기 전에 누른 횟수 |
| `quit:지역:그림:판` | % | 여정의 어느 판에서 나갔는지 |
| `stage:replay_clear:N` | | 이미 깬 판을 다시 깼다(별 N) |
| `progress:scenes` | 개 | 새 판을 깰 때마다의 누적 판 수 |

갈래는 `journey`, `daily`, `free`, `coop` 이다.

## 화면과 버튼

| 이벤트 | 뜻 |
|---|---|
| `screen:이름` | 화면이 바뀔 때마다 (`title`, `world`, `map`, `game`, `quiz`, `lobby`, `coop-entry`, `collection`) |
| `menu:tap:이름` | 타이틀 버튼 (`adventure`, `continue`, `world`, `daily`, `daily_locked`, `daily_again`, `free`, `quiz`, `coop`, `collection`, `achievements`, `leaderboards`) |
| `result:tap:이름` | 결과 창 버튼 (`next`, `retry`, `again`, `try_three_stars`, `map`, `map_after_fail`, `world`, `find_bonus`, …) |
| `map:tap:play\|found\|locked\|bonus\|bonus_locked` | 지도에서 누른 자리 |
| `travel:move\|hop_unfinished:위인` | 다른 위인으로 옮김 |
| `region:complete:위인` · `bonus:unlock:위인` | 완주, 숨은 판 열림 |
| `region:story:위인` | 위인 이야기를 열어 봄 |
| `ui:open:help` · `ui:open:collection` · `collection:tap:found\|hidden` | 도움말, 도감 |
| `setting:sound\|music:on\|off` · `setting:guide:on\|off:in_game` | 설정 |
| `boot:seconds` · `boot:state:new\|returning` | 로딩 시간, 처음인지 |

## 오늘의 판 · 자유 판 · 퀴즈 · 협동

| 이벤트 | 뜻 |
|---|---|
| `daily:clear` · `daily:clear_again` | 값은 연속 일수 |
| `free:best:난이도` | 새 최고 기록(초) |
| `quiz:start` · `quiz:answer:right\|wrong:portrait\|scene\|bonus` · `quiz:quit`(몇 번째 문제) · `quiz:finish`(점수) · `quiz:best` | 퀴즈 |
| `coop:create_tap` → `coop:create` / `coop:create_fail` | 방 만들기 |
| `coop:join_tap` → `coop:join` / `coop:join_error:full\|missing` · `coop:join_bad_code` · `coop:open:link` | 방 들어가기 |
| `coop:invite` · `coop:round_start:Np` · `coop:clear\|fail:Np`(초) · `coop:clear\|fail_progress:WxH` · `coop:again` · `coop:disconnect:단계` | 협동 진행 |

## 업적과 게임 서비스

| 이벤트 | 뜻 |
|---|---|
| `achievement:unlock:이름` | 업적을 이뤘다(웹에서도 나간다). 이름은 `docs/games.md` |
| `games:signin_auto\|tap:ok\|fail\|off` | Game Center / Play Games 로그인. `off` 는 스토어 설정이 아직 없는 앱 |
| `games:open:achievements\|leaderboards` | 업적·순위 화면을 열었다 |
