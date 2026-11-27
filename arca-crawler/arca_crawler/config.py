import json
import os
from pathlib import Path

# .173에서는 ARCA_CRAWLER_DATA를 외장하드 경로로 지정한다.
DATA_DIR = Path(os.environ.get("ARCA_CRAWLER_DATA", Path(__file__).resolve().parent.parent / "data"))
PROFILE_DIR = DATA_DIR / "browser-profile"
RISU_PROFILE_DIR = DATA_DIR / "risu-profile"
CARDS_DIR = DATA_DIR / "cards"
REPORTS_DIR = DATA_DIR / "reports"
POSTS_DIR = DATA_DIR / "posts"
DB_PATH = DATA_DIR / "crawler.sqlite"


def _load_settings() -> dict:
    # 머신별 설정(공개 주소, 허용 이메일 등)은 Git 밖의 데이터 폴더에 둔다.
    path = DATA_DIR / "settings.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


_settings = _load_settings()


def _setting(key: str, env: str, default: str) -> str:
    return str(os.environ.get(env) or _settings.get(key) or default)


ARCA_BASE = "https://arca.live"
ARCA_CHANNEL = _setting("arca_channel", "ARCA_CHANNEL", "characterai")
# 쉼표로 구분한 수집 대상 카테고리(말머리)
ARCA_CATEGORIES = [c for c in _setting("arca_categories", "ARCA_CATEGORIES", "감정봇").split(",") if c]

# 카드 올리기 대상 RisuAI(Node 서버) 주소와 카탈로그 서버 포트
RISU_URL = _setting("risu_url", "RISU_URL", "http://127.0.0.1:6001").rstrip("/")
WEB_PORT = int(_setting("web_port", "ARCA_WEB_PORT", "5120"))
# 기본은 이 머신에서만 접속. 내부망에서도 열려면 0.0.0.0으로 둔다(외부 공개는 계속 Tunnel + Access가 맡는다).
WEB_HOST = _setting("web_host", "ARCA_WEB_HOST", "127.0.0.1")
# 알림에 넣을 카탈로그 공개 주소(Cloudflare Tunnel 호스트)
PUBLIC_URL = _setting("public_url", "ARCA_PUBLIC_URL", "").rstrip("/")
# Cloudflare Access를 통과한 요청 중 이 이메일들만 허용한다(쉼표 구분, 비우면 외부 요청은 전부 거부)
WEB_ALLOWED_EMAILS = {e.strip().lower() for e in _setting("web_allowed_email", "ARCA_WEB_ALLOWED_EMAIL", "").split(",") if e.strip()}
# Access의 Bypass 정책과 같은 공인 IP/CIDR(쉼표 구분). 여기서 온 터널 요청은 로그인 없이 받는다.
WEB_BYPASS_IPS = [c.strip() for c in _setting("web_bypass_ips", "ARCA_WEB_BYPASS_IPS", "").split(",") if c.strip()]
# 표준입력으로 프롬프트를 받고 표준출력으로 답하는 AI CLI
AI_COMMAND = _setting("ai_command", "ARCA_AI_CMD", "claude -p")

REALM_BASE = "https://realm.risuai.net"
REALM_RESOURCE_BASE = "https://sv.risuai.xyz/resource"
USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"


def ensure_dirs() -> None:
    for d in (DATA_DIR, PROFILE_DIR, CARDS_DIR, REPORTS_DIR, POSTS_DIR):
        d.mkdir(parents=True, exist_ok=True)
