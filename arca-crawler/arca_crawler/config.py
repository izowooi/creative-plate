import os
from pathlib import Path

# .173에서는 ARCA_CRAWLER_DATA를 외장하드 경로로 지정한다.
DATA_DIR = Path(os.environ.get("ARCA_CRAWLER_DATA", Path(__file__).resolve().parent.parent / "data"))
PROFILE_DIR = DATA_DIR / "browser-profile"
CARDS_DIR = DATA_DIR / "cards"
REPORTS_DIR = DATA_DIR / "reports"
DB_PATH = DATA_DIR / "crawler.sqlite"

ARCA_BASE = "https://arca.live"
ARCA_CHANNEL = os.environ.get("ARCA_CHANNEL", "characterai")
# 쉼표로 구분한 수집 대상 카테고리(말머리)
ARCA_CATEGORIES = [c for c in os.environ.get("ARCA_CATEGORIES", "감정봇").split(",") if c]

REALM_BASE = "https://realm.risuai.net"
REALM_RESOURCE_BASE = "https://sv.risuai.xyz/resource"
USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"


def ensure_dirs() -> None:
    for d in (DATA_DIR, PROFILE_DIR, CARDS_DIR, REPORTS_DIR):
        d.mkdir(parents=True, exist_ok=True)
