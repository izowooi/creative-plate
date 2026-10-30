# 에셋 레지스트리 — 1단계

2026-10-30 · 디자이너. 아래 7종을 후속 제작의 기준으로 확정했다. 신규 생성 **3장 / 상한 20장**, 모두 아리 후보다. 기존 승인본 6종은 추가 생성 없이 선택·후처리했다. 핑키 산출물은 없다.

## 캐릭터별 선택 결과

| ID | 선택 모델·소스 | 선택 이유 |
|---|---|---|
| `anni` | `gpt-image-2.5-sunburst`<br>`references/_generated/v2/anni-rabbit__sunburst.png` | sunburst: ap4의 양쪽 눈을 뜬 얼굴, 둥근 적색 코, 열린 미소가 더 가깝다. flare의 윙크보다 얼굴 비교 기준으로 쓰기 좋다. 팔이 조금 벌어져 있으나 전신 균형과 양쪽 귀가 안정적이다. |
| `mongi` | `gpt-image-2.5-flare`<br>`references/_generated/v2/mongi-monkey__flare.png` | flare: 베이지 하트형 얼굴·둥근 귀·노란 모자·주황 조끼가 원본과 가깝고 양팔을 내려 정면이 안정적이다. sunburst의 든 팔보다 중립 자세에 적합하다. |
| `blue` | `gpt-image-2.5-flare`<br>`references/_generated/v2/blue-dog__flare.png` | flare: 하늘색 몸·짙은 귀·노란 볼·빨간 목수건을 유지하고 양쪽 눈을 뜬 채 팔을 내려 놓았다. sunburst의 감긴 눈과 손들기보다 얼굴과 팔다리 기준을 확인하기 쉽다. |
| `mickey` | `gpt-image-2.5-flare`<br>`references/_generated/v2/mickey-mouse__flare.png` | flare: 라임색 몸·큰 둥근 귀·노란 수염·파란 멜빵을 유지한다. 정면 대칭과 닫힌 작은 입이 안정적이고 sunburst의 기울어진 고개·벌린 입보다 중립 표정에 가깝다. |
| `ari` | `gpt-image-2.5-sunburst`<br>`art-src/characters/ari/candidates/ari-03.png` | 신규 sunburst 03: 무다리·맨머리·일체형 노란 몸, 양옆으로 올라간 작은 날개, 양쪽 w 볼터치를 모두 충족한다. 01은 상대적으로 세로로 긴 몸, 02는 옆으로 내려오는 날개여서, 03의 둥근 몸과 부드러운 상승 날개가 공중 기본 자세에 가장 잘 맞는다. |
| `lucy` | `gpt-image-2.5-flare`<br>`references/_generated/v2/lucy-cat__flare.png` | flare: 모자가 없어 이마의 짙은 줄무늬와 귀가 온전히 보인다. ap4 cutout의 회색 털·분홍 귀·볼 줄무늬에 가깝고 sunburst의 모자·멜빵보다 얼굴 기준으로 적합하다. 고개가 약간 기울어 있는 점은 후속 동작 제작 때 수평을 맞춘다. |
| `mao` | `gpt-image-2.5-flare`<br>`references/_generated/v2/mao-panda__flare.png` | flare: 흑백 덩어리·둥근 배·빨간 망토와 초록 단추를 유지한다. sunburst보다 양팔을 내린 전신과 발 간격이 안정적이며 망토가 몸 주변에 붙어 있어 기준 실루엣이 명확하다. |

## 최종 에셋 목록

모든 최종 이미지는 RGBA PNG다. `base_full.png`는 생성 원본 보존, `base.png`는 큰 기준 이미지, `sprite.png`는 게임용 콘텐츠 높이 256px와 사방 4px 여백이다. 모델은 아래 원본과 그 파생본에 공통 적용한다.

| 경로 | 크기 | 용도 | 생성 모델 |
|---|---|---|---|
| `art-src/characters/anni/base_full.png` | 1024×1536 | 보존 원본·후속 생성 입력 | `gpt-image-2.5-sunburst` |
| `public/assets/characters/anni/base.png` | 343×512 | 트림 기준 이미지 | `gpt-image-2.5-sunburst` |
| `public/assets/characters/anni/sprite.png` | 179×264 | 게임용 기본 스프라이트 | `gpt-image-2.5-sunburst` |
| `art-src/characters/mongi/base_full.png` | 1024×1536 | 보존 원본·후속 생성 입력 | `gpt-image-2.5-flare` |
| `public/assets/characters/mongi/base.png` | 377×512 | 트림 기준 이미지 | `gpt-image-2.5-flare` |
| `public/assets/characters/mongi/sprite.png` | 197×264 | 게임용 기본 스프라이트 | `gpt-image-2.5-flare` |
| `art-src/characters/blue/base_full.png` | 1024×1536 | 보존 원본·후속 생성 입력 | `gpt-image-2.5-flare` |
| `public/assets/characters/blue/base.png` | 399×512 | 트림 기준 이미지 | `gpt-image-2.5-flare` |
| `public/assets/characters/blue/sprite.png` | 207×264 | 게임용 기본 스프라이트 | `gpt-image-2.5-flare` |
| `art-src/characters/mickey/base_full.png` | 1024×1536 | 보존 원본·후속 생성 입력 | `gpt-image-2.5-flare` |
| `public/assets/characters/mickey/base.png` | 424×512 | 트림 기준 이미지 | `gpt-image-2.5-flare` |
| `public/assets/characters/mickey/sprite.png` | 220×264 | 게임용 기본 스프라이트 | `gpt-image-2.5-flare` |
| `art-src/characters/ari/base_full.png` | 1024×1024 | 보존 원본·후속 생성 입력 | `gpt-image-2.5-sunburst` |
| `public/assets/characters/ari/base.png` | 512×370 | 트림 기준 이미지 | `gpt-image-2.5-sunburst` |
| `public/assets/characters/ari/sprite.png` | 362×264 | 게임용 기본 스프라이트 | `gpt-image-2.5-sunburst` |
| `art-src/characters/lucy/base_full.png` | 1024×1536 | 보존 원본·후속 생성 입력 | `gpt-image-2.5-flare` |
| `public/assets/characters/lucy/base.png` | 345×512 | 트림 기준 이미지 | `gpt-image-2.5-flare` |
| `public/assets/characters/lucy/sprite.png` | 181×264 | 게임용 기본 스프라이트 | `gpt-image-2.5-flare` |
| `art-src/characters/mao/base_full.png` | 1024×1536 | 보존 원본·후속 생성 입력 | `gpt-image-2.5-flare` |
| `public/assets/characters/mao/base.png` | 386×512 | 트림 기준 이미지 | `gpt-image-2.5-flare` |
| `public/assets/characters/mao/sprite.png` | 201×264 | 게임용 기본 스프라이트 | `gpt-image-2.5-flare` |

## 레퍼런스와 생성 이력

기존 6종의 모델과 원본 레퍼런스는 파일명과 `references/_generated/gen_refs.py`의 설정으로 추적했다. 당시 API 호출 로그는 이번 작업에서 새로 만든 것으로 주장하지 않는다. 공식 참고 이미지는 `references/`에서 읽기만 했고 배포 에셋에 복사하지 않았다.

### anni

- 생성 입력 원본: `references/anni-rabbit/` 아래 `ap4__official__01.png`, `ap4__official__02.png`, `ap3__official__02.png`, `ap2__press__01.jpg`.
- 선택한 생성본: `references/_generated/v2/anni-rabbit__sunburst.png`. 기존 prompt 함수와 STYLE은 `references/_generated/gen_refs.py`에 있다.
- 보존 원본 SHA-256: `af4f550008e1182938a456f0736d622c6e64d92eb7bbfae9e466dfb691c169b9`.

### mongi

- 생성 입력 원본: `references/mongi-monkey/` 아래 `ap4__official__01.png`, `ap4__official__02.png`, `ap3__official__02.png`, `ap3__official__03__cutout.png`.
- 선택한 생성본: `references/_generated/v2/mongi-monkey__flare.png`. 기존 prompt 함수와 STYLE은 `references/_generated/gen_refs.py`에 있다.
- 보존 원본 SHA-256: `cbae8f77889be72198a66d3e225f85ff5a1df3e6a70ca0845f28239093f0acb4`.

### blue

- 생성 입력 원본: `references/blue-dog/` 아래 `ap4__official__01.png`, `ap4__official__02.png`, `shanghai__playstore__01.png`, `ap3__official__01.png`.
- 선택한 생성본: `references/_generated/v2/blue-dog__flare.png`. 기존 prompt 함수와 STYLE은 `references/_generated/gen_refs.py`에 있다.
- 보존 원본 SHA-256: `a1b77a159ddfa948c74edf974cbdac04866eba3c61ca65fbf615808dfbb8ede6`.

### mickey

- 생성 입력 원본: `references/mickey-mouse/` 아래 `ap2__official__01.png`, `ap2__official__02.png`, `ap3__official__01.png`.
- 선택한 생성본: `references/_generated/v2/mickey-mouse__flare.png`. 기존 prompt 함수와 STYLE은 `references/_generated/gen_refs.py`에 있다.
- 보존 원본 SHA-256: `a1f6e65c9fc64a951f97b994021976ecd65406cc2d1dcc5531a18eea0d6d0810`.

### ari

- 참조: `references/_generated/v2/ari-chick__sunburst.png`(얼굴·채색 참고만), `references/ari-chick/ap3__official__01.png`, `references/ari-chick/ap2__official__02.png`(캐릭터 정체성). 두건·발·기존 소품은 명시적으로 제외했다.
- 신규 생성: `gpt-image-2.5-sunburst`, high, 1024×1024, transparent, images edits API, 입력 3장씩. 후보 01·02·03에 1회씩 호출하고 재시도하지 않았다.
- 실행 잡: `tools/jobs/ari-phase1.json`; 프롬프트: `tools/prompts/ari-01.txt`, `ari-02.txt`, `ari-03.txt` + `tools/style.py:STYLE`.
- 후보 원본: `art-src/characters/ari/candidates/ari-01.png`, `ari-02.png`, `ari-03.png`. 03을 최종 원본에 그대로 복사했다.
- 비교 이미지: `art-src/review/ari-candidates.jpg`(검수 전용, 게임에서 로드하지 않음).
- 보존 원본 SHA-256: `2e621d71a8e269551435827b5564d2fc9fa16121d0ec953ba03436e8faa82ebc`.

### lucy

- 생성 입력 원본: `references/lucy-cat/` 아래 `ap4__official__01__cutout.png`, `ap4__press__01.png`, `ap3__official__01.png`, `ap3__official__02.png`.
- 선택한 생성본: `references/_generated/v2/lucy-cat__flare.png`. 기존 prompt 함수와 STYLE은 `references/_generated/gen_refs.py`에 있다.
- 보존 원본 SHA-256: `cbfb2a8394583a44ffdb9251693003c74b0d4bd7aa97e634baa8a7519f75dab0`.

### mao

- 생성 입력 원본: `references/mao-panda/` 아래 `shanghai__playstore__01.png`, `shanghai__press__01.jpg`, `shanghai__press__02.jpg`, `ap2__press__01.jpg`.
- 선택한 생성본: `references/_generated/v2/mao-panda__flare.png`. 기존 prompt 함수와 STYLE은 `references/_generated/gen_refs.py`에 있다.
- 보존 원본 SHA-256: `7e4d4b9512bbad53b805c21a8faae227acf0a8a63a69bfddd3441012625cb745`.

## 공통 산출물

| 경로 | 용도·출처 |
|---|---|
| `tools/gen_image.py` | generate/edit, JSON 잡 병렬 실행(기본4·최대6), 기존 출력 skip/force, 해시 로그 |
| `tools/style.py` | 공유 2D·SD·비폭력 스타일 상수 |
| `tools/postprocess.py` | 알파 trim·임계값·정사각 패딩·높이/최대크기 변환·Phaser atlas/spritesheet JSON |
| `tools/finalize_bases.py` | 이번 7종 선택과 파생본 재현(API 호출 없음) |
| `tools/test_art_tools.py` | 외부 요청 없는 계약 테스트 15개 |
| `tools/.gen-log.jsonl` | 신규 아리 3건의 모델·해시·시간·상태. API 키·원문 응답 없음 |
| `art-src/characters/selection.json` | 선택 소스·모델·크기·후처리 파라미터 |
| `art-src/review/character-atlas.png` + `.json` | 7종 정적 프레임을 묶은 atlas 예시, 1420×520. 이름은 anni/mongi/blue/mickey/ari/lucy/mao. 애니메이션 아님 |
| `docs/art/character-lineup.png` | 최종 7종 및 콘텐츠 높이 64px·80px 축소 비교. 공식 이미지 포함하지 않음 |
| `docs/art/style-guide.md` | 팔레트·선·음영·규격·비폭력·도구와 Phaser 사용법 |

## 검증과 한계

- `python3 -m unittest discover -s tools -p "test_art_tools.py" -v`: 15/15 통과. 생성 JSON·다중 image[] multipart·skip/force·안전한 오류 기록·잘못된 출력 보존·트림·패딩·일정한 프레임 배율·프레임 경계·두 JSON 형식을 검사했다.
- 실제 API 편집 호출 3건 모두 성공. 텍스트 전용 generate는 모의 응답으로 계약을 확인했고, 비용 절약을 위해 실제 추가 호출은 하지 않았다.
- 최종 PNG 21개의 알파·크기, 원본 7개의 바이트 보존, 선택 7종, atlas 좌표와 프레임 이름을 검사했다. 64px·80px 축소 비교를 육안 검수했다.
- 최초 아리 sunburst도 실제 파일에는 빨간 두건과 발 모양이 있었다. 설명보다 실제 파일을 우선해 신규 3장으로 수정했고 해결했다.
- 기존 원본은 1024×1536, 신규 아리는 1024×1024로 보존했다. 미세 알파 노이즈는 파생본에만 임계값4로 제거했다.
- 기존 승인 이미지의 의상·광택·고개 기울기에는 소폭 차이가 남는다. 기준 이미지 선택 단계이며 걷기·날갯짓 프레임이나 게임 내 피벗·충돌체·밸런스는 아직 다루지 않았다.
- Phaser 실제 런타임 로딩은 수행하지 않았다. atlas는 표준 JSON Hash 구조, spritesheet 출력은 `config`를 `load.spritesheet`에 전달하는 래퍼다. 게임 build·package.json 수정·배포·git 명령은 수행하지 않았다.

## 3단계 P0 전달 체크포인트

2026-10-30 · 디자이너. **P0 요청 129/129 준비 완료**, `tools/phase3_validate.py --priority P0` 통과 후 P1·P2 제작으로 이동했다. `public/assets/manifest.json`은 요청 id를 key로 사용하는 배열이며 P0 129개와 블록/콤보 저·중·고 음높이 변형 6개, 총 135개 항목이다. 경로는 `/assets/`로 시작한다. 기존 캐릭터 기본 스프라이트 7개는 재생성하지 않았다.

- 대표 미리보기: `preview-p0-1.png`, `preview-p0-2.png`, `preview-tile_meadow-repeat.png`.
- 요청별 진행·경로: `art-src/phase3/delivery-audit.json`. P0 검증 증거: `art-src/phase3/validation-P0.json`.
- 생성 원본·보정 전 원본: `art-src/phase3/`. API 원본을 덮어쓰지 않고 게임용 RGBA 파생본을 별도로 만든다.
- UI 버튼 3상태, 선택 행동 3종, 조이스틱 2요소, 결과 2종, 상자 2포즈는 가로 고정 셀 spritesheet다. manifest의 frameWidth/frameHeight/frames/frameNames를 사용한다.
- 공통 퐁·레벨업·진화는 요청서에 명시된 **1장 + 코드 트윈 대체**다. 긴 애니메이션을 생성한 것으로 기록하지 않는다.
- 공격 예고 화살표·점선 링과 9-slice 패널은 정확한 방향·여백을 위해 결정론적으로 그렸다. 엘리트 링 중심은 비어 있고 적 그림에 굽지 않았다. 장판 내부 알파는 최대51/255다.
- BGM master WAV는 48kHz stereo, SFX master는 48kHz mono. 게임용은 OGG Vorbis. master 위치: `art-src/phase3/audio/masters/`. 음량·길이·파형 루프 경계 증거: `art-src/phase3/audio/audio-validation.json`.
- 오디오 견적 예약 합계 상한 **56.1크레딧 / 80**. 실패·미생성 건까지 보수적으로 포함하며 최종 청구액과 구분한다. 음성·효과음 생성 실패 4건은 Mirelo로 보완했고 파일을 모두 확보했다.
- 청감상 곡의 화성 연결·연타 피로도, 실제 Phaser 중첩·tint·밸런스는 후속 통합 QA에서 확인한다. 파형 연결은 무음 삽입 없이 25ms 원형 보간으로 연속화했다.

## 3단계 최종 전달

2026-10-31 · 디자이너. **P0 129개 → P1 25개 → P2 14개, 요청 168/168 완료**. 기존 캐릭터 기본 7개는 재사용했다. 최종 manifest는 **174개 항목 = PNG 146개 + OGG 28개**, 고유 경로도 174개다. 신규 PNG는139개이고 기존 기본 스프라이트7개가 포함된다. 시트 내부의 상태·포즈는 프레임으로 제공한다.

| 종류 | 요청 대응 수 | 비고 |
| --- | ---: | --- |
| 캐릭터 포즈 | 21 | 기본7 재사용 + 피격7·승리7 신규 |
| 초상화 | 7 | 기준 base에서 파생, 귀·날개 보존 |
| 일반·엘리트 적 | 12 | 일반9 + 엘리트3, 링 별도 |
| 보스 | 1 | 낮잠왕 카피바라 |
| 투사체 / 효과 | 10 / 23 | 공통 퐁·레벨업·진화는 허용된1장+트윈 |
| 아이콘 | 47 | 무기·진화21, 패시브12, 영구상점14 |
| 픽업 / UI | 8 / 12 | 상자·UI 다중상태 시트 포함 |
| 타일·소품 | 5 | 반복 바닥2 + 장식3 |
| BGM / SFX | 3 / 19 | 추가 음높이 파생6개, 실제 OGG28개 |

- API 이미지 **74/200장**, 사운드 견적 예약 상한 **62.1/80크레딧**. 실패·미생성 견적도 포함한 보수적 상한으로, 실제 청구액과 구분한다. 원본·생성 잡과 재현 도구를 함께 보존했다.
- 최종 경로·키·시트 프레임·9-slice·피벗·스케일·대체 연출·검증 한계: **[phase3-delivery.md](phase3-delivery.md)**. 전체 요청별 경로 표가 있다.
- **[manifest.json](../../public/assets/manifest.json)**, 요청 대조 `art-src/phase3/delivery-audit.json`, 자동 검사 증거 `art-src/phase3/validation-all.json`.
- 미리보기: [P0 1](preview-p0-1.png), [P0 2](preview-p0-2.png), [P1](preview-p1-1.png), [P2](preview-p2-1.png), [UI 상태](preview-ui-states.png), [게임 표시 크기 정적 합성](preview-game-scale.png), [들판 반복](preview-tile_meadow-repeat.png), [흙길 반복](preview-tile_path-repeat.png).
- 캐릭터 승인 원본7종의 SHA-256은 1단계 레지스트리와 전부 일치한다. 아리 포즈는 다리·두건 없이 제작하고 어두운 배경이 섞인 후보를 폐기했다. 격자 셀 테두리에 걸친 이웃 에셋 조각도 제거했다.
- BGM 최종 길이: 타이틀63.9초·들판90초·보스69.02초. 모델이 붙인 끝 페이드를 제외했고100ms 원형 크로스페이드와25ms 경계 보간을 적용했다. 약-18 LUFS, true peak -1dB 미만, master 경계 샘플 차이0. 최종 음원 수치: `art-src/phase3/audio/audio-validation.json`.
- **미제작 항목 없음.** 실제 Phaser 플레이에서 중첩·tint·충돌과 포즈 전환, BGM의 청감상 화성 연결·연타 피로도는 통합 QA 잔여다. 정적 합성 미리보기를 실제 게임 실행 결과로 기록하지 않았다.
- 사용한 재현 도구는 Python의 기존 Pillow/requests와 환경에 설치된 NumPy/SciPy/soundfile, ffmpeg/ffprobe다. 프로젝트 dependency·package.json·게임 코드·기획 문서를 변경하지 않았다. git 작업은 수행하지 않았다.
