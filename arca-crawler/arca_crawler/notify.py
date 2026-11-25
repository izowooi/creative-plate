"""Slack Incoming Webhook 알림. 웹훅 주소는 비밀값이라 환경변수나 데이터 폴더의 파일에서만 읽는다."""

import json
import os
import urllib.request

from . import config

WEBHOOK_FILE = config.DATA_DIR / "slack-webhook-url"


def webhook_url() -> str | None:
    url = os.environ.get("SLACK_WEBHOOK_URL", "").strip()
    if not url and WEBHOOK_FILE.exists():
        url = WEBHOOK_FILE.read_text().strip()
    return url or None


def send(text: str, log=print) -> bool:
    url = webhook_url()
    if not url:
        log(f"[slack] 웹훅 미설정, 보내지 않음: {text}")
        return False
    req = urllib.request.Request(url, data=json.dumps({"text": text}).encode(), headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status == 200
    except Exception as e:
        log(f"[slack] 전송 실패: {type(e).__name__}")
        return False
