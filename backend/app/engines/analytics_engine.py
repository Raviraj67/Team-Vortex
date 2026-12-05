"""Analytics Engine: usage, knowledge gaps and recurring problems. In-memory; Member 2 can persist it."""
import re
import threading
import time
from collections import Counter
from typing import Dict, List

_lock = threading.Lock()
_queries: List[dict] = []
_issues: List[dict] = []
_STOP = {"the", "and", "for", "with", "that", "this", "from", "were", "was", "are", "has", "have", "into", "during"}


def _tok(text: str) -> set:
    return {w for w in re.findall(r"[a-z0-9]+", text.lower()) if len(w) > 3 and w not in _STOP}


def record_query(question: str, result: Dict, department: str = "General") -> None:
    with _lock:
        _queries.append({
            "time": time.time(),
            "question": question,
            "department": department,
            "answered": not result["answer"].startswith("Insufficient"),
            "conflict": bool(result.get("has_conflict")),
            "docs": [c["doc_name"] for c in result.get("citations", [])],
            "provider": result.get("provider_used", ""),
        })


def register_extraction(project_name: str, knowledge: Dict) -> None:
    with _lock:
        for issue in knowledge.get("key_issues", []):
            _issues.append({"issue": issue, "project": project_name, "tokens": _tok(issue)})


def recurring_issues(min_count: int = 2, similarity: float = 0.4) -> List[Dict]:
    """Greedy clustering of similar issue statements across projects."""
    clusters: List[Dict] = []
    with _lock:
        items = list(_issues)
    for it in items:
        for c in clusters:
            union = len(c["tokens"] | it["tokens"]) or 1
            if len(c["tokens"] & it["tokens"]) / union >= similarity:
                c["count"] += 1
                c["projects"].add(it["project"])
                c["tokens"] |= it["tokens"]
                break
        else:
            clusters.append({"issue": it["issue"], "count": 1, "projects": {it["project"]}, "tokens": set(it["tokens"])})
    out = [{"issue": c["issue"], "count": c["count"], "projects": sorted(c["projects"])} for c in clusters if c["count"] >= min_count]
    return sorted(out, key=lambda x: x["count"], reverse=True)


def summary() -> Dict:
    with _lock:
        qs = list(_queries)
    total = len(qs)
    cited = Counter(d for q in qs for d in q["docs"])
    return {
        "total_queries": total,
        "answered_rate": round(sum(q["answered"] for q in qs) / total, 2) if total else 0.0,
        "conflicts_flagged": sum(q["conflict"] for q in qs),
        "most_cited_documents": cited.most_common(5),
        "knowledge_gaps": [q["question"] for q in qs if not q["answered"]][-10:],
        "recurring_issues": recurring_issues(),
        "provider_usage": dict(Counter(q["provider"] for q in qs)),
    }