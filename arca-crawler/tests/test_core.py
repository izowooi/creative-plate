import base64
import json
import struct
import zipfile
import zlib

from arca_crawler import arca, card, realm, recommend

CARD = {
    "spec": "chara_card_v3",
    "data": {
        "name": "테스트",
        "description": "설정" * 10,
        "first_mes": "안녕",
        "alternate_greetings": ["{{none}}", "두번째"],
        "character_book": {"entries": [{"name": "세계관", "content": "abcde"}]},
        "assets": [{"type": "x-risu-asset", "name": "smile", "ext": "webp"}],
        "extensions": {"risuai": {"backgroundHTML": "<style></style>"}},
    },
}


def _png_chunk(ctype: bytes, payload: bytes) -> bytes:
    return struct.pack(">I", len(payload)) + ctype + payload + struct.pack(">I", zlib.crc32(ctype + payload))


def test_devalue_resolves_references_and_special_values():
    data = [{"cards": 1, "page": 4, "user": -1}, [2], {"name": 3}, "이름", 7]
    assert realm.decode_devalue(data) == {"cards": [{"name": "이름"}], "page": 7, "user": None}


def test_realm_date_is_epoch_minutes():
    assert realm.minutes_to_iso(29917920) == "2026-11-19T08:00:00Z"


def test_summarize_charx(tmp_path):
    path = tmp_path / "c.charx"
    with zipfile.ZipFile(path, "w") as z:
        z.writestr("card.json", json.dumps(CARD))
        z.writestr("assets/other/image/smile.webp", b"x")
        z.writestr("module.risum", b"m")
    s = card.summarize(path)
    assert s["name"] == "테스트"
    assert s["asset_count"] == 1 and s["lorebook_entries"] == 1 and s["lorebook_chars"] == 5
    assert s["alternate_greetings"] == 1  # {{none}} 자리표시는 세지 않는다
    assert s["has_module"] and s["has_background_html"]
    samples = card.extract_asset_samples(path, tmp_path / "out")
    assert [p.name for p in samples] == ["sample0.webp"]


def test_summarize_png_prefers_ccv3(tmp_path):
    old = {"spec": "chara_card_v2", "data": {"name": "옛버전"}}
    png = b"\x89PNG\r\n\x1a\n" + _png_chunk(b"IHDR", b"\x00" * 13)
    png += _png_chunk(b"tEXt", b"chara\x00" + base64.b64encode(json.dumps(old).encode()))
    png += _png_chunk(b"tEXt", b"ccv3\x00" + base64.b64encode(json.dumps(CARD).encode()))
    png += _png_chunk(b"IEND", b"")
    path = tmp_path / "c.png"
    path.write_bytes(png)
    assert card.summarize(path)["name"] == "테스트"


def test_realm_ids_from_links_and_text_deduplicated():
    cid = "72cce355-97bf-4c59-a683-a700fb2372ec"
    data = {"links": [f"https://realm.risuai.net/character/{cid}"], "text": f"받기: realm.risuai.net/character/{cid.upper()}"}
    assert arca.realm_ids(data) == [cid]


def test_channel_url_encodes_category():
    assert arca.channel_url("감정봇", 2) == "https://arca.live/b/characterai?category=%EA%B0%90%EC%A0%95%EB%B4%87&p=2"


def test_recommend_parse_drops_unknown_ids_and_sorts():
    text = '설명\n```json\n[{"card_id":"b","rank":2,"reason":"r2"},{"card_id":"x","rank":1,"reason":"가짜"},{"card_id":"a","rank":1,"reason":"r1"}]\n```'
    assert [p["card_id"] for p in recommend.parse_answer(text, {"a", "b"})] == ["a", "b"]


class _FakeRequest:
    def __init__(self, headers, client="127.0.0.1"):
        self.headers = headers
        self.client_address = (client, 0)


def test_web_email_gate(monkeypatch):
    from arca_crawler import web

    check = web.Handler._authorized
    monkeypatch.setattr(web, "ALLOWED_EMAILS", {"me@example.com", "you@example.com"})
    via_tunnel = {"Cf-Ray": "abc", "Cf-Access-Authenticated-User-Email": "Me@Example.com"}
    assert check(_FakeRequest(via_tunnel))
    assert not check(_FakeRequest({"Cf-Ray": "abc", "Cf-Access-Authenticated-User-Email": "other@example.com"}))
    # 터널을 거쳤는데 Access 헤더가 없으면(Access 설정 누락) 막는다
    assert not check(_FakeRequest({"Cf-Ray": "abc"}))
    # 같은 머신의 직접 요청(Risu 올리기)은 통과
    assert check(_FakeRequest({}))
    # 허용 이메일을 설정하지 않았으면 터널 요청은 전부 막는다
    monkeypatch.setattr(web, "ALLOWED_EMAILS", set())
    assert not check(_FakeRequest(via_tunnel))
    assert check(_FakeRequest({}))
    # 내부망의 직접 접속은 받고, 터널을 거치지 않은 공인 IP는 막는다
    assert check(_FakeRequest({}, client="192.168.50.20"))
    assert not check(_FakeRequest({}, client="8.8.8.8"))


def test_recommendation_weeks_groups_newest_first_and_keeps_missing_cards():
    import sqlite3

    from arca_crawler import db, web

    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    conn.executescript(db.SCHEMA)
    conn.executemany("INSERT INTO realm_cards (id, name) VALUES (?, ?)", [("a", "카드A"), ("b", "카드B")])
    conn.executemany(
        "INSERT INTO recommendations (week, card_id, rank, reason) VALUES (?, ?, ?, ?)",
        [("2026-12-07", "a", 2, "a2"), ("2026-12-14", "b", 2, "b2"), ("2026-12-07", "gone", 1, "사라진 카드"), ("2026-12-14", "a", 1, "a1")],
    )
    weeks = web.recommendation_weeks(conn)
    assert [w["week"] for w in weeks] == ["2026-12-14", "2026-12-07"]
    assert [(i["card_id"], i["rank"], i["name"]) for i in weeks[0]["items"]] == [("a", 1, "카드A"), ("b", 2, "카드B")]
    # 카드 행이 없어도 추천 항목은 남기고 이름만 비운다
    assert weeks[1]["items"][0] == {"card_id": "gone", "rank": 1, "reason": "사라진 카드", "name": None}


def test_login_expiry_message_thresholds():
    from arca_crawler.cli import login_expiry_message

    now = 1_800_000_000
    day = 86400
    assert login_expiry_message(now + 3 * day, now) is None
    assert login_expiry_message(now + 2 * day, now) is None
    # 매일 한 번 확인하므로 2일 미만에서 알리면 만료 하루 전에는 반드시 한 번 간다
    assert "1.5일 남음" in login_expiry_message(now + 1.5 * day, now)
    assert "0.9일 남음" in login_expiry_message(now + 0.9 * day, now)
    assert "이미 만료" in login_expiry_message(now - day, now)


def test_scheduler_due_jobs():
    from datetime import datetime

    from arca_crawler.scheduler import due_jobs

    wed = "2026-11-25"  # 수요일, 그 주 월요일은 11-23
    assert due_jobs(datetime(2026, 11, 25, 7, 29), None, "2026-11-23") == []
    assert due_jobs(datetime(2026, 11, 25, 7, 30), None, "2026-11-23") == ["daily"]
    assert due_jobs(datetime(2026, 11, 25, 23, 0), wed, "2026-11-23") == []
    # 머신이 꺼져 있다가 늦게 켜져도 그날 수집과 그 주 추천을 따라잡는다
    assert due_jobs(datetime(2026, 11, 25, 23, 0), "2026-11-24", "2026-11-16") == ["daily", "weekly"]
    # 월요일 08:30 전에는 주간 추천을 돌리지 않는다
    assert due_jobs(datetime(2026, 11, 30, 8, 0), "2026-11-30", "2026-11-23") == []
    assert due_jobs(datetime(2026, 11, 30, 8, 30), "2026-11-30", "2026-11-23") == ["weekly"]


def test_kst_day_range_is_inclusive_and_utc():
    from arca_crawler.pipeline import kst_day_range

    assert kst_day_range("2026-11-01", "2026-11-02") == ("2026-10-31T15:00:00Z", "2026-11-02T14:59:59Z")
    assert kst_day_range("2026-11-01", "2026-11-01") == ("2026-10-31T15:00:00Z", "2026-11-01T14:59:59Z")


def test_next_backfill_window_advances_and_stops():
    from arca_crawler.pipeline import next_backfill_window

    assert next_backfill_window("2026-11-03", "2026-11-23", 2) == ("2026-11-03", "2026-11-04", "2026-11-05")
    # 마지막 구간은 끝 날짜를 넘지 않는다
    assert next_backfill_window("2026-11-23", "2026-11-23", 2) == ("2026-11-23", "2026-11-23", "2026-11-24")
    assert next_backfill_window("2026-11-24", "2026-11-23", 2) is None
    assert next_backfill_window(None, None, 2) is None


def test_web_bypass_ips_and_multiple_emails(monkeypatch):
    import ipaddress

    from arca_crawler import web

    check = web.Handler._authorized
    monkeypatch.setattr(web, "ALLOWED_EMAILS", {"me@example.com", "you@example.com"})
    monkeypatch.setattr(web, "BYPASS_NETWORKS", [ipaddress.ip_network("203.0.113.7/32")])
    assert check(_FakeRequest({"Cf-Ray": "a", "Cf-Access-Authenticated-User-Email": "you@example.com", "Cf-Connecting-Ip": "198.51.100.1"}))
    # 등록한 IP는 이메일 없이 통과, 다른 IP는 이메일이 있어야 한다
    assert check(_FakeRequest({"Cf-Ray": "a", "Cf-Connecting-Ip": "203.0.113.7"}))
    assert not check(_FakeRequest({"Cf-Ray": "a", "Cf-Connecting-Ip": "203.0.113.8"}))
    # 터널이 아닌 곳에서 헤더를 직접 붙여 보낸 요청은 믿지 않는다
    assert not check(_FakeRequest({"Cf-Ray": "a", "Cf-Connecting-Ip": "203.0.113.7"}, client="8.8.8.8"))


def _stealth_image(magic: bytes, mode="RGBA"):
    import io

    from PIL import Image

    img = Image.new(mode, (64, 160), (10, 20, 30, 255) if mode == "RGBA" else (10, 20, 30))
    if mode == "RGBA":
        bits = [int(b) for byte in magic for b in f"{byte:08b}"]
        for i, bit in enumerate(bits):
            x, y = i // img.height, i % img.height
            img.putpixel((x, y), (10, 20, 30, 254 | bit))
    buf = io.BytesIO()
    img.save(buf, "WEBP", lossless=True, exact=True)
    return buf.getvalue()


def test_nai_metadata_detection(tmp_path):
    import zipfile

    assert card.has_nai_metadata(_stealth_image(b"stealth_pngcomp"))
    assert not card.has_nai_metadata(_stealth_image(b"something_else!"))
    assert not card.has_nai_metadata(_stealth_image(b"", mode="RGB"))
    assert not card.has_nai_metadata(b"not an image")
    path = tmp_path / "c.charx"
    with zipfile.ZipFile(path, "w") as z:
        z.writestr("card.json", "{}")
        z.writestr("assets/icon/main.webp", _stealth_image(b"stealth_pngcomp"))
        z.writestr("assets/other/a.png", _stealth_image(b"stealth_pngcomp"))
        z.writestr("assets/other/b.webp", _stealth_image(b"", mode="RGB"))
    assert card.nai_metadata_stats(path) == (1, 2)  # 아이콘은 세지 않는다
