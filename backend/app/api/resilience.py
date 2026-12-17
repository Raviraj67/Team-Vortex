import asyncio
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from app.api.auth import current_actor
from app.engines import resilience_engine

router = APIRouter(prefix="/api/resilience", tags=["resilience"])


class OutageToggle(BaseModel):
    enabled: bool


@router.get("/")
async def resilience_status(force: bool = False, actor=Depends(current_actor)):
    providers = await asyncio.to_thread(resilience_engine.check_health, force)
    return {
        "status": resilience_engine.get_resilience_status(),
        "providers": providers,
    }


@router.post("/simulate-outage")
async def toggle_outage(body: OutageToggle, actor=Depends(current_actor)):
    if not actor.admin:
        raise HTTPException(403, "Admin role required to toggle outage simulation")
    resilience_engine.set_simulate_outage(body.enabled)
    return {"simulate_primary_outage": body.enabled}
