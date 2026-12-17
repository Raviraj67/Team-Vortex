"""LIVE smoke test for the current AI engines. Run from backend/: python test_ai-layers.py"""
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.config import settings
from app.db.models import Answer
from app.engines import config, discovery_engine, providers, resilience_engine as res, review_engine


async def main():
    cfg = settings()
    print("Gemini key loaded:", bool(cfg.gemini_api_key), "| Groq key loaded:", bool(cfg.groq_api_key))
    print("Provider health:", res.check_health(force=True))

    vec = await providers.embed("database queries are slow during traffic spikes", query=True)
    print("Embedding dims:", len(vec))

    ans = await providers.structured(
        "Answer only from the provided excerpt.",
        "Excerpt [1]: Team Atlas raised Postgres pool max_size to 50 in RFC-04.\nQuestion: What is the pool max_size?",
        Answer,
    )
    print("Structured query claims:", [c.model_dump() for c in ans.claims])

    rv = review_engine.review_fix(
        "Customer queries take 8 seconds",
        "Added an index on customers.email",
        "8s -> 3s",
        "PostgreSQL 16",
        [],
        project_name="Customer Management System",
    ) if hasattr(review_engine, "review_fix") else review_engine.review_solution(
        "Customer queries take 8 seconds",
        "Added an index on customers.email",
        "8s -> 3s",
        "PostgreSQL 16",
        [],
        project_name="Customer Management System",
    )
    print("Echo Improve scores:", rv["review"]["scores"], "| provider:", rv["provider_used"])

    alert = discovery_engine.discover_forgotten_knowledge(
        "Billing service database queries are slow during peak traffic spikes",
        "Billing Service",
        [
            {
                "doc_name": "atlas_postmortem_march.md",
                "project_name": "Project Atlas",
                "content": "Unindexed queries on orders.created_at caused 7s latency spikes; fixed with a B-tree index.",
                "similarity": 0.88,
            }
        ],
        threshold=config.DISCOVERY_THRESHOLD,
    )
    print("Echo Radar alert:", alert["alert"]["matched_doc_name"] if alert else "suppressed")


if __name__ == "__main__":
    asyncio.run(main())
