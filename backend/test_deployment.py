from fastapi.testclient import TestClient
from main import app
from services import ai_engine

client = TestClient(app)
path = "/api/generate-scenarios"

def test_owner(monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.delenv("SPEC2TEST_PASSWORD", raising=False)
    assert client.get("/health").status_code == 200
    assert client.post(path).status_code == 503
    monkeypatch.setenv("SPEC2TEST_PASSWORD", "x"*24)
    assert client.post(path).status_code == 401
    auth = ("owner", "x"*24)
    assert client.post("/api/visual-audit", auth=auth).status_code == 403
    assert client.post(path, auth=auth, headers={"Origin":"https://example.org"}).status_code == 403
    assert client.post(path, auth=auth, json={"type":"text","data":" "}).status_code == 422

def test_missing_key(monkeypatch):
    monkeypatch.setenv("APP_ENV", "local")
    monkeypatch.setattr(ai_engine, "api_key", "")
    assert client.post(path, json={"type":"text","data":"hello"}).status_code == 503
