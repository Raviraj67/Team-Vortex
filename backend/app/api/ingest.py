import asyncio
from datetime import date
import json
from pathlib import Path
from uuid import UUID, uuid4
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import text
from app.api.auth import current_actor, scope
from app.engines.enterprise_engine import DOCUMENT_ACCESS as ACCESS
from app.db.session import get_db
from app.engines.graph_engine import extract
from app.engines.memory_engine import MAX_BYTES, parse
from app.engines.providers import embed, embedding_id

router = APIRouter(prefix="/api/ingest", tags=["ingestion"])

@router.post("/", status_code=201)
async def ingest(file: UploadFile = File(...), project_name: str = Form(..., min_length=1, max_length=120),
                 source_date: date | None = Form(None), department: str | None = Form(None, max_length=60),
                 actor=Depends(current_actor), db=Depends(get_db)):
    project = project_name.strip()
    if not project:
        raise HTTPException(422, "Project name cannot be blank")
    dept = (department or "").strip() or actor.department
    if dept.lower() != actor.department.lower() and not actor.admin:
        raise HTTPException(403, "Only admins can upload outside their own department")
    filename = Path((file.filename or "upload.txt").replace(chr(92), "/")).name
    try:
        parts = await asyncio.to_thread(parse, filename, await file.read(MAX_BYTES+1))
    finally:
        await file.close()
    gate = asyncio.Semaphore(3)
    async def index_part(section, content):
        async with gate:
            vec = await embed(content)
            links = await extract(content)
        return section, content, vec, links
    indexed = await asyncio.gather(*(index_part(section, content) for section,content in parts))
    doc_id = uuid4()
    async with db.begin():
        await db.execute(text("""
            INSERT INTO documents(id,title,department,project_name,uploaded_by)
            VALUES (:id,:title,:dept,:project,:user)
        """), dict(id=doc_id, title=filename[:240], dept=dept, project=project, user=actor.id))
        for section, content, vector, links in indexed:
            chunk_id = uuid4()
            meta = {"section":section, "embedding_model":embedding_id(),
                    "source_date":source_date.isoformat() if source_date else None,
                    "graph_edges":[link.model_dump() for link in links]}
            await db.execute(text("""
                INSERT INTO document_chunks(id,document_id,content,embedding,metadata)
                VALUES (:id,:doc,:content,CAST(:vec AS vector),CAST(:meta AS jsonb))
            """), dict(id=chunk_id, doc=doc_id, content=content, vec=json.dumps(vector), meta=json.dumps(meta)))
    return {"document_id":doc_id, "chunks":len(indexed), "status":"indexed"}

@router.get("/documents")
async def documents(actor=Depends(current_actor), db=Depends(get_db)):
    rows = await db.execute(text(f"""
        SELECT id,title,project_name,department,created_at FROM documents d
        WHERE {ACCESS} ORDER BY created_at DESC LIMIT 100
    """), scope(actor))
    return [dict(x) for x in rows.mappings()]

@router.get("/documents/{document_id}/chunks/{chunk_id}")
async def show_chunk(document_id: UUID, chunk_id: UUID, actor=Depends(current_actor), db=Depends(get_db)):
    row = (await db.execute(text(f"""
        SELECT d.title, d.project_name, c.content, c.metadata->>'section' AS section
        FROM document_chunks c JOIN documents d ON c.document_id=d.id
        WHERE c.id=:chunk AND d.id=:doc AND {ACCESS}
    """), dict(**scope(actor), doc=document_id, chunk=chunk_id))).mappings().one_or_none()
    if row is None:
        raise HTTPException(404, "Source not found")
    return dict(row)