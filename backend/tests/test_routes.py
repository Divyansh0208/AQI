from datetime import date

from fastapi.testclient import TestClient

from app.main import app
from app.routers import tracker
from app.schemas import AirQuality, GeoResult
from app.services import openmeteo

TODAY = date(2026, 11, 29)


def test_health_ok():
    r = TestClient(app).get("/health")
    assert r.status_code == 200 and r.json() == {"ok": True}


def test_protected_routes_require_auth():
    client = TestClient(app)
    for method, path in [("get", "/api/profile"), ("get", "/api/tracker/summary"),
                         ("post", "/api/recommendations/generate")]:
        assert getattr(client, method)(path).status_code == 401


def test_air_current_validates_coordinates():
    r = TestClient(app).get("/api/air/current", params={"lat": 120, "lon": 0})
    assert r.status_code == 422


def test_geocode_requires_min_query_length():
    assert TestClient(app).get("/api/air/geocode", params={"q": "a"}).status_code == 422


def test_air_current_returns_data(monkeypatch):
    async def fake(lat, lon):
        return AirQuality(lat=lat, lon=lon, time="t", us_aqi=80, european_aqi=None, pm2_5=1.0,
                          pm10=None, carbon_monoxide=None, nitrogen_dioxide=None,
                          sulphur_dioxide=None, ozone=None, us_category="Moderate")
    monkeypatch.setattr(openmeteo, "current_air", fake)
    r = TestClient(app).get("/api/air/current", params={"lat": 27.6, "lon": 77.6})
    assert r.status_code == 200 and r.json()["us_category"] == "Moderate"


def test_geocode_returns_results(monkeypatch):
    async def fake(q, country=None):
        return [GeoResult(name="Mathura", lat=27.5, lon=77.6)]
    monkeypatch.setattr(openmeteo, "geocode", fake)
    r = TestClient(app).get("/api/air/geocode", params={"q": "Mathura"})
    assert r.json()[0]["name"] == "Mathura"


def test_log_rejects_far_date(make_client, monkeypatch):
    monkeypatch.setattr(tracker, "_server_today", lambda: TODAY)
    client, _ = make_client([])
    r = client.post("/api/tracker/log", json={
        "action_key": "k", "action_label": "l", "log_date": "2026-11-20"})
    assert r.status_code == 400


def test_log_accepts_today_and_upserts(make_client, monkeypatch):
    monkeypatch.setattr(tracker, "_server_today", lambda: TODAY)
    client, db = make_client([{"id": "1"}])
    r = client.post("/api/tracker/log", json={"action_key": "mask", "action_label": "Wear N95"})
    assert r.status_code == 201
    assert db.tables == ["tracker_logs"]
    assert any(name == "upsert" for name, _, _ in db.calls)


def test_summary_aggregates_logs(make_client, monkeypatch):
    monkeypatch.setattr(tracker, "_server_today", lambda: TODAY)
    rows = [
        {"log_date": "2026-11-29", "category": "routine", "est_pm25_avoided": 20, "est_co2_kg_saved": 1.5},
        {"log_date": "2026-11-28", "category": "indoor", "est_pm25_avoided": 40, "est_co2_kg_saved": 0.5},
        {"log_date": "2026-11-28", "category": None, "est_pm25_avoided": None, "est_co2_kg_saved": None},
    ]
    client, _ = make_client(rows)
    body = client.get("/api/tracker/summary").json()
    assert body["current_streak"] == 2 and body["longest_streak"] == 2
    assert body["total_actions"] == 3 and body["active_days"] == 2
    assert body["total_co2_kg_saved_est"] == 2.0
    assert body["avg_pm25_reduction_pct_est"] == 20.0
    assert body["by_category"] == {"routine": 1, "indoor": 1, "other": 1}
    assert len(body["last_30_days"]) == 30
    assert body["last_30_days"][-1] == {"date": "2026-11-29", "count": 1}


def test_summary_with_no_logs(make_client, monkeypatch):
    monkeypatch.setattr(tracker, "_server_today", lambda: TODAY)
    client, _ = make_client([])
    body = client.get("/api/tracker/summary").json()
    assert body["current_streak"] == 0 and body["avg_pm25_reduction_pct_est"] == 0


def test_get_profile_none_when_missing(make_client):
    client, _ = make_client([])
    assert client.get("/api/profile").json() is None


def test_update_unknown_member_is_404(make_client):
    client, _ = make_client([])
    r = client.put("/api/household/abc", json={"label": "X", "age_group": "adult"})
    assert r.status_code == 404


def test_member_rejects_bad_age_group(make_client):
    client, _ = make_client([])
    r = client.post("/api/household", json={"label": "X", "age_group": "teen"})
    assert r.status_code == 422


def test_generate_requires_profile_location(make_client):
    client, _ = make_client([{"user_id": "u1", "lat": None, "lon": None}])
    assert client.post("/api/recommendations/generate").status_code == 400


def test_generate_happy_path_saves_and_returns_plan(make_client, monkeypatch):
    from app.routers import recommendations
    from app.schemas import RecItem, RecPayload

    air = AirQuality(lat=1, lon=2, time="t", us_aqi=225, european_aqi=None, pm2_5=189.1, pm10=None,
                     carbon_monoxide=None, nitrogen_dioxide=None, sulphur_dioxide=None,
                     ozone=None, us_category="Very Unhealthy")
    payload = RecPayload(summary="Stay in.", items=[
        RecItem(key="k", action="a", health_impact="h", env_impact="e")])

    async def fake_air(lat, lon):
        return air

    async def fake_generate(a, profile, members):
        return payload

    monkeypatch.setattr(recommendations.openmeteo, "current_air", fake_air)
    monkeypatch.setattr(recommendations.groq_service, "generate", fake_generate)
    client, db = make_client(
        [{"user_id": "u1", "lat": 27.6, "lon": 77.6}],      # profiles
        [],                                                  # household_members
        [{"id": "r1", "created_at": "2026-11-29T10:00:00"}],  # recommendations insert
    )
    r = client.post("/api/recommendations/generate")
    assert r.status_code == 200
    body = r.json()
    assert body["id"] == "r1" and body["summary"] == "Stay in."
    assert body["air"]["us_aqi"] == 225
    assert db.tables == ["profiles", "household_members", "recommendations"]
