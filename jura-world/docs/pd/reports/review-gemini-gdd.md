독립 기획·데이터 검토를 마치고 [review-gemini.md](file:///Users/izowooi/git/creative-plate/jura-world/docs/design/review-gemini.md) 작성을 완료했습니다. (다른 파일 수정 및 git 명령 없음)

### 주요 발견 요약
1. **진화 재료와 `scaling` 불일치 모순:** [weapons.json](file:///Users/izowooi/git/creative-plate/jura-world/src/data/weapons.json#L689-L720)의 `bamboo_clap`(대나무 박수)은 진화 재료가 `pocket`(나눔 주머니, `amount` +1/+2)인데, 정작 원본과 진화형(`bamboo_playground`) 모두 `scaling.amount: false`로 막혀 있어 무효 패시브를 강제합니다.
2. **진화 후 DPS 폭락 및 시너지 증발 ('역진화'):**
   - `bubble_ball`(L6 기본 96 DPS, 개수+4 시 224 DPS, 원거리)이 `bubble_cuddle`(오라, 20~45 DPS, 근거리 115px)로 진화하면 단일·보스 DPS가 53~80% 감소하고, 투자한 `amount`·`duration`·`projectileSpeed`가 모두 무효화됩니다.
   - 15:00 보스전에서는 일반 적이 전부 퇴장([stages.json](file:///Users/izowooi/git/creative-plate/jura-world/src/data/stages.json#L32-L33))하므로, 서로 다른 대상만 잇는 `chain` 무기(`bloom_parade`, `glitter_string`)는 보스에게 1회만 적중해 `amount` 시너지가 사라지고 단일 DPS가 급감합니다(`bloom_parade` 54.1 DPS).
3. **'느긋하게' 난이도의 경험치 역설:** [stages.json](file:///Users/izowooi/git/creative-plate/jura-world/src/data/stages.json#L44-L52)에서 `spawnMultiplier: 0.8`이 `batch`를 20~33% 줄여 맵의 총 경험치 공급량까지 감소시키므로, 초보자 모드에서 오히려 레벨업과 진화가 늦어집니다.
4. **도달 불가능한 행운 상한 및 함정 장비:** [passives.json](file:///Users/izowooi/git/creative-plate/jura-world/src/data/passives.json#L272-L299)의 `bell`(+0.48)과 [upgrades.json](file:///Users/izowooi/git/creative-plate/jura-world/src/data/upgrades.json#L263-L293)의 `smile`(+0.24)을 모두 합쳐도 4번째 카드 확률은 최대 `18%`라 상한(`0.2`)에 도달할 수 없으며, `blanket`(포근 담요)과 `tea`(따뜻한 보리차)는 기회비용 대비 성능이 현저히 낮습니다.

상세 검산 표와 영향도 순 **우선 수정 제안 Top 10(대상 파일 및 구체적 수치)**은 [review-gemini.md](file:///Users/izowooi/git/creative-plate/jura-world/docs/design/review-gemini.md)에서 확인하실 수 있습니다.
