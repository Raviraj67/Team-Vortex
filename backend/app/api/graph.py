from uuid import NAMESPACE_URL, uuid5
from fastapi import APIRouter, Depends
from sqlalchemy import bindparam, text
from app.api.auth import current_actor, scope
from app.db.session import get_db
from app.engines.enterprise_engine import DOCUMENT_ACCESS as ACCESS

router = APIRouter(prefix="/api/graph", tags=["graph"])

def graph_id(*parts):
    return uuid5(NAMESPACE_URL, "echo-graph:" + "|".join(str(p) for p in parts))

async def load_edges(db, actor, chunk_ids=None):
    where = "AND c.id IN :chunks" if chunk_ids else ""
    # The existing DB has no provenance column on graph_edges. Read source-linked
    # edges from chunk metadata so authorization always follows the source document.
    stmt = text(f"""
        SELECT edge->>'relation' AS relation,
               edge->>'source' AS source_name, edge->>'source_type' AS source_type,
               edge->>'target' AS target_name, edge->>'target_type' AS target_type,
               d.id AS document_id, c.id AS chunk_id, d.title, d.department,
               c.metadata->>'section' AS section
        FROM document_chunks c JOIN documents d ON d.id=c.document_id
        CROSS JOIN LATERAL jsonb_array_elements(
            CASE WHEN jsonb_typeof(c.metadata->'graph_edges')='array'
            THEN c.metadata->'graph_edges' ELSE '[]'::jsonb END
        ) AS extraction(edge)
        WHERE {ACCESS} {where}
        ORDER BY d.created_at DESC, c.id LIMIT 200
    """)
    params = scope(actor)
    if chunk_ids:
        stmt = stmt.bindparams(bindparam("chunks", expanding=True))
        params["chunks"] = chunk_ids
    result = []
    for row in (await db.execute(stmt, params)).mappings():
        r = dict(row)
        dep = r.pop("department")
        for role in ("source", "target"):
            r[role] = graph_id(dep, r[role+"_type"], r[role+"_name"])
        r["id"] = graph_id(r["chunk_id"], r["source"], r["target"], r["relation"])
        result.append(r)
    return list({r["id"]:r for r in result}.values())

@router.get("/")
async def graph(actor=Depends(current_actor), db=Depends(get_db)):
    edges = await load_edges(db, actor)
    nodes = {}
    for e in edges:
        for role in ("source", "target"):
            nodes[e[role]] = {"id": e[role], "name": e[role+"_name"], "type": e[role+"_type"]}
    return {"nodes": list(nodes.values()), "links": edges}