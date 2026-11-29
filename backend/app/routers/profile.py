from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from ..deps import AuthedUser, current_user
from ..schemas import ProfileIn, MemberIn

router = APIRouter(prefix="/api", tags=["profile"])

@router.get("/profile")
def get_profile(u: AuthedUser = Depends(current_user)):
    r = u.db.table("profiles").select("*").eq("user_id", u.id).execute()
    return r.data[0] if r.data else None

@router.put("/profile")
def put_profile(body: ProfileIn, u: AuthedUser = Depends(current_user)):
    row = {**body.model_dump(), "user_id": u.id,
           "updated_at": datetime.now(timezone.utc).isoformat()}
    return u.db.table("profiles").upsert(row).execute().data[0]

@router.get("/household")
def list_members(u: AuthedUser = Depends(current_user)):
    return u.db.table("household_members").select("*").eq("user_id", u.id).execute().data

@router.post("/household", status_code=201)
def add_member(body: MemberIn, u: AuthedUser = Depends(current_user)):
    return u.db.table("household_members").insert({**body.model_dump(), "user_id": u.id}).execute().data[0]

@router.put("/household/{member_id}")
def update_member(member_id: str, body: MemberIn, u: AuthedUser = Depends(current_user)):
    r = u.db.table("household_members").update(body.model_dump()).eq("id", member_id).eq("user_id", u.id).execute()
    if not r.data: raise HTTPException(404, "Member not found")
    return r.data[0]

@router.delete("/household/{member_id}", status_code=204)
def delete_member(member_id: str, u: AuthedUser = Depends(current_user)):
    u.db.table("household_members").delete().eq("id", member_id).eq("user_id", u.id).execute()
