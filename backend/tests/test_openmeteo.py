import asyncio
import httpx
import pytest
from fastapi import HTTPException
from app.services import openmeteo

CUR = {"current": {"time": "2026-11-29T10:00", "us_aqi": 80}}

class Fake:
    """Replays a script: exceptions are raised, dicts become 200 responses."""
    def __init__(self, *script): self.script, self.calls = list(script), 0
    async def get(self, url, params=None):
        self.calls += 1
        step = self.script.pop(0)
        if isinstance(step, Exception): raise step
        return httpx.Response(200, json=step, request=httpx.Request("GET", url))

def run(coro): return asyncio.run(coro)

def test_connect_timeout_becomes_502_not_500(monkeypatch):
    fake = Fake(*[httpx.ConnectTimeout("x")] * 3)
    monkeypatch.setattr(openmeteo, "_client", fake)
    with pytest.raises(HTTPException) as e:
        run(openmeteo.current_air(27.6, 77.6))
    assert e.value.status_code == 502
    assert fake.calls == 3

def test_retry_recovers_after_one_timeout(monkeypatch):
    fake = Fake(httpx.ConnectTimeout("x"), CUR)
    monkeypatch.setattr(openmeteo, "_client", fake)
    aq = run(openmeteo.current_air(27.6, 77.6))
    assert aq.us_aqi == 80 and fake.calls == 2

def test_geocode_also_handles_timeout(monkeypatch):
    monkeypatch.setattr(openmeteo, "_client", Fake(*[httpx.ConnectTimeout("x")] * 3))
    with pytest.raises(HTTPException) as e:
        run(openmeteo.geocode("Mathura"))
    assert e.value.status_code == 502