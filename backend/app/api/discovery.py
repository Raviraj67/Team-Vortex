from uuid import NAMESPACE_URL, uuid5
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from app.api.auth import current_actor, scope
from app.db.models import Feedback, RadarCheck
from app.db.session import get_db
from app.engines.enterprise_engine import DOCUMENT_ACCESS as ACCESS
from app.engines.discovery_engine import find_alert

router = APIRouter(prefix="/api/discovery", tags=["discovery"])

@router.post("/check")
async def check(body: RadarCheck, actor=Depends(current_actor), db=Depends(get_db)):
    project = body.project_name.strip()
    if not project:
        raise HTTPException(422, "Project name cannot be blank")
    return {"alert": await find_alert(db, actor, project, body.context)}

@router.post("/feedback")
async def feedback(body: Feedback, actor=Depends(current_actor), db=Depends(get_db)):
    async with db.begin():
        available = await db.scalar(text(f"""
            SELECT c.id FROM document_chunks c JOIN documents d ON d.id=c.document_id
            WHERE c.id=:chunk AND {ACCESS}
        """), dict(**scope(actor), chunk=body.alert_key))
        if available is None:
            raise HTTPException(404, "Source not found")
        key = f"{actor.id}:{body.alert_key}"
        await db.execute(text("""
            INSERT INTO discovery_feedback(id,alert_key,is_helpful,created_at)
            VALUES (:id,:key,:helpful,now()) ON CONFLICT(id)
            DO UPDATE SET is_helpful=EXCLUDED.is_helpful,created_at=now()
        """), dict(id=uuid5(NAMESPACE_URL, "echo-feedback:"+key),key=key,helpful=body.is_helpful))
    return {"saved":True}