import pytest
from fastapi import HTTPException

from app import deps


class FakeAuth:
    def __init__(self, user=None, error=None):
        self.user, self.error = user, error

    def get_user(self, token):
        if self.error:
            raise self.error
        return type("Resp", (), {"user": self.user})()


class FakePostgrest:
    def __init__(self):
        self.token = None

    def auth(self, token):
        self.token = token


class FakeClient:
    def __init__(self, auth):
        self.auth, self.postgrest = auth, FakePostgrest()


def patch_client(monkeypatch, auth):
    client = FakeClient(auth)
    monkeypatch.setattr(deps, "create_client", lambda *a, **k: client)
    return client


@pytest.mark.parametrize("header", ["", "Token abc", "bearer abc"])
def test_missing_or_malformed_header_is_401(header):
    with pytest.raises(HTTPException) as e:
        deps.current_user(header)
    assert e.value.status_code == 401


def test_invalid_token_is_401(monkeypatch):
    patch_client(monkeypatch, FakeAuth(error=RuntimeError("bad jwt")))
    with pytest.raises(HTTPException) as e:
        deps.current_user("Bearer bad")
    assert e.value.status_code == 401


def test_no_user_returned_is_401(monkeypatch):
    patch_client(monkeypatch, FakeAuth(user=None))
    with pytest.raises(HTTPException) as e:
        deps.current_user("Bearer tok")
    assert e.value.status_code == 401


def test_valid_token_scopes_client_to_user(monkeypatch):
    user = type("User", (), {"id": "abc"})()
    client = patch_client(monkeypatch, FakeAuth(user=user))
    authed = deps.current_user("Bearer tok")
    assert authed.id == "abc"
    assert authed.db is client
    assert client.postgrest.token == "tok"
