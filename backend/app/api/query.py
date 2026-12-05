from fastapi import APIRouter, Depends
from app.api.auth import current_actor
from app.db.models import Query
from app.db.session import get_db
from app.engines.orchestrator import grounded_answer
from app.engines.decision_engine import decision_links
from app.api.graph import load_edges

router = APIRouter(prefix="/api/query", tags=["query"])

@router.post("/")
async def query(body: Query, actor=Depends(current_actor), db=Depends(get_db)):
    claims, mode = await grounded_answer(db, actor, body.question, body.history)
    cited_ids = {source["chunk_id"] for claim in claims for source in claim["citations"]}
    edges = await load_edges(db, actor, list(cited_ids)) if cited_ids else []
    return {"answer": "\n".join(x["text"] for x in claims) or "Insufficient organizational memory",
            "claims": claims, "mode": mode, "decision_links": decision_links(edges)}