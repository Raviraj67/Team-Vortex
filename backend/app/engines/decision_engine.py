"""Decision Intelligence Engine: decision timeline, supersession and conflict detection."""
from typing import Dict, List

from app.engines import graph_engine
from app.engines import resilience_engine as llm
from app.engines.schemas import DecisionAnalysis


def analyze_decisions(topic: str, chunks: List[Dict]) -> Dict:
    """Build a decision timeline for a topic and flag what supersedes/contradicts what."""
    if not chunks:
        return {"topic_summary": "Insufficient organizational memory", "decisions": [], "conflicts": [], "current_position": "unclear", "provider_used": "none"}

    chunks = chunks[:10]
    blocks = []
    for i, c in enumerate(chunks, 1):
        date = f" | Date: {c['doc_date']}" if c.get("doc_date") else ""
        blocks.append(f"[Source {i}] Document: {c['doc_name']} | Project: {c.get('project_name', 'General')}{date}\n{c['content']}")

    prompt = f"""
You are Project Echo's Decision Intelligence engine.
Topic: {topic}

From the sources below, list every explicit decision about this topic, in chronological order when dates
are available. For each decision give its source_id (the N in [Source N]), a date_hint (or "unknown"), and
a status: Active (still stands), Superseded (replaced by a later decision), Contradicted (conflicts with
another source), or Unclear. List conflicts where two sources disagree, with the source_ids involved.
State in current_position which decision currently stands. Use only the sources; do not invent anything.

SOURCES
{chr(10).join(blocks)}
"""
    try:
        out, provider = llm.generate_structured(prompt, DecisionAnalysis)
    except llm.AllProvidersFailed:
        return {"topic_summary": "AI providers unavailable", "decisions": [], "conflicts": [], "current_position": "unclear", "provider_used": "none"}

    def src(i: int) -> str:
        return chunks[i - 1]["doc_name"] if 1 <= i <= len(chunks) else "unknown"

    data = out.model_dump()
    for d in data["decisions"]:
        d["doc_name"] = src(d["source_id"])
    for c in data["conflicts"]:
        c["doc_names"] = [src(i) for i in c["source_ids"]]
    data["provider_used"] = provider
    return data


def graph_conflicts(edges: List[dict]) -> List[dict]:
    """Instant, LLM-free conflict trail from stored graph edges (for the Knowledge Graph UI)."""
    return graph_engine.conflict_edges(edges)