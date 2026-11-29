#!/usr/bin/env python3
"""art/prompts.json 의 그림을 OpenAI(gpt-image-2.6-flare)로 만든다. 결과: art/raw/<id>.png (이미 있으면 건너뜀).

사용: python3 tools/gen_art.py [--only id1,id2] [--workers 4] [--candidates 4]
장면 그림(kind=moment)은 ref 로 적은 위인의 초상(art/raw/<ref>.png)을 참고 그림으로 함께 보낸다.
키는 환경 변수 OPENAI_API_KEY, 없으면 .env.local 의 OPEN_AI_KEY. 요청은 store=False.
"""
import argparse
import base64
import json
import os
import shutil
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API_URL = "https://api.openai.com/v1/responses"
DRIVER_MODEL = os.environ.get("KMINE_DRIVER_MODEL", "gpt-5.4-mini")
IMAGE_MODEL = os.environ.get("KMINE_IMAGE_MODEL", "gpt-image-2.6-flare")


def load_key() -> str:
    key = os.environ.get("OPENAI_API_KEY", "")
    env_file = os.path.join(ROOT, ".env.local")
    if not key and os.path.exists(env_file):
        for line in open(env_file, encoding="utf-8"):
            name, _, value = line.strip().partition("=")
            if name.replace("export ", "").strip() in ("OPENAI_API_KEY", "OPEN_AI_KEY"):
                key = value.strip().strip("\"'")
    if not key:
        sys.exit("OpenAI 키가 환경 변수에도 .env.local 에도 없음")
    return key


def reference(name: str) -> str:
    """같은 사람으로 그리도록 넘기는 참고 그림(고른 초상). 전송량을 줄이려고 작게 줄인다."""
    import io

    from PIL import Image

    image = Image.open(os.path.join(ROOT, "art", "raw", name + ".png")).convert("RGB")
    image.thumbnail((768, 768))
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", quality=88)
    return "data:image/jpeg;base64," + base64.b64encode(buffer.getvalue()).decode()


def generate(key: str, prompt: str, size: str, ref: str = "", quality: str = "high") -> bytes:
    text = "Generate one image. Pass the following description to the image tool verbatim, without rewriting or shortening it:\n\n" + prompt
    body = {
        "model": DRIVER_MODEL,
        "input": [{"role": "user", "content": [{"type": "input_text", "text": text}, {"type": "input_image", "image_url": reference(ref)}]}] if ref else text,
        "store": False,
        "tools": [{"type": "image_generation", "model": IMAGE_MODEL, "size": size, "quality": quality}],
        "tool_choice": {"type": "image_generation"},
    }
    request = urllib.request.Request(
        API_URL,
        data=json.dumps(body).encode(),
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=600) as response:
            payload = json.load(response)
    except urllib.error.HTTPError as error:
        raise RuntimeError(f"OpenAI API {error.code}: {error.read().decode(errors='replace')[:600]}")
    for item in payload.get("output", []):
        if item.get("type") == "image_generation_call" and item.get("result"):
            return base64.b64decode(item["result"])
    raise RuntimeError("응답에 이미지가 없음: " + json.dumps(payload, ensure_ascii=False)[:500])


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--only")
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--candidates", type=int, default=0, help="위인마다 고를 후보를 이 수만큼 art/raw/candidates/<id>_<n>.png 로 만든다(1번은 지금 쓰는 그림)")
    args = parser.parse_args()
    spec = json.load(open(os.path.join(ROOT, "art", "prompts.json"), encoding="utf-8"))
    only = set(args.only.split(",")) if args.only else None
    key = load_key()
    out_dir = os.path.join(ROOT, "art", "raw")
    os.makedirs(out_dir, exist_ok=True)
    items = [i for i in spec["items"] if not only or i["id"] in only]
    if args.candidates:
        out_dir = os.path.join(out_dir, "candidates")
        os.makedirs(out_dir, exist_ok=True)
        takes = ["", "", " Take two: a different natural pose and a slightly different camera angle.", " Take three: a three-quarter view with a lively, friendly expression.", " Take four: a calm frontal view, the most dignified and iconic version."]
        # 지도 배경(bg_*)은 사람이 없어서 자세 대신 구도를 바꾼다
        maps = ["", "", " Take two: a different layout, the path winding the other way with the scenery rearranged.", " Take three: a different season mood and color palette for the same place.", " Take four: a wider, calmer view with more open space and softer colors."]
        people = [i for i in items if i.get("kind") in (None, "moment") or i["id"].startswith("bg_")]
        for item in people:
            first = os.path.join(out_dir, item["id"] + "_1.png")
            if not os.path.exists(first):
                shutil.copy(os.path.join(ROOT, "art", "raw", item["id"] + ".png"), first)
        items = [dict(item, id=f"{item['id']}_{n}", scene=item["scene"] + (maps if item["id"].startswith("bg_") else takes)[min(n, 4)]) for item in people for n in range(2, args.candidates + 1)]
    jobs = [i for i in items if not os.path.exists(os.path.join(out_dir, i["id"] + ".png"))]
    print(f"생성할 이미지 {len(jobs)}장", flush=True)

    def one(item):
        suffix = "_" + item["kind"] if item.get("kind") else ""
        prompt = f"ART STYLE (most important, follow strictly): {spec['style' + suffix]}\n\nSCENE: {item['scene']}\n\n{spec['common' + suffix]}"
        for attempt in range(3):
            try:
                data = generate(key, prompt, item["size"], item.get("ref", ""), item.get("quality", "high"))
                with open(os.path.join(out_dir, item["id"] + ".png"), "wb") as output:
                    output.write(data)
                return f"완료 {item['id']}"
            except Exception as error:  # 한 장 실패가 전체를 멈추지 않게
                message = str(error)
        return f"실패 {item['id']}: {message}"

    with ThreadPoolExecutor(args.workers) as pool:
        for line in pool.map(one, jobs):
            print(line, flush=True)


if __name__ == "__main__":
    main()
