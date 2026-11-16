from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def load_env() -> dict[str, str]:
    values: dict[str, str] = {}
    for line in (ROOT / ".env.local").read_text().splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip().strip("\"'")
    return values


def openai_key() -> str:
    env = load_env()
    # .env.local 에는 OpenAI API key 가 OPEN_AI_CLIENT_ID 라는 이름으로 들어 있다.
    key = env.get("OPENAI_API_KEY") or env.get("OPEN_AI_CLIENT_ID")
    if not key:
        raise SystemExit("OPENAI_API_KEY 가 .env.local 에 없습니다")
    return key
