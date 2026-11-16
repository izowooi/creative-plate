"""본문 shot 의 스토리보드 이미지. 스타일은 프리뷰 선택 뒤 확정하므로 여기 결과는 흐름 확인용이다."""
import json
import sys
from concurrent.futures import ThreadPoolExecutor

import hf
from env import ROOT

if __name__ == "__main__":
    episode_dir, style = ROOT / "episodes" / sys.argv[1], sys.argv[2]
    episode = json.loads((episode_dir / "episode.json").read_text())
    out = episode_dir / "keyframes" / f"storyboard_{style}"
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda s: hf.image(hf.styled(s["visual"], style), out / f"{s['id']}.png"), episode["body"]))
    cards = "".join(
        f"<figure><img src='{s['id']}.png'><figcaption><b>{s['id']}</b> {s['text']}"
        + (f"<br><i>화면 글자: {s['overlay']}</i>" if s.get("overlay") else "") + "</figcaption></figure>"
        for s in episode["body"]
    )
    (out / "index.html").write_text(
        "<!doctype html><meta charset='utf-8'><title>" + episode["place"] + " 스토리보드</title>"
        "<style>body{background:#111;color:#eee;font-family:-apple-system,sans-serif;margin:24px}"
        "main{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}figure{margin:0}"
        "img{width:100%;border-radius:12px}figcaption{margin-top:8px;font-size:14px;line-height:1.5}</style>"
        f"<h1>{episode['place']} — 스토리보드 ({style})</h1><main>{cards}</main>"
    )
    print(out / "index.html")
