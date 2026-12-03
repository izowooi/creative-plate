"""일일 수집 흐름: Realm 최신 목록 → arca 게시글 → 매핑 → 다운로드 → 요약."""

import json
import sqlite3
import time
from datetime import datetime, timedelta, timezone

from . import card as cardlib
from . import config, db, realm


def cutoff_iso(days: float) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days)).strftime("%Y-%m-%dT%H:%M:%SZ")


def collect_realm(conn: sqlite3.Connection, days: float, log=print) -> int:
    new = 0
    for c in realm.iter_latest_since(cutoff_iso(days)):
        if db.upsert_card(conn, c, source="realm-latest"):
            new += 1
    conn.commit()
    log(f"[realm] 최근 {days}일 신규 카드 {new}개")
    return new


def kst_day_range(from_date: str, to_date: str) -> tuple[str, str]:
    """KST 날짜 구간(양 끝 포함)을 DB가 쓰는 UTC ISO 구간으로 바꾼다."""
    kst = timezone(timedelta(hours=9))
    start = datetime.strptime(from_date, "%Y-%m-%d").replace(tzinfo=kst)
    end = datetime.strptime(to_date, "%Y-%m-%d").replace(tzinfo=kst) + timedelta(days=1) - timedelta(seconds=1)
    if end < start:
        raise ValueError("끝 날짜가 시작 날짜보다 앞섭니다.")
    fmt = "%Y-%m-%dT%H:%M:%SZ"
    return start.astimezone(timezone.utc).strftime(fmt), end.astimezone(timezone.utc).strftime(fmt)


def collect_arca(conn: sqlite3.Connection, days: float, log=print, max_pages: int = 10, date_range: tuple[str, str] | None = None) -> int:
    """최근 days일, 또는 date_range(UTC ISO 시작·끝)에 올라온 글을 수집한다."""
    from . import arca  # Playwright는 arca 수집 때만 필요하다.

    cutoff, until = date_range if date_range else (cutoff_iso(days), "9999")
    fetched = 0
    with arca.browser() as ctx:
        page = ctx.new_page()
        for category in config.ARCA_CATEGORIES:
            for row in arca.iter_posts_since(page, category, cutoff, max_pages=max_pages):
                if row["posted_at"] <= until:
                    db.upsert_post(conn, row)
        conn.commit()
        # 이미지 저장 기능이 생기기 전에 읽은 글(images_saved가 NULL)도 한 번 더 읽어 이미지를 채운다.
        pending = conn.execute(
            """SELECT id, url FROM arca_posts WHERE (fetched_at IS NULL OR images_saved IS NULL)
               AND posted_at >= ? AND posted_at <= ? ORDER BY id""",
            (cutoff, until),
        ).fetchall()
        log(f"[arca] 본문을 읽을 게시글 {len(pending)}개")
        for p in pending:
            try:
                detail = arca.fetch_post_with_cards(page, p["url"])
            except arca.LoginRequired:
                raise
            except Exception as e:  # 글 하나의 실패가 전체 수집을 막지 않게 기록만 한다.
                conn.execute("UPDATE arca_posts SET fetch_error = ? WHERE id = ?", (f"{type(e).__name__}: {e}"[:500], p["id"]))
                conn.commit()
                log(f"[arca] {p['id']} 실패: {e}")
                continue
            conn.execute(
                "UPDATE arca_posts SET images_saved = ?, body_text = ?, images = ?, links = ?, fetched_at = ?, fetch_error = NULL WHERE id = ?",
                (
                    detail["images_saved"],
                    detail["body_text"],
                    json.dumps(detail["images"], ensure_ascii=False),
                    json.dumps(detail["links"], ensure_ascii=False),
                    db.now_iso(),
                    p["id"],
                ),
            )
            for card_id, via in detail["cards"].items():
                conn.execute(
                    "INSERT OR IGNORE INTO post_cards (post_id, card_id, via_post_id) VALUES (?, ?, ?)", (p["id"], card_id, via)
                )
            conn.commit()
            fetched += 1
        expires = arca.login_expiry(ctx)
        db.set_kv(conn, "arca_login_expires", str(int(expires)) if expires else "")
        db.set_kv(conn, "last_collect_at", db.now_iso())
        if expires:
            days_left = (expires - time.time()) / 86400
            log(f"[arca] 로그인 토큰 만료까지 {days_left:.1f}일")
            if days_left < 2:
                log("[arca] 경고: 로그인 만료가 임박했습니다. `arca-crawler login` 또는 session-import로 갱신하세요.")
    return fetched


def resolve_arca_cards(conn: sqlite3.Connection, log=print) -> None:
    """arca에서만 발견된(Realm 최신 목록에 없던) 카드의 메타데이터를 채운다."""
    rows = conn.execute(
        "SELECT DISTINCT card_id FROM post_cards WHERE card_id NOT IN (SELECT id FROM realm_cards)"
    ).fetchall()
    for r in rows:
        try:
            db.upsert_card(conn, realm.get_detail(r["card_id"]), source="arca")
        except Exception as e:
            log(f"[realm] {r['card_id']} 상세 조회 실패: {e}")
        time.sleep(realm.REQUEST_DELAY_SEC)
    conn.commit()


def download_pending(conn: sqlite3.Connection, only_arca_linked: bool, log=print) -> int:
    where = "file_path IS NULL AND download_error IS NULL"
    if only_arca_linked:
        where += " AND id IN (SELECT card_id FROM post_cards)"
    rows = conn.execute(f"SELECT id, name, realm_type, image_hash FROM realm_cards WHERE {where}").fetchall()
    done = 0
    for r in rows:
        card_dir = config.CARDS_DIR / r["id"]
        try:
            realm_type = r["realm_type"]
            if not realm_type:
                realm_type = realm.get_detail(r["id"])["realm_type"]
                time.sleep(realm.REQUEST_DELAY_SEC)
            got = realm.download(r["id"], realm_type, card_dir)
            summary = cardlib.summarize(got["path"])
            nai_found, nai_checked = cardlib.nai_metadata_stats(got["path"])
            cardlib.extract_asset_samples(got["path"], card_dir)
            realm.download_thumbnail(r["image_hash"], card_dir / "thumb")
            conn.execute(
                """UPDATE realm_cards SET realm_type = ?, file_path = ?, file_format = ?, file_sha256 = ?, file_size = ?, summary = ?,
                   nai_found = ?, nai_checked = ? WHERE id = ?""",
                (
                    realm_type,
                    str(got["path"].relative_to(config.DATA_DIR)),
                    got["format"],
                    got["sha256"],
                    got["size"],
                    json.dumps(summary, ensure_ascii=False),
                    nai_found,
                    nai_checked,
                    r["id"],
                ),
            )
            done += 1
            log(f"[download] {r['name']} ({got['format']}, {got['size'] / 1e6:.1f}MB)")
        except Exception as e:
            conn.execute("UPDATE realm_cards SET download_error = ? WHERE id = ?", (f"{type(e).__name__}: {e}"[:500], r["id"]))
            log(f"[download] {r['name']} 실패: {e}")
        conn.commit()
        time.sleep(realm.REQUEST_DELAY_SEC)
    return done


def next_backfill_window(next_date: str | None, until_date: str | None, step_days: int) -> tuple[str, str, str] | None:
    """과거 보충 계획에서 이번에 받을 (시작일, 끝일, 다음 시작일)을 돌려준다. 계획이 없거나 끝났으면 None."""
    if not next_date or not until_date or next_date > until_date:
        return None
    start = datetime.strptime(next_date, "%Y-%m-%d")
    end = min(start + timedelta(days=step_days - 1), datetime.strptime(until_date, "%Y-%m-%d"))
    return next_date, end.strftime("%Y-%m-%d"), (end + timedelta(days=1)).strftime("%Y-%m-%d")


def backfill_step(conn: sqlite3.Connection, log=print) -> tuple[str, str] | None:
    """매일 수집 때 과거를 며칠씩 따라잡는다. 성공했을 때만 다음 구간으로 넘어간다."""
    step = int(db.get_kv(conn, "backfill_step_days") or 2)
    window = next_backfill_window(db.get_kv(conn, "backfill_next"), db.get_kv(conn, "backfill_until"), step)
    if window is None:
        return None
    start, end, following = window
    log(f"[backfill] {start} ~ {end} 보충 수집")
    collect_arca(conn, 0, log=log, max_pages=120, date_range=kst_day_range(start, end))
    resolve_arca_cards(conn, log=log)
    db.set_kv(conn, "backfill_next", following)
    return start, end


def scan_nai_metadata(conn: sqlite3.Connection, log=print, rescan: bool = False) -> int:
    """이미 받은 카드 중 아직 검사하지 않은 것의 NovelAI 생성 정보 유무를 채운다."""
    where = "file_path IS NOT NULL" + ("" if rescan else " AND nai_checked IS NULL")
    rows = conn.execute(f"SELECT id, name, file_path, nai_found FROM realm_cards WHERE {where}").fetchall()
    for r in rows:
        if r["nai_found"]:
            # 임의 표본이라 다시 보면 못 찾을 수 있다. 한 번 확인된 카드는 그대로 둔다.
            continue
        try:
            found, checked = cardlib.nai_metadata_stats(config.DATA_DIR / r["file_path"])
        except Exception as e:
            log(f"[nai] {r['name']} 실패: {e}")
            continue
        conn.execute("UPDATE realm_cards SET nai_found = ?, nai_checked = ? WHERE id = ?", (found, checked, r["id"]))
        conn.commit()
    with_nai = conn.execute("SELECT COUNT(*) FROM realm_cards WHERE nai_found > 0").fetchone()[0]
    log(f"[nai] {len(rows)}개 검사, NovelAI 정보가 있는 카드는 전체 {with_nai}개")
    return len(rows)
