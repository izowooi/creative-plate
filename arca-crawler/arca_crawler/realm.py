"""RisuRealm 수집. 로그인 없이 SvelteKit `__data.json`과 다운로드 API만 쓴다."""

import hashlib
import json
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from . import config

REQUEST_DELAY_SEC = 1.0
# 상세 페이지의 type에 따라 허용되는 다운로드 포맷이 다르다(charx 카드에 png-v3를 요청하면 403).
FORMATS_BY_TYPE = {"charx": ["charx-v3"], "normal": ["png-v3", "json-v3", "json-v2"]}
EXT_BY_FORMAT = {"charx-v3": "charx", "png-v3": "png", "json-v3": "json", "json-v2": "json"}


def _open(url: str, timeout: int = 120):
    req = urllib.request.Request(url, headers={"User-Agent": config.USER_AGENT})
    return urllib.request.urlopen(req, timeout=timeout)


def decode_devalue(data: list):
    """SvelteKit devalue 평탄화 배열을 일반 객체로 푼다. 음수 인덱스는 undefined/NaN 같은 특수값이다."""

    def resolve(i):
        if isinstance(i, int) and i < 0:
            return None
        v = data[i]
        if isinstance(v, dict):
            return {k: resolve(x) for k, x in v.items()}
        if isinstance(v, list):
            return [resolve(x) for x in v]
        return v

    return resolve(0)


def _page_data(path_and_query: str) -> dict:
    with _open(f"{config.REALM_BASE}{path_and_query}") as r:
        payload = json.load(r)
    return decode_devalue(payload["nodes"][1]["data"])


def minutes_to_iso(minutes: int) -> str:
    # Realm의 date 필드는 epoch 분 단위다.
    return datetime.fromtimestamp(minutes * 60, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def normalize(card: dict, realm_type: str | None = None) -> dict:
    return {
        "id": card["id"],
        "name": card.get("name") or "",
        "description": card.get("desc") or "",
        "author": card.get("authorname") or "",
        "tags": card.get("tags") or [],
        "license": card.get("license") or "",
        "uploaded_at": minutes_to_iso(card["date"]) if card.get("date") else None,
        "realm_type": realm_type,
        "image_hash": card.get("img") or "",
    }


def list_latest(page: int = 1) -> list[dict]:
    data = _page_data(f"/__data.json?sort=latest&page={page}")
    # 목록의 type은 항상 normal로 내려오므로 신뢰하지 않는다.
    return [normalize(c) for c in data["cards"]]


def get_detail(card_id: str) -> dict:
    data = _page_data(f"/character/{card_id}/__data.json")
    card = data["card"]
    return normalize(card, realm_type=card.get("type") or "normal")


def iter_latest_since(cutoff_iso: str, max_pages: int = 20):
    """cutoff 이후에 올라온 카드를 최신순으로 넘긴다."""
    for page in range(1, max_pages + 1):
        cards = list_latest(page)
        if not cards:
            return
        for c in cards:
            if c["uploaded_at"] and c["uploaded_at"] < cutoff_iso:
                return
            yield c
        time.sleep(REQUEST_DELAY_SEC)


def download(card_id: str, realm_type: str, dest_dir: Path) -> dict:
    """카드 원본을 받아 저장하고 {path, format, sha256, size}를 돌려준다."""
    dest_dir.mkdir(parents=True, exist_ok=True)
    errors = []
    for fmt in FORMATS_BY_TYPE.get(realm_type, FORMATS_BY_TYPE["normal"] + FORMATS_BY_TYPE["charx"]):
        url = f"{config.REALM_BASE}/api/v1/download/{fmt}/{card_id}"
        dest = dest_dir / f"{card_id}.{EXT_BY_FORMAT[fmt]}"
        tmp = dest.with_suffix(dest.suffix + ".part")
        try:
            sha = hashlib.sha256()
            size = 0
            with _open(url, timeout=600) as r, open(tmp, "wb") as f:
                while chunk := r.read(1 << 20):
                    f.write(chunk)
                    sha.update(chunk)
                    size += len(chunk)
            tmp.replace(dest)
            return {"path": dest, "format": fmt, "sha256": sha.hexdigest(), "size": size}
        except urllib.error.HTTPError as e:
            tmp.unlink(missing_ok=True)
            errors.append(f"{fmt}: HTTP {e.code}")
        time.sleep(REQUEST_DELAY_SEC)
    raise RuntimeError("; ".join(errors))


def download_thumbnail(image_hash: str, dest: Path) -> bool:
    if not image_hash or dest.exists():
        return dest.exists()
    try:
        with _open(f"{config.REALM_RESOURCE_BASE}/{image_hash}") as r:
            dest.write_bytes(r.read())
        return True
    except urllib.error.URLError:
        return False
