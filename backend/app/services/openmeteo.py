import httpx
from fastapi import HTTPException
from ..schemas import AirQuality, GeoResult

GEO = "https://geocoding-api.open-meteo.com/v1/search"
AQ = "https://air-quality-api.open-meteo.com/v1/air-quality"
FIELDS = "us_aqi,european_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone"

# Shared client reuses the TLS connection (handshakes were the flaky, slow part).
_client = httpx.AsyncClient(timeout=httpx.Timeout(10, connect=5))
ATTEMPTS = 3

async def _get(url: str, params: dict) -> httpx.Response:
    for i in range(ATTEMPTS):
        try:
            return await _client.get(url, params=params)
        except httpx.TransportError:
            if i == ATTEMPTS - 1:
                raise HTTPException(502, "Air-quality upstream unreachable")

def us_category(aqi: int | None) -> str:
    if aqi is None: return "Unknown"
    for cap, name in [(50, "Good"), (100, "Moderate"), (150, "Unhealthy for Sensitive Groups"),
                      (200, "Unhealthy"), (300, "Very Unhealthy")]:
        if aqi <= cap: return name
    return "Hazardous"

async def geocode(q: str, country: str | None = None) -> list[GeoResult]:
    params = {"name": q, "count": 6, "language": "en"}
    if country:
        params["countryCode"] = country.upper()
    r = await _get(GEO, params)
    if r.status_code != 200:
        raise HTTPException(502, "Geocoding upstream error")
    return [GeoResult(name=x["name"], country=x.get("country"), admin1=x.get("admin1"),
                      lat=x["latitude"], lon=x["longitude"]) for x in r.json().get("results", [])]

async def current_air(lat: float, lon: float) -> AirQuality:
    r = await _get(AQ, {"latitude": lat, "longitude": lon, "current": FIELDS})
    if r.status_code != 200:
        raise HTTPException(502, "Air-quality upstream error")
    cur = r.json().get("current")
    if not cur:
        raise HTTPException(502, "No live data returned")
    aqi = cur.get("us_aqi")
    return AirQuality(lat=lat, lon=lon, time=cur["time"], us_aqi=aqi,
        european_aqi=cur.get("european_aqi"), pm2_5=cur.get("pm2_5"), pm10=cur.get("pm10"),
        carbon_monoxide=cur.get("carbon_monoxide"), nitrogen_dioxide=cur.get("nitrogen_dioxide"),
        sulphur_dioxide=cur.get("sulphur_dioxide"), ozone=cur.get("ozone"),
        us_category=us_category(aqi))