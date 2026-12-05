"""Retrieval Engine: hybrid ranking + source-grounded answers with citations."""
import re
from typing import Dict, List, Optional

from app.engines import resilience_engine as llm
from app.engines.schemas import RAGLLMOutput

INSUFFICIENT = "Insufficient organizational memory"
MAX_CONTEXT_CHUNKS = 8
_STOP = {"the", "a", "an", "and", "or", "of", "to", "in", "on", "for", "is", "was", "what", "which", "how", "why", "did", "do", "we", "our", "with", "that", "this", "it"}


def _tokens(text: str) -> set:
    return {w for w in re.findall(r"[a-z0-9_]+", text.lower()) if len(w) > 2 and w not in _STOP}


def keyword_score(query: str, text: str) -> float:
    q = _tokens(query)
    return len(q & _tokens(text)) / len(q) if q else 0.0


def hybrid_search(query: str, query_embedding: List[float], chunks: List[Dict], top_k: int = 6, alpha: float = 0.75) -> List[Dict]:
    """In-memory hybrid search (dense cosine + keyword overlap).
    Useful for tests and as a fallback if pgvector is unavailable.
    Each chunk needs 'content' and 'embedding'."""
    scored = []
    for c in chunks:
        dense = llm.cosine_similarity(query_embedding, c["embedding"])
        kw = keyword_score(query, c["content"])
        item = {k: v for k, v in c.items() if k != "embedding"}
        item.update(similarity=round(dense, 4), keyword_score=round(kw, 4), score=round(alpha * dense + (1 - alpha) * kw, 4))
        scored.append(item)
    return sorted(scored, key=lambda x: x["score"], reverse=True)[:top_k]


def _norm(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip().lower()


def _quote_supported(quote: str, content: str) -> bool:
    q = _norm(quote)
    return bool(q) and q in _norm(content)


def _insufficient() -> Dict:
    return {"answer": INSUFFICIENT, "citations": [], "has_conflict": False, "conflict_note": "", "confidence": 0.0, "provider_used": "none"}


def _degraded(chunks: List[Dict]) -> Dict:
    """Both LLMs are down: still return the best stored passages, no generation."""
    top = chunks[:3]
    return {
        "answer": "AI providers are temporarily unavailable. Showing the most relevant stored passages instead.",
        "citations": [
            {"doc_name": c["doc_name"], "project_name": c.get("project_name", "General"), "quote": c["content"][:240], "verified": True}
            for c in top
        ],
        "has_conflict": False,
        "conflict_note": "",
        "confidence": 0.0,
        "provider_used": "degraded-keyword-mode",
        "degraded": True,
    }


def answer_question(question: str, retrieved_chunks: List[Dict], chat_history: Optional[List[Dict]] = None) -> Dict:
    """retrieved_chunks: [{"doc_name","project_name","content", optional "doc_date"}], best first."""
    if not retrieved_chunks:
        return _insufficient()

    chunks = retrieved_chunks[:MAX_CONTEXT_CHUNKS]
    blocks = []
    for i, c in enumerate(chunks, 1):
        date = f" | Date: {c['doc_date']}" if c.get("doc_date") else ""
        blocks.append(f"[Source {i}] Document: {c['doc_name']} | Project: {c.get('project_name', 'General')}{date}\n{c['content']}")
    context = "\n\n".join(blocks)
    history = "\n".join(f"{m['role'].upper()}: {m['content']}" for m in (chat_history or [])[-6:]) or "None"

    prompt = f"""
You are Project Echo's Retrieval and Decision Intelligence engine.
Answer the QUESTION using ONLY the ORGANIZATIONAL MEMORY below.

RULES
1. If the memory does not contain enough information, set answer to exactly "{INSUFFICIENT}",
   citations to an empty list, and confidence to 0.0.
2. Never invent facts, names, dates or numbers that are not in the memory.
3. For every claim add a citation: source_id is the N from "[Source N]" and quote is a SHORT
   exact phrase copied from that source.
4. If sources contradict each other, or a newer source overrides an older decision, set
   has_conflict=true and explain which source overrides which in conflict_note. Otherwise
   has_conflict=false and conflict_note="".
5. confidence: 0.0-1.0 based on how directly the memory answers the question.

RECENT CONVERSATION
{history}

ORGANIZATIONAL MEMORY
{context}

QUESTION
{question}
"""
    try:
        out, provider = llm.generate_structured(prompt, RAGLLMOutput)
    except llm.AllProvidersFailed:
        return _degraded(chunks)

    if INSUFFICIENT.lower() in out.answer.lower():
        res = _insufficient()
        res["provider_used"] = provider
        return res

    citations, seen = [], set()
    for c in out.citations:
        if 1 <= c.source_id <= len(chunks) and (c.source_id, c.quote) not in seen:
            seen.add((c.source_id, c.quote))
            src = chunks[c.source_id - 1]
            citations.append({
                "doc_name": src["doc_name"],
                "project_name": src.get("project_name", "General"),
                "quote": c.quote,
                "verified": _quote_supported(c.quote, src["content"]),  # anti-hallucination check
            })

    return {
        "answer": out.answer,
        "citations": citations,
        "has_conflict": out.has_conflict,
        "conflict_note": out.conflict_note if out.has_conflict else "",
        "confidence": out.confidence,
        "provider_used": provider,
    }