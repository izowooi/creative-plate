# 2단계 스키마·구현 연결 요청

2026-10-30 · 기획 → 프로그래머. `schema.ts`와 로더/게임 코드는 수정하지 않았다. 아래 필드는 JSON에 선택 메타데이터로만 추가했으며 **현재 엔진이 모두 읽는다고 가정하면 안 된다**. 필수 필드·기존 enum은 유지한다. 신규 JSON 두 개도 아직 index.ts가 로드하지 않는다. 사람의 선택이 필요한 미결정은 없고, 문서에 적힌 기본값으로 진행한다.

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
| weapons[].evolution.minSeconds | `number?` | 개봉 시각 기준 최저 진화 시간, 기본0; 새 데이터는420 |
| weapons[].evolution.scaling | `ScalingFlags?` | 진화 패턴의 보정 플래그; 기본은 진화 패턴에서 추론 |
| enemies[].appearance | `string?` | 외형·도감·아트 요청 설명 |
| enemies[].role | `'normal' \| 'elite' \| 'boss'?` | 기본 normal. 일반 추첨과 이벤트 풀 분리, 상자/클리어 판정에 사용 |
| enemies[].firstAppearsSeconds | `number?` | 도감 안내용; 실제 스폰은 waves가 결정 |
| enemies[].behavior | `'chase' \| 'pause_step' \| 'sway_chase' \| 'dash_pause' \| 'boss_picnic'?` | 미지원 시 chase로 실행하며 미구현 표시 |
| enemies[].behaviorParams | `BehaviorParams?` | 아래 행동별 수치, 역할에 따라 존재 |
| waves[].stopNormalSpawns | `boolean?` | 기본false; minute15는true. weights를 검사하기 전에 스폰 정지 |

waves.weights는 모든 일반 적 id를 포함하고 미등장 종은0으로 둔다. 이는 서로 다른 키를 가진 JSON 행의 TypeScript 추론이 optional undefined를 만들지 않게 하며, 가중치0은 추첨에서 제외해야 한다.

기존 config는 필수 필드만 담았다. 현재 validateData는 baseStats 외 config의 모든 항목을 1 이상의 숫자로 검사하므로, 그곳에 난이도 배열·0인 선택 자원·문자열을 넣으면 부팅 실패한다. **이 작업은 config에 확장 객체를 넣지 않고 stages[].rules에 모았다.** 프로그래머가 config 검증을 명시 필드 검사로 개선해도 이번 데이터 위치를 그대로 지원한다.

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

현재 엔진은 amount를 전 무기에 더하고 orbit/aura 수명을 cooldown으로 덮어써서 **지속 패시브의 궤도 시너지**가 없다. 다음 계약으로 연결한다.

1. orbit: `life = duration × 최종지속`, 다음 배치까지의 주기는 `life + cooldown × 최종쿨다운`이다. 유효시간 동안 돌고 쉬는 시간 뒤 다시 배치하므로 지속 증가가 가동률을 높인다. 같은 슬롯의 구체 중첩 금지. 새 배치도 같은 대상 재적중 잠금을 공유한다.
2. aura: 재설치 시 기존 원을 교체하고 다음 간격까지 이어지게 한다. 전역 amount와 duration은 적용하지 않는다.
3. area_drop: `life=duration×지속`, 면적은 radius에 sqrt(area). amount는 무기 레벨 기본값만 사용한다. 가까운 목표 주변 최대35px 안에 내려서 신규 플레이어도 적중을 볼 수 있게 한다.
4. boomerang/bounce: 지속이 실제 수명을 늘린다. bounce는 기본4회 화면 경계 반사, 적 피격은 pierce 소모. 왕복은 수명 절반 후 귀환한다. 속도 보정과 지속의 곱이 예상 밖 사거리를 만들면 QA한다.
5. chain: amount는 서로 다른 대상 수. 현재의 점프당8% 감쇠·최저50%를 유지한다. 첫 탐색 range, 다음 탐색 max(140,range×0.4). 최종 유효 피해를 대상별로 집계한다.
6. melee_arc: 마지막 이동방향의 약137도 호, 수명min(0.45×지속,간격), 기본 개수만 적용. scaling.duration=false이므로 이 데이터에서는 지속 배율 없이0.45초로 제한한다.

현재 엔진의 재적중 기록은 투사체별이므로 새 투사체/오라 겹침으로 0.4초 제한이 우회된다. **지속형(orbit/aura/area_drop)의 무기 슬롯 + 적 generation** 기준 공유 잠금으로 이동한다. 일회성 투사체는 이 공유 잠금 대상에서 제외해 여러 발이 같은 적에게 각각1회 적중할 수 있다. area_drop 여러 판의 중첩도 같은 제한을 공유한다. 일반 일회성 투사체의 “한 개체당1회” 기록은 별도로 유지한다. GDD의 담요 밀기는 후속 선택 효과이며 미구현 동안 범위 피해로 둔다(고정 사양을 추가하려면 효과 필드를 별도 합의).

### 행동 파라미터 — P1

- pause_step: moveSeconds 동안 speed로 추적 후 restSeconds 정지 반복.
- sway_chase: 추적 진행방향의 수직 오프셋을 `amplitudePx × sin(2πt/periodSeconds)`로 제한. 프레임마다 오프셋을 더해 표류하지 않도록 중심 경로를 따로 유지한다.
- dash_pause: telegraphSeconds 동안 이동 정지·현재 플레이어 방향을 시작 시 고정 → dashSeconds 동안 dashSpeed로 직선 이동 → restSeconds 정지 → speed 추적2초 후 반복. 시작 쿨다운은 적 id로 분산한다.
- boss_picnic: cycleSeconds=10, telegraphSeconds=1.4, dashSeconds=1, dashSpeed=115, restSeconds=2. 남은 시간은speed 추적. HP50% 이하부터 매 두 번째 주기는 달리기 대신 방울 링. ringGapDegrees=100, ringProjectileCount=10, ringProjectileSpeed=70, ringProjectileRadius=12, ringProjectileDuration=4, ringProjectileDamage=12. phaseHpFraction=0.5에서 링 교대가 시작된다. 모든 값은 behaviorParams에 넣었다.

## upgrades.json — 신규 테이블, 14종

배열 행: `{ id, name, costs: number[], levels: UpgradeLevel[] }`. 가격 배열과 레벨 배열 길이는 동일하다. 배열 인덱스0은 구매레벨1. 무료 기본레벨0은 빈 효과다.

UpgradeLevel은 `{ modifier: Modifier; greedBonus?: number; resources?: { reroll:number; skip:number; banish:number } }`. Modifier는 기존 타입의 부분키만 사용하며 빈 객체도 유효하다. greedBonus는 기본0인 코인 가산계수, resources는 기본0인 **추가 사용횟수 총값**이다. 단계1에서2로 갈 때 두 행을 더하지 않고 두 번째 행만 적용한다. baseResources와 상점 추가분만 합산한다. 자원은 매 판 새로 지급하고 미사용분을 다음 판으로 누적하지 않는다.

## stages.json — 신규 테이블, 현재1행

배열 행: `{id,name,description,durationMinutes,wavesFile,bossId,tileIds,decorationIds,bgmIds,unlock,rules}`. 한 스테이지의 wavesFile은 src/data 내부의 허용된 데이터 파일만 참조하고 임의 네트워크 주소나 경로를 실행하지 않는다. 현재 waves.json을 기존 루트 로더에서도 읽으므로 데이터 중복은 없다. 스테이지가 늘면 기존 waves.json과 동일 타입의 테이블을 별도 파일로 추가하고 stage id별로 선택한다. `bgmIds`는 title/stage/boss 키, unlock은 위 계약을 재사용한다.

rules는 선택 객체이며 현재 데이터가 지정한 아래 값이 첫 스테이지의 기본값이다.

| 필드 그룹 | 타입·의미 / 연결 |
| --- | --- |
| schemaVersion | number=1, 스테이지 규칙 버전 |
| defaultDifficultyId / difficultyOptions | id와 3개 난이도 배열; 각 행 id/name/enemyHpMultiplier/enemyDamageMultiplier/enemySpeedMultiplier/spawnMultiplier/bonusRevivals |
| endCondition / bossClockMode / bossTimeoutSeconds | bossDefeated / freezeAtDuration / null; 전투 지속, 제한시간 자동 클리어 제거 |
| stopNormalSpawnsAtSeconds / clearExistingNormalsOnBoss | 900 / true; 일반 친구는 보상 없이 퇴장. 남은 엘리트는 상자·XP를 지급한 후 퇴장 |
| eventStatsMode | absolute; 기존 Spawner 이벤트 HP6/18배·피해sqrt배를 제거. EnemyData.hp/damage/xp/radius를 최종 난이도 적용 전 수치로 사용 |
| baseResources | reroll1/skip1/banish0; GameScene의 고정 리롤3 대체 |
| invulnerabilitySeconds / reviveInvulnerabilitySeconds | 0.7 / 3, 모든 접촉·방울 공격 공통 |
| evolutionMinSeconds | 420; weapon.evolution.minSeconds와 함께 max값을 사용 |
| selection | ownedWeight3/newWeight1, startingWeaponOfferLevels, materialOfferLevels, fourthCardChancePerLuckBonus0.25/cap0.2, skipXpFraction0.2, fallbackCoinReward5 |
| chest | coinReward20, fallbackHealFraction0.25, eligibleEvolutionGuaranteed=true, selection=playerChoice, normalReward=oneOwnedLevel, preserveUntilCollected=true, storageSlots1 |
| pickups | healFraction0.35, bombDamage150/bombRadius420/bombBossDamage150, normalDropChance0.025, dropWeights, luckDropChanceCap0.04, healGuaranteeSeconds90, lowHpThreshold0.35/lowHpHealCooldownSeconds45 |
| scheduledPickups | `{at:number,kind:'heal' \| 'magnet'}`배열, 절대 초, 매 판 한 번 처리 |
| economy | coinValue1, coinsPerActiveMinute10, popsPerCoin30, clearBonus80, greedAppliesTo=pickupCoinsOnly, refundFraction1 |
| statCaps | armor7, minCooldown0.60, area2.5, duration2, amount4; 합성 직후 한 번 적용 |
| combo | windowSeconds2, thresholds[5,12,24], reward=visualOnly |
| save | schemaVersion2, storage=local, checkpointSeconds30, allowRunResume=false, persistUnlocksImmediately=true |

scheduledPickups의 `at`는 절대 초, 매 판 한 번 처리한다. 사용하지 않는 임의 rules 필드가 있어도 게임을 깨뜨리기보다 지원 여부를 개발 로그에 남긴다. 로더는 필드별로 타입과 범위를 검사한다. 보스가 들어갈 풀 여유가 없으면 일반 친구를 반환하고 보스를 반드시 생성한다.

### 데이터에 없는 UI 상태 계약

상자 보관함1칸, 추천 뱃지, 봉인 집합, 무기 슬롯별 통계, 발견 도감, 피격/부활 모달, 결과 지급 ledger는 런타임/저장 상태다. JSON에 가짜 스탯으로 넣지 않았다. 최초 보스 스폰에만 상태를 Boss로 바꾸고 boss가 실제 퐁 이벤트를 낼 때 결과를 연다. 15:00에서 시간이 멈춰도 전투 dt는 정상 진행하고 별도 bossElapsedSeconds를 누적한다. 종료 보너스의 활동 분은 **일반전 15분까지만** 계산해 보스를 남겨 두고 코인을 무한 획득하지 않게 한다.

추가 스탯 캡은 합성 직후 적용: armor7, cooldown계수 최저0.60, area계수 최대2.5, duration계수 최대2, 추가amount 최대4. 이는 현재 Stats.ts의0.05 쿨다운 하한과 다르며 소비 무기에서 우회하지 않도록 한 곳에서 적용한다.

## 수용 검증 요청

1. 모든 id 유일, 캐릭터 무기/진화 패시브/웨이브 적/stage boss 참조 유효. 7캐릭터·14무기·12패시브·7진화·13적·14상점·1스테이지.
2. 저장 없는 첫 실행 애니만 선택 가능. 120초/100퐁 달성 직후 해당 무료해금이 유지됨.
3. 시작 무기 카드5회+재료1회로L14에 준비, 419초 상자는 진화 불가, 420초 이후 가능한 진화 확정. 두 후보 중 선택·원본 교체·슬롯 수 보존.
4. 새 stage 로드와 normal/relaxed/challenge 배율 중복 없음. 이벤트 최종HP는500/1100/1800/12000이며 난이도만 한 번 곱함.
5. 900초에 보스가 나오고 일반 스폰이 멈춤. 보스를 쓰러뜨리지 않으면 결과창 없음. 퐁 시 결과 한 번, 정산 한 번.
6. area/amount/duration에 따라 대응 무기만 변하고 오라 중첩·재설치로 재적중 제한을 우회하지 않음.
7. 상점 구매·100%환불·저장 복원·v1→v2 마이그레이션, 체크포인트와 결과 중복 지급 없음.
8. 도감 조건 공개·리롤/스킵/봉인·무기별 유효 피해 합계·모바일 세로 카드에서 진행 막힘 없음.

기존 테스트의 petal L3 최대·sprout만 있는 전장비·고정3패시브레벨 가정은 임시 데이터 전용이다. 기본 무기가 L6가 된 만큼 최댓값을 데이터에서 읽고, 전체 보유 슬롯/후보 검사에 신규 테이블을 사용하도록 갱신해야 한다. 기획자는 테스트/구현 파일 소유 범위를 지켜 수정하지 않았다.
