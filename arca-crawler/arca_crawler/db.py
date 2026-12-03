import json
import sqlite3
from datetime import datetime, timezone

from . import config

SCHEMA = """
CREATE TABLE IF NOT EXISTS realm_cards (
    id TEXT PRIMARY KEY,
    name TEXT,
    description TEXT,
    author TEXT,
    tags TEXT,
    license TEXT,
    uploaded_at TEXT,          -- Realm 업로드 시각(UTC ISO)
    realm_type TEXT,           -- 상세 페이지 기준 charx/normal
    image_hash TEXT,
    source TEXT,               -- realm-latest | arca
    first_seen TEXT,
    file_path TEXT,            -- DATA_DIR 기준 상대 경로
    file_format TEXT,
    file_sha256 TEXT,
    file_size INTEGER,
    download_error TEXT,
    summary TEXT               -- card.py가 만든 요약 JSON
);
CREATE TABLE IF NOT EXISTS arca_posts (
    id INTEGER PRIMARY KEY,
    channel TEXT,
    category TEXT,
    title TEXT,
    author TEXT,
    posted_at TEXT,            -- UTC ISO
    url TEXT,
    body_text TEXT,
    images TEXT,
    links TEXT,
    fetched_at TEXT,
    fetch_error TEXT
);
CREATE TABLE IF NOT EXISTS post_cards (
    post_id INTEGER NOT NULL,
    card_id TEXT NOT NULL,
    via_post_id INTEGER,       -- 다른 arca 글을 한 번 거쳐 찾은 경우 그 글 번호
    PRIMARY KEY (post_id, card_id)
);
CREATE TABLE IF NOT EXISTS recommendations (
    week TEXT NOT NULL,        -- 기준 주 시작일(KST, YYYY-MM-DD)
    card_id TEXT NOT NULL,
    rank INTEGER,
    reason TEXT,
    created_at TEXT,
    uploaded_at TEXT,
    PRIMARY KEY (week, card_id)
);
CREATE TABLE IF NOT EXISTS favorites (
    card_id TEXT PRIMARY KEY,
    created_at TEXT
);
CREATE TABLE IF NOT EXISTS risu_uploads (
    card_id TEXT PRIMARY KEY,
    status TEXT,               -- queued | done | failed
    detail TEXT,
    updated_at TEXT
);
CREATE TABLE IF NOT EXISTS kv (
    key TEXT PRIMARY KEY,
    value TEXT
);
"""


# 기간 안에 Realm에 올라왔거나, 예전 카드라도 기간 안의 arca 글(업데이트 공지 등)에 걸린 카드.
RECENT_CARD_SQL = """(COALESCE(uploaded_at, first_seen) >= :cutoff OR id IN (
        SELECT pc.card_id FROM post_cards pc JOIN arca_posts p ON p.id = pc.post_id WHERE p.posted_at >= :cutoff))"""


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def connect() -> sqlite3.Connection:
    config.ensure_dirs()
    conn = sqlite3.connect(config.DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.executescript(SCHEMA)
    columns = {r["name"] for r in conn.execute("PRAGMA table_info(arca_posts)")}
    if "images_saved" not in columns:
        # 홍보글 이미지는 서명 URL이 만료되므로 수집 시점에 파일로 저장한다. NULL은 아직 저장을 시도하지 않은 글이다.
        conn.execute("ALTER TABLE arca_posts ADD COLUMN images_saved INTEGER")
    columns = {r["name"] for r in conn.execute("PRAGMA table_info(realm_cards)")}
    if "nai_checked" not in columns:
        # 전체 이미지(nai_checked) 중 NovelAI 생성 정보가 남은 장수(nai_found). nai_checked가 NULL이면 아직 검사하지 않은 카드다.
        conn.execute("ALTER TABLE realm_cards ADD COLUMN nai_found INTEGER")
        conn.execute("ALTER TABLE realm_cards ADD COLUMN nai_checked INTEGER")
    conn.execute("PRAGMA busy_timeout = 10000")
    return conn


def set_kv(conn: sqlite3.Connection, key: str, value: str) -> None:
    conn.execute("INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", (key, value))
    conn.commit()


def get_kv(conn: sqlite3.Connection, key: str) -> str | None:
    row = conn.execute("SELECT value FROM kv WHERE key = ?", (key,)).fetchone()
    return row["value"] if row else None


def upsert_card(conn: sqlite3.Connection, card: dict, source: str) -> bool:
    """카드 메타데이터를 넣는다. 새 카드면 True."""
    is_new = conn.execute("SELECT 1 FROM realm_cards WHERE id = ?", (card["id"],)).fetchone() is None
    conn.execute(
        """INSERT INTO realm_cards (id, name, description, author, tags, license, uploaded_at, realm_type, image_hash, source, first_seen)
           VALUES (:id, :name, :description, :author, :tags, :license, :uploaded_at, :realm_type, :image_hash, :source, :first_seen)
           ON CONFLICT(id) DO UPDATE SET
             name = excluded.name, description = excluded.description, author = excluded.author, tags = excluded.tags,
             license = excluded.license, uploaded_at = excluded.uploaded_at, image_hash = excluded.image_hash,
             realm_type = COALESCE(excluded.realm_type, realm_cards.realm_type)""",
        {**card, "tags": json.dumps(card.get("tags") or [], ensure_ascii=False), "source": source, "first_seen": now_iso()},
    )
    return is_new


def upsert_post(conn: sqlite3.Connection, post: dict) -> None:
    conn.execute(
        """INSERT INTO arca_posts (id, channel, category, title, author, posted_at, url, body_text, images, links, fetched_at, fetch_error)
           VALUES (:id, :channel, :category, :title, :author, :posted_at, :url, :body_text, :images, :links, :fetched_at, :fetch_error)
           ON CONFLICT(id) DO UPDATE SET
             category = excluded.category, title = excluded.title, author = excluded.author, posted_at = excluded.posted_at,
             body_text = COALESCE(excluded.body_text, arca_posts.body_text), images = COALESCE(excluded.images, arca_posts.images),
             links = COALESCE(excluded.links, arca_posts.links), fetched_at = COALESCE(excluded.fetched_at, arca_posts.fetched_at),
             fetch_error = excluded.fetch_error""",
        {
            "body_text": None, "images": None, "links": None, "fetched_at": None, "fetch_error": None,
            **post,
        },
    )
