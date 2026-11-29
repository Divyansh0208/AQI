from fastapi import Header, HTTPException
from supabase import create_client, Client
from .config import settings

class AuthedUser:
    def __init__(self, user_id: str, db: Client):
        self.id, self.db = user_id, db

def current_user(authorization: str = Header(default="")) -> AuthedUser:
    """Validate Supabase JWT; return a client scoped to that user so RLS applies."""
    if not authorization.startswith("Bearer "):
        raise HTTPException(401, "Missing bearer token")
    token = authorization[7:]
    db = create_client(settings.supabase_url, settings.supabase_key)
    try:
        user = db.auth.get_user(token).user
    except Exception:
        raise HTTPException(401, "Invalid token")
    if not user:
        raise HTTPException(401, "Invalid token")
    db.postgrest.auth(token)
    return AuthedUser(user.id, db)
