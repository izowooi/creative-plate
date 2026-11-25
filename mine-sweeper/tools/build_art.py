#!/usr/bin/env python3
"""art/raw 의 원본으로 게임용 그림(web/public/art)을 만든다.

- <id>.webp       클리어하면 보이는 초상
- <id>_sil.webp   판 밑에 깔리는 실루엣(인물은 단색, 배경은 흐리고 어둡게)
- <id>_t.webp, <id>_sil_t.webp  지도·도감용 작은 그림
인물 마스크는 tools/matte.swift(macOS Vision)로 만들어 art/mask 에 둔다.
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
        subprocess.run(["swift", os.path.join(ROOT, "tools", "matte.swift"), os.path.join(RAW, name + ".png"), path], check=True)
    return Image.open(path).convert("L")


def silhouette(image: Image.Image, mask: Image.Image) -> Image.Image:
    back = image.filter(ImageFilter.GaussianBlur(18))
    back = ImageEnhance.Color(back).enhance(0.45)
    back = ImageEnhance.Brightness(back).enhance(0.8)
    back = Image.blend(back, Image.new("RGB", image.size, (38, 52, 96)), 0.28)
    soft = mask.filter(ImageFilter.GaussianBlur(1.2))
    # 인물은 위가 조금 밝은 남색 단색으로 채운다. 얼굴·옷 무늬가 전혀 보이지 않아야 한다.
    fill = Image.linear_gradient("L").resize(image.size)
    body = Image.merge("RGB", [fill.point(lambda v, a=a, b=b: int(a + (b - a) * v / 255)) for a, b in ((34, 14), (42, 18), (84, 44))])
    out = Image.composite(body, back, soft)
    # 가장자리에 은은한 달빛 테두리
    edge = ImageChops.subtract(mask.filter(ImageFilter.MaxFilter(9)), mask).filter(ImageFilter.GaussianBlur(5))
    glow = Image.new("RGB", image.size, (255, 226, 160))
    return Image.composite(glow, out, edge.point(lambda v: int(v * 0.55)))


def save(image: Image.Image, name: str, quality: int = 84) -> None:
    image.save(os.path.join(OUT, name + ".webp"), "WEBP", quality=quality, method=6)


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(MASK, exist_ok=True)
    spec = json.load(open(os.path.join(ROOT, "art", "prompts.json"), encoding="utf-8"))
    for item in spec["items"]:
        name = item["id"]
        image = Image.open(os.path.join(RAW, name + ".png")).convert("RGB")
        if name in SCENES:
            save(image.resize(SCENES[name], Image.LANCZOS), name, 80)
        elif name == "dokkaebi":
            mask = mask_for(name).filter(ImageFilter.GaussianBlur(1))
            cut = image.copy()
            cut.putalpha(mask)
            cut = cut.crop(cut.getbbox())
            cut.thumbnail((360, 360), Image.LANCZOS)
            save(cut, name, 88)
        else:
            sil = silhouette(image, mask_for(name))
            save(image.resize(FULL, Image.LANCZOS), name)
            save(sil.resize(FULL, Image.LANCZOS), name + "_sil", 78)
            save(image.resize(THUMB, Image.LANCZOS), name + "_t", 80)
            save(sil.resize(THUMB, Image.LANCZOS), name + "_sil_t", 76)
        print("완료", name, flush=True)


if __name__ == "__main__":
    main()
