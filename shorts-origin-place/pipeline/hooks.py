"""진행자 훅 여러 안: prepare(내레이션·키프레임) → 모션 클립은 Runway에서 받아 clips/에 둠 → build(자막 합성·비교 페이지)."""
import json
import sys
from concurrent.futures import ThreadPoolExecutor

import episode as ep
import hf
import tts
from env import ROOT


def prepare(episode_dir, shot):
    audio = episode_dir / "audio" / f"{shot['id']}.mp3"
    if not audio.exists():
        tts.synthesize(shot["text"], hf.CHANNEL["tts"]["voice"], audio, hf.CHANNEL["tts"]["provider"])
    key = episode_dir / "keyframes" / f"{shot['id']}.png"
    if not key.exists():
        hf.image(hf.styled(shot["visual"], "host"), key, [hf.host_reference()])
    return audio, key


def build(episode_dir, shot):
    clip = episode_dir / "clips" / f"{shot['id']}.mp4"
    out = episode_dir / "segments" / f"{shot['id']}.mp4"
    return ep.segment(episode_dir, shot, episode_dir / "audio" / f"{shot['id']}.mp3", clip, out)


def index(episode_dir, episode):
    cards = "".join(
        f"<figure><video src='segments/{s['id']}.mp4' controls loop playsinline></video>"
        f"<figcaption><b>{s['id']}</b> · {s['hook_type']}<br>{s['text']}</figcaption></figure>"
        for s in episode["shots"]
    )
    (episode_dir / "index.html").write_text(
        "<!doctype html><meta charset='utf-8'><title>" + episode["place"] + " 진행자 훅 4안</title>"
        "<style>body{background:#111;color:#eee;font-family:-apple-system,sans-serif;margin:24px}"
        "main{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}figure{margin:0}"
        "video{width:100%;border-radius:12px}figcaption{margin-top:8px;font-size:14px;line-height:1.5}</style>"
        f"<h1>{episode['place']} — 진행자 훅 4안</h1><main>{cards}</main>"
    )


if __name__ == "__main__":
    stage, name = sys.argv[1], sys.argv[2]
    episode_dir = ROOT / "episodes" / name
    episode = json.loads((episode_dir / "episode.json").read_text())
    for sub in ("audio", "keyframes", "clips", "segments"):
        (episode_dir / sub).mkdir(exist_ok=True)
    step = prepare if stage == "prepare" else build
    with ThreadPoolExecutor(4) as pool:
        for result in pool.map(lambda s: step(episode_dir, s), episode["shots"]):
            print(result)
    if stage == "build":
        index(episode_dir, episode)
