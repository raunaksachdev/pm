from app import db


def test_board_requires_session(client):
    assert client.get("/api/board").status_code == 401
    assert client.put("/api/board", json=db.DEFAULT_BOARD).status_code == 401


def test_get_default_board(signed_in):
    response = signed_in.get("/api/board")
    assert response.status_code == 200
    board = response.json()
    assert [column["id"] for column in board["columns"]] == [
        "col-backlog",
        "col-discovery",
        "col-progress",
        "col-review",
        "col-done",
    ]
    assert len(board["cards"]) == 8


def test_put_board_roundtrip(signed_in):
    board = signed_in.get("/api/board").json()
    board["columns"][0]["title"] = "Renamed"
    board["cards"]["card-9"] = {"id": "card-9", "title": "New", "details": "Added."}
    board["columns"][0]["cardIds"].append("card-9")

    assert signed_in.put("/api/board", json=board).status_code == 200

    saved = signed_in.get("/api/board").json()
    assert saved["columns"][0]["title"] == "Renamed"
    assert "card-9" in saved["cards"]
    assert saved["columns"][0]["cardIds"][-1] == "card-9"


def test_put_board_rejects_invalid_payload(signed_in):
    response = signed_in.put("/api/board", json={"columns": "nope"})
    assert response.status_code == 422


def test_board_persists_in_database(signed_in):
    board = signed_in.get("/api/board").json()
    board["columns"][0]["title"] = "Persisted"
    signed_in.put("/api/board", json=board)

    stored = db.get_board(1)
    assert stored["columns"][0]["title"] == "Persisted"


def test_init_db_recreates_missing_database(client):
    path = db.db_path()
    assert path.exists()
    board = db.get_board(1)
    assert len(board["columns"]) == 5
