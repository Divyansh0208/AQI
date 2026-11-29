from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .config import settings
from .routers import air, maps, profile, recommendations, tracker

app = FastAPI(title="Urban Air Quality Assistant")
app.add_middleware(CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",")],
    allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
app.include_router(air.router)
app.include_router(maps.router)
app.include_router(profile.router)
app.include_router(recommendations.router)
app.include_router(tracker.router)

@app.get("/health")
async def health(): return {"ok": True}