from secrets import compare_digest
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import httpx
from app.config import settings

from app.engines.enterprise_engine import Actor, scope

bearer = HTTPBearer(auto_error=False)

async def current_actor(auth: HTTPAuthorizationCredentials | None = Depends(bearer)) -> Actor:
    if not auth:
        raise HTTPException(401, "Bearer token required")
    cfg = settings()
    if cfg.app_mode == "demo":
        if cfg.demo_token and compare_digest(auth.credentials.encode(), cfg.demo_token.encode()):
            return Actor("local-demo", "engineering", True)
        raise HTTPException(401, "Invalid demo token")
    if not (cfg.supabase_url and cfg.supabase_anon_key):
        raise HTTPException(503, "Authentication is not configured")
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            response = await client.get(cfg.supabase_url.rstrip("/") + "/auth/v1/user",
                headers={"apikey": cfg.supabase_anon_key, "Authorization": f"Bearer {auth.credentials}"})
    except httpx.RequestError:
        raise HTTPException(503, "Authentication temporarily unavailable") from None
    if response.status_code in (400, 401, 403):
        raise HTTPException(401, "Invalid or expired token")
    if response.status_code != 200:
        raise HTTPException(503, "Authentication temporarily unavailable")
    user = response.json()
    metadata = user.get("app_metadata") or {}
    dept = metadata.get("department")
    if not isinstance(dept, str) or not dept or not user.get("id"):
        raise HTTPException(403, "Department membership is required")
    return Actor(user["id"], dept, metadata.get("echo_role") == "admin")