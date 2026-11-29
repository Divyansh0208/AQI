from fastapi import APIRouter, Depends, HTTPException
from fastapi.concurrency import run_in_threadpool
from ..deps import AuthedUser, current_user
from ..services import openmeteo, groq_service

router = APIRouter(prefix="/api/recommendations", tags=["recommendations"])

@router.post("/generate")
async def generate(u: AuthedUser = Depends(current_user)):
    prof = (await run_in_threadpool(lambda: u.db.table("profiles").select("*").eq("user_id", u.id).execute())).data
    if not prof or prof[0].get("lat") is None or prof[0].get("lon") is None:
        raise HTTPException(400, "Save a profile with a location first")
    prof = prof[0]
    members = (await run_in_threadpool(lambda: u.db.table("household_members").select("*").eq("user_id", u.id).execute())).data
    air = await openmeteo.current_air(prof["lat"], prof["lon"])
    payload = await groq_service.generate(air, prof, members)
    row = {"user_id": u.id, "aqi_us": air.us_aqi, "pm25": air.pm2_5, "payload": payload.model_dump()}
    saved = (await run_in_threadpool(lambda: u.db.table("recommendations").insert(row).execute())).data[0]
    return {"id": saved["id"], "created_at": saved["created_at"], "air": air, **payload.model_dump()}

@router.get("/latest")
def latest(u: AuthedUser = Depends(current_user)):
    r = u.db.table("recommendations").select("*").eq("user_id", u.id).order("created_at", desc=True).limit(1).execute()
    return r.data[0] if r.data else None

@router.get("/history")
def history(limit: int = 20, u: AuthedUser = Depends(current_user)):
    return u.db.table("recommendations").select("id,aqi_us,pm25,created_at,payload").eq("user_id", u.id)\
        .order("created_at", desc=True).limit(min(limit, 50)).execute().data
