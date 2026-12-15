"""카탈로그 웹. 수집한 카드를 설치 없이 훑어보고 즐겨찾기·Risu 올리기를 지시한다.

127.0.0.1에만 붙이고 외부 공개는 Cloudflare Tunnel + Access가 맡는다.
"""

import ipaddress
import json
import mimetypes
import re
import subprocess
import sys
import time
import zipfile
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from . import config, db

STATIC_DIR = Path(__file__).parent / "static"
UUID_RE = r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
IMAGE_SUFFIXES = (".webp", ".png", ".jpg", ".jpeg", ".gif")
ALLOWED_EMAILS = config.WEB_ALLOWED_EMAILS
BYPASS_NETWORKS = [ipaddress.ip_network(c, strict=False) for c in config.WEB_BYPASS_IPS]

_asset_index: dict[str, tuple[float, list[str]]] = {}


def is_local_address(address: str) -> bool:
    try:
        ip = ipaddress.ip_address(address)
    except ValueError:
        return False
    return ip.is_loopback or ip.is_private


def is_bypass_address(address: str) -> bool:
    try:
        ip = ipaddress.ip_address(address.strip())
    except ValueError:
        return False
    return any(ip in net for net in BYPASS_NETWORKS)


def card_file(row) -> Path | None:
    return config.DATA_DIR / row["file_path"] if row["file_path"] else None


def asset_members(card_id: str, path: Path) -> list[str]:
    """charx 안의 이미지 목록. 카드마다 zip 목록을 다시 읽지 않도록 파일 수정 시각 기준으로 기억해 둔다."""
    if path.suffix.lower() != ".charx":
        return []
    mtime = path.stat().st_mtime
    cached = _asset_index.get(card_id)
    if cached and cached[0] == mtime:
        return cached[1]
    with zipfile.ZipFile(path) as z:
        names = [n for n in z.namelist() if n.startswith("assets/") and n.lower().endswith(IMAGE_SUFFIXES)]
    _asset_index[card_id] = (mtime, names)
    return names


def post_images(post_id: int) -> list[str]:
    d = config.POSTS_DIR / str(post_id)
    return sorted(p.name for p in d.iterdir()) if d.is_dir() else []


def list_cards(conn) -> list[dict]:
    week = conn.execute("SELECT MAX(week) FROM recommendations").fetchone()[0]
    recos = {r["card_id"]: r for r in conn.execute("SELECT * FROM recommendations WHERE week = ?", (week,))}
    favorites = {r["card_id"] for r in conn.execute("SELECT card_id FROM favorites")}
    uploads = {r["card_id"]: r for r in conn.execute("SELECT * FROM risu_uploads")}
    posts: dict[str, list] = {}
    for r in conn.execute(
        """SELECT pc.card_id, p.id, p.title, p.author, p.posted_at, p.url
           FROM post_cards pc JOIN arca_posts p ON p.id = pc.post_id ORDER BY p.posted_at DESC"""
    ):
        posts.setdefault(r["card_id"], []).append(dict(r) | {"card_id": None})
    out = []
    for r in conn.execute("SELECT * FROM realm_cards WHERE file_path IS NOT NULL"):
        s = json.loads(r["summary"] or "{}")
        own_posts = posts.get(r["id"], [])
        reco = recos.get(r["id"])
        upload = uploads.get(r["id"])
        out.append(
            {
                "id": r["id"],
                "name": r["name"],
                "author": r["author"],
                "tags": json.loads(r["tags"] or "[]"),
                "intro": (s.get("creator_notes") or r["description"] or "")[:300],
                "uploaded_at": r["uploaded_at"],
                # 목록 정렬 기준: arca에 마지막으로 올라온 시각, 없으면 Realm 업로드 시각
                "sort_at": own_posts[0]["posted_at"] if own_posts else (r["uploaded_at"] or r["first_seen"]),
                "post_title": own_posts[0]["title"] if own_posts else None,
                "file_format": r["file_format"],
                "file_size": r["file_size"],
                "asset_count": s.get("asset_count", 0),
                "lorebook_entries": s.get("lorebook_entries", 0),
                "lorebook_chars": s.get("lorebook_chars", 0),
                "description_chars": s.get("description_chars", 0),
                "has_module": bool(s.get("has_module")),
                "has_scripts": bool(s.get("has_scripts")),
                "favorite": r["id"] in favorites,
                "reco_rank": reco["rank"] if reco else None,
                "reco_reason": reco["reason"] if reco else None,
                "risu_status": upload["status"] if upload else None,
                "nai_found": r["nai_found"] or 0,
                "nai_checked": r["nai_checked"] or 0,
            }
        )
    out.sort(key=lambda c: c["sort_at"] or "", reverse=True)
    return out


def recommendation_weeks(conn) -> list[dict]:
    weeks: dict[str, list] = {}
    for r in conn.execute(
        """SELECT r.week, r.card_id, r.rank, r.reason, c.name
           FROM recommendations r LEFT JOIN realm_cards c ON c.id = r.card_id
           ORDER BY r.week DESC, r.rank"""
    ):
        weeks.setdefault(r["week"], []).append({"card_id": r["card_id"], "rank": r["rank"], "reason": r["reason"], "name": r["name"]})
    return [{"week": w, "items": items} for w, items in weeks.items()]


def card_detail(conn, card_id: str) -> dict | None:
    r = conn.execute("SELECT * FROM realm_cards WHERE id = ?", (card_id,)).fetchone()
    if r is None:
        return None
    path = card_file(r)
    posts = []
    for p in conn.execute(
        "SELECT p.* FROM arca_posts p JOIN post_cards pc ON pc.post_id = p.id WHERE pc.card_id = ? ORDER BY p.posted_at DESC", (card_id,)
    ):
        posts.append(
            {
                "id": p["id"],
                "title": p["title"],
                "author": p["author"],
                "posted_at": p["posted_at"],
                "url": p["url"],
                "body_text": p["body_text"] or "",
                "images": post_images(p["id"]),
            }
        )
    upload = conn.execute("SELECT * FROM risu_uploads WHERE card_id = ?", (card_id,)).fetchone()
    return {
        "id": r["id"],
        "name": r["name"],
        "author": r["author"],
        "license": r["license"],
        "realm_url": f"{config.REALM_BASE}/character/{r['id']}",
        "realm_description": r["description"] or "",
        "summary": json.loads(r["summary"] or "{}"),
        "asset_total": len(asset_members(card_id, path)) if path and path.exists() else 0,
        "posts": posts,
        "risu": dict(upload) if upload else None,
    }


def status(conn) -> dict:
    expires = db.get_kv(conn, "arca_login_expires")
    return {
        "cards": conn.execute("SELECT COUNT(*) FROM realm_cards WHERE file_path IS NOT NULL").fetchone()[0],
        "posts": conn.execute("SELECT COUNT(*) FROM arca_posts").fetchone()[0],
        "favorites": conn.execute("SELECT COUNT(*) FROM favorites").fetchone()[0],
        "last_collect_at": db.get_kv(conn, "last_collect_at"),
        "login_days_left": round((int(expires) - time.time()) / 86400, 1) if expires else None,
        "reco_week": conn.execute("SELECT MAX(week) FROM recommendations").fetchone()[0],
        "unmapped_posts": [
            dict(r)
            for r in conn.execute(
                """SELECT id, title, author, posted_at, url FROM arca_posts
                   WHERE fetched_at IS NOT NULL AND id NOT IN (SELECT post_id FROM post_cards) ORDER BY posted_at DESC LIMIT 100"""
            )
        ],
    }


class Handler(BaseHTTPRequestHandler):
    server_version = "arca-catalog"

    def log_message(self, fmt, *args):  # 접근 로그는 pm2 로그를 채우지 않게 오류만 남긴다.
        if args and str(args[1])[:1] in "45":
            sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))

    def _send(self, body: bytes, content_type: str, code: int = 200, cache: str = "no-store") -> None:
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _json(self, obj, code: int = 200) -> None:
        self._send(json.dumps(obj, ensure_ascii=False).encode(), "application/json; charset=utf-8", code)

    def _error(self, code: int) -> None:
        self._json({"error": HTTPStatus(code).phrase}, code)

    def _authorized(self) -> bool:
        # 터널을 거친 요청에는 cloudflared가 Cf-Ray를 붙인다. 없으면 같은 머신에서 온 직접 요청(Risu 올리기 등)이다.
        if "Cf-Ray" not in self.headers and "Cf-Connecting-Ip" not in self.headers:
            # 터널을 거치지 않은 요청은 이 머신이나 내부망(사설 IP)에서 온 것만 받는다.
            return is_local_address(self.client_address[0])
        # Cf 헤더는 이 머신의 cloudflared가 넘긴 요청에서만 믿는다. 다른 곳에서 직접 붙여 보낸 헤더는 받지 않는다.
        if not is_local_address(self.client_address[0]):
            return False
        # Access의 Bypass 정책으로 들어온 요청에는 이메일 헤더가 없으므로 같은 IP 목록으로 한 번 더 확인한다.
        if is_bypass_address(self.headers.get("Cf-Connecting-Ip", "")):
            return True
        # 그 밖의 외부 요청은 Access가 붙여 준 이메일이 허용 목록에 있을 때만 받는다.
        # Access 설정을 빠뜨린 채 터널에 연결해도 열리지 않게 하기 위한 두 번째 잠금이다.
        email = self.headers.get("Cf-Access-Authenticated-User-Email", "").strip().lower()
        return bool(email) and email in ALLOWED_EMAILS

    def _file(self, path: Path) -> None:
        if not path.is_file():
            return self._error(404)
        ctype = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        self._send(path.read_bytes(), ctype, cache="private, max-age=86400")

    def do_GET(self) -> None:
        if not self._authorized():
            return self._error(403)
        path = self.path.split("?", 1)[0]
        if path == "/healthz":
            return self._json({"ok": True})
        if path == "/":
            return self._send((STATIC_DIR / "index.html").read_bytes(), "text/html; charset=utf-8")
        conn = db.connect()
        try:
            if path == "/api/cards":
                return self._json(list_cards(conn))
            if path == "/api/status":
                return self._json(status(conn))
            if path == "/api/recommendations":
                return self._json(recommendation_weeks(conn))
            if m := re.fullmatch(rf"/api/cards/({UUID_RE})", path):
                detail = card_detail(conn, m.group(1))
                return self._json(detail) if detail else self._error(404)
            if m := re.fullmatch(rf"/media/thumb/({UUID_RE})", path):
                thumb = config.CARDS_DIR / m.group(1) / "thumb"
                if not thumb.is_file():
                    return self._error(404)
                # 썸네일은 확장자 없이 저장되므로 형식은 브라우저가 내용으로 판별하게 하지 않고 대표 형식으로 내려준다.
                return self._send(thumb.read_bytes(), _sniff_image(thumb), cache="private, max-age=86400")
            if m := re.fullmatch(rf"/media/asset/({UUID_RE})/(\d+)", path):
                row = conn.execute("SELECT file_path FROM realm_cards WHERE id = ?", (m.group(1),)).fetchone()
                file = card_file(row) if row else None
                if not file or not file.exists():
                    return self._error(404)
                names = asset_members(m.group(1), file)
                idx = int(m.group(2))
                if idx >= len(names):
                    return self._error(404)
                with zipfile.ZipFile(file) as z:
                    body = z.read(names[idx])
                ctype = mimetypes.guess_type(names[idx])[0] or "application/octet-stream"
                return self._send(body, ctype, cache="private, max-age=604800")
            if m := re.fullmatch(rf"/media/card/({UUID_RE})\.(charx|png)", path):
                # RisuAI의 #import= 가져오기가 읽어 가는 원본 파일. 다른 출처에서 읽으려면 CORS 허용이 필요하다.
                row = conn.execute("SELECT file_path FROM realm_cards WHERE id = ?", (m.group(1),)).fetchone()
                file = card_file(row) if row else None
                if not file or not file.exists() or file.suffix != "." + m.group(2):
                    return self._error(404)
                self.send_response(200)
                self.send_header("Content-Type", "application/octet-stream")
                self.send_header("Content-Length", str(file.stat().st_size))
                self.send_header("Access-Control-Allow-Origin", config.RISU_URL)
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                if self.command != "HEAD":
                    with open(file, "rb") as f:
                        while chunk := f.read(1 << 20):
                            self.wfile.write(chunk)
                return None
            if m := re.fullmatch(r"/media/post/(\d+)/(\d{2}\.[a-z0-9]{3,4})", path):
                return self._file(config.POSTS_DIR / m.group(1) / m.group(2))
            return self._error(404)
        finally:
            conn.close()

    do_HEAD = do_GET

    def do_POST(self) -> None:
        if not self._authorized():
            return self._error(403)
        # 다른 사이트가 사용자의 브라우저를 빌려 요청을 보내는 것을 막는다.
        if self.headers.get("X-Requested-With") != "arca-catalog":
            return self._error(403)
        try:
            body = json.loads(self.rfile.read(min(int(self.headers.get("Content-Length") or 0), 65536)) or b"{}")
        except ValueError:
            return self._error(400)
        conn = db.connect()
        try:
            if self.path == "/api/favorite":
                card_id = str(body.get("card_id", ""))
                if not re.fullmatch(UUID_RE, card_id) or not conn.execute("SELECT 1 FROM realm_cards WHERE id = ?", (card_id,)).fetchone():
                    return self._error(400)
                if body.get("on"):
                    conn.execute("INSERT OR IGNORE INTO favorites (card_id, created_at) VALUES (?, ?)", (card_id, db.now_iso()))
                else:
                    conn.execute("DELETE FROM favorites WHERE card_id = ?", (card_id,))
                conn.commit()
                return self._json({"card_id": card_id, "favorite": bool(body.get("on"))})
            if self.path == "/api/risu-upload":
                ids = [i for i in body.get("card_ids", []) if isinstance(i, str) and re.fullmatch(UUID_RE, i)]
                if not ids:
                    return self._error(400)
                for card_id in ids:
                    conn.execute(
                        """INSERT INTO risu_uploads (card_id, status, detail, updated_at) VALUES (?, 'queued', '', ?)
                           ON CONFLICT(card_id) DO UPDATE SET status = 'queued', detail = '', updated_at = excluded.updated_at
                           WHERE risu_uploads.status != 'done'""",
                        (card_id, db.now_iso()),
                    )
                conn.commit()
                # 올리기는 브라우저 자동화라 오래 걸리므로 별도 프로세스로 돌리고 결과는 DB 상태로 확인한다.
                subprocess.Popen([sys.executable, "-m", "arca_crawler.cli", "risu-upload"], start_new_session=True)
                return self._json({"queued": ids})
            return self._error(404)
        finally:
            conn.close()


def _sniff_image(path: Path) -> str:
    head = path.read_bytes()[:12]
    if head.startswith(b"\x89PNG"):
        return "image/png"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image/webp"
    if head[:3] == b"GIF":
        return "image/gif"
    return "image/jpeg"


def serve(host: str = config.WEB_HOST, port: int = config.WEB_PORT) -> None:
    config.ensure_dirs()
    db.connect().close()
    server = ThreadingHTTPServer((host, port), Handler)
    print(f"카탈로그: http://{host}:{port} (데이터 {config.DATA_DIR})", flush=True)
    server.serve_forever()
