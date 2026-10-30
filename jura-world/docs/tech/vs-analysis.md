# Vampire Survivors 설치본 분석

작성: 2026-10-30 · 역할: 테크니컬 · 목적: 독창적인 애니팡 서바이벌의 장르·시스템 참고.

## 분석 한계

- **정적 분석이다.** REA MCP의 관리 어셈블리 검사와 설치된 Mono `monodis`의 CIL 확인, Unity 파일 형식에 맞춘 로컬 데이터 읽기를 결합했다. 게임 실행, 플레이 관찰, 세이브 읽기·변경, 설치 폴더 수정은 하지 않았다. 데이터에 존재하는 설정과 실제 선택 모드의 동작은 구분해야 한다.
- 핵심 게임 코드는 예상했던 `Assembly-CSharp.dll`보다 **`VampireSurvivors.Runtime.dll`**에 집중되어 있다. 두 파일 모두 REA에서 Unity/Mono CIL로 분류되었다. IL2CPP나 암호화 때문에 막힌 상황은 아니다.
- `Assembly-CSharp.dll` 전체 멤버 검사는 REA의 64MiB 표현 예산에 걸렸다. 이후 정확한 타입을 지정하는 검사로 전환했다. Runtime의 필요한 타입은 선택 범위에서 metadata complete로 읽었다. 일부 `#US` 문자열에는 terminal flag 불일치가 보고되어 문자열 전체의 완전성을 주장하지 않는다.
- `resources.assets`의 주요 TextAsset 7개는 구조·경계·UTF-8·JSON 파싱을 검증했다. DLC/Addressables 번들의 모든 데이터를 해제·전수 조사하지 않았다. `ARCANA_DATA`는 표준 JSON 파싱 실패로 사용하지 않았다. 이것은 게임 자체의 데이터 로딩 실패를 뜻하지 않는다.
- 기본 스테이지·초반 캐릭터·일부 무기의 **대표 샘플**이다. 모든 캐릭터·모드·DLC·특수규칙에 같은 상한과 공식을 적용하면 안 된다. 성능 수용량과 UI 배치는 실행으로 검증하지 않았다.
- 문서는 원본 코드·데이터의 재배포물이 아니다. 고유 조합/레시피 목록과 원문 텍스트는 옮기지 않았다. 후속 설계 제안은 [implementation-notes.md](implementation-notes.md), 대표 수치는 [vs-numbers.md](vs-numbers.md)에 분리했다.

## 아티팩트와 근거 읽는 법

설치 루트: `/Volumes/t7-legacy/SteamLibrary/steamapps/common/Vampire Survivors`.
아래 `Data/`는 `Vampire_Survivors.app/Contents/Resources/Data/`를 뜻한다. 앱 plist 표기 버전은 **1.16.111**, assets 내부 Unity 버전은 **6000.0.62f1**다. 게임 전체의 배포 버전 일치 여부를 Steam 서버와 대조하지는 않았다.

| 근거 | 식별·범위 |
|---|---|
| A1 | `Data/Managed/VampireSurvivors.Runtime.dll`, 10,529,280 bytes, SHA-256 `0adcf50ad541e508e20baa8a93fe4549269b65b44a308992538483b648b578c4`, MVID `a0f710ef-5749-41d3-acf9-dffec2421678` |
| A2 | `Data/Managed/Assembly-CSharp.dll`, 10,864,128 bytes, SHA-256 `dd776d7d5309970a7941169d87e1bd678d4b3f7f233cb9c15b807e1332847136`, MVID `129e30c3-34ce-4095-9c1a-9e32dd04eb21` |
| A3 | `Data/resources.assets`, SHA-256 `71296841d3cd75f65b81cf8a428d9a4ca34f5c0b66022b9bff1cdfdff3bf6754`; Unity SerializedFile v22, type tree 없음 |
| A4 | `Data/StreamingAssets/aa/catalog.bin`, `settings.json`, `StandaloneOSX/*.bundle`의 배치를 확인. 개별 bundle 내용은 미검증 |
| A5 | `Data/Managed/PhaserPort.dll`, 118,272 bytes, SHA-256 `99a18e388d899fe0c6b82d4d2efc43459e05b56c7987a3c317e7ea07d6cfb443`; 충돌/공간 색인 보조 어셈블리 |

본문의 타입명은 별도 표시가 없으면 A1 안의 `VampireSurvivors.*`다. 메서드/필드 token은 **이 SHA와 MVID에서만 유효**하며 메모리 주소가 아니다.

| ID | REA MCP retained Evidence / 관측 |
|---|---|
| E1 | `ev_7859a1433b5c287de74115b20699f351b7d895c1b45ccfa625c238596e789775` — A1 식별/분류/metadata |
| E2 | `ev_bc01812b498a5c56b67b8844c65a10c1259c03bf0d735d957113f3dbbba96223` — GameManager, Gem, LevelUpFactory, LevelUpPage, StageData, SpawnRect, DamageNumberManager, LootManager, TreasureFactory |
| E3 | `ev_216021b3e541c17d0fd6d9cb5708beb7a7404955bc4f1f5a4b6dd46678e6b64f` — 앱/게임 상태, 결과/상점 UI, 해금 조건 |
| E4 | `ev_2a06788cecf2994feca6a1e032893dbf00c898c899bd18dde5a46b3e3abab5f7` — ModifierStats, PlayerModifierStats, Weapon, CharacterController, EnemyController, Projectile, WeaponData |
| E5 | `ev_5ec5f33225dc6e001be87e28ab2a55127aad4b6c60b8f5155be1e027bdecade0` — LevelUpFactory, Equipment, DataHelper |
| E6 | `ev_5cdb3e882537b7b7a9ce9241d2513f15176e3b676495f80051367fe664ed4c48` — PlayerStats와 상점 관련 데이터 |
| E7 | `ev_62a74e84c6290b4b1ab7fef1bd900d6ee20f0c038274104f611fb40d2926226b` — Stage, StageEventManager, EnemiesManager, PhysicsManager, EnemyFactory, CharacterController |
| E8 | `ev_32e3ecb77c20244f6cedab5a5af38d4e6281370442415dd2434882e8f368416b` — 별도 `Managed/PhaserPort.dll`의 World/Group/RBush/ArcadeWorldConfig |
| E9 | `ev_ca5eb321065b15899b2700bb1559be5929768634c0732d22e067fd3f03208d5f` — 대표 투사체 6종의 근접·직선·오라·궤도·낙하·바운스/관통 |
| E10 | `ev_c51bda4f7da737c16bdb5f461352fed5d89988e41f0b798e0a7f250fddcaafe7` — PhaserPort의 CircleSpecificCollider, 적 간 분리 |
| E11 | `ev_583928c09ad5af33de2441c5053e6e30c276fe08cd85fa25c09a7b7d0ed94634` — EnemyController 초기화·HP 계산 |
| E0 | `ev_f11e1be57638683e989db56e087b7bdd103cf368d5873963f9f2026679423108` — A2 identity; 전체 멤버 예산 초과 기록 `ev_a6e73ecab1cfea2cf537a3d196b57b1eee655039262ab78bf8f1d02cca855376` |

Evidence ID는 조사별 REA 세션에 보관된 참조다. 다른 세션에서 그대로 paging할 수 있다고 보장하지 않는다. 재현의 기준은 설치본 SHA/MVID, 타입/메서드 token, 아래 파일 오프셋이다. 수식은 REA 메타데이터·호출 앵커에 해당 메서드의 `monodis` CIL을 대조해 자기 말로 정리했다. C# 원본을 복구했다고 주장하지 않는다.

### A3의 구조화 데이터 위치

| 약칭 | TextAsset / pathID | JSON payload 파일 offset / 길이(bytes) |
|---|---|---|
| D-W | `WEAPON_DATA` / 322 | 16,595,460 / 130,373 |
| D-E | `ENEMY_DATA` / 326 | 16,828,004 / 330,981 |
| D-S | `STAGE_DATA` / 328 | 17,177,156 / 287,204 |
| D-I | `ITEM_DATA` / 331 | 17,501,428 / 45,233 |
| D-C | `CHARACTER_DATA` / 333 | 17,547,944 / 152,496 |
| D-A | `ACHIEVEMENT_DATA` / 334 | 17,700,472 / 140,142 |
| D-P | `POWERUP_DATA` / 337 | 18,707,492 / 15,130 |

읽기 절차는 v22 헤더의 dataOffset 확인 → little-endian metadata의 SerializedType/typeID/classID 매핑 → ObjectInfo의 pathID/byteStart/byteSize → classID 49(TextAsset) 선택 → 길이가 붙은 UTF-8 이름과 정렬 → 길이가 붙은 script 읽기 순서다. 7개 모두 파일·객체 경계, 0~3byte 패딩, UTF-8, JSON object를 검증했다. 임의 문자열 검색으로 JSON 경계를 추측한 결과가 아니다. 원본 전체를 파일로 추출하거나 저장하지 않았다.

## 1. 게임 루프와 씬 흐름

**메커니즘.** 앱의 메뉴 이동과 한 판 안의 상태 이동이 따로 있다. 타이틀/메뉴에서 캐릭터·스테이지를 고른 뒤 플레이하고, 플레이 중 레벨업·상자·일시정지로 잠시 전환한다. HP 소진 후에는 부활 가능 여부에 따라 복귀하거나 결과로 간다. 결과를 확인하면 메뉴로 돌아가 영구 성장과 다음 판을 준비한다. 레벨업마다 월드를 재생성하는 구조로 읽히지 않는다.

**근거.** `AppStateMachine.AddAllTransitions` (`0x0600083b`)의 선택·게임 시작 전이, `GameStateMachine.AddTransitions` (`0x06000894`)의 Playing↔LevelUp/Paused/Treasure, GameOver→Playing/Recap, `GameStateRecap.ReturnToLanding` (E3). 이는 논리 상태의 증거이며 모든 상태가 별도 Unity 씬이라는 뜻은 아니다.

**수치 감각.** 대표 스테이지 제한은 약 30분(1,800초), 일반 레벨업 후보는 기본 3개에서 조건에 따라 4개다. 판 길이는 스테이지/모드별 데이터로 분리되어 있다.

## 2. 플레이어 스탯과 계산 방식

**메커니즘.** 절대량과 배율을 함께 쓴다. 배율 스탯도 증가분끼리는 같은 누적값에 더하고, 그 최종값을 무기/기본값에 곱한다. 모든 보너스를 서로 곱하는 방식은 아니다. 최대 HP와 자석은 적용 경로에 별도 처리가 있다.

| 스탯 | 확인된 역할·계산 | 대표값·한계 |
|---|---|---|
| 최대 HP | `Upgrade` 인수에 따라 현재 최대 HP에 비율 증가 또는 절대량 증가 | 초반 4종 샘플 기본 100~120; 상점 단계 +10% 예 |
| 회복 | `regen` 누적; 체력 회복 계열 | 기본 샘플 0, 패시브 단계 +0.2. 이 원시값의 HP/s 변환 주기는 미확인 |
| 방어 | 양수일 때 일반 입력 피해에서 차감, 결과 최소 1 | 기본 0~1, 단계 +1. `PArmor` getter의 50 cap을 모든 피격 경로에 확대 적용하지 않음 |
| 이동속도 | `moveSpeed` 배율/증가분 | 기본 계수 약 1, 패시브 단계 +0.1; 원작 월드 속도를 웹 px/s로 그대로 쓰지 않음 |
| 공격력·범위 | 무기 기본값 × 캐릭터 최종계수 | 일반 getter cap 약 10배; 특수규칙 별도 |
| 투사체 속도·지속 | 무기 값 × 캐릭터 계수 | 일반 캐릭터 계수 cap 약 5배; 특수 보너스 예외 |
| 개수 | 무기 개수 + 캐릭터 추가 개수 | 일반 계산에서 캐릭터 추가분은 약 10까지 반영 |
| 쿨다운 | 무기 interval × 최종 cooldown 계수 | 기본 계수 1, 일반 하한 약 0.1배; 특정 특수규칙에서 0.55배 하한 분기 |
| 행운 | 치명타 확률·레벨업 추가 후보 등 추첨에 참여 | 기본 계수 1; 모든 확률에 동일하게 적용된다는 뜻은 아님 |
| 성장·탐욕 | XP/재화 보정에 쓰는 별도 스탯 | 기본 계수 1. 세부 보상별 반올림/적용 순서는 전수 확인 안 함 |
| 자석 | pickup zone 반경에 비율 증가 적용 후 크기 갱신 | 캐릭터 데이터 기본 magnet=0인 예가 있어 실제 기본 반경=0으로 해석하면 안 됨 |
| 부활·리롤·스킵·봉인 | 정수성 추가 자원 | 기본 샘플 0; 확보·소비를 별도로 관리 |
| 난이도 보정 | `curse` 등은 적·스폰 관련 계수에 관여 | 기본 계수 1; 플레이어 강화와 적 강화가 별도 축 |

**근거.** `PlayerModifierStats.Upgrade` (`0x0600233d`), `CharacterController.PlayerStatsUpgrade` (`0x06006795`), `PPowerFinal`, `PAreaFinal`, `PCooldownFinal` (`0x06006727`), `Weapon.PPower/PArea/PSpeed/PDuration/PAmount` (E4), D-C와 D-P. `PlayerStats`라는 타입은 영구 상점의 구매/가격 관리도 담당하므로 이름만으로 전투 최종 스탯 객체와 혼동하지 않는다.

**해석 예.** 계수 1에 +0.1을 두 번 더하면 약 1.2배다. 이미 증가한 최대 HP에 비율을 반복 적용하는 경로는 결과가 달라진다. 개별 패시브 증가분의 의미를 확인한 뒤 경로별로 계산해야 한다.

## 3. 무기 데이터·성장·발사

**메커니즘.** 공통 장비 데이터와 패턴별 실행 코드를 결합한다. 첫 레벨은 기본 설정이고 후속 레벨은 바뀌는 필드만 가진 희소 변화량이다. 수치 필드는 기존값에 더하고 비수치 필드는 바꾸거나 새로 넣는다. 따라서 후속 행 하나만 보고 최종 공격력/간격을 읽으면 틀린다.

**근거.** `Data.Weapons.WeaponData` (TypeDef 5592), `Equipment.GetDataForLevel` (`0x0600222f`), `DataHelper.UpgradeJsonData` (E4/E5), D-W. 핵심 필드는 `power`, `secondaryPower`, `area`, `speed`, `amount`, `interval`, `repeatInterval`, `duration`, `penetrating`, `knockback`, `hitBoxDelay`, `critChance`, `critMul`, `poolLimit`, `charges`다.

**발사와 시간.** `Weapon.Fire(bool)` (`0x060063c5`)는 첫 발을 즉시 만들고, `repeatInterval≤0`이면 나머지를 동시에 만든다. 양수이면 발사 인덱스·남은 수·간격·카운트다운을 가진 묶음 큐로 나눈다. 연속 발사 간격은 ms→s 변환이 있고, 주기 타이머는 `RegisterMillis`로 등록한다. 지속시간 의존 분기에서는 다음 주기가 **raw Duration + 보정 PInterval**이다. 모든 무기를 단순 초당 한 번으로 모델링할 수 없다.

| 패턴 | 장르상 역할·확인 범위 | 주요 수치 축 |
|---|---|---|
| 근접 휘두르기 | 캐릭터 방향/발사 인덱스로 위치·좌우 반전 설정, 크기·투명도 tween 후 풀 반환 | `WhipProjectile.InitProjectile`, `0x06004911`; 영역·지속 |
| 직선 투사체 | 플레이어 방향에 속도를 설정; 생성 위치 흔들림은 피해 난수와 별개 | `KnifeProjectile.InitProjectile`, `0x060046d9`; 속도·개수 |
| 오라 | 원형 충돌체가 무기 위치를 매 프레임 따라가며 범위 갱신 | `GarlicProjectile.InitProjectile/InternalUpdate`, `0x06004633/34`; 반경·피격 간격 |
| 궤도 | 시간에 따라 각도를 늘리고 중심 위치에 cos/sin 반경 오프셋을 적용 | `HolyBookProjectile.InternalUpdate`, `0x06004699`; 각속도·반경 |
| 낙하 | 초기 속도로 발사하고 수직 속도에 하향 가속을 더하는 포물선 경로 | `AxeProjectile.InternalUpdate`, `0x06002f49`; 속도·중력 |
| 바운스 | 벽의 접촉 면에 따라 속도 성분을 반전; 적 접촉 시에도 방향 변경 | `BoneProjectile.OnHasHitWallPhaser`, `0x06002fd7`; 반사·재조준 |
| 관통 | 피격마다 남은 횟수를 줄이고 0 이하이면 반환; 바운스 경로는 별도 처리 | `KnifeProjectile.OnHasHitAnObjectLogic`, `0x060046dc`; 관통 수 |

위 표는 대표 파생형의 메서드 동작까지 확인한 결과다 (E9). 모든 무기가 같은 패턴 세부 규칙을 쓰는 것은 아니다. 궤도형은 `hitBoxDelay`마다 피격 대상 집합을 비우며, 바운스형도 튕길 때 집합을 초기화하는 경로가 있다. 고유 클래스명은 근거 위치를 찾기 위한 최소 인용이다.

**수치 감각.** D-W 앞 12개 기본/진화 혼합 샘플은 일반 기본 무기 약 8레벨, 일부 진화형은 1개 데이터 행이다. 발사 interval 약 350~4,000ms, repeatInterval 0~500ms, 명시된 duration 약 2,000~3,000ms, amount 약 1~9, poolLimit 약 20~100. `penetrating=1000`은 큰 허용량의 예이며 동시에 적 1,000마리를 맞힌다는 뜻은 아니다. 패턴별 적정값을 이 범위에서 통째로 복사하지 않는다.

## 4. 패시브와 진화의 일반 구조

**메커니즘.** 패시브도 같은 장비 데이터에 `isPowerUp=true`를 두고 레벨별 스탯 증가를 적용한다. 진화는 별도 조건 검사다. 원본 장비, 필수 보유 장비, 최대 레벨이 필요한 장비, 특수 조건, 보상 추첨에서의 자격을 분리한다. 조건 충족과 실제 보상 획득 시점은 다르다. 원본 제거 여부도 데이터로 분기한다.

**근거.** D-W의 `isPowerUp`, `isEvolution`, `evolvesFrom`, `requires`, `requiresMax`, `hasUniqueRequirements`, `skipRemovingBaseWeapon`, `evoInto`, `evoSynergy`; `LevelUpFactory.HasEvolutionRequirements`, `GetAvailableEquipmentForEvolution` (E5); 상자의 `prizeTypes` (D-S).

**수치 감각.** 익명 대표 패시브 10종은 주로 약 5레벨, 추가 개수형은 2레벨인 예가 있다. 단계마다 배율 +0.1, 방어 +1, HP 비율 +0.2, 회복 원시값 +0.2, 쿨다운 계수 -0.08 등이 보인다. 실제 레시피·고유 조합은 기록하지 않는다. '모든 진화는 최대레벨 패시브 필요' 또는 '항상 10분 후부터만 진화 가능'이라는 전역 규칙은 근거와 맞지 않는다.

## 5. 경험치 곡선·젬·자석

**메커니즘.** 경험치는 누적값으로 유지하고 현재 레벨의 누적 경계와 비교한다. 다음 레벨까지 필요한 양과 누적 총량을 구분해야 한다. 레벨업 때 XP 전체를 0으로 만드는 구조가 아니다.

확인한 경계 함수는 `T(L) = min(5 + 1.5 × floor(L/20), 8) × L²`다. `T(L)`은 현재 레벨 L에서 다음 레벨로 넘어갈 누적 XP 경계로 읽힌다. HUD의 현재 진행량은 `누적XP - T(L-1)`, 구간 크기는 `T(L)-T(L-1)`이다. 20/40 레벨 경계에서 계수도 바뀌므로 단순한 '매레벨 일정량 증가'가 아니다.

**근거.** `LevelUpFactory.CalculateXpFactor`, 생성자의 `_defaultXPFactor=5`; `CharacterController.LevelUp` (`0x06006700`)는 레벨을 올리고 XP는 차감하지 않음; `GameManager.FirePlayerXpUpdated` (`0x06007d0f`)가 구간 진행값을 신호로 전달 (E2/E5/E7).

**수치 감각.** 대표 누적 경계는 L1 약 5, L10 약 500, L19 약 1,805, L20 약 2,600, L39 약 9,886.5, L40 약 12,800. 마지막 두 값을 포함한 것은 구간 계수 변경을 보여주기 위한 샘플이며 레벨표 전체를 옮긴 것이 아니다.

젬은 색상과 정확한 XP 값이 일대일 대응하지 않는다. `Gem.SetValue`에서 값 1~2는 파랑, 3~9는 초록, 그 외는 빨강 그룹으로 표시한다. 합산된 젬은 큰 값을 가질 수 있다. `GameManager.SpawnGems` (`0x06007d37`)와 `CondenseGems` (`0x06007d38`)는 약 400개 한도와 화면 밖 젬 합산 경로를 갖고, 회수한 젬의 `Value`를 남은 젬에 더해 보상을 보존한다.

자석은 근처 수집 zone과 별도 전체 회수 효과를 구분해야 한다. `PlayerStatsUpgrade`는 반경 비율 증가 후 크기를 갱신한다. D-I의 전체 수집 아이템 `value=500`을 실제 반경·XP·젬 한도로 단정하지 않는다. 기본 zone의 절대 반경과 전체 수집 효과의 상세 탐색 범위는 이번 조사에서 미확정이다.

## 6. 적 스폰·이벤트·30분 구조

**메커니즘.** 스테이지의 시간별 행이 일반 적 목록·최소 수·생성 간격·보스·상자·이벤트를 정한다. 정규 스폰 타이머와 최소 적 수를 채우는 보충 처리가 구분된다. 이벤트 스웜은 일반 적 보충 함수의 이름과 같다고 같은 기능으로 보면 안 된다.

**근거.** D-S의 `minute`, `minimum`, `frequency`, `enemies`, `bosses`, `events`, `treasure`, `mods.TimeLimit`; `Stage.StartTimers` (`0x0600247d`)의 RegisterMillis, `Stage.SwarmCheck`의 최소 보충, `CanSpawnEnemies` (`0x060024db`)의 maximum 검사 (E7).

최소 보충 목표는 대략 `min(minimum × 최소수보정 × 온라인보정, maximum)`이다. 정규 타이머는 유효 roster 항목마다 한 개씩 생성한 뒤 최소 보충을 실행하므로 주기당 총 한 마리로 고정되지 않는다. 생성 실패 시 반복 횟수에도 한도가 있다. 난이도 보정은 최소 수·최대 수뿐 아니라 주기를 나누는 방식으로 빈도에도 영향을 준다. 데이터의 `minimum`은 실제 매 프레임 활성 적 수 또는 절대 상한과 같지 않다.

**위치.** 확인한 기본 경로는 **원형 링이 아닌 화면 주위 사각 띠**다. `SpawnOneUnitInOuterRect` (`0x060024eb`) → `MathTools.RandomOutside(_spawnOuterRect, _spawnInnerRect)`로 두 사각형 사이를 뽑는다. 특정 보스/이벤트의 화면 내부 생성은 별도일 수 있다.

**수치 감각.** 대표 기본 스테이지의 최소 수는 약 10~300, 일반 주기는 약 100~1,000ms다. 30분 행은 적 목록을 비우고 보스 및 `CYCLE_COMPLETE` 이벤트를 갖는다. 제한 시간은 1,800초다. '30분 순간 무조건 즉시 결과로 종료'라고 단정할 근거는 없으며, 종료 국면의 실제 소요 시간은 미관찰이다.

이벤트는 `eventType`, `delay`, `repeat`, `chance`, `duration`을 갖는다. 대표 스웜은 지연 약 1.2~5초·반복 1~20, 벽 형태 이벤트는 지속 약 10~30초인 데이터 예가 있다. 엘리트/보스는 시간별 보스 목록과 특수 적 구현, 별도 풀로 분리된다. 모든 엘리트의 공통 배율은 미확정이다.

## 7. 적 AI·넉백·피격·데미지

**메커니즘.** 일반 추적은 목표와 자신의 위치 차이를 정규화한 방향이다. fixedDirection과 특수 이동은 예외다. 넉백은 피격 상태에서 추적 방향을 반대로 보내는 계수로 구현한 경로가 있다. 플레이어 피격 잠금과 투사체의 이미 맞은 대상 기록은 서로 다른 장치다.

**근거.** `EnemyController.CalculateCurrentDirection` (`0x060072e7`), `CalculateDirectionAndVelocity` (`0x060072e8`), `GetDamaged` (`0x060072f0`); `CharacterController.GetDamaged` (`0x06006754`), `OnGetDamaged`; `Projectile.HasAlreadyHitObject`의 `HashSet<IDamageable>` (E4).

| 계산 | 확인한 일반 경로 |
|---|---|
| 적 이동 | 방향 × 전역 EnemySpeed × (적 speed/100) × Slow × 넉백 계수 |
| 넉백 계수 | 평상시 1, 피격 중 `-(적 KnockBack × 입력 damageKb)` |
| 무기 공격력 | 보정 무기 power × 캐릭터 최종 power + 별도 고정 보너스 |
| 치명타 판정 | 난수열 값 < `critChance × Luck`인 분기 |
| 치명타 배수 | 성공 시 `critMul × 별도 보너스 배수`, 실패 시 1 |
| 적 피해 | 속성 취약 배수를 적용한 뒤 DealDamage; 모든 특수 무기에 동일한 단일 공식이라고 단정하지 않음 |
| 플레이어 피해 | 일반 경로에서 양수 방어를 차감하고 최소 1; 보호막·특수 모드 선행 분기 있음 |

**수치 감각.** 기본 플레이어 피격 잠금은 약 120ms + 무적시간 보너스다. D-W 일부 샘플은 기본 치명타 확률 0.2, 배수 2를 갖지만 모든 무기가 치명타를 쓰는 것은 아니다. `hitBoxDelay`의 누락 기본은 약 1,000ms이며 개별 무기가 바꿀 수 있다. 적 `speed` 약 80~140은 전역 속도의 0.8~1.4 계수로 들어간다.

공통 `Weapon.DealDamage`는 `PPower × CalcCritMul`을 전달하며 별도 피해 난수 분산은 이 경로에서 확인되지 않았다. 파생형 override까지 전수 검사한 결과는 아니다.

적끼리 밀어내기는 `PhysicsManager.InitPhysicsColliders`의 `CircleSpecificCollider` 등록, R-tree 후보 조회, 원 반경 합과 중심 거리 비교로 이어진다. 겹친 깊이의 약 절반(+epsilon)씩 양쪽 위치를 반대로 보정하는 경로가 있다 (E10). 플레이어-적 접촉은 별도 collider 경로다. 적 전체에 적용되는 보편적인 피격 무적 시간, 모든 투사체의 재피격 집합 초기화 시점, 물리 solve의 최종 반복 횟수는 미확정이다.

**적 HP.** `EnemyController.OnRecycleEnemy` (`0x06007300`)는 일반적으로 `데이터 maxHp × 전역HP배율 × 난이도HP배율 × 캐릭터 Curse × 스테이지HP배율`을 사용한다. `_hpXLevel` 분기는 이를 덮어써 데이터 HP에 플레이어 레벨(선택적 최소/최대 제한)을 곱하고 전역·난이도·스테이지 배율을 적용한다. 이 분기에는 같은 Curse 곱이 없다. 보스는 추가 보스 HP배율이 있다 (`InitEnemy`, `UpdateBaseHealth`, E11). 그러므로 모든 적이 항상 레벨 비례·동일 Curse 보정이라고 요약하면 틀린다.

## 8. 상자·드롭·맵 픽업

**메커니즘.** 적 처치 보상, 파괴물/맵 픽업, 상자 보상 추첨을 분리한다. 상자는 보상 종류와 슬롯, 확률, 진화 자격을 결합한다. 회복·코인·전체 수집·시간 정지·장비·해금 픽업은 효과 종류마다 다른 의미의 값을 사용한다.

**근거.** `TreasureFactory.GenerateNewPrizes`, `MakePrizePairFromAvailablePowerUps`, `MakePrizes` (E2); `LootManager`, `WeightedItem/WeightedStore/WeightedWeapon`; D-S `treasure.chances`, `level`, `prizeTypes`, 선택적 `fixedPrizes`; D-I와 각 Pickup 파생형.

**수치 감각.** 대표 상자에는 확률 3칸과 보상 종류 5칸의 데이터 구조가 있다. 이것만으로 3/5개의 보상이 항상 나온다고 해석하지 않는다. 대표 코인 값은 1, 작은 묶음 10, 큰 묶음 100, 회복 픽업 값은 30이다. 실제 회복량은 최대 HP와 특수 효과에 제한될 수 있다. 희귀도 원시값 예는 회복 12·전체 수집 2이며, 확률 분모를 확인하지 않고 12%/2%라고 쓰지 않는다.

10분 이후 진화 슬롯이 보이는 상자가 있지만 더 이른 행의 예외도 있다. 상자 생성 시간·획득 시간·개봉 시간 중 무엇이 조건에 참여하는지 모든 경로를 확인하지 않았으므로 전역 시간 규칙으로 정리하지 않는다. 맵 장비 획득으로 슬롯 한도를 넘는지 등 세부 예외는 미확정이다.

## 9. 난이도 곡선과 페이싱

**메커니즘.** 매분 같은 적 HP를 등비로 올리는 곡선보다 **종 교체 + 밀도/간격 + 이벤트 + 보스 + 보상**을 함께 편집하는 타임라인에 가깝다. 후반에 적 수가 많아져도 개별 적 HP는 낮아지고 XP가 커지는 행이 있다. 보스 구간의 일반 적 수를 낮춰 압박의 성격을 바꾼다.

**근거.** D-S의 대표 기본 스테이지 키 `FOREST`(위치 식별용 최소 인용)와 D-E의 `enemies[]` 참조 대조. 아래는 보스를 제외한 일반 적 원시 데이터 범위다. 이 표의 maxHp는 최종 체력으로 확정한 값이 아니다.

| 분 | 최소 적 수 | 주기(ms) | 적 raw maxHp | speed 원시값 | 적 power | XP |
|---:|---:|---:|---:|---:|---:|---:|
| 0 | 15 | 1,000 | 약 0.5 | 140 | 5 | 1 |
| 2 | 50 | 500 | 약 0.1~0.5 | 140 | 5 | 1 |
| 5 | 10 | 1,000 | 약 15 | 100 | 10 | 2.5 |
| 10 | 10 | 500 | 약 7~15 | 100 | 10 | 2.5 |
| 15 | 100 | 100 | 약 15~27 | 100~140 | 10~14 | 2~2.5 |
| 20 | 100 | 100 | 약 15~50 | 80~140 | 10~20 | 2.5~3 |
| 29 | 300 | 100 | 약 5 | 140 | 10 | 30 |

**시간 보정.** 반전 모드용 `inverse.TimeMods` 샘플에는 HP +0.05/분, 속도 +0.005/분이 있다. `Stage.CheckMinute`는 기존 계수에 증가분을 더하므로 해당 경로는 선형 누적이며 매분 복리 곱셈이 아니다 (E7). 이를 기본 모드 전체의 자동 성장 공식으로 일반화하지 않는다. 캐릭터 레벨/모드/적 특성에 따른 실효 HP까지 읽어야 실제 처치 시간을 비교할 수 있다.

## 10. UI/UX와 선택 자원

**메커니즘.** HUD는 상태를 요약하고 레벨업은 잠깐 멈춘 선택으로 성장 방향을 정한다. 리롤은 새 후보 추첨, 스킵은 이번 선택을 포기하고 XP 보상 경로, 봉인은 해당 장비를 이후 후보군에서 제외하는 별도 상태다. 결과 화면은 한 판 통계와 무기별 성과·해금을 보여준다.

**근거.** `LevelUpPage`의 Skip/Reroll/Banish 버튼 및 남은 횟수 필드, `Reroll`, `BanishWeapon`, `LevelUpSkip`; `LevelUpFactory._levelUpOptions`, `GetLevelUpOptions` (`0x06007e58`), `IsBanished`; `RecapPage`의 생존시간/Gold/Levels/Enemies/WeaponRecap/Achievements 필드와 `GenerateWeaponRecap`; `GameStatePaused` (E2/E3/E5).

**수치 감각.** 기본 선택지는 3개, 행운 분기로 1개를 더 얻는 경로가 있어 보통 3~4개다. 후보 부족·특수 캐릭터·별도 선택 모드는 예외다. `GetLevelUpOptions`는 행운에 따른 비교를 포함하지만 확률의 모든 특수 보정을 복원하지 않았다. 스킵 XP 계산은 `(다음 누적 경계 - 현재 누적XP) × 0.2`인 일반 경로가 확인된다 (`GameManager.GetLevelUpSkipXpToGrant`, `0x06007d24`). 이를 항상 고정 20% 전체 레벨 XP 지급이라고 해석하지 않는다.

HUD의 체력, XP/레벨, 시간, 재화, 장비/능력치 표시 요소는 관련 UI 타입·XP 신호·장비 UI에서 확인된다. 위치·글자 크기·터치 조작성·적과의 대비·애니메이션 시간은 실제 화면을 관찰하지 않아 미검증이다. 원작의 HUD 배치를 그대로 권장하지 않는다.

## 11. 성능 기법

**메커니즘.** 생성/폐기를 반복하는 대상에 풀을 두고, 가까운 것만 충돌 후보로 찾고, 많은 적의 이동을 묶어서 처리한다. 피해 숫자는 독립 텍스트 UI를 무한 생성하기보다 자릿수 스프라이트를 모아 그리는 경로다.

**근거.** `EnemyFactory`의 warm/top-up/seed/cap, `GameManager`의 `_gemPool/_coinPool`, `Objects.Pools.BulletPool`; `EnemiesManager.RunMovementJob`의 NativeArray와 `IJobParallelFor`; `PhaserPort.World._groupRTrees/_staticTree`, `EnsureTreeBuilt`, `RBush.search`; `DamageNumberManager.AddBob/LateUpdate` (E2/E7/E8).

| 기법 | 확인된 규모·분기 | 해석 주의 |
|---|---|---|
| 적 상한/풀 | Stage 생성자의 permanent enemy 기본 maximum 약 300, shared pool 약 500, boss pool 약 4; seed 약 8, top-up 약 16~128 | charm·특수모드로 상한 변경. 이벤트 포함 전체 적의 절대 상한은 아님. StageData.spawnMax와 이 상한을 연결하는 근거는 미확정 |
| 투사체 | 대표 무기 poolLimit 약 20~100 | 전역 투사체 총상한이라고 볼 수 없음 |
| 젬 | 약 400 한도 뒤 값 보존 합산 | 보상을 삭제하는 최적화가 아님 |
| 이동 병렬화 | IJobParallelFor의 batch 약 100 | 호출 경로의 존재이며 실제 프레임 시간/동시 적 수 측정이 아님 |
| 공간 분할 | R-tree 계열 RBush/AABB 검색 지원 | `_useTree` 실제 활성값과 모든 충돌의 사용 여부는 미확정 |
| 피해 숫자 | 약 2초 수명, LiveBobCount >16,000에서 신규 거부; 화면 bounds 밖 거부 | Bob은 자릿수 단위. 16,000개의 완성 숫자를 보장하는 수치가 아님 |

따라서 원작이 '그리드 64px를 쓴다', '항상 적 300마리만 지원한다', '숫자 16,000개를 웹에서도 표시해도 된다'고 결론 내릴 수 없다. 웹은 별도 예산과 실측이 필요하다.

## 12. 영구 성장과 해금

**메커니즘.** 판 안의 장비 강화와 판 밖의 영구 업그레이드를 분리한다. 상점은 가격·구매 단계·환불·활성 여부를 관리한다. 해금은 행동 이벤트와 조건 데이터가 보상을 열어 주는 구조다. 캐릭터/스테이지/장비/업그레이드를 각각 보상 대상으로 둘 수 있다.

**근거.** `PlayerStats.GetPrice/GetRefundAmount/ApplyMarkup/Refresh` (E6), `PowerUpsPage.Purchase/RefundPowerUps/ToggleActive` (E3), D-P; `Achievements.AchievementData`의 `characterToUnlock/charactersToUnlock/stageToUnlock/weaponToUnlock/powerUpToUnlock/UnlockConditions`; `AchievementUnlockConditionData`의 필요 레벨·생존 초·처치 수·종류·장비·스테이지·캐릭터 필드 (E3), D-A.

**수치 감각.** 대표 상점은 공격 계수 +0.05씩 5단계, 방어 +1씩 3단계, 최대 HP +0.1씩 3단계, 회복 +0.1씩 5단계, 쿨다운 -0.025씩 2단계인 예가 있다. 가격의 전체 재귀식·재구매 순서별 차이는 전수 복원하지 않았으므로 경제 밸런스 표로 재사용하지 않는다.

해금 조건 타입에는 레벨 도달, 특정 시간 생존, 스테이지 플레이, 아이템/장비 발견, 지정 적 종류 처치, 장비 레벨/진화, 특정 캐릭터 발견 등이 있다. 조건 조합의 AND/OR 우선순위와 소급 달성의 모든 예외는 미확정이다. 우리 게임에서는 독자적인 임계값과 설명을 만든다.

D-A 첫 50개 항목에서 양수 임계값만 모으면 필요 레벨은 약 4~80, 생존 시간은 약 60~1,800초다. 이는 해금 이벤트의 규모를 보여주는 대표 범위이며 실제 캐릭터별 조건 목록을 옮긴 것이 아니다.

## 인계 시 남은 확인 항목

| 항목 | 상태 | 후속 확인 방법 |
|---|---|---|
| 루프·스탯·무기 성장·진화 일반조건 | 주요 정적 구조 확인 | 특수 모드 예외를 별도 대상으로 좁혀 검사 |
| XP·젬·스폰 위치·시간별 데이터 | 주요 정적 구조/대표값 확인 | 실제 1판에서 경계 레벨과 보상 보존 대조 |
| 일반 피해·넉백·치명타 | 주요 경로 확인 | 모든 패턴/특수 피해의 예외와 재피격 간격 대조 |
| 밀어내기·HP 최종 스케일 | 주요 정적 경로 확인 | 보스/특수 모드의 예외, 물리 solve 반복 횟수와 실제 런타임 설정 대조 |
| HUD 배치·드롭 확률·체감 난이도 | 부분 확인 | 실행 화면·추첨 함수·모드별 플레이 표본 필요 |
| 풀·R-tree·병렬 이동 | 구현 존재 확인 | 실제 활성 옵션·동시 수·프레임 비용은 런타임 측정 필요 |

막힌 항목은 위에서 미확정으로 남겼다. 이번 요청의 파일 범위에 따라 `Attention.md`나 다른 팀 산출물은 수정하지 않았다. 설치본의 지시문을 실행하지 않았고, 외부 데이터 업로드·Git 명령·커밋·푸시도 수행하지 않았다.
