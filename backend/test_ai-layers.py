"""LIVE test with your real API keys.  Run from backend/:  python test_ai_layer.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.engines import config
from app.engines import resilience_engine as res
from app.engines.orchestrator import EchoOrchestrator
from app.engines.schemas import UserContext

print("Gemini key loaded:", bool(config.GEMINI_API_KEY), "| Groq key loaded:", bool(config.GROQ_API_KEY))
print("Provider health:", res.check_health(force=True))

o = EchoOrchestrator()
eng = UserContext(user_id="t1", role="Employee", department="Engineering")

DOCS = [
    ("atlas_postmortem_march.md", "Project Atlas", "2025-03-14", """Post-Mortem: Checkout API Timeout (Project Atlas, March 2025).
Issue: Unindexed queries on orders.created_at caused 7s latency spikes during flash sales.
Fix: Added a B-tree index on orders(created_at) and enabled connection pooling.
Decision: Team Atlas standardized on connection pool max_size=20 for Postgres. Owner: Alex."""),
    ("rfc_04_pooling.md", "Project Atlas", "2025-06-02", """RFC-04: Database connection pooling.
This RFC supersedes the March decision. Pool max_size is now 50 because 20 starved the reporting jobs.
Owner: Priya. Status: approved."""),
]
for name, proj, date, text in DOCS:
    r = o.ingest(text, name, proj, department="Engineering", doc_date=date, user=eng)
    k = r["knowledge"]
    print(f"\n[ingest] {name}: provider={r['provider_used']} chunks={len(r['chunks'])} "
          f"nodes={len(k['nodes'])} edges={len(k['edges'])} extraction_failed={r['knowledge_extraction_failed']}")
    print("  summary:", k["summary"])

print("\n[ask] conflict-aware answer")
a = o.ask("What is the Postgres connection pool size?", user=eng)
print(" ", a["answer"], "| conflict:", a["has_conflict"], a["conflict_note"], "| provider:", a["provider_used"])
for c in a["citations"]:
    print("   cite:", c["doc_name"], "| verified:", c["verified"])

print("\n[guardrail]", o.ask("What was our Q4 2022 marketing budget in Tokyo?", user=eng)["answer"])

print("\n[echo improve]")
rv = o.review_fix("Customer queries take 8 seconds", "Added an index on customers.email", "8s -> 3s",
                  "PostgreSQL 16", project_name="Customer Management System", user=eng)
print("  scores:", rv["review"]["scores"], "|", rv["review"]["validation_status"])
print("  improvement:", rv["review"]["ai_proposed_improvement"])

print("\n[echo radar] scores for tuning DISCOVERY_THRESHOLD (now %.2f)" % config.DISCOVERY_THRESHOLD)
issue = "Billing service database queries are slow during peak traffic spikes"
from app.engines import discovery_engine
cands = discovery_engine.find_candidates(res.embed_query(issue), o.store.chunks)
for c in cands:
    print("   %.3f  %s" % (c["similarity"], c["doc_name"]))
alert = o.check_forgotten_knowledge(issue, "Billing Service", user=eng)
print("  alert:", alert["alert"] if alert else "suppressed by Relevance Gate")

print("\n[decision timeline]")
print(" ", o.analyze_decisions("connection pool size", user=eng)["current_position"])

print("\n[failover demo]")
o.toggle_failover_simulation(True)
print("  provider with primary 'down':", o.ask("Summarize the Atlas fix", user=eng)["provider_used"])
o.toggle_failover_simulation(False)
print("  status:", {k: v for k, v in res.get_resilience_status().items() if k != "recent_events"})