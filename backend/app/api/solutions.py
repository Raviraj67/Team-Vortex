import json
from uuid import UUID, uuid4
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from app.api.auth import current_actor
from app.db.models import SolutionCreate, Verification
from app.db.session import get_db
from app.backend_adapter import propose_review

router = APIRouter(prefix="/api/solutions", tags=["solutions"])

async def admin_actor(actor=Depends(current_actor)):
    # The solutions table has no department/owner column, so reading and verifying
    # stay admin-only. Submitting is open to any signed-in employee (see create()).
    if not actor.admin:
        raise HTTPException(403, "Solutions require an admin on the current schema")
    return actor

async def run_review(db, solution_id):
    """Echo Improve: writes ONLY ai_proposed_fix; original_fix is never modified."""
    row = (await db.execute(text("""
        SELECT project_name, problem_description, original_fix FROM solutions WHERE id=:id AND status='pending'
    """), {"id": solution_id})).mappings().one_or_none()
    if row is None:
        raise HTTPException(404, "Pending solution not found")
    original = dict(row)
    await db.rollback()
    proposed = await propose_review(original["problem_description"], original["original_fix"], original["project_name"])
    async with db.begin():
        result = (await db.execute(text("""
            UPDATE solutions SET ai_proposed_fix=CAST(:proposal AS jsonb)
            WHERE id=:id AND status='pending' AND original_fix=:original RETURNING *
        """), {"id": solution_id, "proposal": json.dumps(proposed),
               "original": original["original_fix"]})).mappings().one_or_none()
        if result is None:
            raise HTTPException(409, "Solution changed while review was running")
        return dict(result)

@router.post("/", status_code=201)
async def create(body: SolutionCreate, actor=Depends(current_actor), db=Depends(get_db)):
    async with db.begin():
        row = (await db.execute(text("""
            INSERT INTO solutions(id,project_name,problem_description,original_fix,status)
            VALUES (:id,:project,:problem,:fix,'pending') RETURNING *
        """), dict(id=uuid4(), project=body.project_name, problem=body.problem_description,
                   fix=body.original_fix))).mappings().one()
        created = dict(row)
    # Original is committed first. If the AI provider is down, keep it and leave
    # ai_proposed_fix empty; an admin can retry via POST /{id}/review.
    try:
        return await run_review(db, created["id"])
    except HTTPException:
        return created

@router.get("/")
async def list_solutions(actor=Depends(admin_actor), db=Depends(get_db)):
    rows = await db.execute(text("SELECT * FROM solutions ORDER BY created_at DESC LIMIT 100"))
    return [dict(row) for row in rows.mappings()]

@router.patch("/{solution_id}/verify")
async def verify(solution_id: UUID, body: Verification, actor=Depends(admin_actor), db=Depends(get_db)):
    if body.status == "approved" and not (body.verified_fix or "").strip():
        raise HTTPException(422, "Approved solutions require verified fix text")
    async with db.begin():
        row = (await db.execute(text("""
            UPDATE solutions SET status=:status, verified_fix=:fix
            WHERE id=:id AND status='pending' RETURNING *
        """), dict(id=solution_id, status=body.status,
                   fix=body.verified_fix if body.status=="approved" else None))).mappings().one_or_none()
        if row is None:
            raise HTTPException(404, "Pending solution not found")
        return dict(row)

@router.post("/{solution_id}/review")
async def review(solution_id: UUID, actor=Depends(admin_actor), db=Depends(get_db)):
    return await run_review(db, solution_id)