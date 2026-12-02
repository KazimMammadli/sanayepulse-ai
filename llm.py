import json, os, re, time, urllib.error, urllib.request
from dotenv import load_dotenv

load_dotenv()
URL = "https://api.groq.com/openai/v1/chat/completions"
MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
MODELS = [MODEL] + [m.strip() for m in os.getenv("GROQ_FALLBACK_MODELS", "qwen/qwen3.8-27b,openai/gpt-oss-20b").split(",") if m.strip()]
last_model = None  # model that answered the latest chat() call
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
            raise RateLimited(f"{e.code} {e.read().decode(errors='replace')}") from e
        raise LLMError(f"HTTP {e.code}") from e
    except (TimeoutError, urllib.error.URLError) as e:
        raise RateLimited(type(e).__name__) from e


def _short_wait(msg: str) -> float | None:
    """Seconds to wait if a per-minute limit says 'try again in Xs' with X <= 20, else None (e.g. daily limit)."""
    m = re.search(r"try again in (?:(\d+)m)?([\d.]+)s", msg)
    if not m or m[1] or not re.search(r"per minute|TPM|RPM", msg) or float(m[2]) > 20:
        return None
    return float(m[2])


def chat(messages, tools=None, response_format=None, timeout=30) -> dict:
    global last_model
    body = {"messages": messages}
    if tools:
        body["tools"] = tools
    if response_format:
        body["response_format"] = response_format
    for model in MODELS:
        for key in KEYS:
            for attempt in range(2):
                try:
                    msg = _post(key, {**body, "model": model}, timeout)["choices"][0]["message"]
                    last_model = model
                    return msg
                except RateLimited as e:
                    wait = _short_wait(str(e))
                    if attempt or wait is None:
                        break
                    time.sleep(wait + 1)
    raise LLMError("all API keys failed")
