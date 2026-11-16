import subprocess
from pathlib import Path

FONT = "/System/Library/Fonts/AppleSDGothicNeo.ttc"


def duration(path: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        capture_output=True, text=True, check=True,
    )
    return float(out.stdout.strip())


def wrap(text: str, width: int = 13) -> str:
    lines, current = [], ""
    for word in text.split():
        if current and len(current) + 1 + len(word) > width:
            lines.append(current)
            current = word
        else:
            current = f"{current} {word}".strip()
    return "\n".join(lines + [current])


def captioned(video: Path, audio: Path, caption: str, out: Path) -> Path:
    """세로 1080x1920 으로 맞추고 자막을 태운 뒤 내레이션 길이에 맞춰 자른다."""
    text_file = out.with_suffix(".txt")
    text_file.write_text(wrap(caption))
    draw = (
        f"drawtext=fontfile={FONT}:textfile={text_file}:fontsize=68:fontcolor=white:"
        "borderw=6:bordercolor=black@0.9:line_spacing=14:text_align=C:x=(w-text_w)/2:y=h*0.70"
    )
    vf = f"scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,{draw}"
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(video), "-i", str(audio), "-vf", vf,
         "-t", f"{duration(audio) + 0.3:.2f}", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", str(out)],
        check=True,
    )
    text_file.unlink()
    return out
