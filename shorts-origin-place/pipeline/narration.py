"""본문 내레이션을 문장 단위로 생성한다. 각 파일 길이가 shot 길이가 된다."""
import json
import sys
from concurrent.futures import ThreadPoolExecutor

import hf
import media
import tts
from env import ROOT

if __name__ == "__main__":
    episode_dir = ROOT / "episodes" / sys.argv[1]
    body = json.loads((episode_dir / "episode.json").read_text())["body"]

    def make(shot: dict) -> float:
        out = episode_dir / "audio" / f"{shot['id']}.mp3"
        if not out.exists():
            tts.synthesize(shot["text"], hf.CHANNEL["tts"]["voice"], out, hf.CHANNEL["tts"]["provider"])
        return media.duration(out)

    with ThreadPoolExecutor(5) as pool:
        lengths = list(pool.map(make, body))
    for shot, seconds in zip(body, lengths):
        print(f"{shot['id']} {seconds:5.1f}s  {shot['text']}")
    print(f"본문 합계 {sum(lengths):.1f}s")
