from pydantic import BaseModel

class GeoResult(BaseModel):
    name: str
    country: str | None = None
    admin1: str | None = None
    lat: float
    lon: float

class AirQuality(BaseModel):
    lat: float
    lon: float
    time: str
    us_aqi: int | None
    european_aqi: int | None
    pm2_5: float | None
    pm10: float | None
    carbon_monoxide: float | None
    nitrogen_dioxide: float | None
    sulphur_dioxide: float | None
    ozone: float | None
    us_category: str

from typing import Literal

class ProfileIn(BaseModel):
    display_name: str | None = None
    city: str | None = None
    lat: float | None = None
    lon: float | None = None
    commute_mode: str | None = None
    lifestyle: list[str] = []
    sensitivities: list[str] = []

class MemberIn(BaseModel):
    label: str
    age_group: Literal["infant", "child", "adult", "senior"]
    sensitivities: list[str] = []

from pydantic import Field

class RecItem(BaseModel):
    key: str
    action: str
    category: Literal["routine", "indoor", "travel", "diet", "other"] = "other"
    health_impact: str
    env_impact: str
    est_pm25_reduction_pct: float = Field(default=0, ge=0, le=100)
    est_co2_kg_saved: float = Field(default=0, ge=0, le=50)

class RecPayload(BaseModel):
    summary: str
    items: list[RecItem]

from datetime import date

class LogIn(BaseModel):
    action_key: str = Field(min_length=1, max_length=80)
    action_label: str = Field(min_length=1, max_length=300)
    category: str | None = None
    est_pm25_reduction_pct: float = Field(default=0, ge=0, le=100)
    est_co2_kg_saved: float = Field(default=0, ge=0, le=50)
    rec_id: str | None = None
    log_date: date | None = None
