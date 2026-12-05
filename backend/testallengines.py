"""One test for every engine. Run from backend/:  python test_all_engines.py
Prints PASS/FAIL per engine and never stops at the first failure."""
import sys
import traceback
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.engines import config
from app.engines import resilience_engine as res
from app.engines import discovery_engine
from app.engines.orchestrator import EchoOrchestrator
from app.engines.schemas import UserContext

o = EchoOrchestrator()
eng = UserContext(user_id="t1", role="Employee", department="Engineering")
hr = UserContext(user_id="t2", role="Employee", department="HR")
results = []
ctx = {}


def step(name):
    def deco(fn):
        try:
            note = fn() or ""
            results.append((name, True))
            print(f"PASS  {name}  {note}")
        except Exception as e:  # noqa: BLE001
            results.append((name, False))
            print(f"FAIL  {name}  -> {type(e).__name__}: {str(e)[:300]}")
            if "-v" in sys.argv:
                traceback.print_exc()
        return fn
    return deco


DOCS = [
    ("atlas_postmortem_march.md", "Project Atlas", "2025-03-14",
     "Post-Mortem: Checkout API Timeout (Project Atlas, March 2025).\n"
     "Issue: Unindexed queries on orders.created_at caused 7s latency spikes during flash sales.\n"
     "Fix: Added a B-tree index on orders(created_at) and enabled connection pooling.\n"
     "Decision: Team Atlas standardized on connection pool max_size=20 for Postgres. Owner: Alex."),
    ("rfc_04_pooling.md", "Project Atlas", "2025-06-02",
     "RFC-04: Database connection pooling.\n"
     "This RFC supersedes the March decision. Pool max_size is now 50 because 20 starved the reporting jobs.\n"
     "Owner: Priya. Status: approved."),
]


@step("1  Config: both API keys loaded")
def _():
    assert config.GEMINI_API_KEY, "GEMINI_API_KEY missing in backend/.env"
    assert config.GROQ_API_KEY, "GROQ_API_KEY missing in backend/.env"
    return f"({config.PRIMARY_MODEL} | {config.FALLBACK_MODEL})"


@step("2  Resilience: provider health check")
def _():
    h = res.check_health(force=True)
    assert h["gemini"]["status"] == "operational", h["gemini"]
    assert h["groq"]["status"] == "operational", h["groq"]
    return f"(gemini {h['gemini']['latency_ms']}ms, groq {h['groq']['latency_ms']}ms)"


@step("3  Embeddings: 768 dims, related > unrelated")
def _():
    a = res.embed_query("database queries are slow during traffic spikes")
    b = res.embed_documents(["slow SQL queries caused latency spikes under load"])[0]
    c = res.embed_documents(["the office picnic is scheduled for friday"])[0]
    assert len(a) == config.EMBEDDING_DIM, f"got {len(a)} dims"
    s1, s2 = res.cosine_similarity(a, b), res.cosine_similarity(a, c)
    assert s1 > s2, f"related {s1:.2f} not > unrelated {s2:.2f}"
    return f"(related {s1:.2f} vs unrelated {s2:.2f})"


@step("4  Memory + Graph engines: ingest two documents")
def _():
    for name, proj, date, text in DOCS:
        r = o.ingest(text, name, proj, department="Engineering", doc_date=date, user=eng)
        assert r["chunks"] and len(r["chunks"][0]["embedding"]) == config.EMBEDDING_DIM
        assert not r["knowledge_extraction_failed"], "knowledge extraction failed (LLM)"
        k = r["knowledge"]
        ids = {n["id"] for n in k["nodes"]}
        assert k["nodes"], "no graph nodes extracted"
        assert all(e["source"] in ids and e["target"] in ids for e in k["edges"]), "dangling edge"
    return f"({len(o.store.chunks)} chunks stored)"


@step("5  Retrieval engine: cited answer + verified quotes")
def _():
    r = o.ask("What caused the checkout API latency spikes?", user=eng)
    assert "Insufficient" not in r["answer"], r["answer"]
    assert r["citations"], "no citations"
    verified = sum(c["verified"] for c in r["citations"])
    assert verified >= 1, "no citation quote could be verified in the source text"
    return f"({verified}/{len(r['citations'])} quotes verified, via {r['provider_used']})"


@step("6  Retrieval engine: anti-hallucination guardrail")
def _():
    r = o.ask("What was our Q4 2022 marketing budget in Tokyo?", user=eng)
    assert r["answer"] == "Insufficient organizational memory" or r["confidence"] < 0.4, r["answer"]
    return f"(confidence {r['confidence']})"


@step("7  Decision engine: conflict between March decision and RFC-04")
def _():
    r = o.ask("What is the Postgres connection pool size?", user=eng)
    d = o.analyze_decisions("connection pool size", user=eng)
    assert d["decisions"], "no decisions found"
    flagged = r["has_conflict"] or bool(d["conflicts"]) or any(x["status"] != "Active" for x in d["decisions"])
    assert flagged, "supersession not detected"
    return f"(current position: {d['current_position'][:60]})"


@step("8  Review engine: Echo Improve 3-tier record")
def _():
    r = o.review_fix("Customer queries take 8 seconds", "Added an index on customers.email",
                     "8s -> 3s", "PostgreSQL 16", project_name="Customer Management System", user=eng)
    s = r["review"]["scores"]
    assert all(1 <= v <= 10 for v in s.values())
    assert r["review"]["validation_status"] == "Requires testing"
    assert r["three_tier_record"]["verified"]["status"] == "Not verified"
    return f"(scores {s})"


@step("9  Discovery engine: Echo Radar + relevance gate")
def _():
    issue = "Billing service database queries are slow during peak traffic spikes"
    cands = discovery_engine.find_candidates(res.embed_query(issue), o.store.chunks)
    scores = ", ".join(f"{c['similarity']:.2f}" for c in cands)
    alert = o.check_forgotten_knowledge(issue, "Billing Service", user=eng)
    same = o.check_forgotten_knowledge(issue, "Project Atlas", user=eng)
    assert same is None, "alert fired for the SAME project (gate broken)"
    status = f"ALERT -> {alert['alert']['matched_doc_name']}" if alert else "suppressed (tune DISCOVERY_THRESHOLD)"
    return f"(similarities: {scores} | {status})"


@step("10 Graph engine: react-force-graph payload")
def _():
    g = o.graph()
    assert g["nodes"] and "links" in g
    return f"({len(g['nodes'])} nodes, {len(g['links'])} links, {len(g['conflicts'])} conflict edges)"


@step("11 Enterprise engine: department isolation")
def _():
    r = o.ask("What caused the checkout API latency spikes?", user=hr)
    assert r["answer"] == "Insufficient organizational memory", "HR user could read Engineering docs!"
    assert o.analytics()  # also touches analytics
    from app.engines import enterprise_engine
    assert enterprise_engine.get_audit_log(5), "audit log empty"


@step("12 Analytics engine: summary")
def _():
    a = o.analytics()
    assert a["total_queries"] >= 3
    return f"({a['total_queries']} queries, answered rate {a['answered_rate']})"


@step("13 Resilience: failover to Groq when Gemini is 'down'")
def _():
    o.toggle_failover_simulation(True)
    try:
        r = o.ask("Summarize the Atlas fix", user=eng)
    finally:
        o.toggle_failover_simulation(False)
    assert r["provider_used"].startswith("groq"), f"used {r['provider_used']}"
    return f"(served by {r['provider_used']})"


passed = sum(ok for _, ok in results)
print(f"\n{passed}/{len(results)} checks passed")
failed = [n for n, ok in results if not ok]
if failed:
    print("Failed:", *failed, sep="\n  ")
    print("Re-run with  python test_all_engines.py -v  to see full tracebacks.")