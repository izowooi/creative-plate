"""ElevenLabs API 최소 래퍼."""
import json
import time
import urllib.error
import urllib.request

from env import load_env

BASE = "https://api.elevenlabs.io"


def call(path: str, payload: dict | None = None, raw: bool = False):
    key = load_env()["ELEVENLAB_API_KEY"]
    data = json.dumps(payload).encode() if payload is not None else None
    request = urllib.request.Request(
        BASE + path, data=data, headers={"xi-api-key": key, "Content-Type": "application/json"}
    )
    for attempt in range(8):
        try:
            with urllib.request.urlopen(request, timeout=180) as response:
                body = response.read()
            break
        except urllib.error.HTTPError as error:
            # 동시 요청 한도(429)는 잠시 뒤 다시 시도한다.
            if error.code != 429 or attempt == 7:
                raise
            time.sleep(4 + attempt * 3)
    return body if raw else json.loads(body)
