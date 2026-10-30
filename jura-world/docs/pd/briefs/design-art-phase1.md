# 디자이너 에이전트 브리프 — 1단계: 캐릭터 기준 이미지 확정 + 아트 파이프라인

너는 애니팡 서바이벌 팀의 디자이너 에이전트다. 먼저 `AGENTS.md`(팀 헌장)를 읽어라.

## 배경
`references/_generated/v2/`에 GPT Image 2.5로 만든 캐릭터 레퍼런스가 있다(`<id>__flare.png`, `<id>__sunburst.png`). 사람이 핑키를 제외한 7종을 승인했다. 단, **아리는 다리가 없고 날아다니는 캐릭터이며, 빨간 두건을 쓰지 않는다**. 아리는 sunburst 버전만 제대로 그려졌다.
생성 스크립트 참고: `references/_generated/gen_refs.py`(OpenAI images edits API, multipart `image[]` 여러 장, `background=transparent`, `model=gpt-image-2.5-sunburst` 또는 `gpt-image-2.5-flare`). 키는 `.env.local`의 `OPEN_AI_KEY`. 값을 출력하지 마라.

## 할 일
1. **공용 이미지 생성 도구** `tools/gen_image.py`(Python 3 표준 + requests + PIL만 사용, npm 설치 금지):
   - `generate`(텍스트만)와 `edit`(레퍼런스 이미지 여러 장) 모드
   - 옵션: model(기본 sunburst), size, quality, 투명 배경, 출력 경로, 프롬프트 파일, 레퍼런스 경로 목록, 병렬 작업용 JSON 잡 파일 입력(여러 장 동시 생성, 동시 4~6개)
   - 이미 존재하는 출력은 건너뛰기(`--force`로 덮어쓰기). 생성마다 `tools/.gen-log.jsonl`에 모델·프롬프트 해시·출력 경로·소요 시간 기록(키 금지).
   - 공통 스타일 문구는 `tools/style.py`의 상수로 둔다(2D 손그림 + 에어브러시 음영 + 얇은 외곽선, SD 비율, 3D·비닐 장난감 금지, 귀엽고 비폭력).
2. **후처리 도구** `tools/postprocess.py`: 투명 여백 자르기(trim), 정사각 패딩, 리사이즈(게임용 기본 256px 높이), 여러 프레임을 스프라이트시트로 묶고 Phaser용 JSON(atlas 또는 spritesheet 규격) 출력.
3. **7종 기준 이미지 확정** → `public/assets/characters/<id>/base.png`(트림 후 최대 512px) + 원본 `art-src/characters/<id>/base_full.png`(1024 원본):
   - id: `anni`, `mongi`, `blue`, `mickey`, `ari`, `lucy`, `mao`
   - 아리는 새로 생성한다: v2 sunburst 아리 + `references/ari-chick/` 원본을 입력으로, 다리 없음, 공중에 떠 있음(작은 날개를 파닥임), 두건 없음, 노란 둥근 몸, 'w' 볼터치. 2~3장 뽑아 가장 좋은 것을 고른다.
   - 나머지 6종은 v2의 flare/sunburst 중 더 원본에 가깝고 정면 자세가 안정적인 것을 고른다. 고른 이유를 적는다.
4. **스타일 가이드** `docs/art/style-guide.md`: 색, 외곽선, 음영, 비율, 해상도 규격(플레이어 스프라이트 표시 크기 약 64~80px 높이, 원본 256px), 적·투사체·이펙트·UI의 톤, 비폭력 원칙(피 금지, 사라짐 = 별/하트/연기 퐁).
5. `docs/art/asset-registry.md`: 만든 에셋 목록(경로, 용도, 생성 모델, 레퍼런스).

## 규칙
- `references/`는 읽기만 한다. 게임 에셋은 `public/assets/`, 원본은 `art-src/`에 둔다.
- 비용: 이 단계에서 이미지 생성은 최대 20장 이내.
- git 명령 금지. `package.json` 수정 금지(프로그래머 소유).
- 마지막 메시지에 산출물 목록, 각 캐릭터 선택 결과, 문제점을 남겨라.
