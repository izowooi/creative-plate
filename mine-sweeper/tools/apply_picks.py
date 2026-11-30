#!/usr/bin/env python3
"""고르기 화면(https://kmine.zowoo.uk/pick)에서 고른 위인 초상을 게임 그림으로 반영한다.

사용: python3 tools/apply_picks.py [--url https://kmine.zowoo.uk/api/picks]
고른 후보(art/raw/candidates/<id>_<n>.png)를 art/raw/<id>.png 로 복사하고 마스크를 지운 뒤 build_art.py 를 돌린다.
0(넷 다 다시 만들기)으로 표시한 위인은 이름만 알려 준다. -1(이 장면 빼기)은 engine/removed.json 에 적는다. 배포는 따로 `npm run deploy`.
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="https://kmine.zowoo.uk/api/picks")
    args = parser.parse_args()
    request = urllib.request.Request(args.url, headers={"User-Agent": "kmine-tools"})
    saved = json.load(urllib.request.urlopen(request, timeout=30))
    print("저장된 선택:", saved["picks"], "/", saved["updated"] or "아직 없음")
    # -1 은 '이 장면 빼기'. 초상과 배경은 뺄 수 없다
    removed = sorted(name for name, number in saved["picks"].items() if number == -1 and "_s" in name and not name.startswith("bg_"))
    path = os.path.join(ROOT, "engine", "removed.json")
    if removed != json.load(open(path, encoding="utf-8")):
        json.dump(removed, open(path, "w", encoding="utf-8"))
        print("뺀 장면:", removed)
    changed = False
    for name, number in saved["picks"].items():
        if number == -1:
            continue
        if number == 0:
            print(f"다시 만들기 요청: {name}")
            continue
        source = os.path.join(ROOT, "art", "raw", "candidates", f"{name}_{number}.png")
        target = os.path.join(ROOT, "art", "raw", f"{name}.png")
        if not os.path.exists(source):
            print(f"후보 그림 없음: {name} {number}")
            continue
        if os.path.exists(target) and open(source, "rb").read() == open(target, "rb").read():
            continue
        shutil.copy(source, target)
        mask = os.path.join(ROOT, "art", "mask", f"{name}.png")
        if os.path.exists(mask):
            os.remove(mask)
        print(f"반영: {name} ← 후보 {number}")
        changed = True
    if changed:
        subprocess.run([sys.executable, os.path.join(ROOT, "tools", "build_art.py")], check=True)
    else:
        print("바뀐 그림 없음")


if __name__ == "__main__":
    main()
