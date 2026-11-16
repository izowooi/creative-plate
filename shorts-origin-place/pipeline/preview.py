"""4안 프리뷰: 안마다 훅 내레이션 + 키프레임 + 짧은 모션 클립 + 자막."""
import json
import math
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import hf
import media
import tts
from env import ROOT


def build(episode_dir: Path, variant: dict) -> Path:
    out = episode_dir / "preview"
    vid = variant["id"]
    final = out / f"{vid}.mp4"
    if final.exists():
        return final
    audio = out / f"{vid}.mp3"
    if not audio.exists():
        tts.synthesize(variant["hook"], hf.CHANNEL["tts"]["voice"], audio, hf.CHANNEL["tts"]["provider"])
    references = [hf.host_reference()] if variant["style"] == "host" else []
    key = hf.image(hf.styled(variant["image"], variant["style"]), out / f"{vid}.png", references)
    seconds = min(10, max(5, math.ceil(media.duration(audio) + 0.3)))
    raw = hf.clip(variant["motion"], key, seconds, hf.CHANNEL["video"]["preview_mode"], out / f"{vid}_raw.mp4")
    return media.captioned(raw, audio, variant["hook"], final)


def index(episode_dir: Path, episode: dict) -> None:
    cards = "".join(
        f"<figure><video src='{v['id']}.mp4' controls loop playsinline></video>"
        f"<figcaption><b>{v['id']}</b> · {v['hook_type']} · {v['style']}<br>{v['hook']}</figcaption></figure>"
        for v in episode["variants"]
    )
    (episode_dir / "preview" / "index.html").write_text(
        "<!doctype html><meta charset='utf-8'><title>" + episode["place"] + " 4안</title>"
        "<style>body{background:#111;color:#eee;font-family:-apple-system,sans-serif;margin:24px}"
        "main{display:grid;grid-template-columns:repeat(5,1fr);gap:16px}figure{margin:0}"
        "video{width:100%;border-radius:12px}figcaption{margin-top:8px;font-size:14px;line-height:1.5}</style>"
        f"<h1>{episode['place']} — 프리뷰 4안</h1><main>{cards}</main>"
    )


if __name__ == "__main__":
    episode_dir = ROOT / "episodes" / sys.argv[1]
    episode = json.loads((episode_dir / "episode.json").read_text())
    with ThreadPoolExecutor(4) as pool:
        for path in pool.map(lambda v: build(episode_dir, v), episode["variants"]):
            print(path)
    index(episode_dir, episode)
