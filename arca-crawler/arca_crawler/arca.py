"""arca.live 수집. Cloudflare와 로그인(2FA) 때문에 사용자가 한 번 로그인한 전용 Chrome 프로필을 재사용한다."""

import re
import time
from contextlib import contextmanager
from urllib.parse import quote

from playwright.sync_api import BrowserContext, Page, sync_playwright

from . import config

REALM_LINK_RE = re.compile(r"realm\.risuai\.net/character/([0-9a-f-]{36})", re.I)
ARCA_POST_RE = re.compile(r"arca\.live/b/([A-Za-z0-9_]+)/(\d+)")
PAGE_DELAY_SEC = 2.5
CHALLENGE_WAIT_SEC = 60


class LoginRequired(RuntimeError):
    pass


@contextmanager
def browser(headless: bool = False):
    # 헤드리스 Chrome은 Cloudflare 챌린지에 걸리므로 기본값은 창을 띄우는 모드다.
    config.ensure_dirs()
    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(
            str(config.PROFILE_DIR),
            channel="chrome",
            headless=headless,
            locale="ko-KR",
            timezone_id="Asia/Seoul",
            viewport={"width": 1280, "height": 900},
            args=["--disable-blink-features=AutomationControlled"],
        )
        try:
            yield ctx
        finally:
            ctx.close()


def channel_url(category: str | None = None, page: int = 1) -> str:
    url = f"{config.ARCA_BASE}/b/{config.ARCA_CHANNEL}"
    params = []
    if category:
        params.append(f"category={quote(category)}")
    if page > 1:
        params.append(f"p={page}")
    return url + ("?" + "&".join(params) if params else "")


def _logged_in(page: Page) -> bool:
    # 비로그인 상태에서도 목록 URL은 열리지만(공지만 노출, 게시글은 451) 내비게이션에 로그인 링크가 남는다.
    return page.locator(".navbar").count() > 0 and page.locator('a[href^="/u/login"]').count() == 0


def _goto(page: Page, url: str) -> None:
    page.goto(url, wait_until="domcontentloaded", timeout=60_000)
    # Cloudflare 대기 화면은 언어마다 제목이 달라서, arca 화면(내비게이션)이나 오류 본문이 나타날 때까지 기다린다.
    for _ in range(CHALLENGE_WAIT_SEC):
        if "/u/login" in page.url or page.locator(".navbar").count() or page.locator("h1", has_text="Error HTTP").count():
            break
        page.wait_for_timeout(1000)
    else:
        raise RuntimeError(f"Cloudflare 대기 화면을 통과하지 못함: {page.title()!r}")
    if "/u/login" in page.url or not _logged_in(page):
        raise LoginRequired("arca.live 로그인이 필요합니다. `arca-crawler login`을 먼저 실행하세요.")


def is_logged_in(ctx: BrowserContext) -> bool:
    page = ctx.new_page()
    try:
        _goto(page, channel_url(config.ARCA_CATEGORIES[0]))
        return True
    except LoginRequired:
        return False
    finally:
        page.close()


def interactive_login(timeout_sec: int = 900, fresh: bool = False) -> tuple[bool, float | None]:
    """창을 띄우고 사용자가 직접 로그인(2FA 포함)할 때까지 기다린다. 비밀번호는 코드가 다루지 않는다.

    (로그인 여부, 토큰 만료 시각)을 돌려준다."""
    with browser(headless=False) as ctx:
        if fresh:
            # 아직 로그인된 프로필은 로그인 화면을 건너뛰어 토큰이 새로 발급되지 않는다. 이 프로필의 쿠키만 지운다.
            ctx.clear_cookies(domain=re.compile(r"(^|\.)arca\.live$"))
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        page.goto(f"{config.ARCA_BASE}/u/login?goto=%2Fb%2F{config.ARCA_CHANNEL}", wait_until="domcontentloaded", timeout=60_000)
        deadline = time.time() + timeout_sec
        while time.time() < deadline:
            page.wait_for_timeout(2000)
            try:
                if "/u/login" not in page.url and _logged_in(page):
                    return True, login_expiry(ctx)
            except Exception:
                # 로그인 중 페이지 전환과 겹치면 다음 주기에 다시 확인한다.
                continue
        return False, None


LIST_ROWS_JS = """() => [...document.querySelectorAll('a.vrow.column')]
  .filter(r => !r.classList.contains('notice'))
  .map(r => ({
    href: r.getAttribute('href') || '',
    title: (r.querySelector('.col-title .title') || r.querySelector('.col-title'))?.textContent.trim().replace(/\\s+/g, ' ') || '',
    category: r.querySelector('.col-title .badge')?.textContent.trim() || '',
    author: r.querySelector('.col-author [data-filter]')?.getAttribute('data-filter') || '',
    posted_at: r.querySelector('.col-time time')?.getAttribute('datetime') || '',
  }))"""

POST_JS = """() => {
  const body = document.querySelector('.article-body .article-content') || document.querySelector('.article-content') || document.querySelector('.article-body');
  if (!body) return null;
  return {
    title: document.querySelector('.article-head .title')?.textContent.trim().replace(/\\s+/g, ' ') || '',
    text: body.innerText || '',
    links: [...body.querySelectorAll('a[href]')].map(a => a.href),
    images: [...body.querySelectorAll('img')].map(i => i.src).filter(s => s && !s.includes('twemoji')),
  };
}"""


def _normalize_time(value: str) -> str:
    # arca는 "2026-11-24T10:00:00.000Z" 형태로 준다. DB는 초 단위 UTC ISO로 통일한다.
    return value[:19] + "Z" if value else ""


def list_posts(page: Page, category: str, page_no: int = 1) -> list[dict]:
    _goto(page, channel_url(category, page_no))
    rows = []
    for r in page.evaluate(LIST_ROWS_JS):
        m = re.search(r"/b/([A-Za-z0-9_]+)/(\d+)", r["href"])
        if not m or m.group(1) != config.ARCA_CHANNEL:
            continue
        rows.append(
            {
                "id": int(m.group(2)),
                "channel": m.group(1),
                "category": r["category"] or category,
                "title": r["title"],
                "author": r["author"],
                "posted_at": _normalize_time(r["posted_at"]),
                "url": f"{config.ARCA_BASE}/b/{m.group(1)}/{m.group(2)}",
            }
        )
    return rows


def iter_posts_since(page: Page, category: str, cutoff_iso: str, max_pages: int = 10):
    for page_no in range(1, max_pages + 1):
        rows = list_posts(page, category, page_no)
        fresh = [r for r in rows if r["posted_at"] >= cutoff_iso]
        yield from fresh
        # 한 페이지가 통째로 기준 시각보다 오래됐으면 더 넘기지 않는다.
        if not fresh:
            return
        page.wait_for_timeout(int(PAGE_DELAY_SEC * 1000))


def fetch_post(page: Page, url: str) -> dict:
    _goto(page, url)
    data = page.evaluate(POST_JS)
    if data is None:
        raise RuntimeError(f"본문을 찾지 못함: {page.title()!r}")
    page.wait_for_timeout(int(PAGE_DELAY_SEC * 1000))
    return data


IMAGE_EXT_BY_TYPE = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif", "video/mp4": ".mp4"}


def save_post_images(page: Page, post_id: int, urls: list[str], referer: str) -> int:
    """홍보글 이미지를 저장한다. arca 이미지 주소는 만료되는 서명이 붙어 있어 나중에 다시 받을 수 없다."""
    dest_dir = config.POSTS_DIR / str(post_id)
    saved = 0
    for i, url in enumerate(urls):
        try:
            resp = page.context.request.get(url, headers={"Referer": referer}, timeout=30_000)
            ext = IMAGE_EXT_BY_TYPE.get(resp.headers.get("content-type", "").split(";")[0])
            if not resp.ok or not ext:
                continue
            dest_dir.mkdir(parents=True, exist_ok=True)
            (dest_dir / f"{i:02d}{ext}").write_bytes(resp.body())
            saved += 1
        except Exception:
            # 이미지 한 장의 실패로 글 수집을 버리지 않는다.
            continue
    return saved


def realm_ids(data: dict) -> list[str]:
    haystack = "\n".join(data["links"]) + "\n" + data["text"]
    return list(dict.fromkeys(m.lower() for m in REALM_LINK_RE.findall(haystack)))


def fetch_post_with_cards(page: Page, url: str, max_hops: int = 3) -> dict:
    """글 본문과 Realm 카드 ID를 모은다. 본문에 Realm 링크가 없으면 같은 채널의 다른 글 링크를 한 단계만 따라간다."""
    data = fetch_post(page, url)
    own_id = int(ARCA_POST_RE.search(url).group(2))
    cards: dict[str, int | None] = {cid: None for cid in realm_ids(data)}
    images = data["images"][:12]
    images_saved = save_post_images(page, own_id, images, url)
    if not cards:
        linked = []
        for link in data["links"]:
            m = ARCA_POST_RE.search(link)
            if m and m.group(1) == config.ARCA_CHANNEL and int(m.group(2)) != own_id and int(m.group(2)) not in linked:
                linked.append(int(m.group(2)))
        for pid in linked[:max_hops]:
            try:
                sub = fetch_post(page, f"{config.ARCA_BASE}/b/{config.ARCA_CHANNEL}/{pid}")
            except LoginRequired:
                raise
            except Exception:
                continue
            for cid in realm_ids(sub):
                cards.setdefault(cid, pid)
    return {
        "images_saved": images_saved,
        "body_text": data["text"].strip()[:6000],
        "images": images,
        "links": list(dict.fromkeys(data["links"]))[:60],
        "cards": cards,
    }


LOGIN_COOKIE = "arca.at"


def login_expiry(ctx: BrowserContext) -> float | None:
    """로그인 토큰의 만료 시각(epoch 초). 하루짜리 arca.session2가 아니라 이 쿠키가 로그인을 유지한다."""
    for c in ctx.cookies(config.ARCA_BASE):
        if c["name"] == LOGIN_COOKIE and c["expires"] > 0:
            return c["expires"]
    return None


def export_session(path: str) -> int:
    """arca.live 쿠키만 파일로 내보낸다. 로그인 자격이 담기므로 ssh로만 옮기고 커밋하지 않는다."""
    import json
    import os

    with browser() as ctx:
        cookies = [c for c in ctx.cookies(config.ARCA_BASE) if c["domain"].endswith("arca.live")]
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f:
        json.dump(cookies, f)
    return len(cookies)


def import_session(path: str) -> tuple[bool, float | None]:
    """다른 머신에서 내보낸 쿠키를 이 머신의 프로필에 넣는다. (로그인 여부, 토큰 만료 시각)을 돌려준다."""
    import json

    with open(path) as f:
        cookies = json.load(f)
    with browser() as ctx:
        ctx.add_cookies(cookies)
        return is_logged_in(ctx), login_expiry(ctx)
