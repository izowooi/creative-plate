"""수집 결과를 한눈에 훑는 정적 HTML. 데이터 폴더 안에 만들어 이미지 경로를 상대 경로로 건다."""

import html
import json
import sqlite3
from datetime import datetime, timedelta, timezone

from . import config, db

KST = timezone(timedelta(hours=9))

CSS = """
:root { color-scheme: light dark; --bg:#f6f6f4; --card:#fff; --ink:#1c1c1a; --muted:#6b6b66; --line:#deded8; --accent:#2f6f5e; }
@media (prefers-color-scheme: dark) { :root { --bg:#161615; --card:#1f1f1d; --ink:#ececE6; --muted:#9a9a92; --line:#33332f; --accent:#7cc5ae; } }
* { box-sizing: border-box; }
body { margin:0; padding:16px; background:var(--bg); color:var(--ink); font:15px/1.55 -apple-system, "Apple SD Gothic Neo", sans-serif; }
main { max-width:1100px; margin:0 auto; }
h1 { font-size:22px; margin:8px 0 4px; } h2 { font-size:16px; margin:28px 0 10px; color:var(--muted); font-weight:600; }
.meta { color:var(--muted); font-size:13px; }
.card { display:grid; grid-template-columns:140px 1fr; gap:14px; background:var(--card); border:1px solid var(--line); border-radius:10px; padding:14px; margin-bottom:12px; }
.card img.thumb { width:140px; height:190px; object-fit:cover; border-radius:6px; background:var(--line); }
.card h3 { margin:0 0 2px; font-size:17px; } .card a { color:var(--accent); }
.chips { display:flex; flex-wrap:wrap; gap:6px; margin:6px 0; }
.chip { font-size:12px; padding:2px 8px; border:1px solid var(--line); border-radius:999px; color:var(--muted); }
.chip.strong { color:var(--accent); border-color:var(--accent); }
.reco { border-left:3px solid var(--accent); padding-left:10px; margin:8px 0; }
details { margin-top:6px; } summary { cursor:pointer; color:var(--muted); font-size:13px; }
pre { white-space:pre-wrap; word-break:break-word; font:13px/1.5 ui-monospace, Menlo, monospace; margin:6px 0 0; }
.samples { display:flex; gap:6px; flex-wrap:wrap; margin-top:8px; } .samples img { height:110px; border-radius:4px; }
@media (max-width:600px) { .card { grid-template-columns:1fr; } .card img.thumb { width:100%; height:auto; max-height:320px; } }
"""


def _kst_day(iso: str | None) -> str:
    if not iso:
        return "날짜 미상"
    return datetime.strptime(iso, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc).astimezone(KST).strftime("%Y-%m-%d")


def _esc(value) -> str:
    return html.escape(str(value or ""))


def _card_html(row: sqlite3.Row, posts: list[sqlite3.Row], reco: sqlite3.Row | None) -> str:
    s = json.loads(row["summary"]) if row["summary"] else {}
    card_dir = config.CARDS_DIR / row["id"]
    rel = f"../cards/{row['id']}"
    thumb = f'<img class="thumb" loading="lazy" src="{rel}/thumb" alt="">' if (card_dir / "thumb").exists() else '<div class="thumb"></div>'
    chips = []
    if s:
        if s.get("asset_count"):
            chips.append(f'<span class="chip strong">에셋 {s["asset_count"]}</span>')
        chips.append(f'<span class="chip">로어북 {s.get("lorebook_entries", 0)}개 · {s.get("lorebook_chars", 0):,}자</span>')
        chips.append(f'<span class="chip">설정 {s.get("description_chars", 0):,}자</span>')
        if s.get("alternate_greetings"):
            chips.append(f'<span class="chip">추가 첫마디 {s["alternate_greetings"]}</span>')
        for flag, label in (("has_module", "모듈"), ("has_scripts", "스크립트"), ("has_background_html", "배경 HTML"), ("low_level_access", "저수준 접근")):
            if s.get(flag):
                chips.append(f'<span class="chip">{label}</span>')
    if row["file_size"]:
        chips.append(f'<span class="chip">{row["file_format"]} · {row["file_size"] / 1e6:.1f}MB</span>')
    if row["download_error"]:
        chips.append(f'<span class="chip">다운로드 실패: {_esc(row["download_error"])}</span>')
    chips += [f'<span class="chip">#{_esc(t)}</span>' for t in json.loads(row["tags"] or "[]")[:8]]
    post_html = "".join(
        f'<div class="meta">arca <a href="{_esc(p["url"])}">{_esc(p["title"])}</a> · {_esc(p["author"])}</div>' for p in posts
    )
    samples = "".join(f'<img loading="lazy" src="{rel}/{f.name}" alt="">' for f in sorted(card_dir.glob("sample*")))
    reco_html = f'<div class="reco"><b>추천 {reco["rank"]}위</b> — {_esc(reco["reason"])}</div>' if reco else ""
    sections = []
    for title, key in (("설정 발췌", "description_excerpt"), ("첫 메시지 발췌", "first_message_excerpt")):
        if s.get(key):
            sections.append(f"<details><summary>{title}</summary><pre>{_esc(s[key])}</pre></details>")
    if s.get("lorebook_names"):
        sections.append(f'<details><summary>로어북 항목</summary><pre>{_esc(chr(10).join(s["lorebook_names"]))}</pre></details>')
    return f"""<article class="card">{thumb}<div>
<h3>{_esc(row["name"])}</h3>
<div class="meta">{_esc(row["author"])} · <a href="{config.REALM_BASE}/character/{row["id"]}">Realm</a>{' · ' + _esc(row["file_path"]) if row["file_path"] else ''}</div>
{post_html}{reco_html}
<div class="chips">{''.join(chips)}</div>
<div>{_esc((s.get("creator_notes") or row["description"] or "")[:400])}</div>
{''.join(sections)}
<div class="samples">{samples}</div>
</div></article>"""


def _external_links_html(post: sqlite3.Row) -> str:
    """Realm이 아닌 곳에 올린 글은 받으러 갈 외부 링크를 그대로 보여준다."""
    out = []
    for link in json.loads(post["links"] or "[]"):
        # arca는 외부 링크를 unsafelink.com 경유 주소로 감싼다.
        link = link.removeprefix("https://unsafelink.com/")
        host = link.split("/")[2] if link.count("/") >= 2 else ""
        if host and not host.endswith("arca.live") and link.startswith("http"):
            out.append(f' · <a href="{_esc(link)}">{_esc(host)}</a>')
    return "".join(dict.fromkeys(out))


def build(conn: sqlite3.Connection, days: int = 7, only_arca_linked: bool = False) -> str:
    cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).strftime("%Y-%m-%dT%H:%M:%SZ")
    where = db.RECENT_CARD_SQL
    if only_arca_linked:
        where += " AND id IN (SELECT card_id FROM post_cards)"
    cards = conn.execute(
        f"SELECT * FROM realm_cards WHERE {where} ORDER BY COALESCE(uploaded_at, first_seen) DESC", {"cutoff": cutoff}
    ).fetchall()
    recos = {
        r["card_id"]: r
        for r in conn.execute("SELECT * FROM recommendations WHERE week = (SELECT MAX(week) FROM recommendations)").fetchall()
    }
    by_day: dict[str, list[str]] = {}
    for c in cards:
        posts = conn.execute(
            "SELECT p.* FROM arca_posts p JOIN post_cards pc ON pc.post_id = p.id WHERE pc.card_id = ? ORDER BY p.id", (c["id"],)
        ).fetchall()
        by_day.setdefault(_kst_day(c["uploaded_at"]), []).append(_card_html(c, posts, recos.get(c["id"])))
    unmapped = conn.execute(
        """SELECT * FROM arca_posts WHERE posted_at >= ? AND fetched_at IS NOT NULL
           AND id NOT IN (SELECT post_id FROM post_cards) ORDER BY id DESC""",
        (cutoff,),
    ).fetchall()
    parts = [f"<h2>{day} · {len(items)}개</h2>" + "".join(items) for day, items in by_day.items()]
    if unmapped:
        rows = "".join(
            f'<div class="meta"><a href="{_esc(p["url"])}">{_esc(p["title"])}</a> · {_esc(p["author"])} · {_kst_day(p["posted_at"])}'
            f"{_external_links_html(p)}</div>"
            for p in unmapped
        )
        parts.append(f"<h2>Realm 링크를 찾지 못한 arca 글 · {len(unmapped)}개</h2>{rows}")
    generated = datetime.now(KST).strftime("%Y-%m-%d %H:%M KST")
    scope = "arca에 올라온 카드만" if only_arca_linked else "Realm 최신 + arca"
    page = f"""<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>에셋봇 수집 현황</title><style>{CSS}</style></head><body><main>
<h1>에셋봇 수집 현황</h1><div class="meta">최근 {days}일 · {scope} · 카드 {len(cards)}개 · 생성 {generated}</div>
{''.join(parts) or '<p>수집된 카드가 없습니다.</p>'}
</main></body></html>"""
    config.ensure_dirs()
    out = config.REPORTS_DIR / "index.html"
    out.write_text(page, encoding="utf-8")
    return str(out)
