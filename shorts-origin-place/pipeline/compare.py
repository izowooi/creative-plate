"""Runway 재생성 클립에 기존 훅 내레이션·자막을 입히고, 기존(Kling) 프리뷰와 나란히 붙인 비교본을 만든다."""
import json
import subprocess
import sys

import media
from env import ROOT


def captioned_720(video, audio, caption, out):
    text_file = out.with_suffix(".txt")
    text_file.write_text(media.wrap(caption))
    draw = (
        f"drawtext=fontfile={media.FONT}:textfile={text_file}:fontsize=46:fontcolor=white:"
        "borderw=4:bordercolor=black@0.9:line_spacing=10:text_align=C:x=(w-text_w)/2:y=h*0.70"
    )
    vf = f"scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,{draw}"
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(video), "-i", str(audio), "-vf", vf,
         "-t", f"{media.duration(audio) + 0.3:.2f}", "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p",
         "-c:a", "aac", "-b:a", "192k", str(out)],
        check=True,
    )
    text_file.unlink()
    return out


def side_by_side(left, right, out):
    vf = ("[0:v]scale=720:1280,setsar=1,drawtext=fontfile=%s:text='Kling':fontsize=36:fontcolor=yellow:borderw=3:x=20:y=20[l];"
          "[1:v]scale=720:1280,setsar=1,drawtext=fontfile=%s:text='Runway':fontsize=36:fontcolor=yellow:borderw=3:x=20:y=20[r];"
          "[l][r]hstack=inputs=2:shortest=1[v]") % (media.FONT, media.FONT)
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(left), "-i", str(right), "-filter_complex", vf,
         "-map", "[v]", "-map", "1:a", "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", str(out)],
        check=True,
    )
    return out


if __name__ == "__main__":
    episode_dir = ROOT / "episodes" / sys.argv[1]
    episode = json.loads((episode_dir / "episode.json").read_text())
    old, new = episode_dir / "preview", episode_dir / "preview_runway"
    for v in episode["variants"]:
        raw = new / f"{v['id']}_raw.mp4"
        if not raw.exists():
            continue
        final = captioned_720(raw, old / f"{v['id']}.mp3", v["hook"], new / f"{v['id']}.mp4")
        print(side_by_side(old / f"{v['id']}.mp4", final, new / f"{v['id']}_compare.mp4"))
