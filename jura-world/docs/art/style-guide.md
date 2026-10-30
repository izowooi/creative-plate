# 애니팡 서바이벌 아트 스타일 가이드

2026-10-30 · 디자이너 · 1단계 기준. 승인된 7종의 시각적 정체성을 유지한다. 핑키는 제작 대상에서 제외한다.

![확정 캐릭터와 콘텐츠 높이 64px·80px 축소 확인](character-lineup.png)

## 그림체와 형태

- 2D 손그림 일러스트에 부드러운 에어브러시 그라데이션을 쓴다. 무광에 가까운 채색, 둥근 실루엣, 어두운 동일 색상 계열의 얇은 외곽선을 기본으로 한다.
- 3D 렌더, 비닐 장난감, 점토, 실사 질감은 금지한다. 기존 승인본의 블루처럼 작은 하이라이트는 허용하되 새 에셋에서 플라스틱 광택을 강화하지 않는다.
- SD 비율: 귀·모자 같은 부속을 제외한 머리는 전체 높이의 약 55~60%, 몸통은 작게, 팔다리는 짧고 둥글게 한다. 캐릭터 간 비율은 `base.png`를 우선한다.
- 아리는 머리와 몸이 하나인 노란 둥근 병아리다. 다리·발·신발·별도 하체가 없고 작은 날개를 파닥이며 떠 있다. 두건·모자·스카프를 추가하지 않는다. 양 볼의 주황색 영역 안에 밝은 `w` 모양을 유지한다.
- 기본 자세는 정면 또는 아주 약한 3/4, 편안한 팔, 한 캐릭터의 전신이다. 귀·꼬리·날개가 잘리지 않아야 한다. 바닥 그림자, 글자, 로고, 장식 별은 기준 이미지에 굽지 않는다.

## 색과 외곽선

아래 색은 신규 제작용 근사 팔레트다. 기존 에셋을 강제로 재색칠하지 않는다. 종별 색만으로도 구분되도록 색상 관계를 보존한다.

| 대상 | 기본색 | 보조색·식별 요소 |
|---|---|---|
| 애니 | 분홍 `#F3A6BD` | 밝은 귀 안쪽, 빨간 코, 분홍 겉옷·파란 치마 |
| 몽이 | 주황 갈색 `#C67827` | 베이지 얼굴 `#F8D99B`, 노란 모자, 주황 조끼 |
| 블루 | 하늘색 `#32BFED` | 짙은 귀 `#23668F`, 밝은 주둥이, 노란 볼·빨간 목수건 |
| 믹키 | 라임 `#9BD83B` | 연녹색 귀 안쪽, 노란 수염, 파란 멜빵 |
| 아리 | 노랑 `#FFE548` | 주황 부리·볼, 밝은 `w` 볼터치, 노란 맨머리 |
| 루시 | 회색 `#9D9DA0` | 진회색 이마·볼 줄무늬, 분홍 귀 안쪽, 파랑·노랑 의상 |
| 마오 | 흰색 `#F8F7FF` | 검정 `#242638` 귀·눈무늬·팔다리, 빨간 망토 `#EA4551` |

검정 일색의 두꺼운 테두리를 피한다. 1024px 작업에서 외곽선 약 3~6px, 256px 파생본에서 약 1~2px를 목표로 하되 축소 후 읽히는지를 우선한다. 얼굴의 눈·입·볼 무늬는 64px 높이에서도 구분되어야 한다. 광원은 위쪽 왼편, 음영은 아래·안쪽에 넓고 부드럽게 놓는다. 강한 금속 반사, 거친 텍스처, 사실적인 접촉 그림자는 쓰지 않는다.

## 해상도와 전달 규격

| 파일 | 규격 | 용도 |
|---|---|---|
| `art-src/characters/<id>/base_full.png` | API 원본 PNG를 바이트 그대로 보존 | 후속 생성 입력, 재가공 원본 |
| `public/assets/characters/<id>/base.png` | RGBA PNG, 투명 여백 트림, 긴 변 최대 512px | 캐릭터 기준 이미지·큰 UI 초상 |
| `public/assets/characters/<id>/sprite.png` | 트림 콘텐츠 높이 256px + 사방 4px 투명 여백, 높이 264px | 게임용 기본 스프라이트 |

기존 v2 원본은 **1024×1536**, 신규 아리는 **1024×1024**다. 1024 원본이라는 요구는 원본 해상도 보존으로 해석했으며, 기존 원본을 억지로 1024 정사각으로 늘이거나 자르지 않았다.

화면에서 캐릭터 콘텐츠 높이는 약 64~80px. `sprite.png`는 `setScale(64 / 256)` 또는 `setScale(80 / 256)`로 표시하면 여백을 제외한 캐릭터 높이가 맞는다. `setDisplaySize`로 정사각형을 강제하면 아리의 날개가 찌그러지므로 비율을 유지한다. 아리는 날개까지 포함해 가로가 넓다. 충돌 반경은 외곽 이미지 폭이 아니라 몸 중심 기준으로 프로그래머가 별도로 정한다.

투명 알파의 미세한 생성 노이즈 때문에 파생본은 **알파 4 이하만 0으로 정리한 뒤 트림**한다. `base_full.png`에는 이를 적용하지 않는다. 일반 도구의 기본 임계값은 0이며, 이번 자산 재현에는 `--alpha-threshold 4`를 명시한다. 원본의 RGB와 반투명 경계는 가능한 유지하고 LANCZOS로 리사이즈한다.

애니메이션은 같은 캔버스·피벗·캐릭터 크기로 생성한다. 각 프레임을 따로 트림·확대하면 흔들릴 수 있다. `sheet` 기본은 원본 캔버스를 보존하고 모든 프레임에 같은 배율을 적용한다. 독립 그림을 묶을 때만 `--trim`을 고려한다. 게임 애니메이션 프레임은 아직 제작하지 않았다.

## 적·투사체·이펙트·UI

- 적: 둥글고 귀여운 동물. 플레이어보다 얼굴·의상 디테일을 줄이고 중간 채도의 보조색을 쓴다. 보스도 위협적인 상처·이빨·잔혹 표정을 넣지 않는다. 색뿐 아니라 귀·몸·모자 실루엣으로 구분한다.
- 투사체와 무기: 장난감, 나뭇잎·씨앗, 간식, 비눗방울·마법의 형태. 작은 크기에서 1개의 주색과 명확한 외곽선이 읽히게 한다. 실제 총기·날붙이·상처를 사실적으로 묘사하지 않는다.
- 이펙트: 둥근 별, 하트, 솜 같은 연기, 부드러운 원형 파동. 화면을 가리지 않게 짧게 표시한다. 공격 판정의 모양과 시각 효과의 중심이 맞아야 한다.
- UI: 크림색·연한 파스텔 바탕, 진한 회갈색 글자, 둥근 모서리. 선택·위험 상태는 테두리나 아이콘과 색을 함께 쓴다. 얼굴 위에 UI를 겹치지 않는다. 글자는 이미지 생성에 넣지 않고 코드에서 표시한다.
- 배경: 낮은 대비, 낮은 디테일 밀도. 전투 개체와 투사체의 채도를 배경보다 높게 유지한다.

피, 고어, 잔혹 표현, 신체 훼손은 금지한다. 적이 쓰러지면 **별·하트·연기 ‘퐁’**으로 사라지며 시체·죽음 연출을 남기지 않는다.

## 생성·후처리 사용법

Python 3.9+와 `requests`, `Pillow`만 필요하다. npm 의존성을 설치하거나 `package.json`을 바꾸지 않는다. 공통 프롬프트는 `tools/style.py`의 `STYLE`이다. API 키는 환경변수 `OPEN_AI_KEY`/`OPENAI_API_KEY` 또는 프로젝트 `.env.local`의 `OPEN_AI_KEY`에서만 읽는다. 값은 출력하지 않는다.

프로젝트 루트에서 실행한다. 잡 파일 안의 경로도 **실행 cwd 기준**이다.

```sh
# 텍스트 생성
python3 tools/gen_image.py generate --model sunburst --size 1024x1024 --quality high --transparent --prompt-file tools/prompts/ari-03.txt --output art-src/example.png --dry-run

# 여러 레퍼런스 편집: 실제 재생성을 피하려면 먼저 --dry-run으로 검증
python3 tools/gen_image.py edit --transparent --prompt-file tools/prompts/ari-03.txt --references references/_generated/v2/ari-chick__sunburst.png references/ari-chick/ap3__official__01.png --output art-src/example.png --dry-run

# 이번 아리 후보 잡: 기존 출력은 자동 skip, --force는 비용이 발생하는 덮어쓰기
python3 tools/gen_image.py --jobs tools/jobs/ari-phase1.json --workers 4 --dry-run
python3 tools/gen_image.py --jobs tools/jobs/ari-phase1.json --workers 4

# 파생본 재현: API 호출 없음, 기존 파일 skip
python3 tools/finalize_bases.py

# 단일 이미지: 트림 → 콘텐츠 리사이즈 → 선택적 패딩
python3 tools/postprocess.py image art-src/characters/ari/base_full.png --alpha-threshold 4 --max-size 512 --output art-src/ari-trim-example.png
python3 tools/postprocess.py image art-src/characters/ari/base_full.png --alpha-threshold 4 --height 256 --padding 4 --square --output art-src/ari-square-example.png

# 애니메이션 프레임 입력 순서대로 묶기
python3 tools/postprocess.py sheet art-src/walk-00.png art-src/walk-01.png --height 256 --columns 4 --output art-src/walk.png --format atlas
# 같은 명령에 --format spritesheet를 쓰면 고정 셀 설정 JSON 출력

# 오프라인 테스트: 키·API 호출 없음
python3 -m unittest discover -s tools -p 'test_art_tools.py' -v
```

잡 JSON은 배열 또는 아래 구조다. 생성 설정은 `defaults`와 개별 잡에 둔다(개별 잡 우선). 배치 CLI에서는 `--workers`, `--force`, `--dry-run`만 공통 제어로 사용한다. 단건 옵션 `--model` 등은 배치 defaults 대신 사용하지 않는다.

```json
{
  "defaults": {
    "mode": "edit",
    "model": "sunburst",
    "size": "1024x1024",
    "quality": "high",
    "transparent": true,
    "references": ["references/_generated/v2/ari-chick__sunburst.png"]
  },
  "jobs": [
    {"prompt_file": "tools/prompts/ari-01.txt", "output": "art-src/example-01.png"},
    {"prompt_file": "tools/prompts/ari-02.txt", "output": "art-src/example-02.png"}
  ]
}
```

`generate`はテキストのみ、`edit`は1枚以上のレファレンスを受け取る。`prompt`と`prompt_file`はどちらか一方。`style: false`で共通文を外せる。モデル別名 `sunburst`/`flare` のほかフルモデルIDも渡せる。並列数は通常4、最大6。1ジョブ1枚で自動再試行しない。`--force`なしで存在する出力を飛ばし、全件skipならキーも読み込まない。`tools/.gen-log.jsonl`には生成単位の時刻・モデル・最終プロンプトのSHA-256・出力先・サイズ・所要秒・成否のみ記録する。API応答本文やキーをログに入れない。失敗時は終了コード1、設定不備は2を返す。

OpenAI Images APIの [生成・編集リファレンス](https://developers.openai.com/api/reference/resources/images) と既存 `gen_refs.py` のmultipart `image[]`方式を参照した。モデル名は本プロジェクトで指定されたものを使い、自動で別モデルへ切り替えない。

Phaser向けJSONの読み方:

```ts
// --format atlas: Phaser標準のJSON Hash atlas
this.load.atlas('walk', '/assets/walk.png', '/assets/walk.json');
// 生成時の入力ファイルstem（または --names）をフレーム名に使う
this.add.sprite(100, 100, 'walk', 'walk-00');

// --format spritesheet: JSONは独自ラッパー、configをPhaserへ渡す
// const meta = JSON取得済みデータ;
this.load.spritesheet('walk', '/assets/walk.png', meta.config);
// フレーム番号は入力順に0から。末尾の空セルはendFrameで除外。
```

`--names anni mongi ...`で同じbasenameの入力にも固有フレーム名を指定できる。atlasは均等セルをパックし`trimmed: false`で出す。アニメーション用の余白・ピボットを保つため、自動の密詰めトリミングはしない。2pxの透明セル内パディングが既定で、spritesheetのspacing/marginは0。巨大なシートは自動分割しないため、実機GPU上限に合わせて入力を分割する。
