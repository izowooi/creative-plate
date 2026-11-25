"""PM2 아래에서 상시 도는 스케줄러. 매일 수집과 주간 추천을 정해진 시각에 한 번씩 실행한다.

launchd 작업은 외장 볼륨 접근이 막혀 멈추므로(macOS 개인정보 보호), 이미 접근 권한이 있는 PM2에서 돌린다.
"""

import subprocess
import sys
import time
from datetime import datetime, timedelta

from . import db

DAILY_AT = (7, 30)
WEEKLY_AT = (8, 30)
WEEKLY_WEEKDAY = 0  # 월요일
JOB_TIMEOUT_SEC = 3 * 3600


def due_jobs(now: datetime, last_daily: str | None, last_weekly: str | None) -> list[str]:
    """지금 실행해야 할 작업. 정해진 시각을 지났는데 아직 안 돌았으면 따라잡아 실행한다(머신이 꺼져 있던 경우)."""
    jobs = []
    today = now.date().isoformat()
    if (now.hour, now.minute) >= DAILY_AT and last_daily != today:
        jobs.append("daily")
    monday = (now.date() - timedelta(days=now.weekday())).isoformat()
    past_weekly_time = now.weekday() > WEEKLY_WEEKDAY or (now.hour, now.minute) >= WEEKLY_AT
    if past_weekly_time and last_weekly != monday:
        jobs.append("weekly")
    return jobs


def _run(args: list[str]) -> int:
    print(f"===== {datetime.now():%F %T} {' '.join(args)} 시작", flush=True)
    try:
        code = subprocess.run([sys.executable, "-m", "arca_crawler.cli", *args], timeout=JOB_TIMEOUT_SEC).returncode
    except subprocess.TimeoutExpired:
        code = -1
    print(f"===== {datetime.now():%F %T} {' '.join(args)} 종료(code={code})", flush=True)
    return code


def run_forever() -> None:
    print("스케줄러 시작: 매일 %02d:%02d 수집, 월요일 %02d:%02d 추천" % (*DAILY_AT, *WEEKLY_AT), flush=True)
    while True:
        now = datetime.now()
        conn = db.connect()
        jobs = due_jobs(now, db.get_kv(conn, "last_daily_date"), db.get_kv(conn, "last_weekly_week"))
        # 실패해도 같은 날 무한 재시도하지 않도록 시작 시점에 기록한다. 실패는 Slack 알림과 로그로 드러난다.
        if "daily" in jobs:
            db.set_kv(conn, "last_daily_date", now.date().isoformat())
        if "weekly" in jobs:
            db.set_kv(conn, "last_weekly_week", (now.date() - timedelta(days=now.weekday())).isoformat())
        conn.close()
        if "daily" in jobs:
            _run(["collect"])
        if "weekly" in jobs:
            _run(["recommend", "--top", "5"])
        time.sleep(30)
