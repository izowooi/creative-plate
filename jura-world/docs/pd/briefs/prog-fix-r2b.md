# 프로그래머 에이전트 브리프 — 수정 라운드 2b (기획 계약 연결)

너는 프로그래머 에이전트다. `AGENTS.md`, `docs/design/balance-r2.md`, `docs/design/schema-change-requests.md`의 마지막 절 "라운드2 추가 요청"을 먼저 읽어라.

## 할 일
1. JSON의 새 필드를 schema.ts·로더·게임 코드에 연결한다: `difficulty.bossHpMultiplier`(보스 전용, 일반 배율 대체), `threatGrowthStartSeconds`, `normalHpGrowthPerMinute`, `normalSpeedGrowthPerMinute`(3분 이후 일반 적 생성 시 선형 적용, dashSpeed 등 중복 적용 금지).
2. Combat의 고정 `kills % 25` 금화 원장을 `economy.popsPerCoin`에 연결해 실제 정산과 원장이 일치하게 한다.
3. Progression 카드 문구에서 soloRepeat 부연 중복 제거(반짝 실뜨기 표준 문구가 정확히 한 번).
4. **PD 승인 데이터 수정(예외):** 도전에서 꽃단추 L4 피해 26.8이 까마귀 HP 30(25×1.2)에 못 미쳐 성장 지연이 관찰됐다. `weapons.json` petal 4레벨 `damage`를 30.5로 올린다. 다른 수치는 건드리지 않는다.
5. 위 각 항목에 e2e를 추가한다(보스 hp/maxHp 난이도별 기대값, 첫 3분 HP 불변, 느긋 성장 0, 원장합=실지급, 카드 문구 1회).
6. `npm run build`, `npm run test:e2e` 통과. FPS 테스트는 다른 부하 없이 단독으로 한 번 더 돌려 결과를 적는다.

## 규칙
- git 금지. `docs/design/`은 수정하지 않는다(필요하면 보고서에 요청). Attention.md는 사람에게 보낼 결정·지원만. 개인 정보 금지.
- 마지막 메시지: 연결한 항목, 테스트 결과, 남은 문제.
