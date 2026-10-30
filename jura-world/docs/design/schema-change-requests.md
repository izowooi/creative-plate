# 2단계 스키마·구현 연결 요청

> 2026-10-31 · 애니팡 서바이버 / 팡팡 소풍 들판. 현재 JSON과 PD 결정에 맞춘 구현 계약이다. 기존 2b 미연결 설명은 과거 인계 이력이다. 현재 라운드2의 확인 결과와 추가 연결 요청은 이 문서 마지막 절 및 [balance-r2.md](balance-r2.md)를 우선한다.

2026-10-31 · 기획 → 프로그래머. 기존 2b 인계는 문서 작업이었다. 라운드2에서는 `src/data/*.json`과 `docs/design/`를 갱신하고 실측했으며 schema.ts·로더·게임 코드는 수정하지 않았다. 아래 계약과 현재 구현 완료 여부는 별개이며 필수 필드·기존 enum은 유지한다.

## 우선순위와 단위

P0: 데이터 로드·조건 해금·난이도·스마트 카드·상자·15분 보스 종료·스탯 적용. P1: 고유 AI·상점·도감/통계·저장 연결. 실제 배포 전에는 GDD에 명시한 기능 모두 완료해야 한다. P0/P1은 구현 순서이며 P1 기능이 기획에서 제외된다는 뜻이 아니다.

- 현재 실행 코드 기준 `Wave.interval`, 무기 `cooldown/duration`은 **초**다. 분석의 implementation-notes에서 제안한 웨이브 ms 표기는 이 엔진에 적용하지 않는다. JSON의 `1.5`는 1.5초다.
- 이벤트 `at`는 판 시작부터 **절대 초**, `minute`는 분. 이벤트를 보유한 행의 구간 안에 둔다. 15분 행은 종료 국면을 표현한다.
- 거리/반경/range는 px, 적·투사체 speed는 px/s, orbit speed만 rad/s. area는 면적 계수이며 반경에는 sqrt(area)를 곱한다.
- WeaponLevel과 PassiveData.levels 및 upgrades.levels는 모두 **해당 레벨의 총효과 스냅샷**이다. 이전 행을 누적 적용하지 않는다.
- `(base+Σadd)×Πmultiply` 유지. 성장/행운/범위/속도/지속/쿨다운 기본계수는1. 음수 add.cooldown은 허용한다. 탐욕과 선택 자원을 기존 Stats 키에 억지로 넣지 않는다.

## 파일별 선택 필드

| 파일 / 필드 | 요청 타입 | 의미·미지정 기본값 |
| --- | --- | --- |
| characters[].trait / quote | `string?` / `string?` | 선택 화면 특성·대사; 없으면 비표시 |
| characters[].unlock | `UnlockCondition?` | 없으면 이전 버전 호환 기본 해금; 새 데이터에서는 애니만 default |
| passives[].description | `string?` | 카드/도감의 총효과 안내 |
| weapons[].description | `string?` | 자동 발사 패턴 설명 |
| weapons[].scaling | `ScalingFlags?` | `amount,area,duration,projectileSpeed,cooldown` 각 boolean; 없으면 레거시 전역 적용 |
| weapons[].hitIntervalSeconds | `number?` | 지속형의 같은 무기 슬롯·같은 적의 재적중 간격, 기본0.4초 |
| weapons[].evolution.id | `string?` | 진화 도감/아트/저장용 독립 id; 원본 슬롯 id는 유지 |
| weapons[].evolution.description | `string?` | 패턴 변화 설명 |
| weapons[].evolution.minSeconds | `number?` | 개봉 시각 기준 최저 진화 시간, 기본0; 현재 데이터는300 |
| weapons[].evolution.scaling | `ScalingFlags?` | 진화 패턴의 보정 플래그; 기본은 진화 패턴에서 추론 |
| enemies[].appearance | `string?` | 외형·도감·아트 요청 설명 |
| enemies[].role | `'normal' \| 'elite' \| 'boss'?` | 기본 normal. 일반 추첨과 이벤트 풀 분리, 상자/클리어 판정에 사용 |
| enemies[].firstAppearsSeconds | `number?` | 도감 안내용; 실제 스폰은 waves가 결정 |
| enemies[].behavior | `'chase' \| 'pause_step' \| 'sway_chase' \| 'dash_pause' \| 'boss_picnic'?` | 미지원 시 chase로 실행하며 미구현 표시 |
| enemies[].behaviorParams | `BehaviorParams?` | 아래 행동별 수치, 역할에 따라 존재 |
| waves[].stopNormalSpawns | `boolean?` | 기본false; minute15는true. weights를 검사하기 전에 스폰 정지 |

waves.weights는 모든 일반 적 id를 포함하고 미등장 종은0으로 둔다. 이는 서로 다른 키를 가진 JSON 행의 TypeScript 추론이 optional undefined를 만들지 않게 하며, 가중치0은 추첨에서 제외해야 한다.

config는 공통 수치와 baseStats를 담고, 난이도·선택 자원·스테이지별 계약은 **stages[].rules**에 있다. 과거 인계에서 확인한 config 확장 객체 검증 제약과 별개로 현재 데이터 위치를 그대로 지원한다. 이번에는 validator를 실행하거나 변경하지 않았다.

### 해금 계약

```ts
// 요청 설계 예시이며 schema.ts를 수정한 내용이 아니다.
type UnlockCondition =
  | { kind: 'default' }
  | { kind: 'purchase'; coins: number }
  | { kind: 'achievement'; event: 'surviveSeconds' | 'enemiesPopped' | 'reachLevel' | 'evolveWeapon';
      scope: 'run' | 'lifetime'; threshold: number; targetId?: string };
type ScalingFlags = Record<'amount' | 'area' | 'duration' | 'projectileSpeed' | 'cooldown', boolean>;
```

구매 해금은 잔액 확인과 차감을 한 번에 저장한다. 업적은 달성 즉시 무료 해금하며 재화 차감 없음. `evolveWeapon.targetId`는 **원본 무기 id**다(lucy→petal). 선택 화면은 잠긴 캐릭터를 표시하되 출발을 막는다. 첫 판 120초와 누적100퐁으로 몽이/블루를 얻는다. 기존 모든 친구 선택 가능 테스트는 잠김 상태를 반영하도록 갱신해야 한다.

### 패턴 스탯 적용 — P0

scaling은 기본/진화 각각의 패턴으로 결정한다. amount=false이면 전역 추가 개수를 더하지 않는다. area=false면 radius/range를 보정하지 않는다. duration=false면 기본 수명 유지. projectileSpeed=false면 base speed 유지. cooldown=true는 전 무기 공통이다. 수치 0인 chain의 speed를 이용해 별도 애니메이션 시간을 추론하지 않는다.

전역 amount 일괄 적용과 orbit/aura 수명 덮어쓰기는 과거 인계에서 발견한 차이다. 현재 구현 여부와 별개로 다음 계약을 적용한다.

1. orbit: `life = duration × 최종지속`, 다음 배치까지의 주기는 `life + cooldown × 최종쿨다운`이다. 유효시간 동안 돌고 쉬는 시간 뒤 다시 배치하므로 지속 증가가 가동률을 높인다. 같은 슬롯의 구체 중첩 금지. 새 배치도 같은 대상 재적중 잠금을 공유한다.
2. aura: 재설치 시 기존 원을 교체하고 다음 간격까지 이어지게 한다. 전역 amount와 duration은 적용하지 않는다.
3. area_drop: `life=duration×지속`, 면적은 radius/range에 sqrt(area). amount는 해당 기본/진화 객체의 scaling.amount에 따라 적용한다. 기본 장판은 기본 개수만, 도토리 소풍길·대나무 놀이터는 추가 개수도 사용한다. 가까운 목표 주변 최대35px 안에 내려서 신규 플레이어도 적중을 볼 수 있게 한다.
4. boomerang/bounce: 지속이 실제 수명을 늘린다. bounce는 기본4회 화면 경계 반사, 적 피격은 pierce 소모. 왕복은 수명 절반 후 귀환한다. 속도 보정과 지속의 곱이 예상 밖 사거리를 만들면 QA한다.
5. chain: amount는 서로 다른 대상 수. 현재의 점프당8% 감쇠·최저50%를 유지한다. 첫 탐색 range, 다음 탐색 max(140,range×0.4). 단독 반복은 아래 P0 소비 계약에 따라 일반 적·엘리트·보스 모두에 적용한다. 최종 유효 피해를 대상별로 집계한다.
6. melee_arc: 마지막 이동방향의 약137도 호, 수명min(0.45×지속,간격), scaling.amount=true인 대나무 박수는 기본1손+전역 추가 개수를 적용. scaling.duration=false이므로 이 데이터에서는 지속 배율 없이0.45초로 제한한다.

과거 투사체별 재적중 기록으로 새 투사체/오라 겹침이 0.4초 제한을 우회했던 문제를 회귀 검증한다. **지속형(orbit/aura/area_drop)의 무기 슬롯 + 적 generation** 기준 공유 잠금으로 이동한다. 일회성 투사체는 이 공유 잠금 대상에서 제외해 여러 발이 같은 적에게 각각1회 적중할 수 있다. area_drop 여러 판의 중첩도 같은 제한을 공유한다. 일반 일회성 투사체의 “한 개체당1회” 기록은 별도로 유지한다. 담요 밀기는 보류했으며 현재 계약은 범위 피해만이다.

### 행동 파라미터 — P1

- pause_step: moveSeconds 동안 speed로 추적 후 restSeconds 정지 반복.
- sway_chase: 추적 진행방향의 수직 오프셋을 `amplitudePx × sin(2πt/periodSeconds)`로 제한. 프레임마다 오프셋을 더해 표류하지 않도록 중심 경로를 따로 유지한다.
- dash_pause: telegraphSeconds 동안 이동 정지·현재 플레이어 방향을 시작 시 고정 → dashSeconds 동안 dashSpeed로 직선 이동 → restSeconds 정지 → speed 추적2초 후 반복. 시작 쿨다운은 적 id로 분산한다.
- boss_picnic: cycleSeconds=10, telegraphSeconds=1.4, dashSeconds=1, dashSpeed=115, restSeconds=2. 남은 시간은speed 추적. HP50% 이하부터 매 두 번째 주기는 달리기 대신 방울 링. ringGapDegrees=100, ringProjectileCount=10, ringProjectileSpeed=70, ringProjectileRadius=12, ringProjectileDuration=4, ringProjectileDamage=12. phaseHpFraction=0.5에서 링 교대가 시작된다. 모든 값은 behaviorParams에 넣었다.

## upgrades.json — 현재 테이블, 14종

배열 행: `{ id, name, costs: number[], levels: UpgradeLevel[] }`. 가격 배열과 레벨 배열 길이는 동일하다. 배열 인덱스0은 구매레벨1. 무료 기본레벨0은 빈 효과다.

UpgradeLevel은 `{ modifier: Modifier; greedBonus?: number; resources?: { reroll:number; skip:number; banish:number } }`. Modifier는 기존 타입의 부분키만 사용하며 빈 객체도 유효하다. greedBonus는 기본0인 코인 가산계수, resources는 기본0인 **추가 사용횟수 총값**이다. 단계1에서2로 갈 때 두 행을 더하지 않고 두 번째 행만 적용한다. baseResources와 상점 추가분만 합산한다. 자원은 매 판 새로 지급하고 미사용분을 다음 판으로 누적하지 않는다.

## stages.json — 현재 테이블, 1행

배열 행: `{id,name,description,durationMinutes,wavesFile,bossId,tileIds,decorationIds,bgmIds,unlock,rules}`. 한 스테이지의 wavesFile은 src/data 내부의 허용된 데이터 파일만 참조하고 임의 네트워크 주소나 경로를 실행하지 않는다. 현재 waves.json을 기존 루트 로더에서도 읽으므로 데이터 중복은 없다. 스테이지가 늘면 기존 waves.json과 동일 타입의 테이블을 별도 파일로 추가하고 stage id별로 선택한다. `bgmIds`는 title/stage/boss 키, unlock은 위 계약을 재사용한다.

rules는 선택 객체이며 현재 데이터가 지정한 아래 값이 첫 스테이지의 기본값이다.

| 필드 그룹 | 타입·의미 / 연결 |
| --- | --- |
| schemaVersion | number=1, 스테이지 규칙 버전 |
| defaultDifficultyId / difficultyOptions | id와 3개 난이도 배열; 각 행 id/name/enemyHpMultiplier/enemyDamageMultiplier/enemySpeedMultiplier/spawnMultiplier/bonusRevivals 및 선택 xpMultiplier(기본1, 느긋하게1.25) |
| endCondition / bossClockMode / bossTimeoutSeconds | bossDefeated / freezeAtDuration / null; 전투 지속, 제한시간 자동 클리어 제거 |
| stopNormalSpawnsAtSeconds / clearExistingNormalsOnBoss | 900 / true; 일반 친구는 보상 없이 퇴장. 남은 엘리트는 상자·XP를 지급한 후 퇴장 |
| eventStatsMode | absolute; 기존 Spawner 이벤트 HP6/18배·피해sqrt배를 제거. EnemyData.hp/damage/xp/radius를 최종 난이도 적용 전 수치로 사용 |
| baseResources | reroll2/skip1/banish1; 고정 리롤 횟수를 사용하지 않음 |
| invulnerabilitySeconds / reviveInvulnerabilitySeconds | 0.7 / 3, 모든 접촉·방울 공격 공통 |
| evolutionMinSeconds | 300; weapon.evolution.minSeconds와 함께 max값을 사용 |
| selection | ownedWeight3/newWeight1, startingWeaponOfferLevels, materialOfferLevels, fourthCardChancePerLuckBonus0.35/cap0.35, skipXpFraction0.2, fallbackCoinReward5 |
| chest | coinReward40, fallbackHealFraction0.25, eligibleEvolutionGuaranteed=true, selection=playerChoice, normalReward=oneOwnedLevel, preserveUntilCollected=true, storageSlots1, rewardCountWeights={one:80,two:18,three:2} |
| pickups | healFraction0.25, bombDamage150/bombRadius420/bombBossDamage150, normalDropChance0.025, dropWeights, luckDropChanceCap0.06, healGuaranteeSeconds90, lowHpThreshold0.35/lowHpHealCooldownSeconds45 |
| scheduledPickups | `{at:number,kind:'heal' \| 'magnet'}`배열, 절대 초, 매 판 한 번 처리 |
| economy | coinValue3, coinsPerActiveMinute16, popsPerCoin45, clearBonus150, greedAppliesTo=pickupCoinsOnly, refundFraction1 |
| statCaps | armor7, minCooldown0.60, area2.5, duration2, amount4; 합성 직후 한 번 적용 |
| combo | windowSeconds2, thresholds[5,12,24], reward=visualOnly |
| save | schemaVersion2, storage=local, checkpointSeconds30, allowRunResume=false, persistUnlocksImmediately=true |

scheduledPickups의 `at`는 절대 초, 매 판 한 번 처리한다. 사용하지 않는 임의 rules 필드가 있어도 게임을 깨뜨리기보다 지원 여부를 개발 로그에 남긴다. 로더는 필드별로 타입과 범위를 검사한다. 보스가 들어갈 풀 여유가 없으면 일반 친구를 반환하고 보스를 반드시 생성한다.

### 데이터에 없는 UI 상태 계약

상자 보관함1칸, 추천 뱃지, 봉인 집합, 무기 슬롯별 통계, 발견 도감, 피격/부활 모달, 결과 지급 ledger는 런타임/저장 상태다. JSON에 가짜 스탯으로 넣지 않았다. 최초 보스 스폰에만 상태를 Boss로 바꾸고 boss가 실제 퐁 이벤트를 낼 때 결과를 연다. 15:00에서 시간이 멈춰도 전투 dt는 정상 진행하고 별도 bossElapsedSeconds를 누적한다. 종료 보너스의 활동 분은 **일반전 15분까지만** 계산해 보스를 남겨 두고 코인을 무한 획득하지 않게 한다.

추가 스탯 캡은 합성 직후 적용: armor7, cooldown계수 최저0.60, area계수 최대2.5, duration계수 최대2, 추가amount 최대4. 소비 무기에서 캡을 우회하지 않도록 한 곳에서 적용한다. 현재 Stats.ts의 구현 상태는 이번 작업에서 재검증하지 않았다.

## 수용 검증 요청

1. 모든 id 유일, 캐릭터 무기/진화 패시브/웨이브 적/stage boss 참조 유효. 7캐릭터·14무기·12패시브·7진화·13적·14상점·1스테이지.
2. 저장 없는 첫 실행 애니만 선택 가능. 120초/100퐁 달성 직후 해당 무료해금이 유지됨.
3. 시작 무기 카드5회+재료1회로L14에 준비, 299초 상자는 진화 불가, 300초부터 가능한 진화 확정. 두 후보 중 선택·원본 교체·슬롯 수 보존.
4. 새 stage 로드와 normal/relaxed/challenge 배율 중복 없음. 이벤트 최종HP는500/1100/1800/13500이며 난이도만 한 번 곱함.
5. 900초에 보스가 나오고 일반 스폰이 멈춤. 보스를 쓰러뜨리지 않으면 결과창 없음. 퐁 시 결과 한 번, 정산 한 번.
6. area/amount/duration에 따라 대응 무기만 변하고 오라 중첩·재설치로 재적중 제한을 우회하지 않음.
7. 상점 구매·100%환불·저장 복원·v1→v2 마이그레이션, 체크포인트와 결과 중복 지급 없음.
8. 도감 조건 공개·리롤/스킵/봉인·무기별 유효 피해 합계·모바일 세로 카드에서 진행 막힘 없음.

기존 테스트의 petal L3 최대·sprout만 있는 전장비·고정3패시브레벨 가정은 임시 데이터 전용이다. 기본 무기가 L6가 된 만큼 최댓값을 데이터에서 읽고, 전체 보유 슬롯/후보 검사에 신규 테이블을 사용하도록 갱신해야 한다. 기획자는 테스트/구현 파일 소유 범위를 지켜 수정하지 않았다.

## 2b 추가 요청

2026-10-31 · 검토 반영. 앞부분도 동일한 현재 값으로 동기화했다. **기존 필드 이름·구조·enum·schemaVersion은 유지**했다. 현재 JSON에는 아래 네 종류의 선택 필드가 있다. 이번 작업에서 새 필드를 추가한 것은 아니다. `schema.ts`나 엔진은 기획자 작업에서 수정하지 않았다. 이번에는 코드 소비 여부를 재검증하지 않았다. P0 계약의 실제 지원을 확인한 뒤 목표를 평가한다.

### 선택 필드 및 기본값

| 경로 | 선택 타입 | 미지정 기본값 | 이번 값·목적 |
| --- | --- | --- | --- |
| `stages[].rules.difficultyOptions[].xpMultiplier` | `number?` (양수 유한수) | 1 | 느긋하게1.25, 스폰0.9의 XP 감소 보충 |
| `weapons[].soloRepeat`, `weapons[].evolution.soloRepeat` | `{maxRepeats:number; damageFraction:number}?` | 반복 없음 | 실뜨기9/0.5, 꽃수첩9/0.6; 일반 적·엘리트·보스 단독 보정 |
| `weapons[].bonusDamageScaling`, `weapons[].evolution.bonusDamageScaling` | `{amount?:number; duration?:number; projectileSpeed?:number}?` | 모두0 | 사라지는 시너지의 피해 전환; 현재 진화 객체4종에만 지정 |
| `stages[].rules.chest.rewardCountWeights` | `{one:number; two:number; three:number}?` | 1칸 확정 | 80/18/2 가중치, 행운은2·3칸 가중치에만 곱함 |

모든 계수는 유한수·0이상, repeat 개수는0~9 정수, 피해비율은0~1, 가중치 합은 양수다. 기본 무기와 진화에 같은 선택 필드 타입을 지원하되, 진화 객체가 활성화되면 **그 객체의 값만** 쓴다. 부모 필드의 자동 상속은 없다. 지금 실뜨기의 soloRepeat는 리본 원무(boomerang)에 상속하지 않는다.

### P0 소비 계약

1. **XP:** 바닥 블록의 값과 `rawDropped/rawCollected`는 원시 XP다. 흡수 시 `raw × 최종growth × difficulty.xpMultiplier`를 한 번만 Progression에 넣고 `modifiedXpCollected`에 더한다. 생성 단계에서 배율을 곱하지 않는다. 엘리트 XP도 같고, 종료 보스의 통계용 XP는 레벨업을 열지 않는다. 정수 반올림으로 작은 XP를 잃지 않도록 XP 누적은 실수로 유지한다. 스킵 보너스에는 이미 계산된 다음 경계의20%만 주며 성장·난이도를 다시 곱하지 않는다.
2. **단독 연쇄:** 기존의 서로 다른 대상 탐색·8% 점프 감쇠를 먼저 수행한다. 그 발사에서 적중한 **서로 다른 대상이 정확히1개**이고 그 대상이 살아 있고(normal/elite/boss 모두 포함) 더 이을 대상이 없을 때만, `min(maxRepeats,최종amount−1)`번 같은 대상에게 `보정후damage×damageFraction`을 추가한다. 반복에는8% 감쇠를 다시 곱하지 않는다. count를 소모한 정상 연쇄와 추가 반복을 중복하지 않는다. 일반 단독 적에게도 동일하게 반복하며 여러 대상 연쇄에는 반복을 주지 않는다. JSON 설명의 “혼자인 대장” 문구를 역할 제한으로 사용하지 않으며 PD 결정이 적용 범위를 정한다. 한 발사 한 번, 다음 주기는 cooldown대로 유지하며 재귀 발사 금지. 대상이 먼저 퐁이면 중단, overkill 제외. 로그는 첫 타격과 반복 타격을 분리한다.
3. **피해 전환:** 캡 적용이 끝난 플레이어 스탯을 기준으로 `D'=D×[1+c_amount×max(0,amount)+c_duration×max(0,duration−1)+c_speed×max(0,projectileSpeed−1)]`. amount는 추가 정수이므로1을 빼지 않는다. 최종 무기 기본개수는 대입하지 않는다. 해당 무기의 전역 scaling 적용과 별도로 **한 번만** 계산하고 투사체/장판의 적중마다 재계산·복리 적용하지 않는다. 전환 후 각 pattern의 충돌·단독 연쇄·유효 피해 집계를 적용한다.
4. **전환 계수:** 꽃수첩은탄속0.25, 도토리소풍길은개수0.55/탄속0.25, 방울안아주기는개수0.5/지속0.25/탄속0.25, 대나무놀이터는개수0.5. JSON이 단일 원본이다. 도토리/대나무의amount=true는 판 수·커버도 늘리지만, 같은 슬롯+적 generation의0.4초 공유잠금은 그대로다. 추가 판 수를 단일 대상 피해에 다시 곱하지 않는다. 방울 오라는1개만 생성하고 amount=false를 유지하며 피해 전환으로 주머니 투자를 보존한다.
5. **나머지 시너지:** 대나무박수 amount=true, 기본손1개, 보너스당 손1개 추가. 기존 약137도 전방 호 안에 손의 시작 각도를 고르게 배치하고 각 손은 같은 적에게1회만 적중한다. 일회성 손 사이 공유잠금을 새로 넣지 않는다. 구름우편은area/duration=true로 편지 radius·range에sqrt(area), 비행수명에duration을 적용한다. 젤리별자리 amount=true는 궤도 구체 수만 늘리고 슬롯 잠금을 공유한다. 다른 패턴의 일괄 amount 금지는 해제하지 않는다.
6. **상자 칸:** 개봉 시 행운λ를 고정하고 `(one,two×λ,three×λ)`를 정규화해 한 번 추첨한다. 1~3칸 모두 확정 상자이며 무상자 추첨은 없다. 첫 칸은 기존 `eligibleEvolutionGuaranteed/playerChoice/oneOwnedLevel` 규칙, 추가 칸은 **보유 장비 강화 선택만** 제공한다. 한 상자 최대1진화. 각 칸 선택 후 후보를 갱신해 최대레벨을 넘지 않게 한다. 후보가 없으면 그 칸을 소진하고 새 금화를 만들지 않는다. fallback 회복은 기존처럼 무진화 상자에 한 번, 금화55·openedChests+1·보관수 차감은 모든 칸 완료 후 한 번만 처리한다. 추첨은 모달 재진입/리렌더로 바뀌지 않게 보관한다.

### 기존 값 변경과 보류 사항

- 공통 진화 최저시각과7무기 `minSeconds`는 모두300초. 수용검사도299초 불가/300초 가능으로 갱신한다. 모든 문서·수용검사는299/300초 경계를 사용한다.
- 기본리롤2/스킵1/봉인1, 행운 카드계수0.35/cap0.35, 픽업cap0.06, 간식0.25, 기본회복0.1. 가격 배열은 `floor(B×1.6^ℓ+.5)`의 사전 계산값이며 전체 구매 수와 무관하다.
- 적 cap240은엘리트·보스 포함.15분 일반 스폰정지/퇴장/보스 공간확보 계약은 유지. 이벤트HP는500/1,100/1,800/**13,500**, 난이도만 한 번 적용한다.
- 금화는coinValue3/분16/25퐁당1/상자55/완주150. 탐욕은픽업만, 보스전 시간은분정산 제외. 한 상자 여러 칸에55씩 지급하지 않는다.
- **보관함2칸 보류:** 과거 인계에서 validator의 `storageSlots===1`과GameScene의단일boolean 제약을 확인했다(이번 코드 재검증 아님). 데이터는1칸을 유지해 부팅을 보존한다. 추후2칸 구현 시 정수 보관수·HUD·다중 상자 수집·정산을 함께 변경한 뒤 값2를 적용한다. 새가짜필드를 추가하지 않았다.
- 콤보magnetPulse와 담요knockback은보류. 기존reward enum을유지하고 담요의밀기약속은설명에서제거했다.

### 연결 수용검사

- 원시XP4, growth1.32, 느긋하게1.25면정확히6.6획득. normal은5.28. 합산/풀포화/자석흡수 후에도 원시XP보존.
- 꽃수첩 최종amount6·damage50·충분한HP의단독대상이면1회발사200피해, amount10이면320피해(쿨다운/전환 전). 일반1마리/엘리트/보스 모두 같은 기대값이며 일반 적도 HP 소진 시 반복 중단. 실뜨기L6·amount5·damage31은단독93피해. 가까운6마리에는기존감쇠연쇄만 적용하고 반복 없음.
- 개수4·지속1.48·탄속1.72에서방울피해는`64×(1+2+.12+.18)=211.2`/적중. 같은대상에오라교체·원중첩으로0.4초잠금우회없음.
- 도토리개수4는최종7판, 피해`44×(1+2.2)=140.8`(탄속1). 7판중첩으로985.6을한번에주면실패.
- 상자 RNG 경계·행운1/2.04 분포·한상자최대1진화·추가칸후보갱신·금화1회·중도모달복원. 통계시험은충분한표본과사전허용오차를정하고실행하며 확률과실측표본비율을구분한다.
- [telemetry.md](telemetry.md)의지원버전/기능플래그를노출하고미지원은false로둔다. 새필드를읽지못했을때계산목표를달성했다고표시하지않는다.

### PD 결정 — 진화 DPS·명칭·보스 안내

- 게임 표시명은 **애니팡 서바이버**, 스테이지 `pang_meadow`의 표시명은 **팡팡 소풍 들판**이다. 내부 id를 변경하는 요청은 아니다.
- 모든 진화는 같은 캐릭터·메타·패시브(진화 재료 포함)·난이도·활동 시간·동선에서 진화 직전 최대레벨(L6) 대비 **보스 단독 슬롯 유효DPS와 군집 슬롯 유효DPS가 각각 +30% 이상**이어야 한다. 보스1마리/군집60·150을 별도60초 측정하고 범위·안전성으로 미달을 대체하지 않는다. 명목 DPS만으로 합격 판정하지 않는다. 수치 미달 시 후속 조정 요청으로 남기며 이번에는 JSON을 바꾸지 않는다.
- 보스 등장90초 전인 **13:30(810초)에 안내 배너를 한 번** 표시한다. 일반전 활동 시계가 기준이며 선택창·일시정지 시간을 더하지 않는다. 900초 스폰 및 보스전90초 경과 도움말과 분리한다.
- 보스가 등장한 뒤 화면 밖이면 화면 가장자리의 **보스 방향 화살표**가 실제 위치를 추적한다. 화면 안 복귀 또는 퐁 시 숨기며 돌진 바닥 예고 화살표와 구분한다. 보스 생성 전 가짜 위치를 표시하지 않는다.
- 배너·화살표는 데이터에 없는 UI 상태 계약이다. 이번 동기화에서 새 JSON 필드를 추가하지 않았다. 수용검사는810초 전/도달/모달 복귀에서 배너 중복 없음, 화면 네 방향·화면비 전환·보스 퐁에서 화살표 표시/숨김을 확인한다.

## 라운드2 추가 요청 — B-18·B-20·B-21·B-23

[balance-r2.md](balance-r2.md)의 구현 요청과 최종 변경표를 우선한다. JSON에 추가한 `bossHpMultiplier`, `threatGrowthStartSeconds`, `normalHpGrowthPerMinute`, `normalSpeedGrowthPerMinute`는 기존 schema·실행 코드에서 아직 소비하지 않는다. 보스전용 HP는 일반 배율을 대체, 시간 성장은3분 이후 일반 적 생성에만 선형 적용한다.

- Combat의 `kills % 25` 금화 원장을 `economy.popsPerCoin`(45)에 연결해 실제 정산과 일치시킨다.
- Progression의 카드 생성에서 soloRepeat 부연을 중복으로 붙이지 않는다. 반짝 실뜨기 JSON의 표준 문구 **“대상이 하나뿐이면 남은 연쇄를 50% 세기로 반복”**를 정확히 한 번 표시한다. 일반 적에도 적용되는 실행 규칙은 유지한다.
- 검증: 보스 hp/maxHp 각각 예상값, 첫3분 기존HP 유지, 느긋 시간성장0, 시간계수 중복적용 없음(특히 dashSpeed), 정산 원장합=실지급, 카드 본문 표준문구1회.
