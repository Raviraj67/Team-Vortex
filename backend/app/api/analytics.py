from fastapi import APIRouter, Depends
from app.api.auth import current_actor
from app.db.session import get_db
from app.engines.analytics_engine import overview

router = APIRouter(prefix="/api/analytics", tags=["analytics"])

@router.get("/")
async def analytics(actor=Depends(current_actor), db=Depends(get_db)):
    return await overview(db, actor)