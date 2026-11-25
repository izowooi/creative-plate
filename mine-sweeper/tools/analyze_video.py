#!/usr/bin/env python3
"""참고 영상(YouTube 공개 URL)을 Gemini 로 분석해 연출·효과음 메모를 만든다. 사용: python3 tools/analyze_video.py <url> <out.md>"""
import json, os, sys, urllib.request, urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
key = ""
for line in open(os.path.join(ROOT, ".env.local"), encoding="utf-8"):
    name, _, value = line.strip().partition("=")
    if name.strip() == "GEMINI_API_KEY":
        key = value.strip().strip("\"'")

def call(url, body=None):
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body else None,
                                 headers={"x-goog-api-key": key, "Content-Type": "application/json"})
    try:
        return json.load(urllib.request.urlopen(req, timeout=600))
    except urllib.error.HTTPError as e:
        sys.exit(f"Gemini {e.code}: {e.read().decode(errors='replace')[:500]}")

base = "https://generativelanguage.googleapis.com/v1beta/"
models = [m["name"] for m in call(base + "models?pageSize=200")["models"] if "generateContent" in m.get("supportedGenerationMethods", [])]
pick = os.environ.get("GEMINI_MODEL") or next((m for m in sorted(models, reverse=True) if "flash" in m and "lite" not in m and "image" not in m and "tts" not in m and "live" not in m and "preview" not in m), models[0])
print("model:", pick, file=sys.stderr)
prompt = """This is gameplay footage of a casual mobile minesweeper game. I am designing my own original minesweeper game with a different theme and want to learn from its game feel, NOT copy its assets.
Describe concretely, in Korean, with timestamps where useful:
1. 화면 구성: HUD 요소 배치, 보드/타일의 모양과 재질감, 색 팔레트, 숫자 표시 방식
2. 연출(애니메이션): 타일을 열 때, 빈 칸이 연쇄로 열릴 때(순서/속도/이징), 깃발 꽂을 때, 지뢰를 밟았을 때, 스테이지 클리어 때, 화면 전환, 보상 연출
3. 효과음과 음악: 각 행동별 소리의 질감(높낮이, 길이, 악기/재질 느낌), 연쇄 시 피치 변화 여부, 배경음악 분위기/템포
4. 진행 구조: 챕터/스테이지 지도, 스테이지 수, 난이도 상승 방식(보드 크기, 지뢰 수), 목숨/힌트/별점 같은 메타 시스템
5. 캐주얼 게임으로서 '손맛'을 만드는 핵심 요소 10가지 (구현 가능한 수치 포함: ms 단위 지속시간, 스케일 등 추정)"""
out = call(base + pick + ":generateContent", {"contents": [{"parts": [{"file_data": {"file_uri": sys.argv[1]}}, {"text": prompt}]}]})
text = "".join(p.get("text", "") for p in out["candidates"][0]["content"]["parts"])
open(sys.argv[2], "w", encoding="utf-8").write(f"# 참고 영상 분석 (Gemini {pick})\n\n영상: {sys.argv[1]}\n\n{text}\n")
print("ok", len(text))
