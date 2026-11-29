from fastapi import APIRouter, Query
from ..schemas import AirQuality, GeoResult
from ..services import openmeteo

router = APIRouter(prefix="/api/air", tags=["air"])

@router.get("/geocode", response_model=list[GeoResult])
async def geocode(q: str = Query(min_length=2), country: str | None = Query(default=None, min_length=2, max_length=2)):
    return await openmeteo.geocode(q, country)

@router.get("/current", response_model=AirQuality)
async def current(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180)):
    return await openmeteo.current_air(lat, lon)
