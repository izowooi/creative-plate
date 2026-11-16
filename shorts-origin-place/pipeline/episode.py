"""완성본 조립: shot 마다 내레이션 → 키프레임 → (모션 클립) → 자막 세그먼트, 마지막에 이어 붙인다."""
import json
import math
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import hf
import media
import tts
from env import ROOT

FPS = 30
W, H = hf.CHANNEL["render"]["width"], hf.CHANNEL["render"]["height"]
K = W / 1080  # 글자 크기 배율


def caption_filters(text: str, total: float) -> list[str]:
    """문장을 짧은 자막 조각으로 나누고 글자 수에 비례해 시간을 배분한다."""
    chunks = media.wrap(text, 14).split("\n")
    pairs = [" ".join(chunks[i:i + 2]) for i in range(0, len(chunks), 2)]
    weight = sum(len(c) for c in pairs)
    filters, start = [], 0.0
    for index, pair in enumerate(pairs):
        end = start + total * len(pair) / weight
        filters.append((media.wrap(pair, 14), start, end, index))
        start = end
    return filters


def segment(episode_dir: Path, shot: dict, audio: Path, visual: Path, out: Path) -> Path:
    seconds = media.duration(audio) + 0.25
    work = out.parent
    if visual.suffix == ".png":
        frames = math.ceil(seconds * FPS)
        base = (
            f"scale=2160:3840:force_original_aspect_ratio=increase,crop=2160:3840,"
            f"zoompan=z='1+0.10*on/{frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s={W}x{H}:fps={FPS}"
        )
        source = ["-loop", "1", "-i", str(visual)]
    else:
        # 클립이 내레이션보다 짧으면 마지막 프레임을 유지한다.
        base = f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={FPS},tpad=stop_mode=clone:stop_duration=3"
        source = ["-i", str(visual)]
    filters = [base]
    for text, start, end, index in caption_filters(shot["text"], seconds):
        text_file = work / f"{shot['id']}_{index}.txt"
        text_file.write_text(text)
        filters.append(
            f"drawtext=fontfile={media.FONT}:textfile={text_file}:fontsize={round(72 * K)}:fontcolor=white:borderw={round(7 * K)}:"
            f"bordercolor=black@0.9:line_spacing={round(14 * K)}:text_align=C:x=(w-text_w)/2:y=h*0.72:"
            f"enable='between(t,{start:.2f},{end:.2f})'"
        )
    if shot.get("overlay"):
        overlay_file = work / f"{shot['id']}_overlay.txt"
        overlay_file.write_text(shot["overlay"])
        filters.append(
            f"drawtext=fontfile={media.FONT}:textfile={overlay_file}:fontsize={round(110 * K)}:fontcolor=#ffe9a8:borderw={round(8 * K)}:"
            "bordercolor=black@0.85:x=(w-text_w)/2:y=h*0.12"
        )
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", *source, "-i", str(audio), "-vf", ",".join(filters), "-t", f"{seconds:.2f}",
         "-r", str(FPS), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "44100", "-ac", "2",
         "-af", "apad", str(out)],
        check=True,
    )
    return out


def build(name: str) -> Path:
    episode_dir = ROOT / "episodes" / name
    episode = json.loads((episode_dir / "episode.json").read_text())
    voice, provider = hf.CHANNEL["tts"]["voice"], hf.CHANNEL["tts"]["provider"]

    def prepare(shot: dict) -> tuple[Path, Path]:
        audio = episode_dir / "audio" / f"{shot['id']}.mp3"
        if not audio.exists():
            tts.synthesize(shot["text"], voice, audio, provider)
        style = "host" if shot["host"] else "anime"
        references = [hf.host_reference()] if shot["host"] else []
        key = hf.image(hf.styled(shot["visual"], style), episode_dir / "keyframes" / f"{shot['id']}.png", references)
        if not shot.get("motion"):
            return audio, key
        seconds = min(15, max(3, math.ceil(media.duration(audio) + 0.25)))
        clip = hf.clip(shot["motion"], key, seconds, hf.CHANNEL["video"]["motion_mode"], episode_dir / "clips" / f"{shot['id']}.mp4")
        return audio, clip

    with ThreadPoolExecutor(4) as pool:
        prepared = list(pool.map(prepare, episode["shots"]))
    work = episode_dir / "segments"
    work.mkdir(exist_ok=True)
    parts = [segment(episode_dir, shot, audio, visual, work / f"{shot['id']}.mp4")
             for shot, (audio, visual) in zip(episode["shots"], prepared)]
    listing = work / "list.txt"
    listing.write_text("".join(f"file '{p}'\n" for p in parts))
    final = episode_dir / "final.mp4"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(listing),
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", str(final)], check=True)
    return final


if __name__ == "__main__":
    print(build(sys.argv[1]))
