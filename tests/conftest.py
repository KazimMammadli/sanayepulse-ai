import pytest
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
os.chdir(ROOT)


@pytest.fixture(autouse=True)
def no_halx(monkeypatch):
    import verifier
    monkeypatch.setattr(verifier, "_post", lambda *a, **k: (_ for _ in ()).throw(OSError("offline")))
