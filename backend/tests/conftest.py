import pytest
from fastapi.testclient import TestClient

from app import auth
from app.main import create_app


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("PM_DATABASE", str(tmp_path / "pm.db"))
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    auth.SESSIONS.clear()
    with TestClient(create_app()) as test_client:
        yield test_client


@pytest.fixture
def signed_in(client):
    response = client.post(
        "/api/login", json={"username": "user", "password": "password"}
    )
    assert response.status_code == 200
    return client
