# 디자이너 에이전트 브리프 — 3단계: 게임 에셋 제작

너는 디자이너 에이전트다. `AGENTS.md`, `docs/art/style-guide.md`, `docs/art/asset-registry.md`를 먼저 읽어라.

## 입력
- 기획자의 에셋 요청서: `docs/design/asset-requests.md` (우선순위 P0 → P1 → P2 순서로 만든다)
- 기획서: `docs/design/gdd.md`(외형·테마 설명)
- 캐릭터 기준 이미지: `art-src/characters/<id>/base_full.png`, `public/assets/characters/<id>/base.png`
- 도구: `tools/gen_image.py`, `tools/postprocess.py`, `tools/style.py`(필요하면 개선해도 된다)

## 제작 규칙
- **이미지:** OpenAI GPT Image 2.5(`gpt-image-2.5-sunburst` 기본, 빠른 대량 작업은 `flare`)를 주로 쓴다. 배경 투명 PNG.
  - 캐릭터 포즈·초상화는 반드시 그 캐릭터의 `base_full.png`를 레퍼런스로 넣어 일관성을 지킨다.
  - 적·보스는 스타일 일관성을 위해 처음 만든 적 1~2개를 다음 적의 스타일 레퍼런스로 함께 넣는다.
  - 아이콘·UI는 한 묶음을 같은 스타일 문구로 만든다. 가능하면 한 장에 여러 아이콘을 격자로 그린 뒤 잘라 쓰는 방식도 고려한다(일관성↑, 비용↓). 잘라 쓸 때는 격자 간격을 넓게, 배경 투명으로 지시한다.
  - 배경 타일은 이음매가 없어야 한다. 생성 후 `postprocess.py`로 가장자리 오프셋 확인 또는 보정(미러/블렌드)한다. 바닥 타일은 캐릭터보다 채도가 낮고 대비가 약해서 캐릭터와 적이 잘 보여야 한다.
  - 게임 화면에서 표시 크기를 고려해 다운스케일한다(플레이어 약 72px, 일반 적 48~64px, 보스 160~200px, 투사체 24~48px, 아이콘 64px). 원본은 `art-src/`에 남긴다.
- **비폭력:** 피·상처·무기 날붙이 강조 금지. 무기는 장난감·간식·자연·마법 느낌.
- **사운드:** Higgsfield CLI(`higgsfield`, 이미 로그인됨). 사용법은 `~/.agents/skills/higgsfield-generate/SKILL.md` 참고.
  - 효과음: `seed_audio`(약 0.2크레딧) 또는 `mirelo_text_to_audio`(duration 필요). 짧고 귀엽고 밝게(타격 '톡', 소멸 '퐁', 블록 획득 '딸랑', 레벨업 '팡파레', 상자 '반짝' 등). `--wait`로 생성하고 결과 URL을 내려받아 `ffmpeg`가 있으면 ogg/mp3로 변환, 길이 트림, 음량 정규화.
  - BGM: `sonilo_music`(duration 지정, 90초 약 5.6크레딧). 타이틀·스테이지·보스 각 1곡. 루프 가능하게(앞뒤 페이드 없이). 밝은 캐주얼 퍼즐게임 분위기.
  - 사운드 예산: 최대 80크레딧. 이미지: 최대 200장.
  - 출력: `public/assets/audio/{bgm,sfx}/`.
- **VFX:** 투사체·타격·소멸 이펙트는 스프라이트(1~4프레임) + 프로그래머가 Phaser 파티클로 보강한다. 이펙트 스프라이트는 흰 코어 + 색 테두리로 만들어 tint가 잘 먹게 한다.
- **산출물 규격:** `public/assets/` 아래를 아래 구조로 정리하고, `public/assets/manifest.json`에 `{ key, path, type(image|spritesheet|atlas|audio), frameWidth?, frameHeight?, frames?, scale?, usage }` 목록을 만든다. key는 요청서의 id를 그대로 쓴다. 프로그래머가 이 manifest로 일괄 로드한다.
  - `characters/<id>/{sprite,portrait,hurt,win}.png`, `enemies/<id>.png`, `bosses/<id>.png`, `projectiles/<id>.png`, `effects/<id>.png`, `pickups/<id>.png`, `ui/<id>.png`, `icons/{weapons,passives}/<id>.png`, `tiles/<id>.png`, `props/<id>.png`, `audio/...`
- 진행 중에 P0를 먼저 모두 끝내고 `docs/art/asset-registry.md`와 manifest를 갱신한 다음, P1·P2로 넘어간다. (프로그래머가 P0만으로 먼저 통합할 수 있게)
- 큰 작업은 `tools/jobs/*.json`으로 병렬 생성(동시 4~6개).
- 결과 품질을 스스로 확인한다. 생성 이미지를 보고(이미지를 열어 확인할 수 있으면 확인하고, 아니면 알파 영역·크기·색 히스토그램을 검사), 캐릭터가 기준과 많이 다르거나 잘린 것은 다시 만든다. 대표 결과를 묶은 미리보기 시트 `docs/art/preview-*.png`를 만든다.

## 규칙
- git 금지. `src/`, `package.json`, `docs/design/` 수정 금지.
- 비용 한도를 넘길 것 같으면 멈추고 `Attention.md`에 적는다.
- 마지막 메시지에 만든 에셋 개수(종류별), 사용 크레딧·이미지 수, 미완성 항목, manifest 경로를 남겨라.
