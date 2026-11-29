import pytest
from fastapi.testclient import TestClient

from app.deps import AuthedUser, current_user
from app.main import app


class FakeResult:
    def __init__(self, data):
        self.data = data


class FakeQuery:
    """Chainable stand-in for a Supabase query builder; records calls."""

    def __init__(self, data, calls):
        self._data, self.calls = data, calls

    def __getattr__(self, name):
        def method(*args, **kwargs):
            self.calls.append((name, args, kwargs))
            return self
        return method

    def execute(self):
        return FakeResult(self._data)


class FakeDB:
    """Returns the queued rows for each table(...) call, in order."""

    def __init__(self, *responses):
        self.responses = list(responses)
        self.calls = []
        self.tables = []

    def table(self, name):
        self.tables.append(name)
        data = self.responses.pop(0) if self.responses else []
        return FakeQuery(data, self.calls)


@pytest.fixture
def make_client():
    """Build a TestClient authenticated as user 'u1' with a FakeDB."""

    def build(*responses):
        db = FakeDB(*responses)
        app.dependency_overrides[current_user] = lambda: AuthedUser("u1", db)
        return TestClient(app), db

    yield build
    app.dependency_overrides.clear()
