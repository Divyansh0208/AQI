from collections import Counter
from datetime import date, datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException
from ..deps import AuthedUser, current_user
from ..schemas import LogIn
from ..services.streaks import compute_streaks

router = APIRouter(prefix="/api/tracker", tags=["tracker"])

def _server_today() -> date:
    return datetime.now(timezone.utc).date()

@router.post("/log", status_code=201)
def log_action(body: LogIn, u: AuthedUser = Depends(current_user)):
    d = body.log_date or _server_today()
    if abs((d - _server_today()).days) > 1:  # allow client timezone offset only
        raise HTTPException(400, "log_date must be today (your local date)")
    row = {"user_id": u.id, "log_date": d.isoformat(), "action_key": body.action_key,
           "action_label": body.action_label, "category": body.category,
           "est_pm25_avoided": body.est_pm25_reduction_pct,  # stored as % exposure reduction (estimate)
           "est_co2_kg_saved": body.est_co2_kg_saved, "rec_id": body.rec_id}
    return u.db.table("tracker_logs").upsert(row, on_conflict="user_id,log_date,action_key").execute().data[0]

@router.delete("/log/{log_id}", status_code=204)
def undo(log_id: str, u: AuthedUser = Depends(current_user)):
    u.db.table("tracker_logs").delete().eq("id", log_id).eq("user_id", u.id).execute()

@router.get("/today")
def today(day: date | None = None, u: AuthedUser = Depends(current_user)):
    d = (day or _server_today()).isoformat()
    return u.db.table("tracker_logs").select("*").eq("user_id", u.id).eq("log_date", d).execute().data

@router.get("/summary")
def summary(today: date | None = None, u: AuthedUser = Depends(current_user)):
    t = today or _server_today()
    rows = u.db.table("tracker_logs").select("log_date,category,est_pm25_avoided,est_co2_kg_saved") \
        .eq("user_id", u.id).limit(5000).execute().data
    dates = [date.fromisoformat(r["log_date"]) for r in rows]
    cur, best = compute_streaks(dates, t)
    per_day = Counter(dates)
    n = len(rows)
    return {
        "current_streak": cur, "longest_streak": best,
        "total_actions": n, "active_days": len(per_day),
        "total_co2_kg_saved_est": round(sum(r["est_co2_kg_saved"] or 0 for r in rows), 2),
        "avg_pm25_reduction_pct_est": round(sum(r["est_pm25_avoided"] or 0 for r in rows) / n, 1) if n else 0,
        "by_category": dict(Counter(r["category"] or "other" for r in rows)),
        "last_30_days": [{"date": (t - timedelta(days=i)).isoformat(), "count": per_day.get(t - timedelta(days=i), 0)}
                         for i in range(29, -1, -1)],
        "note": "Impact figures are model estimates, not measurements.",
    }


@router.get("/history")
def history(days: int = 60, u: AuthedUser = Depends(current_user)):
    since = (_server_today() - timedelta(days=min(max(days, 1), 365))).isoformat()
    return (
        u.db.table("tracker_logs")
        .select("id,log_date,action_label,category,est_pm25_avoided,est_co2_kg_saved")
        .eq("user_id", u.id).gte("log_date", since)
        .order("log_date", desc=True).limit(500).execute().data
    )