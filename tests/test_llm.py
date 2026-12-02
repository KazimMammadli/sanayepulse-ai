import pytest
import llm


def test_rotates_on_429(monkeypatch):
    def post(key, body, timeout):
        if key == "k1":
            raise llm.RateLimited()
        return {"choices": [{"message": {"content": "ok"}}]}
    monkeypatch.setattr(llm, "KEYS", ["k1", "k2"])
    monkeypatch.setattr(llm, "_post", post)
    assert llm.chat([{"role": "user", "content": "hi"}])["content"] == "ok"


def test_all_keys_fail(monkeypatch):
    def post(key, body, timeout):
        raise llm.RateLimited()
    monkeypatch.setattr(llm, "KEYS", ["k1", "k2"])
    monkeypatch.setattr(llm, "_post", post)
    with pytest.raises(llm.LLMError):
        llm.chat([{"role": "user", "content": "hi"}])


def test_falls_back_to_next_model_on_daily_limit(monkeypatch):
    def post(key, body, timeout):
        if body["model"] == "A":
            raise llm.RateLimited("429 tokens per day (TPD) ... try again in 7m12s")
        return {"choices": [{"message": {"content": body["model"]}}]}
    monkeypatch.setattr(llm, "KEYS", ["k1", "k2"])
    monkeypatch.setattr(llm, "MODELS", ["A", "B"])
    monkeypatch.setattr(llm, "_post", post)
    assert llm.chat([{"role": "user", "content": "hi"}])["content"] == "B" and llm.last_model == "B"


def test_short_minute_limit_retries_same_key(monkeypatch):
    calls, slept = [], []
    def post(key, body, timeout):
        calls.append(key)
        if len(calls) == 1:
            raise llm.RateLimited("429 tokens per minute (TPM) ... try again in 3.5s")
        return {"choices": [{"message": {"content": "ok"}}]}
    monkeypatch.setattr(llm, "KEYS", ["k1", "k2"])
    monkeypatch.setattr(llm, "MODELS", ["A"])
    monkeypatch.setattr(llm.time, "sleep", slept.append)
    monkeypatch.setattr(llm, "_post", post)
    assert llm.chat([{"role": "user", "content": "hi"}])["content"] == "ok"
    assert calls == ["k1", "k1"] and slept == [4.5]
