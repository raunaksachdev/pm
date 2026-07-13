def test_login_success(client):
    response = client.post(
        "/api/login", json={"username": "user", "password": "password"}
    )
    assert response.status_code == 200
    assert response.json() == {"username": "user"}
    assert "session" in response.cookies


def test_login_wrong_password(client):
    response = client.post(
        "/api/login", json={"username": "user", "password": "nope"}
    )
    assert response.status_code == 401


def test_login_unknown_user(client):
    response = client.post(
        "/api/login", json={"username": "ghost", "password": "password"}
    )
    assert response.status_code == 401


def test_me_requires_session(client):
    assert client.get("/api/me").status_code == 401


def test_me_after_login(signed_in):
    response = signed_in.get("/api/me")
    assert response.status_code == 200
    assert response.json() == {"username": "user"}


def test_logout_clears_session(signed_in):
    assert signed_in.post("/api/logout").status_code == 200
    assert signed_in.get("/api/me").status_code == 401
