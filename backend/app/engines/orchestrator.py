"""Coordinate grounded answers with an extractive fallback for generation outages."""
from fastapi import HTTPException
from app.config import settings
from app.engines.retrieval_engine import answer, extractive_answer, search

async def grounded_answer(db, actor, question, history=()):
    # Follow-ups ("what about its cost?") retrieve better when the last user turn is included.
    last_user = next((t.content for t in reversed(history) if t.role == "user"), "")
    rows = await search(db, actor, f"{last_user}\n{question}".strip())
    try:
        claims = await answer(question, rows, history)
        mode = "extractive_demo" if settings().app_mode == "demo" else "grounded_generation"
    except HTTPException as error:
        if error.status_code not in (502, 503):
            raise
        claims, mode = extractive_answer(rows), "extractive_fallback"
    return claims, mode