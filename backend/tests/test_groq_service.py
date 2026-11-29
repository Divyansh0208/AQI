import asyncio
import json

import pytest
from fastapi import HTTPException

from app.config import settings
from app.schemas import AirQuality
from app.services import groq_service

AIR = AirQuality(lat=27.6, lon=77.6, time="2026-11-29T10:00", us_aqi=225, european_aqi=120,
                 pm2_5=189.1, pm10=192.3, carbon_monoxide=1556.0, nitrogen_dioxide=82.9,
                 sulphur_dioxide=35.8, ozone=16.0, us_category="Very Unhealthy")
PROFILE = {"city": "Mathura", "commute_mode": "bike", "lifestyle": [], "sensitivities": ["asthma"]}
MEMBERS = [{"label": "Gran", "age_group": "senior", "sensitivities": []}]

GOOD = {"summary": "Stay indoors.", "items": [{
    "key": "wear_mask", "action": "Wear N95", "category": "travel",
    "health_impact": "Protects Gran", "env_impact": "Low",
    "est_pm25_reduction_pct": 40, "est_co2_kg_saved": 0}]}


def run(coro):
    return asyncio.run(coro)


def fake_groq(monkeypatch, content=None, error=None):
    """Replace AsyncGroq; returns a dict capturing the request kwargs."""
    seen = {}

    class Completions:
        async def create(self, **kwargs):
            seen.update(kwargs)
            if error:
                raise error
            msg = type("M", (), {"content": content})()
            return type("R", (), {"choices": [type("C", (), {"message": msg})()]})()

    class Client:
        def __init__(self, api_key):
            self.chat = type("Chat", (), {"completions": Completions()})()

    monkeypatch.setattr(groq_service, "AsyncGroq", Client)
    monkeypatch.setattr(settings, "groq_api_key", "test-key")
    return seen


def test_missing_api_key_is_503(monkeypatch):
    monkeypatch.setattr(settings, "groq_api_key", "")
    with pytest.raises(HTTPException) as e:
        run(groq_service.generate(AIR, PROFILE, MEMBERS))
    assert e.value.status_code == 503


def test_valid_json_returns_payload(monkeypatch):
    fake_groq(monkeypatch, content=json.dumps(GOOD))
    payload = run(groq_service.generate(AIR, PROFILE, MEMBERS))
    assert payload.summary == "Stay indoors."
    assert payload.items[0].key == "wear_mask"


def test_request_sends_live_readings_and_household(monkeypatch):
    seen = fake_groq(monkeypatch, content=json.dumps(GOOD))
    run(groq_service.generate(AIR, PROFILE, MEMBERS))
    ctx = json.loads(seen["messages"][1]["content"])
    assert ctx["air"]["us_aqi"] == 225
    assert ctx["members"][0]["age_group"] == "senior"
    assert ctx["household_sensitivities"] == ["asthma"]
    assert seen["response_format"] == {"type": "json_object"}


def test_system_prompt_forbids_invented_readings_and_medical_advice():
    assert "Do not invent readings" in groq_service.SYSTEM
    assert "no medication advice" in groq_service.SYSTEM


@pytest.mark.parametrize("content", ["not json", json.dumps({"summary": "x"})])
def test_invalid_model_output_is_502(monkeypatch, content):
    fake_groq(monkeypatch, content=content)
    with pytest.raises(HTTPException) as e:
        run(groq_service.generate(AIR, PROFILE, MEMBERS))
    assert e.value.status_code == 502


def test_upstream_error_is_502(monkeypatch):
    fake_groq(monkeypatch, error=RuntimeError("boom"))
    with pytest.raises(HTTPException) as e:
        run(groq_service.generate(AIR, PROFILE, MEMBERS))
    assert e.value.status_code == 502
