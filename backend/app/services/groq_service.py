import json
from fastapi import HTTPException
from groq import AsyncGroq
from pydantic import ValidationError
from ..config import settings
from ..schemas import AirQuality, RecPayload

SYSTEM = """You are an urban air-quality health advisor. Return ONLY a JSON object:
{"summary": str, "items": [{"key": str, "action": str, "category": "routine|indoor|travel|diet|other",
 "health_impact": str, "env_impact": str, "est_pm25_reduction_pct": number 0-100, "est_co2_kg_saved": number 0-50}]}
Rules:
- 5 to 6 items, ranked by impact for THIS household at THIS AQI.
- Use only the AQI/pollutant values provided. Do not invent readings.
- Every item must explain its direct health impact (name who in the household benefits) and its environmental impact.
- Cover low-emission routines, indoor air hacks and sustainable alternatives; respect the commute and lifestyle given.
- Give extra care for infants, seniors and listed sensitivities.
- No diagnoses, no medication advice. If AQI is high, say when to see a doctor in general terms only.
- est_* values are rough estimates; keep them conservative.
- "key" is a short snake_case slug."""

async def generate(air: AirQuality, profile: dict, members: list[dict]) -> RecPayload:
    if not settings.groq_api_key:
        raise HTTPException(503, "GROQ_API_KEY not set")
    ctx = {
        "city": profile.get("city"),
        "air": air.model_dump(include={"us_aqi", "us_category", "european_aqi", "pm2_5", "pm10",
                                       "nitrogen_dioxide", "ozone", "sulphur_dioxide", "carbon_monoxide", "time"}),
        "commute_mode": profile.get("commute_mode"),
        "lifestyle": profile.get("lifestyle"),
        "household_sensitivities": profile.get("sensitivities"),
        "members": [{"label": m["label"], "age_group": m["age_group"], "sensitivities": m.get("sensitivities")} for m in members],
    }
    client = AsyncGroq(api_key=settings.groq_api_key)
    try:
        r = await client.chat.completions.create(
            model=settings.groq_model, temperature=0.4,
            response_format={"type": "json_object"},
            messages=[{"role": "system", "content": SYSTEM},
                      {"role": "user", "content": json.dumps(ctx)}])
        return RecPayload.model_validate_json(r.choices[0].message.content)
    except (ValidationError, json.JSONDecodeError):
        raise HTTPException(502, "Model returned invalid JSON, retry")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(502, f"Groq error: {type(e).__name__}")
