# 2b QA 텔레메트리 요구사항

> 라운드2 정산 계약은 45퐁당1금화·상자40이다. 실제 정산은 반영됐으나 Combat 원장의25퐁 고정값은 코드 연결 요청이다. 실측과 차이는 [balance-r2.md](balance-r2.md)를 따른다.

2026-10-31 · 기획 → 프로그래머/QA. 노출은 **`window.__ANI_DEBUG__` 내부, 브라우저 메모리만** 사용한다. 외부 전송·자동 다운로드·계정/이메일/URL·로컬 파일 경로·저장 원문을 넣지 않는다. 기존 `getState()`와 디버그 명령은 유지하고 아래 읽기 API를 추가한다. 이 문서는 요구사항이며 구현 완료 보고가 아니다.

## API와 지원 여부

```ts
window.__ANI_DEBUG__.getTelemetry() // 분별/누적/이벤트의 복사본
window.__ANI_DEBUG__.getTelemetryCapabilities()
// { version: 1, minuteCounters: boolean, xpMultiplier: boolean,
//   soloRepeat: boolean, bonusDamageScaling: boolean, chestRewardCounts: boolean }
```

일관된 시점의 복사본을 반환하고 게임 상태를 변경하지 않는다. 미지원 필드는0으로 위장하지 말고 null 또는 capability=false로 보고한다. 결과 화면에서도 마지막 판 기록을 보존하고 다음 판 시작 시 새 기록을 만든다. 디버그 조작은 `assisted/debugActions`에 남겨 자연 플레이 표본에서 제외한다. 시드 재현 기능이 지원되면 숫자 seed, 미지원이면 null이다.

## 시계와 분 버킷

- `activeSeconds`: 모달/일시정지/숨김 탭을 제외한 시뮬레이션 dt 누계. 가속 시 게임 활동초와 timeScale을 기록한다. 벽시계로 보상 분을 계산하지 않는다.
- `stageSeconds`: 0~900에서 정지하는 스테이지 시계. `bossActiveSeconds`는 보스 등장 뒤 별도 증가한다. `phase`는 stage/boss/result다.
- 일반전 버킷은 `[0,60) … [840,900)`, minute=0~14다. **900초 스냅샷을 강제 퇴장/보스 보상보다 먼저 닫는다.** 보스전은 phase=boss와 bossMinute=0,1…로 별도 기록한다.
- 경계에서 dt를 나누거나 고정 step 발생 시각으로 귀속한다. 실패/종료 때 마지막 부분 분도 durationSeconds와 complete=false로 보존한다. 모달 중 시계·발사·피격 카운터가 증가하면 실패다.
- 원시 누적은 실수를 보존한다. 체크포인트·가속·프레임 드랍으로 누계를 리셋하지 않는다.

## 판 메타데이터

`version, balanceRevision:'2b', seed, characterId, difficultyId, metaUpgradeLevels, stageId, assisted, timeScale, phase, activeSeconds, stageSeconds, bossActiveSeconds, capabilities, minutes[], totals, events[], result`를 반환한다. id는 게임 콘텐츠 id만 사용하고 사용자/계정/장치 식별자는 만들지 않는다.

각 분 행은 `phase, minute, startSeconds, durationSeconds, complete, counters, endState`를 가진다. 아래 카운터는 **분 내 증분**이며 totals에도 같은 키의 누계를 제공한다. level 같은 종료 스냅샷은 합산하지 않는다.

## 필수 분당 카운터

| 그룹 | 필드 예시 | 측정 의미 |
| --- | --- | --- |
| 스폰 | `spawn.attempted/actual/blocked`, `byReason/byEnemyId/byRole` | 성공과 풀 실패 분리. reason=timer/minimumTopUp/event/boss/debug |
| 처치·퇴장 | `pops.total/byEnemyId/byRole`, `despawns.bossTransition/offscreen/other` | HP 소진 퐁과 보상 없는 퇴장 분리.15분 엘리트 자동 정산은 transitionReward로 분리 |
| 생성 XP | `xp.rawGenerated`, `bySource.normal/elite/transition/bossResultOnly` | 실제 생성·병합·예약된 원시 값. 보스 결과 전용 값은 바닥 원장에서 제외 |
| 흡수 XP | `xp.rawAbsorbed/modifiedAbsorbed/skipGranted/debugGranted` | 성장×난이도 적용 전후 분리. 마지막 성장 계수로 소급 계산하지 않음 |
| 레벨·선택 | `levels.gained`, `choices.presented/accepted/rerolled/skipped/banished`, `fourthCardRolls/fourthCardHits` | 종료 레벨은 endState. 후보 부족과 네 번째 추첨 성공 분리 |
| 금화 | `coins.earned`와 출처별 원장 | 아래 정의. 획득 총액과 실제 저장 지급 분리 |
| 무기 피해 | `weapons[slotId].effectiveDamage/hits/emissions/pops/activeSeconds` | 원본 슬롯별, 진화 전후별, 일반/엘리트/보스별 집계 |
| 피격 | `player.hitsTaken/damageTaken/contactAttempts/invulnerabilityBlocked/revivals` | HP가 실제 감소한 횟수와 접촉 시도·무적 차단 분리 |
| 회복 | `healing.regen/pickup/chest/levelChoice/revive`, `overheal` | 유효 회복과 넘친 회복 분리 |
| 상자 | `chests.spawned/collected/opened/rewardCounts/evolutions` | 생성·수집·개봉과 추가 보상 칸·진화 수 구분 |

스폰 이유는 중복 집계하지 않는다. `baseCount=round(batch×spawnMultiplier)`, `extra=max(0,목표부족−baseCount)`로 기여를 나누고24/풀 상한이 적용된 실제 성공 수만 배분한다. 각 reason/role의 합은 actual과 같아야 한다. 재활용 generation은 중복 방지에 사용하고 전체 개체의 좌표 이력을 내보낼 필요는 없다.

## 분 종료 스냅샷

`level, xpInLevel, requiredXp, pendingChoices, hp, maxHp, minHpThisMinute, secondsBelow35Percent, coinsEarnedSoFar, weapons[{id,level,evolved}], passives, stats, enemyAlive/peakAlive, projectilesAlive/peakAlive, rawXpOnGround, rawXpPendingSpawn, pickupCoinsOnGround, chestStored, chestOnGround`를 요구한다.

레벨은 modifiedAbsorbed+skipGranted+debugGranted와 경계식으로 교차 확인한다. FPS는 벽시계 프레임 통계로 fpsAverage/frameMsP95를 별도 기록한다. poolMiss·성능값은 단위를 표시하며 미지원이면 null이다.

## 금화 출처 원장

| 필드 | 가산 기준 |
| --- | --- |
| `pickupBase` | 수집 묶음 수×coinValue3 |
| `pickupGreedBonus` | 수집당 기본 가치×greedBonus의 실수 누적 |
| `activeMinutes` | 완료한 일반전 분마다16, 최대240 |
| `popMilestones` | 누적45퐁 경계(`economy.popsPerCoin` 사용)를 넘을 때1. 분별 floor(그 분 퐁수/45) 금지 |
| `chest` | 상자 개봉 완료당40. 칸 수와 독립 |
| `levelChoice` | 후보 고갈 금화 카드당5 |
| `clear` | 보스 실제 처치 후150, 한 번 |
| `pickupRounding` | 결과 floor 적용의 음수 차이 |
| `persistedDelta` | 체크포인트/결과에서 잔액에 실제 추가한 금액. 획득 합계에 재합산 금지 |

이번 판 정산액은 `floor(pickupBase+pickupGreedBonus)+activeMinutes+popMilestones+chest+levelChoice+clear`다. 상점 구매/환불·캐릭터 구매는 판 수입에서 제외한다. result.awardedThisRun과 persistedDelta 누계는 같아야 한다. 기존 잔액을0으로 바꾸지 않고 판 수입만 비교한다.

## 피해·피격 규칙

- 유효 피해는 `min(적용 직전 잔여HP,양수 피해)`다. overkill은 별도 선택 통계다. 연쇄 반복은 실제 적용된 각 타격을 세고 soloRepeatHits로 분리한다.
- 슬롯 합계와 base/evolved 하위 행을 동시에 총합에 더하지 않는다. pickup/debug는 별도 source다. 보스 DPS 분모는 보스전 중 장착 활동초, 전체 DPS는 장착 이후 활동초이며 모달은 제외한다.
- 무기+픽업+디버그 피해 합은 Combat의 전체 유효 피해와 같아야 한다. 강제 퇴장에는 가짜 피해를 넣지 않고 지속형 잠금으로 거절된 타격은 hits에서 제외한다.
- 공통0.7초 잠금 안의 중복 접촉을 실제 피격으로 세지 않는다. 방어 적용 후 HP 손실을 damageTaken으로 센다. 강제 HP 변경은 assisted로 분리한다.

## 이벤트와 보존식

`firstXp, firstLevelUp, eliteSpawn, elitePop, chestSpawn, chestCollect, chestOpen, chestRewardRoll, materialReady, reservedOffer, reservedAccept, evolution, bossSpawn, bossDefeat, revive, result, checkpoint`를 활동초와 함께 기록한다. 콘텐츠 id·단계·추첨 시 luck/확률/보상 칸 수 등 통계 수치만 담는다. 카드 추첨 성공과 실제4장 표시는 분리한다. 네 번째 카드 자격이 없는 경우는 추첨 시도 분모에서 제외한다.

`rawGeneratedForGround = rawAbsorbed + rawXpOnGround + rawXpPendingSpawn + explicitRawXpLost`가 성립해야 한다. 정상 손실 목표는0이며 병합/풀 포화로 XP가 사라지면 실패다. 보스 결과 전용 XP는 왼쪽에서 제외한다. modifiedXP+스킵/디버그 XP는 현재 레벨까지의 경계 누적+잔여 XP와 같아야 한다.

상자/진화 시각은 해당 이벤트의 첫 발생으로 계산한다. 상세 이벤트는 판당2,048건으로 제한하고 잘리면 eventsTruncated를 표시한다. 필수 누계와 분 행은 보존한다. 모든 타격을 건별 배열로 남기지 말고 분별로 합산한다.

## QA 비교

[2b 목표 표](balance-notes.md#2b-보정-및-qa-목표)와 비교한다. 자연 플레이와 디버그 장비 스냅샷, 난이도, 메타 수준, 성장 계수별로 분리한다. 시드가 지원되면 난이도를 짝지어 비교하고 미지원이면 표본 수와 분포를 명시한다. 보스 시간 점프/무적 판은 구조 검사에만 쓰고 첫 판 성공률의 증거로 쓰지 않는다.

현재 Debug에는 상태·누적 kills/rawXp/statistics 일부가 있다. 분별 기록·출처 원장·지원 플래그·피격 카운터가 모두 구현되었다고 가정하지 않는다. 최소 느긋하게20판/보통10판의 분별 중앙값과 첫 진화10분 이내 비율, 출처 합계, 대표3빌드 보스 TTK를 확인한다.
