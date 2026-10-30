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
