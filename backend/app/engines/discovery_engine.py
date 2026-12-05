"""Discovery Engine (Echo Radar): forgotten-knowledge alerts behind a Relevance Gate.

Gate 1 (vector):  cosine similarity >= threshold
Gate 2 (scope):   different project than the current work
Gate 3 (memory):  not a document the user already dismissed
Gate 4 (LLM):     must be a clear, actionable connection
"""
import logging
from typing import Dict, List, Optional, Set

from app.engines import config
from app.engines import resilience_engine as llm
from app.engines.schemas import DiscoveryLLMOutput

log = logging.getLogger("echo.discovery")


def find_candidates(query_embedding: List[float], chunks: List[Dict]) -> List[Dict]:
    """Score stored chunks against the new work item. Best chunk per document, highest first."""
    best: Dict[str, Dict] = {}
    for c in chunks:
        sim = llm.cosine_similarity(query_embedding, c["embedding"])
        key = c["doc_name"]
        if key not in best or sim > best[key]["similarity"]:
            item = {k: v for k, v in c.items() if k != "embedding"}
            item["similarity"] = round(sim, 4)
            best[key] = item
    return sorted(best.values(), key=lambda x: x["similarity"], reverse=True)


def discover_forgotten_knowledge(
    current_activity_text: str,
    current_project: str,
    candidate_matches: List[Dict],
    dismissed_doc_names: Optional[Set[str]] = None,
    threshold: Optional[float] = None,
) -> Optional[Dict]:
    """candidate_matches: [{"doc_name","project_name","content","similarity"}].
    Returns {"alert": {...}, "provider_used": str} or None if the gate suppresses it."""
    threshold = config.DISCOVERY_THRESHOLD if threshold is None else threshold
    dismissed = {d.lower() for d in (dismissed_doc_names or set())}

    eligible = [
        m for m in candidate_matches
        if m.get("similarity", 0.0) >= threshold
        and m["doc_name"].lower() not in dismissed
        and m.get("project_name", "").strip().lower() != current_project.strip().lower()
    ]
    if not eligible:
        log.info("Relevance gate: no candidate passed (threshold=%.2f)", threshold)
        return None
    eligible = eligible[:3]

    blocks = "\n\n".join(
        f"[Source {i}] Document: {m['doc_name']} | Project: {m.get('project_name', 'Archive')} | Similarity: {m['similarity']:.2f}\n{m['content']}"
        for i, m in enumerate(eligible, 1)
    )
    prompt = f"""
You are Project Echo's Discovery Engine (Forgotten Knowledge).
An employee is working on project "{current_project}":
"{current_activity_text}"

Historical records from OTHER projects:
{blocks}

Decide whether surfacing ONE of these records would genuinely help right now.
Set should_notify=true ONLY if there is a clear, actionable connection (an earlier fix for the same kind of
problem, a relevant past decision, a known pitfall). If it is merely topically similar, set should_notify=false.
matched_source_id is the N of the best [Source N]. relevance_score is your 0-1 confidence it is useful.
why_relevant explains the link in 1-2 sentences; recommended_action says what the employee should do next.
Do not invent details that are not in the records.
"""
    try:
        d, provider = llm.generate_structured(prompt, DiscoveryLLMOutput)
    except llm.AllProvidersFailed:
        return None  # stay quiet during outages rather than send an unvetted alert

    if not d.should_notify or not (1 <= d.matched_source_id <= len(eligible)):
        return None

    m = eligible[d.matched_source_id - 1]
    return {
        "alert": {
            "should_notify": True,
            "relevance_score": d.relevance_score,
            "similarity": m["similarity"],
            "matched_doc_name": m["doc_name"],
            "matched_project": m.get("project_name", "Archive"),
            "historical_snippet": m["content"][:400],
            "why_relevant": d.why_relevant,
            "recommended_action": d.recommended_action,
        },
        "provider_used": provider,
    }