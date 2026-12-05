"""API-side contracts; Member 1's engine implementations remain unchanged."""
import asyncio
from dataclasses import dataclass
from time import perf_counter

from fastapi import HTTPException
from sqlalchemy import text
from app.config import settings

@dataclass(frozen=True)
class Actor:
    id: str
    department: str
    admin: bool = False

def scope(actor: Actor) -> dict:
    return {"department": actor.department, "is_admin": actor.admin}

DOCUMENT_ACCESS = "(:is_admin OR d.department = :department OR d.department = 'global')"

async def check_database(engine):
    if engine is None:
        return {"status": "degraded", "database": "not_configured"}
    started = perf_counter()
    async def ping():
        async with engine.connect() as connection:
            await connection.execute(text("SELECT 1"))
    try:
        await asyncio.wait_for(ping(), timeout=5)
    except Exception:
        return {"status": "degraded", "database": "unavailable"}
    return {"status": "healthy", "database": "operational",
            "database_ms": round((perf_counter()-started)*1000, 1)}

async def overview(db, actor):
    # Member 1's in-memory summary is global; this endpoint needs per-user filtering.
    result = await db.execute(text(f"""
        SELECT count(DISTINCT d.id) AS documents,
               count(DISTINCT d.project_name) AS projects, count(c.id) AS chunks
        FROM documents d LEFT JOIN document_chunks c ON c.document_id=d.id
        WHERE {DOCUMENT_ACCESS}
    """), scope(actor))
    return dict(result.mappings().one())

def decision_links(edges):
    # Only show decision links with a concrete source from the cited chunks.
    return list({e["id"]: e for e in edges if e["relation"] in ("SUPERSEDES", "CONTRADICTS")}.values())

async def find_alert(db, actor, project, context):
    from app.engines.retrieval_engine import citation, search
    rows = await search(db, actor, context, project)
    if not rows:
        return None
    reason = "Similar context from an earlier document in another project."
    extra = {}
    if settings().app_mode == "demo":
        row = next((r for r in rows if float(r["similarity"]) >= settings().radar_threshold), None)
        if row is None:
            return None
    else:
        from app.engines.discovery_engine import discover_forgotten_knowledge
        by_name = {f"{r['title']} [{r['chunk_id']}]": r for r in rows}
        candidates = [{"doc_name": key, "project_name": r["project_name"],
                       "content": r["content"], "similarity": float(r["similarity"])}
                      for key, r in by_name.items()]
        result = await asyncio.to_thread(discover_forgotten_knowledge, context, project, candidates)
        alert = (result or {}).get("alert") or {}
        row = by_name.get(alert.get("matched_doc_name"))
        if row is None or not alert.get("should_notify"):
            return None
        reason = alert.get("why_relevant") or reason
        extra = {"recommended_action": alert.get("recommended_action"),
                 "provider_used": result.get("provider_used")}
    return {"alert_key": row["chunk_id"], "project_name": row["project_name"],
            "source": citation(row), "excerpt": row["content"][:700], "reason": reason,
            "similarity": round(float(row["similarity"]), 4), **extra}

async def propose_review(problem, fix, project="Unknown"):
    if settings().app_mode == "demo":
        return {"mode": "demo", "suggested_fix": fix,
                "rationale": "Checklist only; no automated scoring or verification.",
                "tests_to_run": ["Verify the original failure and check regressions."]}
    from app.engines.review_engine import review_solution
    from app.engines.resilience_engine import AllProvidersFailed
    try:
        result = await asyncio.to_thread(review_solution, problem, fix,
            "No verified runtime result supplied.", "", [], project_name=project)
    except (AllProvidersFailed, ImportError):
        raise HTTPException(503, "Review provider is unavailable") from None
    review = result.get("review", {})
    if not review.get("ai_proposed_improvement"):
        raise HTTPException(502, "Review provider returned no proposal")
    return {"mode": "ai_proposed", **result,
            "suggested_fix": review["ai_proposed_improvement"],
            "rationale": review.get("original_assessment", ""),
            **(review.get("scores") or {})}

async def grounded_answer(db, actor, question, history=()):
    from app.engines.retrieval_engine import answer, citation, search
    last_user = next((t.content for t in reversed(history) if t.role == "user"), "")
    rows = await search(db, actor, f"{last_user}\n{question}".strip())
    def excerpts():
        return [{"text": row["content"][:600], "citations": [citation(row)]}
                for row in [r for r in rows if float(r["similarity"]) >= 0.2][:2]]
    if settings().app_mode == "demo":
        return excerpts(), "extractive_demo"
    try:
        return await answer(question, rows, history), "grounded_generation"
    except HTTPException as error:
        if error.status_code not in (502, 503):
            raise
        return excerpts(), "extractive_fallback"
