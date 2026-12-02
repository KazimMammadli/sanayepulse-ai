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


def chat(messages, tools=None, response_format=None, timeout=30, deadline=25) -> dict:
    """Try models x keys; whole call (requests + TPM sleeps) stays within `deadline` seconds."""
    global last_model
    body = {"messages": messages}
    if tools:
        body["tools"] = tools
    if response_format:
        body["response_format"] = response_format
    end = time.monotonic() + deadline
    err = None  # last model-specific failure (HTTP 400/404/413 or deadline); lets callers tell it from key exhaustion
    for model in MODELS:
        try:
            for key in KEYS:
                for attempt in range(2):
                    left = end - time.monotonic()
                    if left <= 0:
                        raise LLMError("deadline exceeded")
                    try:
                        msg = _post(key, {**body, "model": model}, min(timeout, left))["choices"][0]["message"]
                        last_model = model
                        return msg
                    except RateLimited as e:
                        wait = _short_wait(str(e))
                        if attempt or wait is None or wait + 1 >= end - time.monotonic():
                            break
                        time.sleep(wait + 1)
        except LLMError as e:  # non-429 HTTP errors are model-specific: go to the next model
            err = e
    raise err or LLMError("all API keys failed")
