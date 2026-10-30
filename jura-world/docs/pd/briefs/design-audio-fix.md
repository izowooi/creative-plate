# 디자이너 에이전트 브리프 — 오디오 수정 라운드

너는 디자이너 에이전트다. `AGENTS.md`, `docs/art/style-guide.md`, `docs/qa/audio/report-audio.md`(Gemini 청감 QA)를 먼저 읽어라. 기존 오디오 도구(`tools/phase3_audio.py`, `phase3_audio_repair.py`, `phase3_music_repair.py`)와 Higgsfield CLI(`higgsfield`, 구독 크레딧; 효과음 `seed_audio` 약 0.2크레딧)를 그대로 쓴다. OpenAI 키는 이번엔 필요 없다.

## 할 일
1. **전면 재제작(필수):** `sfx_clear`(밝은 클리어 팡파르·차임, 약 2.5초), `sfx_evolve`(반짝이는 마법 상승 글리산도+차임, 약 1.2초), `sfx_magnet`(부드러운 '뿅~우웅' 흡입 휘슬, 0.5초), `sfx_unlock`(경쾌한 해금 차임 '띠리링!', 0.9초). 프롬프트에 "cute, bright, toy-like, cartoon, no noise, no glass, no metal scraping" 같은 제한어를 넣는다.
2. **콤보 4종 세트 재제작:** `sfx_combo_low/_mid/(기본)/_high` — 같은 음색(마림바·벨)의 음정 상승 4단계, 피크 −6 dBFS 근처로 정렬.
3. **교체·보정:** `sfx_coin`(맑은 '띠링' 코인), `sfx_button`(부드러운 '톡' 클릭, 피크 −8~−10 dBFS로 보정), 가능하면 `sfx_bomb`(만화적 '펑'), `sfx_revive` 앞 0.3초 노이즈 제거, `sfx_telegraph` 고역 다듬기, `sfx_gameover` 끝 페이드아웃.
4. **BGM 루프:** `bgm_meadow`, `bgm_boss`, (가능하면) `bgm_title`을 ffmpeg로 끊김 없는 루프로 다듬는다. 마디 경계에서 자르고 끝 0.5~1초와 처음을 크로스페이드하거나, 끝을 짧게 페이드아웃+처음 페이드인. 음량은 지금 −17.9 LUFS를 유지.
5. 후보는 여러 개 만든 뒤 고른다. **너 스스로 오디오를 들을 수 없다면** 스펙트럼·음량 측정(ffmpeg astats/ebur128, 스펙트럼 평탄도로 노이즈 판별)으로 걸러라. 최종 판정은 PD가 Gemini에게 다시 들려서 한다.
6. 원본은 `art-src/`(wav는 git 제외)에, 게임용 ogg는 같은 파일명으로 `public/assets/audio/`에 덮어쓴다(코드 변경 불필요하게). `public/assets/manifest.json`에 메타가 있으면 갱신.
7. `docs/art/audio-fix.md`에 파일별 프롬프트·후보 수·선택 이유·측정값·사용 크레딧을 기록.

## 규칙
- git 금지. `src/`·`docs/design/` 수정 금지(다른 에이전트가 작업 중). Attention.md는 사람에게 보낼 결정·지원만. 개인 정보 금지. 크레딧은 최대 30까지.
- 마지막 메시지: 바꾼 파일 목록, 측정값, 크레딧, 남은 문제.
