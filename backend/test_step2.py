import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))

from pydantic import ValidationError
from app.engines.schemas import ExtractedKnowledge

good = {
    "summary": "Checkout latency fixed with an index.",
    "key_decisions": ["Pool size 20"],
    "key_issues": ["Slow checkout queries"],
    "nodes": [
        {"id": "issue_slow", "label": "Slow queries", "type": "Issue"},
        {"id": "sol_index", "label": "B-tree index", "type": "Solution"},
    ],
    "edges": [
        {"source": "issue_slow", "target": "sol_index", "relation": "SOLVED_BY", "context": "Index removed the slow scan"}
    ],
}
k = ExtractedKnowledge.model_validate(good)
print("1. Valid data accepted:", len(k.nodes), "nodes,", len(k.edges), "edge")

bad = {**good, "edges": [{"source": "a", "target": "b", "relation": "FIXED_BY", "context": "x"}]}
try:
    ExtractedKnowledge.model_validate(bad)
    print("2. ERROR: bad relation was accepted")
except ValidationError as e:
    print("2. Bad relation rejected:", e.errors()[0]["msg"])

missing = {k: v for k, v in good.items() if k != "summary"}
try:
    ExtractedKnowledge.model_validate(missing)
    print("3. ERROR: missing field was accepted")
except ValidationError:
    print("3. Missing field rejected")

print("4. JSON schema keys:", list(ExtractedKnowledge.model_json_schema()["properties"].keys()))