#!/usr/bin/env python3
"""Write the reviewable delivery table from the actual manifest and validation evidence."""
from collections import Counter
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
D=ROOT/'art-src/phase3'
rows=json.loads((D/'requests.json').read_text());manifest=json.loads((ROOT/'public/assets/manifest.json').read_text());bykey={e['key']:e for e in manifest}
ledger=json.loads((D/'audio/ledger.json').read_text());reserved=sum(x['reserved_credits'] for x in ledger)
outputs=set()
for p in (ROOT/'tools/jobs').glob('phase3-*.json'):
 data=json.loads(p.read_text())
 for j in data['jobs']:
  if (ROOT/j['output']).exists():outputs.add(j['output'])
counts=Counter(r['kind'] for r in rows if r['id'] in bykey)
text=['# 3단계 에셋 전달·검수 기록','', '2026-10-30 · 디자이너. 기준 이미지를 보존하고 요청서의 id를 manifest key로 사용한다.','',f'- 요청 대응: {sum(r["id"] in bykey for r in rows)}/{len(rows)}. manifest 항목: {len(manifest)} (블록/콤보 저·중·고 음높이 변형 6개 추가 포함).',f'- 이번 단계 API 이미지 원본: **{len(outputs)}/200장**. 배치 격자에서 파생된 아이콘과 기존 기본 스프라이트 재사용은 API 생성 장수에 중복 계산하지 않았다.',f'- 오디오 견적 예약 합계 상한: **{reserved:.1f}/80크레딧**. 실패/미생성 요청도 포함한 보수적 합계이며 실제 청구 금액을 주장하지 않는다. 견적·모델·성공 여부는 `art-src/phase3/audio/ledger.json`.','- 종류별 요청 대응: '+', '.join(f'{k} {v}' for k,v in counts.items())+'.','', '## 로딩 계약','', '`public/assets/manifest.json`은 배열이다. `image`는 image loader, `audio`는 audio loader에 그대로 전달한다. `spritesheet`는 frameWidth/frameHeight를 사용하고 endFrame은 frames-1이다. frameNames는 프레임 번호 순서의 설명이다.','', '- 가로 시트: `pickup_chest` closed/open, `ui_button` normal/selected/disabled, `ui_choice_actions` reroll/skip/seal, `ui_joystick` ring/handle, `ui_result` success/finish.','- 캐릭터 기본 scale=72/256은 여백 제외 콘텐츠 높이72px 기준이다. 비정사각 비율을 보존한다. 신규 P2는 동일한 sprite 캔버스와 중심 피벗을 쓰는 정적 포즈이며 코드 트윈으로 전환한다. 애니메이션 프레임으로 순서 재생하지 않는다.','- 초상화는 승인 base를 얼굴·귀·날개·의상이 모두 남는 256 정사각 카드에 담았다. 아리의 날개를 자르는 크롭은 하지 않았다.','- 일반 적은 256 정사각/보스512 정사각의 투명 프레임이다. manifest scale은 프레임 전체 표시높이56/180px 기준이며 실제 알파 콘텐츠는 여백만큼 작다.','- `elite_ring`은 빈 중심의 점선 오버레이다. `danger_ring`은 오른편의 약60도 점선 호 조각이며 같은 중심으로 회전·복제하여 100도 빈틈을 남긴다. `danger_arrow`는 오른쪽으로 향한다.','- 공통 퐁/레벨업/진화는 요청서가 허용한 1장+scale/alpha 트윈이다. 장판 내부는 최대20% 알파다. 파티클·tint·개체 복제·선 연결은 Phaser 통합에서 처리한다.','- 무기 아이콘은 같은 생성 원본에서 별도128 정사각으로 파생한다. 진화는 작은 꽃 배지를 더했다. 아이콘에 장판용 저알파 보정은 적용하지 않는다.','- 9-slice: 버튼16px, 패널·레벨카드24px. 그림에 글자를 굽지 않았다. 제목의 textSafeRect, HUD의 fillRect는 manifest 보조 필드다.','- UI 기본 도형·예고 오버레이는 선/여백 정확성을 위해 Pillow로 결정론적 제작하고, 꽃·하트·결과 장식은 GPT 생성본을 합성했다.','- 바닥은 생성 원본을 저채도·저대비로 보정하고 4방향 미러 배열했다. 반대편 픽셀 일치와 3×3 반복을 확인했다. 장식은 별도의 props 파일이다.','', '## 사운드와 검증 범위','', '- BGM 3곡은 Sonilo 원본, SFX는 Seed Audio와 Mirelo 생성본이다. 48kHz PCM24 master WAV는 `art-src/phase3/audio/masters/`, 게임용 OGG는 `public/assets/audio/`.','- BGM 3곡의 측정 음량은 약 -18.00 LUFS, true peak는 -1dB 아래다. 길이는 타이틀63.9초/들판90초/보스69.02초다. 모델의 페이드 아웃 구간을 제외하고 100ms 원형 크로스페이드와 25ms 경계 보간으로 첫·끝 샘플의 차이를0으로 만들며 무음·앞뒤 볼륨 페이드는 삽입하지 않는다.','- SFX는 요청 길이로 onset을 정렬·트림하고 mono로 정규화했다. 블록·콤보는 각각 저·중·고3개 파일을 별도로 제공한다.','- 자동 검증: 요청 누락/중복 key/실제 경로/캔버스·프레임/알파·테두리 잘림/타일 반대편 픽셀/OGG 48kHz·채널을 검사한다. 검증 증거는 `art-src/phase3/validation-all.json` 및 `audio/audio-validation.json`.','- 15개 기존 아트 도구 테스트를 통과했다. 대표 이미지와 격자 분할 결과를 직접 열어 검수했으며, 불필요한 배경 조각과 효과의 잘못된 피사체를 수정했다.','- **통합 QA 잔여:** 실제 플레이에서 tint·중첩·충돌 범위·포즈 전환시 크기감, 청감상 BGM 화성 연결·연타 피로도를 확인한다. 파형 연속성 검증과 실제 청감 확인은 구분한다. 게임 코드와 package.json을 수정하지 않아 게임 빌드/플레이 통합 완료로 표시하지 않는다.','', '## 요청별 경로','', '| id | 우선순위 | 종류 | 최종 경로 | 상태 |','| --- | --- | --- | --- | --- |']
for r in rows:
 e=bykey.get(r['id']);text.append(f'| `{r["id"]}` | {r["priority"]} | {r["kind"]} | `{e["path"] if e else "—"}` | {"완료" if e else "미완성"} |')
(ROOT/'docs/art/phase3-delivery.md').write_text('\n'.join(text)+'\n')
print('Wrote delivery report; image API outputs',len(outputs),'reserved credits',round(reserved,1),'counts',dict(counts))
