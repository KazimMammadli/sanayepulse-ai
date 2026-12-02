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
