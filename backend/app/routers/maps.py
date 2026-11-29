import httpx
from fastapi import APIRouter, HTTPException, Response
from fastapi.responses import JSONResponse
from ..config import settings

router = APIRouter(tags=["maps"])

ALLOWED = {"US_AQI", "UAQI_RED_GREEN", "UAQI_INDIGO_PERSIAN", "PM25_INDIGO_PERSIAN", "IND_CPCB"}
QUOTA = {"error": {"status": "RESOURCE_EXHAUSTED", "message": "Google Maps Air Quality quota reached"}}


@router.get("/api/maps/config")
async def maps_config():
    return {"apiKey": settings.google_maps_api_key}


@router.get("/api/air/heatmap/{map_type}/{z}/{x}/{y}")
async def heatmap(map_type: str, z: int, x: int, y: int):
    key = settings.google_maps_api_key
    if not key:
        raise HTTPException(503, "Google Maps API key not configured")
    if map_type not in ALLOWED:
        raise HTTPException(400, "Unsupported heatmap type")
    if not (0 <= z <= 16) or not (0 <= x < (1 << z)) or not (0 <= y < (1 << z)):
        raise HTTPException(400, "Invalid tile coordinates")
    url = f"https://airquality.googleapis.com/v1/mapTypes/{map_type}/heatmapTiles/{z}/{x}/{y}"
    async with httpx.AsyncClient(timeout=10) as c:
        r = await c.get(url, params={"key": key}, headers={"X-Goog-Maps-Solution-ID": "gmp_mcp_codeassist_v1_aistudio"})
    if r.status_code == 429 or (not r.is_success and "RESOURCE_EXHAUSTED" in r.text):
        return JSONResponse(QUOTA, status_code=429)
    if not r.is_success:
        return Response(status_code=r.status_code)
    return Response(content=r.content, media_type="image/png", headers={"Cache-Control": "public, max-age=900"})