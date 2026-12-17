"""One live check for every backend engine. Run from backend/: python testallengines.py"""
import asyncio
import sys
import traceback
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.config import settings
from app.db.models import Answer
from app.engines import (
    analytics_engine,
    config,
    decision_engine,
    discovery_engine,
    enterprise_engine,
    graph_engine,
    memory_engine,
    providers,
    resilience_engine as res,
    retrieval_engine,
    review_engine,
)
from app.engines.schemas import UserContext

results = []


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
    (
        "atlas_postmortem_march.md",
        "Project Atlas",
        "2025-03-14",
        "Post-Mortem: Checkout API Timeout (Project Atlas, March 2025).\n"
        "Issue: Unindexed queries on orders.created_at caused 7s latency spikes during flash sales.\n"
        "Fix: Added a B-tree index on orders(created_at) and enabled connection pooling.\n"
        "Decision: Team Atlas standardized on connection pool max_size=20 for Postgres. Owner: Alex.",
    ),
    (
        "rfc_04_pooling.md",
        "Project Atlas",
        "2025-06-02",
        "RFC-04: Database connection pooling.\n"
        "This RFC supersedes the March decision. Pool max_size is now 50 because 20 starved the reporting jobs.\n"
        "Owner: Priya. Status: approved.",
    ),
]


@step("1  Config: API keys loaded")
def _():
    cfg = settings()
    assert cfg.gemini_api_key or config.GEMINI_API_KEY, "GEMINI_API_KEY missing"
    assert cfg.groq_api_key or config.GROQ_API_KEY, "GROQ_API_KEY missing"
    return f"({cfg.gemini_model} | {cfg.groq_model})"


@step("2  Resilience: provider health check")
def _():
    h = res.check_health(force=True)
    assert h["overall"] in ("healthy", "degraded"), h
    return f"(gemini={h['gemini']['status']}, groq={h['groq']['status']})"


@step("3  Embeddings: 768 dims, related > unrelated")
def _():
    async def run():
        a = await providers.embed("database queries are slow during traffic spikes", query=True)
        b = await providers.embed("slow SQL queries caused latency spikes under load")
        c = await providers.embed("the office picnic is scheduled for friday")
        return a, b, c

    a, b, c = asyncio.run(run())
    assert len(a) == providers.DIMENSIONS, f"got {len(a)} dims"
    s1, s2 = res.cosine_similarity(a, b), res.cosine_similarity(a, c)
    assert s1 > s2, f"related {s1:.2f} not > unrelated {s2:.2f}"
    return f"(related {s1:.2f} vs unrelated {s2:.2f})"


@step("4  Memory + Graph engines: parse & extract")
def _():
    chunks = memory_engine.parse("rfc_04_pooling.md", DOCS[1][3].encode("utf-8"))
    assert chunks, "no chunks parsed"
    links = asyncio.run(graph_engine.extract(DOCS[1][3]))
    return f"({len(chunks)} chunks, {len(links)} extracted links)"


@step("5  Retrieval + Providers: structured cited answer")
def _():
    rows = [
        {
            "document_id": "d1",
            "chunk_id": "c1",
            "title": DOCS[0][0],
            "section": "Post-Mortem",
            "source_date": DOCS[0][2],
            "content": DOCS[0][3],
            "similarity": 0.91,
        }
    ]
    claims = asyncio.run(retrieval_engine.answer("What caused the checkout API latency spikes?", rows))
    assert claims and claims[0]["citations"], "no cited claims"
    return f"({len(claims)} claims)"


@step("6  Decision engine: analyze decisions & conflict filter")
def _():
    chunks = [
        {"doc_name": name, "project_name": proj, "doc_date": dt, "content": txt}
        for name, proj, dt, txt in DOCS
    ]
    d = decision_engine.analyze_decisions("connection pool size", chunks)
    assert d["decisions"], f"no decisions found: {d}"
    filtered = decision_engine.graph_conflicts(
        [{"id": "e1", "relation": "SUPERSEDES"}, {"id": "e2", "relation": "SOLVED_BY"}]
    )
    assert len(filtered) == 1
    return f"(current position: {d['current_position'][:60]})"


@step("7  Review engine: Echo Improve 3-tier record")
def _():
    r = review_engine.review_solution(
        "Customer queries take 8 seconds",
        "Added an index on customers.email",
        "8s -> 3s",
        "PostgreSQL 16",
        [],
        project_name="Customer Management System",
    )
    s = r["review"]["scores"]
    assert all(1 <= v <= 10 for v in s.values())
    assert r["three_tier_record"]["verified"]["status"] == "Not verified"
    return f"(scores {s})"


@step("8  Discovery engine: Echo Radar + relevance gate")
def _():
    alert = discovery_engine.discover_forgotten_knowledge(
        "Billing service database queries are slow during peak traffic spikes",
        "Billing Service",
        [
            {
                "doc_name": DOCS[0][0],
                "project_name": DOCS[0][1],
                "content": DOCS[0][3],
                "similarity": 0.89,
            }
        ],
        threshold=config.DISCOVERY_THRESHOLD,
    )
    same = discovery_engine.discover_forgotten_knowledge(
        "Billing queries slow",
        "Project Atlas",
        [{"doc_name": DOCS[0][0], "project_name": "Project Atlas", "content": DOCS[0][3], "similarity": 0.95}],
        threshold=config.DISCOVERY_THRESHOLD,
    )
    assert same is None, "same-project alert should be suppressed"
    return f"(alert={alert['alert']['matched_doc_name'] if alert else 'suppressed'})"


@step("9  Enterprise + Analytics engines: RBAC & summary")
def _():
    eng = UserContext(user_id="t1", role="Employee", department="Engineering")
    hr = UserContext(user_id="t2", role="Employee", department="HR")
    items = [{"id": "1", "department": "Engineering", "content": "secret"}]
    assert len(enterprise_engine.filter_chunks(eng, items)) == 1
    assert len(enterprise_engine.filter_chunks(hr, items)) == 0
    analytics_engine.record_query(
        "What is the pool size?",
        {"answer": "50", "citations": [{"doc_name": "rfc_04_pooling.md"}]},
        department="Engineering",
    )
    assert analytics_engine.summary()["total_queries"] >= 1
    return "(RBAC + analytics OK)"


@step("10 Resilience: failover to Groq when Gemini is 'down'")
def _():
    res.set_simulate_outage(True)
    try:
        out, provider = res.generate_structured("Respond with claims citing [1]. Excerpt [1]: Pool size is 50.", Answer)
    finally:
        res.set_simulate_outage(False)
    assert provider.startswith("groq"), f"used {provider}"
    return f"(served by {provider})"


passed = sum(ok for _, ok in results)
print(f"\n{passed}/{len(results)} checks passed")
if passed != len(results):
    sys.exit(1)
