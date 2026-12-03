"""받은 카드 파일(charx/png/json)에서 사람이 훑어볼 요약을 뽑는다."""

import base64
import json
import random
import struct
import zipfile
from collections import Counter
from pathlib import Path

EXCERPT_CHARS = 600
IMAGE_SUFFIXES = (".webp", ".png", ".jpg", ".jpeg", ".gif")
NAI_SAMPLE = 10
STEALTH_MAGICS = (b"stealth_pngcomp", b"stealth_pnginfo")


def _read_png_card(path: Path) -> dict:
    """PNG tEXt 청크의 ccv3(우선) 또는 chara를 읽는다."""
    found = {}
    with open(path, "rb") as f:
        if f.read(8) != b"\x89PNG\r\n\x1a\n":
            raise ValueError("PNG가 아님")
        while head := f.read(8):
            length, ctype = struct.unpack(">I4s", head)
            if ctype == b"tEXt":
                key, _, value = f.read(length).partition(b"\x00")
                if key in (b"ccv3", b"chara"):
                    found[key] = value
                f.seek(4, 1)
            else:
                f.seek(length + 4, 1)
            if ctype == b"IEND":
                break
    raw = found.get(b"ccv3") or found.get(b"chara")
    if raw is None:
        raise ValueError("PNG에 카드 데이터가 없음")
    return json.loads(base64.b64decode(raw))


def load_card(path: Path) -> tuple[dict, list[str]]:
    """(카드 JSON, 내장 에셋 경로 목록)을 돌려준다."""
    suffix = path.suffix.lower()
    if suffix == ".charx":
        with zipfile.ZipFile(path) as z:
            names = z.namelist()
            return json.loads(z.read("card.json")), [n for n in names if n.startswith("assets/") and not n.endswith("/")]
    if suffix == ".png":
        return _read_png_card(path), []
    return json.loads(path.read_text(encoding="utf-8")), []


def _excerpt(text: str, limit: int = EXCERPT_CHARS) -> str:
    text = (text or "").strip()
    return text if len(text) <= limit else text[:limit] + "…"


def summarize(path: Path) -> dict:
    card, embedded = load_card(path)
    data = card.get("data", card)
    risu = (data.get("extensions") or {}).get("risuai") or {}
    book = data.get("character_book") or {}
    entries = book.get("entries") or []
    assets = data.get("assets") or []
    greetings = [g for g in (data.get("alternate_greetings") or []) if g and g != "{{none}}"]
    asset_kinds = Counter(a.get("type", "?") for a in assets)
    asset_exts = Counter((a.get("ext") or "?").lower() for a in assets)
    return {
        "spec": card.get("spec") or "unknown",
        "name": data.get("name") or "",
        "creator": data.get("creator") or "",
        "tags": data.get("tags") or [],
        "creator_notes": _excerpt(data.get("creator_notes") or ""),
        "description_chars": len(data.get("description") or ""),
        "description_excerpt": _excerpt(data.get("description") or ""),
        "first_message_chars": len(data.get("first_mes") or ""),
        "first_message_excerpt": _excerpt(data.get("first_mes") or ""),
        "alternate_greetings": len(greetings),
        "lorebook_entries": len(entries),
        "lorebook_chars": sum(len(e.get("content") or "") for e in entries),
        "lorebook_names": [(e.get("name") or e.get("comment") or "")[:60] for e in entries[:30]],
        "asset_count": max(len(assets), len(embedded)),
        "asset_types": dict(asset_kinds),
        "asset_exts": dict(asset_exts),
        "asset_names": [a.get("name", "") for a in assets[:60]],
        "has_module": path.suffix.lower() == ".charx" and _has_member(path, "module.risum"),
        "has_background_html": bool(risu.get("backgroundHTML")),
        "has_scripts": bool(risu.get("customScripts") or risu.get("triggerscript") or risu.get("virtualscript")),
        "low_level_access": bool(risu.get("lowLevelAccess")),
        "license": risu.get("license") or "",
    }


def _has_member(path: Path, name: str) -> bool:
    with zipfile.ZipFile(path) as z:
        return name in z.namelist()


def extract_asset_samples(path: Path, dest_dir: Path, limit: int = 4) -> list[Path]:
    """리포트에 보여줄 에셋 이미지 몇 장만 꺼낸다."""
    if path.suffix.lower() != ".charx":
        return []
    out = []
    with zipfile.ZipFile(path) as z:
        images = [n for n in z.namelist() if n.startswith("assets/") and n.lower().endswith((".webp", ".png", ".jpg", ".jpeg", ".gif"))]
        icons = [n for n in images if n.startswith("assets/icon/")]
        others = [n for n in images if n not in icons]
        step = max(1, len(others) // max(1, limit - len(icons[:1])))
        for n in (icons[:1] + others[::step])[:limit]:
            # 압축 내부 경로를 그대로 쓰지 않고 순번으로 이름을 붙여 경로 탈출을 막는다.
            dest = dest_dir / f"sample{len(out)}{Path(n).suffix.lower()}"
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(z.read(n))
            out.append(dest)
    return out


def has_nai_metadata(data: bytes) -> bool:
    """NovelAI가 생성 정보를 숨겨 둔 이미지인지 본다(NovelAI Inspector로 읽히는지).

    NovelAI는 알파 채널의 최하위 비트에 열 방향으로 데이터를 심고, 맨 앞 15바이트가 표식이다.
    픽셀에 들어 있어 무손실 WebP로 바뀌어도 남는다. 표식만 읽으므로 본문은 풀지 않는다.
    """
    import io

    from PIL import Image

    try:
        img = Image.open(io.BytesIO(data))
        if "novelai" in f"{img.info.get('Software', '')} {img.info.get('Source', '')}".lower():
            return True
        if img.mode != "RGBA":
            return False
        need = len(STEALTH_MAGICS[0]) * 8
        columns = -(-need // img.height)
        if columns > img.width:
            return False
        alpha = img.crop((0, 0, columns, img.height)).getchannel("A")
        bits = [alpha.getpixel((i // img.height, i % img.height)) & 1 for i in range(need)]
    except Exception:
        return False
    magic = bytes(int("".join(map(str, bits[i : i + 8])), 2) for i in range(0, need, 8))
    return magic in STEALTH_MAGICS


def nai_metadata_stats(path: Path, sample: int = NAI_SAMPLE) -> tuple[int, int]:
    """카드의 이미지를 임의로 몇 장 뽑아 NovelAI 정보가 있는지 본다. (찾았으면 1 아니면 0, 본 장수)를 돌려준다.

    한 장이라도 있으면 그 카드는 표시 대상이므로 거기서 멈춘다."""
    suffix = path.suffix.lower()
    if suffix == ".png":
        return int(has_nai_metadata(path.read_bytes())), 1
    if suffix != ".charx":
        return 0, 0
    with zipfile.ZipFile(path) as z:
        images = [n for n in z.namelist() if n.startswith("assets/") and not n.startswith("assets/icon/") and n.lower().endswith(IMAGE_SUFFIXES)]
        picked = random.sample(images, min(sample, len(images)))
        for checked, name in enumerate(picked, start=1):
            if has_nai_metadata(z.read(name)):
                return 1, checked
        return 0, len(picked)
