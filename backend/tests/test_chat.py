import json
from types import SimpleNamespace

import pytest

from app import ai, db
from app.models import AiChatResult, BoardData, Card


class FakeClient:
    """Stands in for the OpenAI client; returns a canned parsed result."""

    def __init__(self, result: AiChatResult):
        self.requests: list[dict] = []
        completions = SimpleNamespace(parse=self._parse, create=self._create)
        self.chat = SimpleNamespace(completions=completions)
        self._result = result

    def _parse(self, **kwargs):
        self.requests.append(kwargs)
        message = SimpleNamespace(parsed=self._result)
        return SimpleNamespace(choices=[SimpleNamespace(message=message)])

    def _create(self, **kwargs):
        self.requests.append(kwargs)
        message = SimpleNamespace(content="4")
        return SimpleNamespace(choices=[SimpleNamespace(message=message)])


@pytest.fixture
def fake_ai(monkeypatch):
    def install(result: AiChatResult) -> FakeClient:
        fake = FakeClient(result)
        monkeypatch.setattr(ai, "get_client", lambda: fake)
        return fake

    return install


def test_chat_requires_session(client):
    assert client.post("/api/chat", json={"message": "hi"}).status_code == 401


def test_chat_returns_503_without_api_key(signed_in):
    response = signed_in.post("/api/chat", json={"message": "hi"})
    assert response.status_code == 503
    assert "OPENROUTER_API_KEY" in response.json()["detail"]


def test_ai_health_without_api_key(client):
    assert client.get("/api/ai/health").status_code == 503


def test_ai_health_with_mocked_client(client, fake_ai):
    fake_ai(AiChatResult(reply="unused"))
    response = client.get("/api/ai/health")
    assert response.status_code == 200
    assert response.json() == {"ok": True, "answer": "4"}


def test_chat_reply_only_leaves_board_untouched(signed_in, fake_ai):
    fake_ai(AiChatResult(reply="Your board has five columns.", board=None))
    before = db.get_board(1)

    response = signed_in.post("/api/chat", json={"message": "How many columns?"})

    assert response.status_code == 200
    assert response.json() == {"reply": "Your board has five columns.", "board": None}
    assert db.get_board(1) == before


def test_chat_board_update_is_persisted(signed_in, fake_ai):
    board = BoardData.model_validate(db.DEFAULT_BOARD)
    board.cards["card-ai"] = Card(id="card-ai", title="From AI", details="Made by the model.")
    board.columns[0].cardIds.append("card-ai")
    fake_ai(AiChatResult(reply="Added a card to Backlog.", board=board))

    response = signed_in.post("/api/chat", json={"message": "Add a card"})

    assert response.status_code == 200
    payload = response.json()
    assert payload["reply"] == "Added a card to Backlog."
    assert "card-ai" in payload["board"]["cards"]
    assert "card-ai" in db.get_board(1)["cards"]


def test_chat_sends_board_and_history_to_model(signed_in, fake_ai):
    fake = fake_ai(AiChatResult(reply="ok", board=None))

    signed_in.post(
        "/api/chat",
        json={
            "message": "And now?",
            "history": [
                {"role": "user", "content": "Hi"},
                {"role": "assistant", "content": "Hello"},
            ],
        },
    )

    messages = fake.requests[0]["messages"]
    assert messages[0]["role"] == "system"
    board_json = json.dumps(db.get_board(1))
    assert board_json in messages[0]["content"]
    assert messages[1:] == [
        {"role": "user", "content": "Hi"},
        {"role": "assistant", "content": "Hello"},
        {"role": "user", "content": "And now?"},
    ]
