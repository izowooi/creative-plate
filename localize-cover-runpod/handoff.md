# Handoff — 일본어 → 한국어 표지 커버 현지화 (로컬 모델 전용)

작성: 2026-11-10 · 상태: **동작하는 프로토타입, 번역 품질 한계 시험 진행 중**

## 1. 목표
- 이미지를 올리면 현지화된 이미지를 내려받는 웹앱.
- **기록을 남기지 않을 것.** 디스크 저장, 로그, 외부 API 모두 금지.
- **로컬 모델만 사용.** OpenAI, Gemini 같은 상용 API는 쓰지 않음.
- 일본어 → 한국어 패키지 커버 현지화를 로컬 LLM으로 어디까지 할 수 있는지 한계를 시험하는 중.

## 2. 지금까지의 결론 (중요)
| 접근 | 결과 |
|---|---|
| Qwen-Image-Edit-2511에 한글을 직접 그리게 함 (4-step / 40-step / 번역 대응표 제공) | **실패.** 한글이 깨짐("죽깅이괴재닐", "축꾼이괴징늘"). 모델의 한계라서 스텝 수를 늘려도 해결 안 됨 |
| Qwen-Image-Edit로 글자 지우기 | **실패.** 흰 타원을 초록색으로 다시 칠하는 등 주변 디자인을 바꿈 |
| **하이브리드 (현재 방식)**: VLM이 판독·번역 → LaMa가 글자 제거 → 실제 한글 폰트로 렌더링 | **성공.** 한글이 정확하고 선명함. 지우기 품질 양호 |

현재 병목은 **번역 초안의 품질(VLM)**입니다. 결과물 `results/takenoko_compare.png`에서 확인할 수 있습니다.

| 원문 | 32B Instruct 자동 결과 | 바른 번역 | 문제 |
|---|---|---|---|
| 明治チョコスナック | 메이지 초코스낵 | 메이지 초코 스낵 | OK. 한자음 규칙을 넣기 전에는 "명지"로 나왔음 |
| たけのこの里 | 대나무 마을 | 죽순의 마을 | 의미 오류 (たけのこ = 죽순) |
| ＜チョコレート菓子＞ | ＜초콜릿 과자＞ | 〃 | OK |
| ここらで ひといき | 마음으로 한숨 쉬는 순간 | 여기서 한숨 돌려요 | **판독 오류**(ここらで → こころで, 확대 재판독으로도 못 고침) + 어감 오류("한숨 쉬다"는 부정적) |

- 8B → 32B로 바꾸면서 개선된 점: 블록 묶기, 역할·스타일 판정, "ひといき" 판독, 회전 감지.
- **Qwen3-VL-32B-Thinking(최고 품질 모드) 검증 결과: 개선 없음, 오히려 악화** (2026-11-10 저녁, `results/takenoko_analysis_thinking.json`).
  - 같은 이미지에 1334초(약 22분) 소요. Instruct는 93초.
  - たけのこの里 → "대나무 채" (Instruct "대나무 마을"보다 나쁨. 죽순을 못 맞히고 "한국에서 널리 알려진 이름"이라는 근거 없는 설명을 붙임)
  - ここらで ひといき → "마음으로\n한 번의 숨" (판독 오류 그대로, 어감도 어색)
  - 후보 3개가 전부 같은 문구로 나와 후보 다양성도 사라짐.
  - 판독(1·2단계)은 think=true여도 Instruct가 하므로, Thinking으로는 "ここらで → こころで" 오독을 고칠 수 없는 구조임.
  - 검수 단계가 실제로 적용됐는지는 서버가 예외를 삼켜서 확인하지 못함.

## 3. 구조
```
[Mac] localize_app.py  (127.0.0.1:7861, 표준 라이브러리 http.server + PIL + numpy + websockets)
   │  SSH 터널: -L 8188 (ComfyUI) -L 8189 (분석 서버)
   ▼
[Runpod Pod] /root/vlm_server.py (127.0.0.1:8189)
     POST /analyze : 1) 판독 (Instruct) → 2) 블록별 확대 재판독 → 3) 어휘 풀이 + 후보 3개 번역 → 4) 검수
                     think=true면 3·4단계를 Thinking 모델로 수행 (VRAM 문제로 두 모델을 번갈아 로드)
     POST /inpaint : LaMa(big-lama.pt)로 마스크 영역 채우기
   /root/ComfyUI (127.0.0.1:8188) — 지금은 사실상 안 씀 (생성형 지우기 옵션은 UI에서 제거함)
```
**Mac 앱 흐름:** 업로드 → `/api/analyze` → 검토 표에서 후보 선택·직접 수정, 폰트·색·외곽선 2겹·회전·늘림 조정, 박스 드래그·크기 조절 → `/api/render`(렌더링할 때마다 LaMa 마스크를 다시 계산하고, 같은 마스크는 캐시) → PNG 다운로드.
**원샷 API:** `curl --data-binary @in.png "http://127.0.0.1:7861/localize?lang=ko&think=0" -o out.png`

### 기록을 남기지 않는 설계
- Mac: 디스크에 쓰지 않고 요청 로그도 없음. 세션은 메모리에만 있고 30분 TTL, "세션 삭제" 버튼으로 즉시 삭제 가능.
- Pod: 분석 서버는 로그를 남기지 않음(stdout → /dev/null).
- ComfyUI를 쓸 때: 입력은 `LoadImageB64InMemory`로 요청 안에 담아 보내고, 출력은 `SaveImageWebsocket`으로 받으며, 작업마다 `/history` 항목을 삭제함.
- `comfyui.log`에는 "got prompt"와 실행 시간만 남음.

## 4. 파일
| 경로 | 설명 |
|---|---|
| `localize_app.py` | Mac 웹앱 (UI 포함). `COMFY_URL`, `VLM_URL`, `PORT` 환경변수 |
| `fonts/` | OFL 한글 폰트 10종 (Google Fonts). 앱의 `FONTS` 사전과 대응 |
| `pod/vlm_server.py` | Pod 분석 서버 (Qwen3-VL Instruct/Thinking + LaMa) |
| `pod/inmem_image_loader.py` | ComfyUI 커스텀 노드 (base64 이미지를 메모리에서 로드) |
| `pod/setup_pod.sh` | Pod 전체 셋업 (venv, ComfyUI, 모델 다운로드). `VLM_REPO`로 모델 지정 |
| `pod/setup_comfy.sh` | (구버전) 첫 A40 Pod용 ComfyUI 셋업 |
| `results/` | 테스트 결과: 원본·자동·검토 후 비교 이미지, 분석 JSON (Instruct, Thinking) |

## 5. Runpod 상태 (2026-11-10 저녁)
- 이전 Pod `3itdprzpvm51so`는 호스트 GPU 부족으로 재시작이 거부돼 삭제함.
- 새 Pod `x1ce97zwmur3km` (`jp-ko-cover-32b`): RTX PRO 6000 Blackwell 96GB, Secure Cloud US-NC-2, $2.49/hr, container disk 200GB, 볼륨 0GB.
  - 셋업 후 디스크 사용량 164GB/200GB (32B 두 개 + Qwen-Image 포함).
  - 현재 상태(가동/정지/삭제)는 `runpodctl pod list --all`로 확인할 것.
- ⚠️ **정지하면 container disk가 초기화됩니다.** 다시 시작하면 모델(약 155GB)과 venv를 처음부터 다시 받아야 합니다(이번 셋업 실측 약 20분).
  - 정지한 Pod은 원래 호스트에 묶여 재시작이 거부될 수 있습니다. 그때는 Pod을 지우고 새로 만듭니다.
- 계정에 등록된 SSH 키: `runpodctl-ssh-key`, 다른 Mac의 키, 이 Mac의 `~/.ssh/id_rsa.pub`.
- 이 Mac에는 `runpodctl` v3.1.0을 Homebrew로 설치함. 인증은 `RUNPOD_API_KEY` 환경변수.
- Serverless 엔드포인트 없음, Network volume 없음.

## 6. 재개 절차
```bash
# (A) 새 Pod (Blackwell 96GB 기준). 디스크는 200GB 권장: 150GB에서는 두 32B 모델 + Qwen-Image를 함께 못 받아 부족했음
runpodctl pod create --name jp-ko-cover-32b --image runpod/pytorch:1.0.3-cu1281-torch291-ubuntu2404 \
  --gpu-id "NVIDIA RTX PRO 6000 Blackwell Server Edition" --cloud-type SECURE --min-cuda-version 12.8 \
  --container-disk-in-gb 200 --ports "22/tcp" --wait
# 출력의 ssh.ip / ssh.port 확인

# (B) 셋업
scp -P <port> pod/setup_pod.sh pod/inmem_image_loader.py pod/vlm_server.py root@<ip>:/root/
ssh -p <port> root@<ip> 'setsid nohup /root/setup_pod.sh > /root/setup.log 2>&1 < /dev/null &'
ssh -p <port> root@<ip> 'cat /root/setup.status'          # DONE이 될 때까지 기다림
# Thinking 모델 추가 (setup_pod.sh에는 아직 없음)
ssh -p <port> root@<ip> '/root/venv/bin/hf download Qwen/Qwen3-VL-32B-Thinking --local-dir /root/models/Qwen3-VL-32B-Thinking'
# 분석 서버 실행 (ssh -f를 써야 세션이 안 붙잡힘)
ssh -f -p <port> root@<ip> 'cd /root; setsid nohup /root/venv/bin/python /root/vlm_server.py 8189 > /dev/null 2>&1 < /dev/null &'

# (C) Mac
ssh -f -N -L 8188:127.0.0.1:8188 -L 8189:127.0.0.1:8189 -i ~/.ssh/id_rsa -p <port> root@<ip>
python3 localize_app.py   # → http://127.0.0.1:7861   (/health 로 연결 확인)
```

## 7. 알려진 함정
- **torch 버전:** ComfyUI requirements가 venv의 torch를 2.15(cu132)로 올립니다. 시스템 torchaudio 2.9와 ABI가 충돌하므로, `vlm_server.py`의 `_hide_torchaudio()`가 transformers에게 torchaudio가 없는 것처럼 보이게 합니다. 이 함수를 지우면 바로 에러가 납니다.
- **PEP 668:** Ubuntu 24.04 이미지라 시스템 pip가 막혀 있습니다. 반드시 `/root/venv`(`--system-site-packages`)를 써야 합니다.
- **`pkill -f` 자기 자신 매칭:** 원격 명령 문자열에 같은 패턴이 들어 있으면 SSH 세션까지 죽습니다. `pkill -f "^/root/venv/bin/python /root/vlm_server.py"`처럼 `^`로 앵커를 거세요.
- **SSH가 안 끝나는 문제:** 백그라운드 프로세스를 띄울 때 `ssh 'cmd &'`는 세션이 끝나지 않을 수 있습니다. `ssh -f`를 쓰세요.
- **디스크:** 150GB로는 32B 두 개(63GB×2) + Qwen-Image(29GB)를 함께 둘 수 없습니다. 이번에는 Qwen-Image 모델을 지웠습니다.
- **Thinking 출력:** `</think>` 뒤의 내용만 씁니다. 토큰 예산이 모자라면 에러가 나도록 되어 있습니다(현재 16k). 생성 속도는 약 20 tok/s로 추정되어 한 번에 10분 이상 걸립니다.
- **LaMa 마스크:** 기본은 "박스 전체"입니다. "글자만" 모드는 녹색 테두리 근처의 녹색 글자를 배경으로 오인해서 실패한 적이 있습니다.

## 8. 다음 할 일 (한계 시험)
1. ~~Thinking 모드 검증~~ 완료: 세 항목 모두 못 맞힘(2장 참고). 22분이 걸려 실사용도 어려움. 다시 쓰려면 vLLM 등으로 속도부터 올릴 것.
2. **판독 개선.** "ここらで → こころで"를 32B도 계속 틀립니다. 시도해 볼 만한 것:
   - 판독을 여러 번 해서 다수결로 정하기
   - 손글씨 블록은 더 크게 확대하고 회전을 보정한 뒤 다시 읽기
   - 일본어 OCR 전용 모델(PaddleOCR japan, manga-ocr 등)과 교차 검증
3. **번역 전용 텍스트 LLM 분리.** 판독이 끝난 뒤에는 텍스트 LLM으로 번역하는 방식.
   - 후보: Qwen3-32B(Apache), gemma-3-27b-it(HF 라이선스 동의와 토큰 필요).
   - EXAONE은 비상업 라이선스라 회사 용도에 부적합해서 제외함.
4. **렌더링 개선.**
   - 제목 그라데이션과 질감 재현(현재는 단색 + 외곽선 2겹)
   - 자동 스타일 추정이 부제목에도 타이틀 스타일을 적용하는 문제(role=title이 두 개로 나옴)
   - 손글씨 블록의 회전 부호와 줄 수 보존(자동 결과에서 잎 위 문구가 한 줄로 작게 나옴)
5. `setup_pod.sh`에 Thinking 모델 다운로드와 분석 서버 실행 추가, 디스크 200GB 반영.
