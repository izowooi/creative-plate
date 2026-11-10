#!/usr/bin/env python3
"""Cut plan: group detected text regions of a cover front into a few text-only strips.

Input  : the pod's /detect items (bbox_2d normalized 0-1000 on the front crop, text, direction, role)
Output : strips = rectangles (front-crop pixels and full-cover pixels) that together contain every text
         region and as little of the photo as possible. A strip is what gets sent to an image-edit model and
         pasted back at the same place.

Pure Python + PIL; no model, no network. `python3 cutplan.py <detect.json> <cover.jpg> [preview.png]`
"""
import json, re, sys

_JA = re.compile(r"[\u3040-\u30ff\u3400-\u9fff]")  # kana or kanji: a strip without any needs no translation

FRONT = 0.47        # visible part of the cover = right 47%
GAP = 90            # boxes closer than this (per mille of the front) may share a strip
ALIGNED_GAP = 200   # ... or this far apart when they sit on the same row / in the same column
WASTE = 1.7         # ... if the merged rectangle is at most this many times the text area it holds
PAD = 12            # margin added around a strip (per mille)
SMALL = 30000       # groups smaller than this (3% of the front) are cheap to merge: scattered or tilted
SMALL_WASTE = 2.6   # lettering comes back as many little boxes, which are better sent as one strip
MAX_ASPECT = 4.5    # image-edit models handle thin strips badly: a merge must not make a strip thinner than this
TOUCH = 0.25        # detector boxes that overlap by less than this share of the smaller one only "touch"
SKIP_ROLES = {"logo"}  # brand marks are not translated


def front_box(w: int, h: int) -> tuple:
    """Same geometry as javtrailers-local coverloc.front_geometry (even width, right aligned)."""
    cw = int(w * FRONT / 2) * 2
    return (w - cw, 0, w, h)


def _area(b):
    return max(0, b[2] - b[0]) * max(0, b[3] - b[1])


def _union(a, b):
    return [min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3])]


def _gap(a, b):
    return max(a[0] - b[2], b[0] - a[2], a[1] - b[3], b[1] - a[3], 0)


def _aligned(a, b) -> bool:
    """Same row (y ranges mostly overlap) or same column (x ranges mostly overlap)."""
    oy = min(a[3], b[3]) - max(a[1], b[1])
    ox = min(a[2], b[2]) - max(a[0], b[0])
    return oy >= 0.7 * min(a[3] - a[1], b[3] - b[1]) or ox >= 0.7 * min(a[2] - a[0], b[2] - b[0])


def _valid(it) -> bool:
    b = it.get("bbox_2d")
    return (isinstance(b, list) and len(b) == 4 and all(isinstance(v, (int, float)) for v in b)
            and b[2] > b[0] and b[3] > b[1])


def _aspect(b, fw, fh):
    w, h = (b[2] - b[0]) * fw, (b[3] - b[1]) * fh
    return max(w, h) / max(1.0, min(w, h))


def group(items: list, fw: int = 376, fh: int = 538, gap: int = GAP, waste: float = WASTE) -> list:
    """Greedy: repeatedly merge the pair of groups whose union wastes the least area.
    fw, fh = front size in pixels (to judge how thin a strip really is; boxes are normalized)."""
    groups = [{"box": [max(0, min(1000, v)) for v in it["bbox_2d"]], "items": [it],
               "text_area": _area(it["bbox_2d"])}
              for it in items if _valid(it) and it.get("role") not in SKIP_ROLES]
    def merged(a, b, u):
        return {"box": u, "items": a["items"] + b["items"], "text_area": a["text_area"] + b["text_area"]}

    while True:
        best = None
        for i in range(len(groups)):
            for j in range(i + 1, len(groups)):
                a, b = groups[i], groups[j]
                if _gap(a["box"], b["box"]) > (ALIGNED_GAP if _aligned(a["box"], b["box"]) else gap):
                    continue
                u = _union(a["box"], b["box"])
                # strips must not overlap (each pixel is edited and pasted back once): a union that cuts into
                # a third group is not allowed, unless it swallows that group whole
                if any(k not in (i, j) and _overlap(u, g["box"]) > TOUCH * min(_area(u), _area(g["box"]))
                       and not _mostly_inside(g["box"], u)
                       for k, g in enumerate(groups)):
                    continue
                ua = _aspect(u, fw, fh)
                if ua > MAX_ASPECT and ua > max(_aspect(a["box"], fw, fh), _aspect(b["box"], fw, fh)):
                    continue
                ratio = _area(u) / max(1, a["text_area"] + b["text_area"])
                small = max(_area(a["box"]), _area(b["box"])) < SMALL and _area(u) < 3 * SMALL
                if ratio <= (SMALL_WASTE if small else waste) and (best is None or ratio < best[0]):
                    best = (ratio, i, j, u)
        if best is None:
            break
        _, i, j, u = best
        g = merged(groups[i], groups[j], u)
        rest = [x for k, x in enumerate(groups) if k not in (i, j)]
        for x in [x for x in rest if _mostly_inside(x["box"], u)]:
            g = merged(g, x, u)
            rest.remove(x)
        groups = rest + [g]
    return sorted(groups, key=lambda g: (g["box"][1], g["box"][0]))


def _overlap(a, b):
    return _area([max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3])])


def _mostly_inside(a, b):
    return _overlap(a, b) >= 0.9 * _area(a)


def plan(items: list, w: int, h: int, pad: int = PAD) -> dict:
    """w, h = full cover size. Returns strips with pixel boxes on the front crop and on the full cover."""
    fx, fy, fr, fb = front_box(w, h)
    fw, fh = fr - fx, fb - fy
    strips = []
    for g in group(items, fw, fh):
        x1, y1, x2, y2 = g["box"]
        x1, y1, x2, y2 = max(0, x1 - pad), max(0, y1 - pad), min(1000, x2 + pad), min(1000, y2 + pad)
        px = [round(x1 * fw / 1000), round(y1 * fh / 1000), round(x2 * fw / 1000), round(y2 * fh / 1000)]
        core = [round(g["box"][0] * fw / 1000), round(g["box"][1] * fh / 1000),
                round(g["box"][2] * fw / 1000), round(g["box"][3] * fh / 1000)]
        strips.append({
            "core_px": core,  # unpadded text area on the front crop: paste back only this part
            "front_px": px,
            "cover_px": [px[0] + fx, px[1] + fy, px[2] + fx, px[3] + fy],
            "norm": [x1, y1, x2, y2],
            "direction": max(("vertical", "horizontal"),
                             key=lambda d: sum(_area(i["bbox_2d"]) for i in g["items"] if i.get("direction") == d)),
            "aspect": round(_aspect([x1, y1, x2, y2], fw, fh), 1),  # thin strips need a padded canvas when sent
            "has_japanese": any(_JA.search(i.get("text", "") or "") for i in g["items"]),
            "texts": [i.get("text", "") for i in g["items"]],
        })
    covered = sum(_area(s["norm"]) for s in strips) / 1e6
    return {"cover": [w, h], "front": [fx, fy, fr, fb], "strips": strips, "strip_area_ratio": round(covered, 3)}


def preview(cover_path: str, p: dict, out_path: str) -> None:
    """Front crop with everything outside the strips blanked: shows exactly what would leave the machine."""
    from PIL import Image, ImageDraw
    im = Image.open(cover_path).convert("RGB").crop(tuple(p["front"]))
    out = Image.new("RGB", im.size, (128, 128, 128))
    d = ImageDraw.Draw(out)
    for n, s in enumerate(p["strips"], 1):
        out.paste(im.crop(tuple(s["front_px"])), tuple(s["front_px"][:2]))
        d.rectangle(s["front_px"], outline=(255, 0, 0), width=2)
        d.text((s["front_px"][0] + 4, s["front_px"][1] + 2), str(n), fill=(255, 0, 0))
    out.save(out_path)


if __name__ == "__main__":
    from PIL import Image
    items = json.load(open(sys.argv[1]))
    items = items.get("items", items) if isinstance(items, dict) else items
    p = plan(items, *Image.open(sys.argv[2]).size)
    if len(sys.argv) > 3:
        preview(sys.argv[2], p, sys.argv[3])
    print(json.dumps(p, ensure_ascii=False, indent=1))
