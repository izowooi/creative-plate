# 오디오 수정 라운드

2026-10-31 · 디자이너 · Gemini 청감 QA 후속 수정

## 범위와 판정 한계

효과음 14개와 BGM 3곡, 총 17개 OGG를 기존 경로에 교체했다. `src/`, `docs/design/`, `Attention.md`와 기존 오디오 도구는 수정하지 않았다. Git 명령은 실행하지 않았다. 기존 CLI 래퍼와 오디오 유틸을 재사용하는 보조 도구만 추가했다. OpenAI 키는 사용하지 않았다.

**직접 청취하지 못했다.** 아래 선택은 음량·스펙트럼·음정 궤적 측정에 근거한 기술 검수다. 귀여움, 악기 정체성, 차임의 보상감과 BGM의 화성·박자 연결에 대한 최종 판정은 PD가 Gemini 재청취로 수행해야 한다. 측정 통과를 청감 합격으로 간주하지 않는다.

## 크레딧과 원본

- 모델: Higgsfield `seed_audio`, 48 kHz WAV. 8종 × 후보 3개 = 24개 생성·다운로드 성공. 자동 재시도 없음.
- 사용: **24.8크레딧 / 상한 30**. 각 생성 전 견적 합계와 작업 전후 잔액 차감이 일치했다. BGM·로컬 보정은 추가 크레딧 0.
- 실제 후보별 견적은 0.9~1.1크레딧이었다. 브리프의 약 0.2크레딧 대신 당시 CLI 견적을 사용했다.
- 생성 원본: `art-src/audio-fix/candidates/*.wav` (24개), 게임용 마스터: `art-src/audio-fix/masters/*.wav` (17개), 교체 전 보존본: `art-src/audio-fix/before/*.wav` (17개). WAV는 기존 `.gitignore`로 제외된다.
- 프롬프트·비용 원장: [ledger.json](../../art-src/audio-fix/ledger.json), [후보 측정](../../art-src/audio-fix/candidate-metrics.json), [최종 검증](../../art-src/audio-fix/verification.json). 서비스 ID·URL·개인정보는 기록하지 않았다.

## 후보 선택과 프롬프트

모든 프롬프트 끝에 다음 제한을 붙였다. 후보별 본문은 아래 부록에 모두 보존했다.

> Cute bright toy-like cartoon. No noise, no glass, no metal scraping, no voice, no background.

| 대상 | 후보 수 / 선택 | 선택 이유 |
|---|---|---|
| `sfx_clear` | 3 / `sfx_clear-2` | 후보 2의 상위 6개 FFT bin 에너지 집중도가 높고 평탄도·고역 노이즈가 낮다. 전체 종지를 포함해 1.058배로만 압축했다. |
| `sfx_evolve` | 3 / `sfx_evolve-1` | 후보 1은 저노이즈 음정 성분이 강하고 주된 음정이 약 586→879→984→1395 Hz로 상승한다. 마지막 차임까지 보존했다. |
| `sfx_magnet` | 3 / `sfx_magnet-1` | 후보 1의 약 1152→1872→1072 Hz 곡선이 매끄러운 상승·하강 형태다. 후보 2의 불규칙한 음정 도약보다 흡입 휘슬에 가깝다. 노이즈 평탄도도 낮다. |
| `sfx_unlock` | 3 / `sfx_unlock-3` | 후보 3이 다른 후보보다 에너지의 음정 집중도가 높고 평탄도가 낮다. 전체 악구를 시간 압축해 0.9초 안에 끝낸다. |
| `sfx_combo` | 3 / `sfx_combo-2` | 후보 2의 음정 집중도가 가장 높다. 한 원음에서 −4/0/+3/+7반음으로 변환해 음색을 공유하고 4단계를 구별했다. |
| `sfx_coin` | 3 / `sfx_coin-3` | 후보 3은 짧은 단일 차임으로 긴 후보보다 압축이 적고, 6 kHz 이상 에너지가 작아 반복 재생 시 치찰음 위험이 낮다. |
| `sfx_button` | 3 / `sfx_button-3` | 후보 3이 가장 짧고 저역의 뚜렷한 단일 톡 형태다. 최종 OGG 피크를 −9 dBFS 부근으로 맞췄다. |
| `sfx_bomb` | 3 / `sfx_bomb-1` | 후보 1은 단일 저음 펑 형태, 낮은 노이즈 평탄도, 시간 압축 불필요 조건을 만족한다. 거친 고역 파열음보다 음정 성분이 강하다. |

음정 집중도는 활성 STFT 프레임에서 에너지가 큰 6개 bin의 비율이다. 스펙트럼 평탄도는 150 Hz~14 kHz에서 활성 프레임별 기하평균/산술평균의 중앙값이며 0에 가까울수록 음정 성분이 강하다. 파열음·유리·마찰음의 의미를 완전히 판별하는 지표는 아니므로 청감 재확인이 필요하다. 자석음에는 8구간 주파수 궤적의 2차 차분도 적용했다.

길이는 이벤트의 유효 시작·끝을 먼저 찾아 무음을 제외한 뒤 조절했다. 긴 후보는 FFmpeg `atempo`로 음높이를 유지하면서 전체 악구를 압축하고 짧은 끝 페이드를 적용했다. 선택 후보의 압축 배율은 다음과 같다.

| 대상 | 원본 유효 구간(초) | 시간 압축 배율 |
|---|---:|---:|
| `sfx_clear` | 0.116~2.760 | 1.058× |
| `sfx_evolve` | 0.186~2.140 | 1.628× |
| `sfx_magnet` | 0.276~1.900 | 3.248× |
| `sfx_unlock` | 0.106~1.820 | 1.904× |
| `sfx_combo` | 0.156~0.770 | 2.047× |
| `sfx_coin` | 0.036~0.240 | 1.133× |
| `sfx_button` | 0.276~0.480 | 2.040× |
| `sfx_bomb` | 0.166~0.570 | 1.000× |

## 최종 SFX 측정

최종 OGG를 원래 채널 수 그대로 디코딩해 측정했다. 모든 효과음은 모노 48 kHz다. 콤보 피크는 −6 dBFS 근처, 버튼은 −8~−10 dBFS 범위다. 짧은 Vorbis 파일의 정확한 길이는 granule count를 반영하는 libsndfile로 확인했다.

| 파일 (`public/assets/audio/sfx/`) | 길이(s) | 피크(dBFS) | RMS(dBFS) | 평탄도 | 6 kHz 초과 에너지 |
|---|---:|---:|---:|---:|---:|
| `sfx_clear.ogg` | 2.500 | -6.47 | -20.97 | 0.0001361 | 0.5438% |
| `sfx_evolve.ogg` | 1.200 | -6.06 | -21.91 | 0.0000066 | 0.0177% |
| `sfx_magnet.ogg` | 0.500 | -7.97 | -15.77 | 0.0000000 | 0.0000% |
| `sfx_unlock.ogg` | 0.900 | -6.17 | -22.14 | 0.0000005 | 0.2791% |
| `sfx_combo_low.ogg` | 0.300 | -6.04 | -15.75 | 0.0000000 | 0.0001% |
| `sfx_combo_mid.ogg` | 0.300 | -5.99 | -16.89 | 0.0000000 | 0.0003% |
| `sfx_combo.ogg` | 0.300 | -6.05 | -17.76 | 0.0000001 | 0.0008% |
| `sfx_combo_high.ogg` | 0.300 | -5.94 | -18.73 | 0.0000008 | 0.0010% |
| `sfx_coin.ogg` | 0.180 | -8.05 | -18.54 | 0.0000250 | 0.0051% |
| `sfx_button.ogg` | 0.100 | -9.01 | -18.03 | 0.0000003 | 0.0000% |
| `sfx_bomb.ogg` | 0.450 | -8.03 | -23.67 | 0.0000088 | 0.0005% |
| `sfx_revive.ogg` | 0.697 | -8.02 | -23.88 | 0.0000047 | 0.4533% |
| `sfx_telegraph.ogg` | 0.361 | -10.01 | -23.34 | 0.0000019 | 0.0066% |
| `sfx_gameover.ogg` | 1.800 | -7.13 | -21.79 | 0.0000011 | 0.0000% |

콤보의 주된 주파수는 low 약 310.5 Hz → mid 392.6 Hz → 기본 462.9 Hz → high 585.9 Hz다. 기본과 mid가 같은 기존 문제를 없앴다. 피크 정렬 후에도 높은 단계는 짧은 감쇠 때문에 RMS가 낮다. 청감상 단계별 강도는 재확인한다.

기존 파일 보정에는 새 생성 프롬프트·유료 후보가 없다. 각 1개 원본에 다음 처리를 적용했다.

- `sfx_revive`: 첫 0.3초를 완전히 제거하고 후반 차임을 앞으로 이동, 뒤에 같은 길이의 무음 패딩. 8 ms 어택·40 ms 릴리스, 피크 −8 dBFS 보정. 원래 길이는 유지했다.
- `sfx_telegraph`: 3.6 kHz 2차 Butterworth 저역통과 필터, 짧은 어택·35 ms 릴리스. 필터 후 피크를 −10 dBFS로 맞춰 경고가 지나치게 작아지지 않게 했다.
- `sfx_gameover`: 마지막 0.3초를 점진적으로 페이드아웃. 원래 음정·길이를 보존했다.

## BGM 루프

새 음악 생성 없이 기존 고해상도 원본을 사용했다. 타이틀은 기존 `.source-v2`, 나머지는 `.source`다. 실제 스펙트럼 onset으로 박자 격자를 추정하고, 같은 박자 위치에서 16/24/32마디 길이 후보의 시작·끝 음색·크로마·RMS 유사도를 비교했다. **마디 첫 박 위치는 청감으로 확정하지 못했으며 자동 추정이다.** 선택된 루프는 타이틀 16마디, 들판·보스 16마디다.

FFmpeg `atrim`으로 구간을 추출하고 끝 다음 한 박과 시작 한 박을 `acrossfade`(equal-power)로 합친 뒤 나머지 본문과 연결했다. 파일 경계는 원본에서 연속된 샘플 위치가 되게 회전했다. 끝에 무음을 넣지 않았다. 음량은 최종 OGG의 FFmpeg `ebur128` 통합 음량을 기준으로 선형 게인만 조절했다.

| 파일 (`public/assets/audio/bgm/`) | 후보 구간 수 | 측정 BPM | 원본 구간(s) | 최종 길이(s) | 크로스페이드(s) | LUFS | True peak(dBTP) | 경계 샘플 차(dBFS) |
|---|---:|---:|---|---:|---:|---:|---:|---:|
| `bgm_title.ogg` | 31 | 80.00 | 28.340~76.340 | 48.00 | 0.750 | -17.9 | -6.0 | -30.31 |
| `bgm_meadow.ogg` | 150 | 120.00 | 40.580~72.580 | 32.00 | 1.000 | -17.9 | -5.1 | -39.09 |
| `bgm_boss.ogg` | 84 | 120.00 | 29.150~61.150 | 32.00 | 1.000 | -17.9 | -4.8 | -39.06 |

경계 샘플 차는 마지막·첫 샘플 사이 절댓값 최대치다. 자연스러운 파형 기울기도 포함하므로 0을 합격 기준으로 삼지 않았다. 스펙트럼 연결이 좋아도 프레이즈 전개나 화성 연결은 청감 검수가 필요하다. 이전 63.9/90/69.02초보다 루프 길이가 짧아졌다.

재청취 파일: `art-src/audio-fix/seams/bgm_title-seam.wav`, `bgm_meadow-seam.wav`, `bgm_boss-seam.wav`. 각각 최종 OGG 마지막 6초 → 처음 6초다. 게임 파일과 달리 검수 샘플은 WAV로만 보존했다.

## 검증·재현

- 교체한 OGG 17개 전부 FFmpeg 오류 없이 디코딩, 48 kHz, NaN/Inf·클리핑 없음. 파일 해시와 측정 기록 일치 확인.
- 최종 EBU R128 측정으로 BGM 3곡 −17.9 LUFS 확인. 콤보 4단계 피크 편차 0.15 dB 이내, 버튼 피크 범위 확인.
- `public/assets/manifest.json`은 기존 key·path를 유지하면서 17개 항목의 길이·채널·피크·샘플레이트·수정일, BGM 루프 여부·LUFS만 갱신했다.
- 게임 코드·동작 변경이 없어 게임 빌드·브라우저 테스트는 실행하지 않았다. 파일 디코딩과 음량 검증을 수행했다.

```sh
# 이미 받은 원본 재사용. 생성 명령은 원장에 처리된 작업을 다시 제출하지 않는다.
python3 tools/audio_fix_generate.py
python3 tools/audio_fix_finish.py sfx
python3 tools/audio_fix_finish.py repairs
python3 tools/audio_fix_loops.py
```

기존 `phase3_audio_finish.py`는 옛 원본으로 덮어쓰므로 이 수정 라운드에 재실행하지 않는다. 새 도구의 SFX 측정은 모노→스테레오 변환 때 생기는 3 dB 감쇠를 피한다. 후보와 최종 검증 JSON의 평탄도 값 0 표기는 소수 7자리 반올림 결과다.

## 남은 확인

- PD/Gemini가 필수 교체 4종, 콤보 4단계, 코인·버튼·폭탄의 실제 음색과 테마 적합성을 다시 듣는다. 특히 3.248배 압축한 자석 휘슬, 1.904배 압축한 해금 차임의 자연스러움을 확인한다.
- BGM 3곡의 끝→처음과 파일 시작 부분 크로스페이드를 함께 들어 박자·화성·길어진 반복감 여부를 확인한다. 제목 곡 종지부와 기존 인트로는 선택 루프에서 제외했다.
- 전투 중 반복되는 코인·콤보·경고음, BGM과 버튼을 섞었을 때의 청감 음량은 실행 환경에서 최종 확인한다.

## 프롬프트 전체 부록

아래 본문마다 앞서 명시한 공통 제한 문장을 덧붙여 생성했다.

| 후보 | 프롬프트 본문 | 크레딧 |
|---|---|---:|
| `sfx_clear-1` | Happy major-key toy piano bell victory fanfare, 2.5s. | 1.0 |
| `sfx_clear-2` | Joyful major-key marimba bell celebration jingle, 2.5s. | 1.0 |
| `sfx_clear-3` | Cheerful toy trumpet and soft bell victory melody, 2.5s. | 1.0 |
| `sfx_evolve-1` | Sparkling rising musical glissando ending in a warm bell chord, 1.2s. | 1.1 |
| `sfx_evolve-2` | Magical ascending toy harp scale then sweet chime, 1.2s. | 1.0 |
| `sfx_evolve-3` | Rising celesta arpeggio and sparkling bell flourish, 1.2s. | 1.1 |
| `sfx_magnet-1` | Smooth sine slide whistle swooping upward then down, pyoong-woom, 0.5s. | 1.1 |
| `sfx_magnet-2` | Soft round cartoon slide whistle suction, pyoong-woom, 0.5s. | 1.1 |
| `sfx_magnet-3` | Gentle rounded musical suction whistle glide, 0.5s. | 1.0 |
| `sfx_unlock-1` | Happy ascending three-note toy bell chime, ti-ri-ring, 0.9s. | 1.1 |
| `sfx_unlock-2` | Cheerful rising celesta bell reward jingle, ti-ri-ring, 0.9s. | 1.1 |
| `sfx_unlock-3` | Bouncy major-key toy piano chime, ti-ri-ring, 0.9s. | 1.0 |
| `sfx_combo-1` | One clean pitched marimba note with soft bell shimmer, C5, 0.4s. | 1.1 |
| `sfx_combo-2` | One warm pitched toy marimba bell plink, C5, 0.4s. | 1.0 |
| `sfx_combo-3` | One clear rounded marimba celesta note, C5, 0.4s. | 1.0 |
| `sfx_coin-1` | One pure high bell musical di-ling coin pickup chime, 0.25s. | 1.1 |
| `sfx_coin-2` | One sweet pitched celesta di-ling reward chime, 0.25s. | 1.0 |
| `sfx_coin-3` | One clean soft musical bell ting, 0.25s. | 0.9 |
| `sfx_button-1` | One soft rounded rubber toy tok click, 0.1s. | 1.0 |
| `sfx_button-2` | One gentle wooden toy button tok, 0.1s. | 0.9 |
| `sfx_button-3` | One short soft rubber pluck click, 0.1s. | 0.9 |
| `sfx_bomb-1` | One rounded cartoon poom with a soft low drum bounce, 0.45s. | 1.1 |
| `sfx_bomb-2` | One bouncy cartoon balloon poom, gentle low pitch, 0.45s. | 1.1 |
| `sfx_bomb-3` | One playful soft toy drum poof, not a real explosion, 0.45s. | 1.1 |
