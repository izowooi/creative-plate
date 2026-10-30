# 3단계 에셋 전달·검수 기록

2026-10-30 · 디자이너. 기준 이미지를 보존하고 요청서의 id를 manifest key로 사용한다.

- 요청 대응: 168/168. manifest 항목: 174 (블록/콤보 저·중·고 음높이 변형 6개 추가 포함).
- 이번 단계 API 이미지 원본: **74/200장**. 배치 격자에서 파생된 아이콘과 기존 기본 스프라이트 재사용은 API 생성 장수에 중복 계산하지 않았다.
- 오디오 견적 예약 합계 상한: **62.1/80크레딧**. 실패/미생성 요청도 포함한 보수적 합계이며 실제 청구 금액을 주장하지 않는다. 견적·모델·성공 여부는 `art-src/phase3/audio/ledger.json`.
- 종류별 요청 대응: character_pose 21, portrait 7, enemy 12, boss 1, effect 23, projectile 10, icon 47, pickup 8, ui 12, tile 5, bgm 3, sfx 19.

## 로딩 계약

`public/assets/manifest.json`은 배열이다. `image`는 image loader, `audio`는 audio loader에 그대로 전달한다. `spritesheet`는 frameWidth/frameHeight를 사용하고 endFrame은 frames-1이다. frameNames는 프레임 번호 순서의 설명이다.

- 가로 시트: `pickup_chest` closed/open, `ui_button` normal/selected/disabled, `ui_choice_actions` reroll/skip/seal, `ui_joystick` ring/handle, `ui_result` success/finish.
- 캐릭터 기본 scale=72/256은 여백 제외 콘텐츠 높이72px 기준이다. 비정사각 비율을 보존한다. 신규 P2는 동일한 sprite 캔버스와 중심 피벗을 쓰는 정적 포즈이며 코드 트윈으로 전환한다. 애니메이션 프레임으로 순서 재생하지 않는다.
- 초상화는 승인 base를 얼굴·귀·날개·의상이 모두 남는 256 정사각 카드에 담았다. 아리의 날개를 자르는 크롭은 하지 않았다.
- 일반 적은 256 정사각/보스512 정사각의 투명 프레임이다. manifest scale은 프레임 전체 표시높이56/180px 기준이며 실제 알파 콘텐츠는 여백만큼 작다.
- `elite_ring`은 빈 중심의 점선 오버레이다. `danger_ring`은 오른편의 약60도 점선 호 조각이며 같은 중심으로 회전·복제하여 100도 빈틈을 남긴다. `danger_arrow`는 오른쪽으로 향한다.
- 공통 퐁/레벨업/진화는 요청서가 허용한 1장+scale/alpha 트윈이다. 장판 내부는 최대20% 알파다. 파티클·tint·개체 복제·선 연결은 Phaser 통합에서 처리한다.
- 무기 아이콘은 같은 생성 원본에서 별도128 정사각으로 파생한다. 진화는 작은 꽃 배지를 더했다. 아이콘에 장판용 저알파 보정은 적용하지 않는다.
- 9-slice: 버튼16px, 패널·레벨카드24px. 그림에 글자를 굽지 않았다. 제목의 textSafeRect, HUD의 fillRect는 manifest 보조 필드다.
- UI 기본 도형·예고 오버레이는 선/여백 정확성을 위해 Pillow로 결정론적 제작하고, 꽃·하트·결과 장식은 GPT 생성본을 합성했다.
- 바닥은 생성 원본을 저채도·저대비로 보정하고 4방향 미러 배열했다. 반대편 픽셀 일치와 3×3 반복을 확인했다. 장식은 별도의 props 파일이다.

## 사운드와 검증 범위

- BGM 3곡은 Sonilo 원본, SFX는 Seed Audio와 Mirelo 생성본이다. 48kHz PCM24 master WAV는 `art-src/phase3/audio/masters/`, 게임용 OGG는 `public/assets/audio/`.
- BGM 3곡의 측정 음량은 약 -18.00 LUFS, true peak는 -1dB 아래다. 길이는 타이틀63.9초/들판90초/보스69.02초다. 모델의 페이드 아웃 구간을 제외하고 100ms 원형 크로스페이드와 25ms 경계 보간으로 첫·끝 샘플의 차이를0으로 만들며 무음·앞뒤 볼륨 페이드는 삽입하지 않는다.
- SFX는 요청 길이로 onset을 정렬·트림하고 mono로 정규화했다. 블록·콤보는 각각 저·중·고3개 파일을 별도로 제공한다.
- 자동 검증: 요청 누락/중복 key/실제 경로/캔버스·프레임/알파·테두리 잘림/타일 반대편 픽셀/OGG 48kHz·채널을 검사한다. 검증 증거는 `art-src/phase3/validation-all.json` 및 `audio/audio-validation.json`.
- 15개 기존 아트 도구 테스트를 통과했다. 대표 이미지와 격자 분할 결과를 직접 열어 검수했으며, 불필요한 배경 조각과 효과의 잘못된 피사체를 수정했다.
- **통합 QA 잔여:** 실제 플레이에서 tint·중첩·충돌 범위·포즈 전환시 크기감, 청감상 BGM 화성 연결·연타 피로도를 확인한다. 파형 연속성 검증과 실제 청감 확인은 구분한다. 게임 코드와 package.json을 수정하지 않아 게임 빌드/플레이 통합 완료로 표시하지 않는다.

## 요청별 경로

| id | 우선순위 | 종류 | 최종 경로 | 상태 |
| --- | --- | --- | --- | --- |
| `character_anni_base` | P0 | character_pose | `/assets/characters/anni/sprite.png` | 완료 |
| `portrait_anni` | P1 | portrait | `/assets/characters/anni/portrait.png` | 완료 |
| `character_anni_hurt` | P2 | character_pose | `/assets/characters/anni/hurt.png` | 완료 |
| `character_anni_win` | P2 | character_pose | `/assets/characters/anni/win.png` | 완료 |
| `character_mongi_base` | P0 | character_pose | `/assets/characters/mongi/sprite.png` | 완료 |
| `portrait_mongi` | P1 | portrait | `/assets/characters/mongi/portrait.png` | 완료 |
| `character_mongi_hurt` | P2 | character_pose | `/assets/characters/mongi/hurt.png` | 완료 |
| `character_mongi_win` | P2 | character_pose | `/assets/characters/mongi/win.png` | 완료 |
| `character_blue_base` | P0 | character_pose | `/assets/characters/blue/sprite.png` | 완료 |
| `portrait_blue` | P1 | portrait | `/assets/characters/blue/portrait.png` | 완료 |
| `character_blue_hurt` | P2 | character_pose | `/assets/characters/blue/hurt.png` | 완료 |
| `character_blue_win` | P2 | character_pose | `/assets/characters/blue/win.png` | 완료 |
| `character_mickey_base` | P0 | character_pose | `/assets/characters/mickey/sprite.png` | 완료 |
| `portrait_mickey` | P1 | portrait | `/assets/characters/mickey/portrait.png` | 완료 |
| `character_mickey_hurt` | P2 | character_pose | `/assets/characters/mickey/hurt.png` | 완료 |
| `character_mickey_win` | P2 | character_pose | `/assets/characters/mickey/win.png` | 완료 |
| `character_ari_base` | P0 | character_pose | `/assets/characters/ari/sprite.png` | 완료 |
| `portrait_ari` | P1 | portrait | `/assets/characters/ari/portrait.png` | 완료 |
| `character_ari_hurt` | P2 | character_pose | `/assets/characters/ari/hurt.png` | 완료 |
| `character_ari_win` | P2 | character_pose | `/assets/characters/ari/win.png` | 완료 |
| `character_lucy_base` | P0 | character_pose | `/assets/characters/lucy/sprite.png` | 완료 |
| `portrait_lucy` | P1 | portrait | `/assets/characters/lucy/portrait.png` | 완료 |
| `character_lucy_hurt` | P2 | character_pose | `/assets/characters/lucy/hurt.png` | 완료 |
| `character_lucy_win` | P2 | character_pose | `/assets/characters/lucy/win.png` | 완료 |
| `character_mao_base` | P0 | character_pose | `/assets/characters/mao/sprite.png` | 완료 |
| `portrait_mao` | P1 | portrait | `/assets/characters/mao/portrait.png` | 완료 |
| `character_mao_hurt` | P2 | character_pose | `/assets/characters/mao/hurt.png` | 완료 |
| `character_mao_win` | P2 | character_pose | `/assets/characters/mao/win.png` | 완료 |
| `raccoon` | P0 | enemy | `/assets/enemies/raccoon.png` | 완료 |
| `mole` | P0 | enemy | `/assets/enemies/mole.png` | 완료 |
| `crow` | P0 | enemy | `/assets/enemies/crow.png` | 완료 |
| `bee` | P0 | enemy | `/assets/enemies/bee.png` | 완료 |
| `hedgehog` | P0 | enemy | `/assets/enemies/hedgehog.png` | 완료 |
| `boar` | P0 | enemy | `/assets/enemies/boar.png` | 완료 |
| `lamb` | P0 | enemy | `/assets/enemies/lamb.png` | 완료 |
| `squirrel` | P0 | enemy | `/assets/enemies/squirrel.png` | 완료 |
| `otter` | P0 | enemy | `/assets/enemies/otter.png` | 완료 |
| `elite_raccoon` | P0 | enemy | `/assets/enemies/elite_raccoon.png` | 완료 |
| `elite_hedgehog` | P0 | enemy | `/assets/enemies/elite_hedgehog.png` | 완료 |
| `elite_otter` | P0 | enemy | `/assets/enemies/elite_otter.png` | 완료 |
| `boss_capybara` | P0 | boss | `/assets/bosses/boss_capybara.png` | 완료 |
| `elite_ring` | P0 | effect | `/assets/effects/elite_ring.png` | 완료 |
| `boss_ring_projectile` | P0 | projectile | `/assets/projectiles/boss_ring_projectile.png` | 완료 |
| `danger_arrow` | P0 | effect | `/assets/effects/danger_arrow.png` | 완료 |
| `danger_ring` | P0 | effect | `/assets/effects/danger_ring.png` | 완료 |
| `weapon_petal` | P0 | projectile | `/assets/projectiles/weapon_petal.png` | 완료 |
| `evolution_bloom_parade` | P0 | effect | `/assets/effects/evolution_bloom_parade.png` | 완료 |
| `weapon_hoop` | P0 | projectile | `/assets/projectiles/weapon_hoop.png` | 완료 |
| `evolution_acorn_picnic` | P0 | effect | `/assets/effects/evolution_acorn_picnic.png` | 완료 |
| `weapon_bubble_ball` | P0 | projectile | `/assets/projectiles/weapon_bubble_ball.png` | 완료 |
| `evolution_bubble_cuddle` | P0 | effect | `/assets/effects/evolution_bubble_cuddle.png` | 완료 |
| `weapon_puddle` | P0 | effect | `/assets/effects/weapon_puddle.png` | 완료 |
| `evolution_jelly_constellation` | P0 | effect | `/assets/effects/evolution_jelly_constellation.png` | 완료 |
| `weapon_cloud_nest` | P0 | projectile | `/assets/projectiles/weapon_cloud_nest.png` | 완료 |
| `evolution_cloud_post` | P0 | effect | `/assets/effects/evolution_cloud_post.png` | 완료 |
| `weapon_glitter_string` | P0 | effect | `/assets/effects/weapon_glitter_string.png` | 완료 |
| `evolution_ribbon_dance` | P0 | effect | `/assets/effects/evolution_ribbon_dance.png` | 완료 |
| `weapon_bamboo_clap` | P0 | effect | `/assets/effects/weapon_bamboo_clap.png` | 완료 |
| `evolution_bamboo_playground` | P0 | effect | `/assets/effects/evolution_bamboo_playground.png` | 완료 |
| `weapon_blanket` | P0 | effect | `/assets/effects/weapon_blanket.png` | 완료 |
| `weapon_paper_glider` | P0 | projectile | `/assets/projectiles/weapon_paper_glider.png` | 완료 |
| `weapon_popcorn` | P0 | projectile | `/assets/projectiles/weapon_popcorn.png` | 완료 |
| `weapon_pudding` | P0 | effect | `/assets/effects/weapon_pudding.png` | 완료 |
| `weapon_marshmallow` | P0 | projectile | `/assets/projectiles/weapon_marshmallow.png` | 완료 |
| `weapon_beach_ball` | P0 | projectile | `/assets/projectiles/weapon_beach_ball.png` | 완료 |
| `weapon_ribbon_wheel` | P0 | projectile | `/assets/projectiles/weapon_ribbon_wheel.png` | 완료 |
| `icon_weapon_petal` | P0 | icon | `/assets/icons/weapons/icon_weapon_petal.png` | 완료 |
| `icon_evolution_bloom_parade` | P0 | icon | `/assets/icons/weapons/icon_evolution_bloom_parade.png` | 완료 |
| `icon_weapon_hoop` | P0 | icon | `/assets/icons/weapons/icon_weapon_hoop.png` | 완료 |
| `icon_evolution_acorn_picnic` | P0 | icon | `/assets/icons/weapons/icon_evolution_acorn_picnic.png` | 완료 |
| `icon_weapon_bubble_ball` | P0 | icon | `/assets/icons/weapons/icon_weapon_bubble_ball.png` | 완료 |
| `icon_evolution_bubble_cuddle` | P0 | icon | `/assets/icons/weapons/icon_evolution_bubble_cuddle.png` | 완료 |
| `icon_weapon_puddle` | P0 | icon | `/assets/icons/weapons/icon_weapon_puddle.png` | 완료 |
| `icon_evolution_jelly_constellation` | P0 | icon | `/assets/icons/weapons/icon_evolution_jelly_constellation.png` | 완료 |
| `icon_weapon_cloud_nest` | P0 | icon | `/assets/icons/weapons/icon_weapon_cloud_nest.png` | 완료 |
| `icon_evolution_cloud_post` | P0 | icon | `/assets/icons/weapons/icon_evolution_cloud_post.png` | 완료 |
| `icon_weapon_glitter_string` | P0 | icon | `/assets/icons/weapons/icon_weapon_glitter_string.png` | 완료 |
| `icon_evolution_ribbon_dance` | P0 | icon | `/assets/icons/weapons/icon_evolution_ribbon_dance.png` | 완료 |
| `icon_weapon_bamboo_clap` | P0 | icon | `/assets/icons/weapons/icon_weapon_bamboo_clap.png` | 완료 |
| `icon_evolution_bamboo_playground` | P0 | icon | `/assets/icons/weapons/icon_evolution_bamboo_playground.png` | 완료 |
| `icon_weapon_blanket` | P0 | icon | `/assets/icons/weapons/icon_weapon_blanket.png` | 완료 |
| `icon_weapon_paper_glider` | P0 | icon | `/assets/icons/weapons/icon_weapon_paper_glider.png` | 완료 |
| `icon_weapon_popcorn` | P0 | icon | `/assets/icons/weapons/icon_weapon_popcorn.png` | 완료 |
| `icon_weapon_pudding` | P0 | icon | `/assets/icons/weapons/icon_weapon_pudding.png` | 완료 |
| `icon_weapon_marshmallow` | P0 | icon | `/assets/icons/weapons/icon_weapon_marshmallow.png` | 완료 |
| `icon_weapon_beach_ball` | P0 | icon | `/assets/icons/weapons/icon_weapon_beach_ball.png` | 완료 |
| `icon_weapon_ribbon_wheel` | P0 | icon | `/assets/icons/weapons/icon_weapon_ribbon_wheel.png` | 완료 |
| `icon_passive_sprout` | P0 | icon | `/assets/icons/passives/icon_passive_sprout.png` | 완료 |
| `icon_passive_knot` | P0 | icon | `/assets/icons/passives/icon_passive_knot.png` | 완료 |
| `icon_passive_pad` | P0 | icon | `/assets/icons/passives/icon_passive_pad.png` | 완료 |
| `icon_passive_picnic` | P0 | icon | `/assets/icons/passives/icon_passive_picnic.png` | 완료 |
| `icon_passive_pinwheel` | P0 | icon | `/assets/icons/passives/icon_passive_pinwheel.png` | 완료 |
| `icon_passive_metronome` | P0 | icon | `/assets/icons/passives/icon_passive_metronome.png` | 완료 |
| `icon_passive_pocket` | P0 | icon | `/assets/icons/passives/icon_passive_pocket.png` | 완료 |
| `icon_passive_cushion` | P0 | icon | `/assets/icons/passives/icon_passive_cushion.png` | 완료 |
| `icon_passive_tea` | P0 | icon | `/assets/icons/passives/icon_passive_tea.png` | 완료 |
| `icon_passive_shoes` | P0 | icon | `/assets/icons/passives/icon_passive_shoes.png` | 완료 |
| `icon_passive_bell` | P0 | icon | `/assets/icons/passives/icon_passive_bell.png` | 완료 |
| `icon_passive_basket` | P0 | icon | `/assets/icons/passives/icon_passive_basket.png` | 완료 |
| `icon_upgrade_wellness` | P1 | icon | `/assets/icons/passives/icon_upgrade_wellness.png` | 완료 |
| `icon_upgrade_padding` | P1 | icon | `/assets/icons/passives/icon_upgrade_padding.png` | 완료 |
| `icon_upgrade_footwork` | P1 | icon | `/assets/icons/passives/icon_upgrade_footwork.png` | 완료 |
| `icon_upgrade_wide_picnic` | P1 | icon | `/assets/icons/passives/icon_upgrade_wide_picnic.png` | 완료 |
| `icon_upgrade_breeze` | P1 | icon | `/assets/icons/passives/icon_upgrade_breeze.png` | 완료 |
| `icon_upgrade_long_play` | P1 | icon | `/assets/icons/passives/icon_upgrade_long_play.png` | 완료 |
| `icon_upgrade_extra_share` | P1 | icon | `/assets/icons/passives/icon_upgrade_extra_share.png` | 완료 |
| `icon_upgrade_rhythm` | P1 | icon | `/assets/icons/passives/icon_upgrade_rhythm.png` | 완료 |
| `icon_upgrade_smile` | P1 | icon | `/assets/icons/passives/icon_upgrade_smile.png` | 완료 |
| `icon_upgrade_study` | P1 | icon | `/assets/icons/passives/icon_upgrade_study.png` | 완료 |
| `icon_upgrade_collect` | P1 | icon | `/assets/icons/passives/icon_upgrade_collect.png` | 완료 |
| `icon_upgrade_encore` | P1 | icon | `/assets/icons/passives/icon_upgrade_encore.png` | 완료 |
| `icon_upgrade_coin_ribbon` | P1 | icon | `/assets/icons/passives/icon_upgrade_coin_ribbon.png` | 완료 |
| `icon_upgrade_choices` | P1 | icon | `/assets/icons/passives/icon_upgrade_choices.png` | 완료 |
| `pickup_xp_small` | P0 | pickup | `/assets/pickups/pickup_xp_small.png` | 완료 |
| `pickup_xp_medium` | P0 | pickup | `/assets/pickups/pickup_xp_medium.png` | 완료 |
| `pickup_xp_large` | P0 | pickup | `/assets/pickups/pickup_xp_large.png` | 완료 |
| `pickup_heal` | P0 | pickup | `/assets/pickups/pickup_heal.png` | 완료 |
| `pickup_magnet` | P0 | pickup | `/assets/pickups/pickup_magnet.png` | 완료 |
| `pickup_bomb` | P0 | pickup | `/assets/pickups/pickup_bomb.png` | 완료 |
| `pickup_chest` | P0 | pickup | `/assets/pickups/pickup_chest.png` | 완료 |
| `pickup_coin` | P0 | pickup | `/assets/pickups/pickup_coin.png` | 완료 |
| `fx_hit` | P0 | effect | `/assets/effects/fx_hit.png` | 완료 |
| `fx_pop` | P0 | effect | `/assets/effects/fx_pop.png` | 완료 |
| `fx_levelup` | P0 | effect | `/assets/effects/fx_levelup.png` | 완료 |
| `fx_evolve` | P0 | effect | `/assets/effects/fx_evolve.png` | 완료 |
| `fx_heal` | P0 | effect | `/assets/effects/fx_heal.png` | 완료 |
| `fx_magnet` | P0 | effect | `/assets/effects/fx_magnet.png` | 완료 |
| `fx_bomb` | P0 | effect | `/assets/effects/fx_bomb.png` | 완료 |
| `fx_revive` | P0 | effect | `/assets/effects/fx_revive.png` | 완료 |
| `ui_title_logo` | P0 | ui | `/assets/ui/ui_title_logo.png` | 완료 |
| `ui_button` | P0 | ui | `/assets/ui/ui_button.png` | 완료 |
| `ui_panel` | P0 | ui | `/assets/ui/ui_panel.png` | 완료 |
| `ui_level_card` | P0 | ui | `/assets/ui/ui_level_card.png` | 완료 |
| `ui_recommend_badge` | P0 | ui | `/assets/ui/ui_recommend_badge.png` | 완료 |
| `ui_hp_frame` | P0 | ui | `/assets/ui/ui_hp_frame.png` | 완료 |
| `ui_xp_frame` | P0 | ui | `/assets/ui/ui_xp_frame.png` | 완료 |
| `ui_pause_icon` | P0 | ui | `/assets/ui/ui_pause_icon.png` | 완료 |
| `ui_lock` | P0 | ui | `/assets/ui/ui_lock.png` | 완료 |
| `ui_choice_actions` | P0 | ui | `/assets/ui/ui_choice_actions.png` | 완료 |
| `ui_joystick` | P0 | ui | `/assets/ui/ui_joystick.png` | 완료 |
| `ui_result` | P0 | ui | `/assets/ui/ui_result.png` | 완료 |
| `tile_meadow` | P0 | tile | `/assets/tiles/tile_meadow.png` | 완료 |
| `tile_path` | P1 | tile | `/assets/tiles/tile_path.png` | 완료 |
| `deco_flowers` | P1 | tile | `/assets/props/deco_flowers.png` | 완료 |
| `deco_stump` | P1 | tile | `/assets/props/deco_stump.png` | 완료 |
| `deco_picnic` | P1 | tile | `/assets/props/deco_picnic.png` | 완료 |
| `bgm_title` | P0 | bgm | `/assets/audio/bgm/bgm_title.ogg` | 완료 |
| `bgm_meadow` | P0 | bgm | `/assets/audio/bgm/bgm_meadow.ogg` | 완료 |
| `bgm_boss` | P0 | bgm | `/assets/audio/bgm/bgm_boss.ogg` | 완료 |
| `sfx_hit` | P0 | sfx | `/assets/audio/sfx/sfx_hit.ogg` | 완료 |
| `sfx_pop` | P0 | sfx | `/assets/audio/sfx/sfx_pop.ogg` | 완료 |
| `sfx_block` | P0 | sfx | `/assets/audio/sfx/sfx_block.ogg` | 완료 |
| `sfx_levelup` | P0 | sfx | `/assets/audio/sfx/sfx_levelup.ogg` | 완료 |
| `sfx_evolve` | P0 | sfx | `/assets/audio/sfx/sfx_evolve.ogg` | 완료 |
| `sfx_chest` | P0 | sfx | `/assets/audio/sfx/sfx_chest.ogg` | 완료 |
| `sfx_button` | P0 | sfx | `/assets/audio/sfx/sfx_button.ogg` | 완료 |
| `sfx_hurt` | P0 | sfx | `/assets/audio/sfx/sfx_hurt.ogg` | 완료 |
| `sfx_heal` | P0 | sfx | `/assets/audio/sfx/sfx_heal.ogg` | 완료 |
| `sfx_magnet` | P0 | sfx | `/assets/audio/sfx/sfx_magnet.ogg` | 완료 |
| `sfx_bomb` | P0 | sfx | `/assets/audio/sfx/sfx_bomb.ogg` | 완료 |
| `sfx_coin` | P0 | sfx | `/assets/audio/sfx/sfx_coin.ogg` | 완료 |
| `sfx_unlock` | P0 | sfx | `/assets/audio/sfx/sfx_unlock.ogg` | 완료 |
| `sfx_telegraph` | P0 | sfx | `/assets/audio/sfx/sfx_telegraph.ogg` | 완료 |
| `sfx_boss` | P0 | sfx | `/assets/audio/sfx/sfx_boss.ogg` | 완료 |
| `sfx_revive` | P0 | sfx | `/assets/audio/sfx/sfx_revive.ogg` | 완료 |
| `sfx_clear` | P0 | sfx | `/assets/audio/sfx/sfx_clear.ogg` | 완료 |
| `sfx_gameover` | P0 | sfx | `/assets/audio/sfx/sfx_gameover.ogg` | 완료 |
| `sfx_combo` | P0 | sfx | `/assets/audio/sfx/sfx_combo.ogg` | 완료 |
