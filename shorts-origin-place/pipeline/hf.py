"""Higgsfield CLI 호출. 결과 파일이 이미 있으면 다시 생성하지 않는다(재실행 시 중복 과금 방지)."""
import json
import subprocess
import time
import tomllib
import urllib.request
from pathlib import Path

from env import ROOT

STYLES = tomllib.loads((ROOT / "config" / "styles.toml").read_text())
CHANNEL = tomllib.loads((ROOT / "config" / "channel.toml").read_text())


def styled(prompt: str, style: str) -> str:
    return f"{STYLES['styles'][style]} {prompt} {STYLES['common']}"


def _create(job_type: str, args: list[str], out: Path) -> Path:
    if out.exists():
        return out
    command = ["higgsfield", "generate", "create", job_type, *args, "--wait", "--wait-timeout", "30m", "--json"]
    for _ in range(40):
        result = subprocess.run(command, capture_output=True, text=True)
        # 플랜의 동시 작업 한도(4개)에 걸리면 자리가 날 때까지 기다린다.
        if result.returncode == 0 or "rate_limit_reached" not in result.stderr + result.stdout:
            break
        time.sleep(15)
    if result.returncode != 0:
        raise RuntimeError(f"{job_type} 실패: {result.stderr.strip() or result.stdout.strip()}")
    job = json.loads(result.stdout)[0]
    if job.get("status") != "completed":
        raise RuntimeError(f"{job_type} 미완료: {job.get('status')} ({job.get('id')})")
    out.parent.mkdir(parents=True, exist_ok=True)
    urllib.request.urlretrieve(job["result_url"], out)
    return out


def image(prompt: str, out: Path, references: list[Path] = ()) -> Path:
    model = CHANNEL["image"]["keyframe_model"]
    args = ["--prompt", prompt, "--aspect_ratio", "9:16", "--quality", "medium"]
    for reference in references:
        args += ["--image-references", str(reference)]
    return _create(model, args, out)


def host_reference() -> Path:
    return ROOT / CHANNEL["host"]["reference"]


def clip(prompt: str, start_image: Path, seconds: int, mode: str, out: Path) -> Path:
    video = CHANNEL["video"]
    args = [
        "--prompt", prompt, "--start-image", str(start_image), "--aspect_ratio", video["aspect_ratio"],
        "--duration", str(seconds), "--mode", mode, "--sound", "off",
    ]
    return _create(video["preview_model"], args, out)
