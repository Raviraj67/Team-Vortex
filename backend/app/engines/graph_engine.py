"""Knowledge Graph Engine: normalise, merge, traverse, and shape graph data.
Pure Python - no LLM calls, so it keeps working even in an AI outage."""
import re
from collections import defaultdict, deque
from typing import Dict, List, Set

from app.engines.schemas import ExtractedKnowledge, GraphEdge, GraphNode


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_") or "unknown"


def normalize_knowledge(k: ExtractedKnowledge, project_name: str) -> ExtractedKnowledge:
    """Clean ids, dedupe nodes/edges, guarantee a Project node, drop dangling edges."""
    id_map: Dict[str, str] = {}
    nodes: Dict[str, GraphNode] = {}
    for n in k.nodes:
        new_id = slugify(n.id)
        id_map[n.id] = new_id
        id_map[new_id] = new_id
        nodes.setdefault(new_id, GraphNode(id=new_id, label=n.label.strip() or new_id, type=n.type))

    if not any(n.type == "Project" for n in nodes.values()):
        pid = f"proj_{slugify(project_name)}"
        nodes[pid] = GraphNode(id=pid, label=project_name, type="Project")

    edges: Dict[tuple, GraphEdge] = {}
    for e in k.edges:
        s, t = id_map.get(e.source, slugify(e.source)), id_map.get(e.target, slugify(e.target))
        if s in nodes and t in nodes and s != t:
            edges.setdefault((s, t, e.relation), GraphEdge(source=s, target=t, relation=e.relation, context=e.context))

    return ExtractedKnowledge(
        summary=k.summary,
        key_decisions=k.key_decisions,
        key_issues=k.key_issues,
        nodes=list(nodes.values()),
        edges=list(edges.values()),
    )


def merge_graphs(graphs: List[dict]) -> Dict[str, list]:
    """graphs: list of {"nodes": [...], "edges": [...]} (dicts). Returns one deduped graph."""
    nodes: Dict[str, dict] = {}
    edges: Dict[tuple, dict] = {}
    for g in graphs:
        for n in g.get("nodes", []):
            nodes.setdefault(n["id"], n)
        for e in g.get("edges", []):
            edges.setdefault((e["source"], e["target"], e["relation"]), e)
    return {"nodes": list(nodes.values()), "edges": list(edges.values())}


def neighbors(edges: List[dict], start_id: str, depth: int = 2) -> Set[str]:
    """Breadth-first traversal (undirected) used by Echo Radar and the graph UI."""
    adj = defaultdict(set)
    for e in edges:
        adj[e["source"]].add(e["target"])
        adj[e["target"]].add(e["source"])
    seen, queue = {start_id}, deque([(start_id, 0)])
    while queue:
        cur, d = queue.popleft()
        if d == depth:
            continue
        for nxt in adj[cur]:
            if nxt not in seen:
                seen.add(nxt)
                queue.append((nxt, d + 1))
    return seen


def conflict_edges(edges: List[dict]) -> List[dict]:
    """Edges that signal memory evolution or contradictions."""
    return [e for e in edges if e["relation"] in ("SUPERSEDES", "CONTRADICTS")]


def to_frontend_graph(graph: Dict[str, list], center: str | None = None, depth: int = 2) -> Dict[str, list]:
    """Shape for react-force-graph: {"nodes":[{id,label,type,val}], "links":[{source,target,relation,context}]}"""
    nodes, edges = graph["nodes"], graph["edges"]
    if center:
        keep = neighbors(edges, center, depth)
        nodes = [n for n in nodes if n["id"] in keep]
        edges = [e for e in edges if e["source"] in keep and e["target"] in keep]
    degree: Dict[str, int] = defaultdict(int)
    for e in edges:
        degree[e["source"]] += 1
        degree[e["target"]] += 1
    return {
        "nodes": [{**n, "val": 1 + degree[n["id"]]} for n in nodes],
        "links": [
            {"source": e["source"], "target": e["target"], "relation": e["relation"], "context": e.get("context", "")}
            for e in edges
        ],
    }