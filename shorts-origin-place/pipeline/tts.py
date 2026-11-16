"""OpenAI TTS. 문장 단위로 생성해 길이를 shot·자막 타이밍으로 쓴다."""
import json
import sys
import urllib.request
from pathlib import Path

from env import ROOT, openai_key

MODEL = "gpt-4o-mini-tts"
STYLE = (
    "한국어 역사 다큐 쇼츠 내레이션. 또렷하고 약간 빠른 속도, "
    "첫 문장은 궁금증을 끌어내듯 힘 있게, 과장된 감정은 피한다."
)


def synthesize(text: str, voice: str, out: Path, provider: str = "openai") -> Path:
    if provider == "elevenlabs":
        import eleven

        audio = eleven.call(
            f"/v1/text-to-speech/{voice}?output_format=mp3_44100_128",
            {"text": "[cheerful] " + text, "model_id": "eleven_v3"},
            raw=True,
        )
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(audio)
        return out
    body = json.dumps(
        {"model": MODEL, "voice": voice, "input": text, "instructions": STYLE, "response_format": "mp3"}
    ).encode()
    request = urllib.request.Request(
        "https://api.openai.com/v1/audio/speech",
        data=body,
        headers={"Authorization": f"Bearer {openai_key()}", "Content-Type": "application/json"},
    )
    out.parent.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(request, timeout=120) as response:
        out.write_bytes(response.read())
    return out


if __name__ == "__main__":
    text = sys.argv[1]
    for voice in sys.argv[2:]:
        print(synthesize(text, voice, ROOT / "samples" / "voice" / f"{voice}.mp3"))
