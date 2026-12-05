"""Offline test: fakes the LLM + embeddings so you can verify the plumbing with NO API keys.
Run from backend/:  python test_offline.py
"""
import hashlib
import math
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.engines import resilience_engine as res
from app.engines import schemas as S
from app.engines.orchestrator import EchoOrchestrator


def fake_embed(texts, task_type="RETRIEVAL_DOCUMENT"):
    out = []
    for t in texts:
        v = [0.0] * 64
        for w in re.findall(r"[a-z0-9]+", t.lower()):
            v[int(hashlib.md5(w.encode()).hexdigest(), 16) % 64] += 1
        n = math.sqrt(sum(x * x for x in v)) or 1
        out.append([x / n for x in v])
    return out


def fake_generate(prompt, schema, **kw):
    if schema is S.ExtractedKnowledge:
        return S.ExtractedKnowledge(
            summary="Checkout latency fixed with an index.", key_decisions=["Pool size 20"],
            key_issues=["Slow checkout queries"],
            nodes=[S.GraphNode(id="Proj Atlas", label="Atlas", type="Project"),
                   S.GraphNode(id="issue_slow", label="Slow queries", type="Issue"),
                   S.GraphNode(id="sol_idx", label="B-tree index", type="Solution")],
            edges=[S.GraphEdge(source="issue_slow", target="sol_idx", relation="SOLVED_BY", context="index fixed it"),
                   S.GraphEdge(source="issue_slow", target="ghost", relation="AFFECTS", context="dangling")]), "fake"
    if schema is S.RAGLLMOutput:
        return S.RAGLLMOutput(answer="An unindexed created_at query caused it.",
                              citations=[S.LLMCitation(source_id=1, quote="Unindexed queries on orders.created_at"),
                                         S.LLMCitation(source_id=1, quote="made up quote"),
                                         S.LLMCitation(source_id=99, quote="bad id")],
                              has_conflict=False, conflict_note="", confidence=0.9), "fake"
    if schema is S.SolutionReviewLLM:
        return S.SolutionReviewLLM(original_assessment="ok", ai_proposed_improvement="check EXPLAIN",
                                   potential_benefits=["faster"], potential_risks=["write cost"], feasibility_notes="cheap",
                                   scores=S.SolutionScores(correctness=7, performance=6, maintainability=8, security=8),
                                   validation_status="Low risk - review recommended", related_source_ids=[1, 42]), "fake"
    if schema is S.DiscoveryLLMOutput:
        return S.DiscoveryLLMOutput(should_notify=True, relevance_score=0.9, matched_source_id=1,
                                    why_relevant="same slow query pattern", recommended_action="add index"), "fake"
    if schema is S.DecisionAnalysis:
        return S.DecisionAnalysis(topic_summary="t", decisions=[S.DecisionRecord(decision="pool 20", source_id=1, date_hint="2025", status="Active")],
                                  conflicts=[], current_position="pool 20"), "fake"
    raise AssertionError(schema)


res.embed_texts = fake_embed
res.embed_documents = lambda t: fake_embed(t)
res.embed_query = lambda t: fake_embed([t])[0]
res.generate_structured = fake_generate

DOC = """Post-Mortem: Checkout API Timeout (Project Atlas).
Issue: Unindexed queries on orders.created_at caused 7s latency spikes during flash sales.
Fix: Added a B-tree index on orders(created_at) and connection pooling.
Decision: standardize on pool max_size=20."""

from app.engines import config
config.DISCOVERY_THRESHOLD = 0.3  # fake embeddings score lower than real ones

o = EchoOrchestrator()
ing = o.ingest(DOC, "atlas_pm.md", "Project Atlas", department="Engineering")
assert ing["chunks"] and not ing["knowledge_extraction_failed"]
ids = {n["id"] for n in ing["knowledge"]["nodes"]}
assert "proj_atlas" in ids or any(n["type"] == "Project" for n in ing["knowledge"]["nodes"])
assert all(e["target"] != "ghost" for e in ing["knowledge"]["edges"]), "dangling edge kept"

eng = S.UserContext(user_id="u1", role="Employee", department="Engineering")
hr = S.UserContext(user_id="u2", role="Employee", department="HR")
r = o.ask("What caused checkout latency?", user=eng)
assert r["answer"] and len(r["citations"]) == 2, r
assert r["citations"][0]["verified"] is True and r["citations"][1]["verified"] is False
r2 = o.ask("What caused checkout latency?", user=hr)
assert r2["answer"] == "Insufficient organizational memory", "RBAC leak"

rv = o.review_fix("slow query", "added index", "8s->3s", "PostgreSQL", project_name="CMS", user=eng)
assert rv["review"]["validation_status"] == "Requires testing"
assert rv["three_tier_record"]["verified"]["status"] == "Not verified"

al = o.check_forgotten_knowledge("Slow queries unindexed orders created_at checkout latency spikes", "Billing", user=eng)
print("alert:", al and (al["alert"]["matched_doc_name"], al["alert"]["similarity"]))
assert al and al["alert"]["matched_project"] == "Project Atlas"
assert o.check_forgotten_knowledge("Slow queries unindexed orders created_at latency", "Project Atlas", user=eng) is None
assert o.check_forgotten_knowledge("Slow queries unindexed orders created_at latency", "Billing", dismissed_doc_names={"atlas_pm.md"}, user=eng) is None

g = o.graph()
assert g["nodes"] and g["links"]
print("decisions:", o.analyze_decisions("pool size", user=eng)["current_position"])
print("analytics:", o.analytics()["total_queries"], "queries")

# Degraded mode when every provider is down
def boom(*a, **k):
    raise res.AllProvidersFailed("down")
res.generate_structured = boom
d = o.ask("What caused checkout latency?", user=eng)
assert d.get("degraded") and d["citations"]
print("OFFLINE TESTS PASSED")