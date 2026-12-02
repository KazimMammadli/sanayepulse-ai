import json, os, urllib.error, urllib.request
from dotenv import load_dotenv

load_dotenv()
URL = "https://api.groq.com/openai/v1/chat/completions"
MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
KEYS = [k.strip() for k in os.getenv("LLM_API_KEYS", "").split(",") if k.strip()]


class LLMError(Exception):
    pass


class RateLimited(Exception):
    pass


def _post(key: str, body: dict, timeout: float) -> dict:
    req = urllib.request.Request(
        URL, json.dumps(body).encode(),
        {"Authorization": f"Bearer {key}", "Content-Type": "application/json",
         "User-Agent": "sanayepulse/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        if e.code == 429 or e.code >= 500:
            raise RateLimited(str(e.code)) from e
        raise LLMError(f"HTTP {e.code}") from e
    except (TimeoutError, urllib.error.URLError) as e:
        raise RateLimited(type(e).__name__) from e


def chat(messages, tools=None, response_format=None, timeout=30) -> dict:
    body = {"model": MODEL, "messages": messages}
    if tools:
        body["tools"] = tools
    if response_format:
        body["response_format"] = response_format
    for key in KEYS:
        try:
            return _post(key, body, timeout)["choices"][0]["message"]
        except RateLimited:
            continue
    raise LLMError("all API keys failed")
