"""보관한 카드를 RisuAI(Node 서버)에 올린다.

RisuAI의 저장소는 브라우저 쪽 코드가 관리하므로 서버 파일을 직접 고치지 않고,
RisuAI가 제공하는 `#import=<URL>` 진입점으로 카탈로그 서버의 원본 파일을 가져오게 한다.
"""

import sqlite3
import time
from contextlib import contextmanager

from playwright.sync_api import Page, sync_playwright

from . import config, db

IMPORTABLE_SUFFIXES = (".charx", ".png")
WRITE_IDLE_SEC = 6
IMPORT_TIMEOUT_SEC = 1800


class RisuLoginRequired(RuntimeError):
    pass


@contextmanager
def browser(headless: bool):
    config.ensure_dirs()
    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(
            str(config.RISU_PROFILE_DIR), channel="chrome", headless=headless, viewport={"width": 1280, "height": 860}
        )
        try:
            yield ctx
        finally:
            ctx.close()


def _state(page: Page) -> str:
    """loading | password | error | ready"""
    text = page.evaluate("document.body.innerText.slice(0, 600)")
    if page.locator("input:visible").count() and "password" in text.lower():
        return "password"
    if "Loading Local Save File" in text or text.strip() in ("", "Loading..."):
        return "error" if "Error" in text else "loading"
    return "ready"


def _wait_ready(page: Page, timeout_sec: int = 120) -> None:
    deadline = time.time() + timeout_sec
    while time.time() < deadline:
        state = _state(page)
        if state == "ready":
            return
        if state == "password":
            raise RisuLoginRequired("RisuAI 비밀번호 입력이 필요합니다. `arca-crawler risu-login`을 먼저 실행하세요.")
        if state == "error":
            raise RuntimeError("RisuAI가 저장 데이터를 불러오지 못했습니다: " + page.evaluate("document.body.innerText.slice(0, 200)"))
        page.wait_for_timeout(1000)
    raise RuntimeError("RisuAI 로딩 시간 초과")


def interactive_login(timeout_sec: int = 600) -> bool:
    """창을 띄워 사용자가 RisuAI 비밀번호를 직접 입력하게 한다. 한 번 하면 프로필에 인증 키가 남는다."""
    with browser(headless=False) as ctx:
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        page.goto(config.RISU_URL, wait_until="domcontentloaded")
        deadline = time.time() + timeout_sec
        stable = 0
        while time.time() < deadline:
            page.wait_for_timeout(2000)
            stable = stable + 1 if _state(page) == "ready" else 0
            if stable >= 3:
                return True
        return False


def import_card(page: Page, card_id: str, suffix: str) -> None:
    writes = {"in_flight": 0, "count": 0, "last": time.time()}

    def on_request(req):
        if "/api/write" in req.url:
            writes["in_flight"] += 1

    def on_done(req):
        if "/api/write" in req.url:
            writes["in_flight"] -= 1
            writes["count"] += 1
            writes["last"] = time.time()

    page.on("request", on_request)
    page.on("requestfinished", on_done)
    page.on("requestfailed", on_done)
    try:
        source = f"http://127.0.0.1:{config.WEB_PORT}/media/card/{card_id}{suffix}"
        page.goto(f"{config.RISU_URL}/#import={source}")
        # 주소의 해시만 바뀌면 앱이 다시 시작하지 않으므로 새로고침으로 시작 시점의 가져오기 처리를 태운다.
        page.reload(wait_until="domcontentloaded")
        _wait_ready(page)
        deadline = time.time() + IMPORT_TIMEOUT_SEC
        while time.time() < deadline:
            page.wait_for_timeout(1000)
            text = page.evaluate("document.body.innerText.slice(0, 400)")
            if "Error" in text.split("\n")[:6]:
                raise RuntimeError("RisuAI 오류: " + text.replace("\n", " ")[:200])
            done_fetching = page.evaluate("location.hash") == ""
            idle = writes["in_flight"] == 0 and time.time() - writes["last"] > WRITE_IDLE_SEC
            # 가져오기를 시작하면 해시가 지워지고, 에셋과 DB 저장 요청이 모두 끝나 조용해지면 완료로 본다.
            if done_fetching and writes["count"] > 0 and idle:
                return
        raise RuntimeError("가져오기 시간 초과")
    finally:
        page.remove_listener("request", on_request)
        page.remove_listener("requestfinished", on_done)
        page.remove_listener("requestfailed", on_done)


def upload_queued(conn: sqlite3.Connection, log=print) -> int:
    """risu_uploads에서 queued 상태인 카드를 올린다."""
    rows = conn.execute(
        """SELECT u.card_id, c.name, c.file_path FROM risu_uploads u JOIN realm_cards c ON c.id = u.card_id
           WHERE u.status = 'queued' ORDER BY u.updated_at"""
    ).fetchall()
    if not rows:
        return 0

    def mark(card_id: str, status: str, detail: str = "") -> None:
        conn.execute(
            "UPDATE risu_uploads SET status = ?, detail = ?, updated_at = ? WHERE card_id = ?", (status, detail[:500], db.now_iso(), card_id)
        )
        conn.commit()

    done = 0
    try:
        with browser(headless=True) as ctx:
            page = ctx.pages[0] if ctx.pages else ctx.new_page()
            page.goto(config.RISU_URL, wait_until="domcontentloaded")
            _wait_ready(page)
            for r in rows:
                path = config.DATA_DIR / (r["file_path"] or "")
                if not r["file_path"] or not path.exists() or path.suffix not in IMPORTABLE_SUFFIXES:
                    mark(r["card_id"], "failed", "RisuAI의 URL 가져오기는 charx·png만 지원합니다.")
                    continue
                try:
                    import_card(page, r["card_id"], path.suffix)
                    mark(r["card_id"], "done")
                    done += 1
                    log(f"[risu] {r['name']} 올림")
                except RisuLoginRequired:
                    raise
                except Exception as e:
                    mark(r["card_id"], "failed", f"{type(e).__name__}: {e}")
                    log(f"[risu] {r['name']} 실패: {e}")
    except Exception as e:
        # 브라우저를 못 띄웠거나 로그인이 풀린 경우 남은 항목을 모두 실패로 표시해 화면에서 보이게 한다.
        for r in conn.execute("SELECT card_id FROM risu_uploads WHERE status = 'queued'").fetchall():
            mark(r["card_id"], "failed", str(e))
        log(f"[risu] 중단: {e}")
    return done
