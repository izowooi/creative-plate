#!/usr/bin/env python3
"""art/raw 의 원본으로 게임용 그림(web/public/art)을 만든다.

- <id>.webp       클리어하면 보이는 그림
- <id>_sil.webp   판 밑에 깔리는 실루엣(주인공은 단색, 배경은 흐리고 환하게)
- <id>_t.webp, <id>_sil_t.webp  지도·도감용 작은 그림
주인공 마스크는 tools/matte.swift(macOS Vision)로 만들어 art/mask 에 둔다.
"""
import json
import os
import subprocess

from PIL import Image, ImageChops, ImageEnhance, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "art", "raw")
MASK = os.path.join(ROOT, "art", "mask")
OUT = os.path.join(ROOT, "web", "public", "art")
FULL = (800, 1200)
THUMB = (240, 360)
SCENES = {"title": (900, 1350), "map": (900, 1350)}


def mask_for(name: str) -> Image.Image:
    path = os.path.join(MASK, name + ".png")
    if not os.path.exists(path):
        done = subprocess.run(["swift", os.path.join(ROOT, "tools", "matte.swift"), os.path.join(RAW, name + ".png"), path])
        if done.returncode:
            flat_background_mask(Image.open(os.path.join(RAW, name + ".png")).convert("RGB")).save(path)
    return Image.open(path).convert("L")


def flat_background_mask(image: Image.Image) -> Image.Image:
    """Vision 이 주인공을 못 찾는 넓은 풍경용: 단색에 가까운 하늘 배경과 색이 다른 큰 덩어리만 남긴다."""
    import numpy as np
    from scipy import ndimage

    pixels = np.asarray(image, dtype=np.int32)
    height, width, _ = pixels.shape
    # 배경은 위아래로 조금씩 달라지는 그러데이션이라 줄마다 양 끝 색을 기준으로 삼는다
    edge = (pixels[:, :12].mean(axis=1) + pixels[:, -12:].mean(axis=1)) / 2
    far = np.abs(pixels - edge[:, None, :]).sum(axis=2) > 60
    far = ndimage.binary_opening(far, iterations=1)
    labels, count = ndimage.label(far)
    sizes = ndimage.sum(far, labels, range(1, count + 1))
    keep = np.isin(labels, [k + 1 for k, size in enumerate(sizes) if size > 0.03 * width * height])
    keep = ndimage.binary_fill_holes(ndimage.binary_closing(keep, iterations=4))
    return Image.fromarray((keep * 255).astype("uint8"))


def silhouette(image: Image.Image, mask: Image.Image) -> Image.Image:
    # 배경은 흐리고 환하게, 주인공은 맑은 쪽빛 단색으로. 얼굴·무늬가 전혀 보이지 않아야 한다.
    back = image.filter(ImageFilter.GaussianBlur(18))
    back = ImageEnhance.Color(back).enhance(0.75)
    back = Image.blend(back, Image.new("RGB", image.size, (255, 250, 236)), 0.42)
    soft = mask.filter(ImageFilter.GaussianBlur(1.2))
    fill = Image.linear_gradient("L").resize(image.size)
    body = Image.merge("RGB", [fill.point(lambda v, a=a, b=b: int(a + (b - a) * v / 255)) for a, b in ((92, 58), (118, 76), (214, 168))])
    out = Image.composite(body, back, soft)
    edge = ImageChops.subtract(mask.filter(ImageFilter.MaxFilter(9)), mask).filter(ImageFilter.GaussianBlur(4))
    glow = Image.new("RGB", image.size, (255, 255, 255))
    return Image.composite(glow, out, edge.point(lambda v: int(v * 0.8)))


def save(image: Image.Image, name: str, quality: int = 84) -> None:
    image.save(os.path.join(OUT, name + ".webp"), "WEBP", quality=quality, method=6)


def candidates() -> None:
    """art/raw/candidates 의 후보를 고르기 화면(/pick)용으로 줄여 둔다."""
    source = os.path.join(RAW, "candidates")
    target = os.path.join(OUT, "pick")
    os.makedirs(target, exist_ok=True)
    for name in sorted(os.listdir(source)) if os.path.isdir(source) else []:
        if name.endswith(".png") and not os.path.exists(os.path.join(target, name[:-4] + ".webp")):
            Image.open(os.path.join(source, name)).convert("RGB").resize((600, 900), Image.LANCZOS).save(os.path.join(target, name[:-4] + ".webp"), "WEBP", quality=80, method=6)


def main() -> None:
    candidates()
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(MASK, exist_ok=True)
    spec = json.load(open(os.path.join(ROOT, "art", "prompts.json"), encoding="utf-8"))
    for item in spec["items"]:
        name = item["id"]
        if not os.path.exists(os.path.join(RAW, name + ".png")):
            print("원본 없음(아직 그리는 중)", name, flush=True)
            continue
        # 이미 만든 그림은 원본이 바뀌었을 때만 다시 만든다
        made = os.path.join(OUT, name + ".webp")
        if os.path.exists(made) and os.path.getmtime(made) >= os.path.getmtime(os.path.join(RAW, name + ".png")):
            continue
        image = Image.open(os.path.join(RAW, name + ".png")).convert("RGB")
        if name in SCENES or name.startswith("bg_"):
            save(image.resize(SCENES.get(name, (900, 1350)), Image.LANCZOS), name, 80)
        else:
            sil = silhouette(image, mask_for(name))
            save(image.resize(FULL, Image.LANCZOS), name)
            save(sil.resize(FULL, Image.LANCZOS), name + "_sil", 78)
            save(image.resize(THUMB, Image.LANCZOS), name + "_t", 80)
            save(sil.resize(THUMB, Image.LANCZOS), name + "_sil_t", 76)
        print("완료", name, flush=True)


if __name__ == "__main__":
    main()
