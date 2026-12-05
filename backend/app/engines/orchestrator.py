"""Orchestrator: the single entry point Member 2's FastAPI routes should call.

LocalStore keeps everything in memory so you can test the whole AI layer before Postgres/pgvector
is wired up. In production Member 2 passes retrieved_chunks / candidate_matches from the database
and the store is simply not used.
"""
from typing import Dict, List, Optional, Set

from app.engines import (
    analytics_engine,
    decision_engine,
    discovery_engine,
    enterprise_engine,
    graph_engine,
    memory_engine,
    retrieval_engine,
    review_engine,
)
from app.engines import resilience_engine as resilience
from app.engines.schemas import SolutionSubmission, UserContext


class LocalStore:
    def __init__(self) -> None:
        self.chunks: List[Dict] = []
        self.graphs: List[Dict] = []
        self.documents: List[str] = []

    def add(self, ingested: Dict) -> None:
        for c in ingested["chunks"]:
            self.chunks.append({
                "doc_name": ingested["doc_name"],
                "project_name": ingested["project_name"],
                "department": ingested["department"],
                "visibility": ingested["visibility"],
                "doc_date": ingested["doc_date"],
                "chunk_index": c["chunk_index"],
                "content": c["content"],
                "embedding": c["embedding"],
            })
        self.graphs.append({"nodes": ingested["knowledge"]["nodes"], "edges": ingested["knowledge"]["edges"]})
        self.documents.append(ingested["doc_name"])


class EchoOrchestrator:
    def __init__(self) -> None:
        self.store = LocalStore()

    # ------------------------------------------------------------ ingest
    def ingest(self, raw_text: str, doc_name: str, project_name: str, department: str = "General",
               visibility: str = "department", doc_date: str = "", user: Optional[UserContext] = None,
               save_local: bool = True) -> Dict:
        result = memory_engine.process_document(raw_text, doc_name, project_name, department, visibility, doc_date)
        if save_local:
            self.store.add(result)
        analytics_engine.register_extraction(project_name, result["knowledge"])
        enterprise_engine.audit(user, "ingest", doc_name, f"project={project_name}")
        return result

    # ------------------------------------------------------------ retrieval
    def retrieve(self, query: str, top_k: int = 6, user: Optional[UserContext] = None) -> List[Dict]:
        pool = enterprise_engine.filter_chunks(user, self.store.chunks) if user else self.store.chunks
        if not pool:
            return []
        qvec = resilience.embed_query(query)
        return retrieval_engine.hybrid_search(query, qvec, pool, top_k=top_k)

    def ask(self, question: str, retrieved_chunks: Optional[List[Dict]] = None,
            chat_history: Optional[List[Dict]] = None, user: Optional[UserContext] = None) -> Dict:
        if retrieved_chunks is None:
            retrieved_chunks = self.retrieve(question, user=user)
        elif user:
            retrieved_chunks = enterprise_engine.filter_chunks(user, retrieved_chunks)
        result = retrieval_engine.answer_question(question, retrieved_chunks, chat_history)
        analytics_engine.record_query(question, result, user.department if user else "General")
        enterprise_engine.audit(user, "ask", "rag", question)
        return result

    # ------------------------------------------------------------ Echo Improve
    def review_fix(self, problem: str, implemented_solution: str, result: str, environment: str = "",
                   historical_context: Optional[List[Dict]] = None, project_name: str = "Unknown",
                   solution_type: str = "technical", user: Optional[UserContext] = None) -> Dict:
        if historical_context is None:
            historical_context = self.retrieve(f"{problem} {implemented_solution}", top_k=4, user=user)
        out = review_engine.review_solution(problem, implemented_solution, result, environment,
                                            historical_context, project_name, solution_type)
        enterprise_engine.audit(user, "review_fix", project_name, problem)
        return out

    def review_submission(self, sub: SolutionSubmission, historical_context: Optional[List[Dict]] = None,
                          user: Optional[UserContext] = None) -> Dict:
        if historical_context is None:
            historical_context = self.retrieve(f"{sub.problem_description} {sub.implemented_solution}", top_k=4, user=user)
        return review_engine.review_submission(sub, historical_context)

    # ------------------------------------------------------------ Echo Radar
    def check_forgotten_knowledge(self, current_activity_text: str, current_project: str,
                                  candidate_matches: Optional[List[Dict]] = None,
                                  dismissed_doc_names: Optional[Set[str]] = None,
                                  user: Optional[UserContext] = None) -> Optional[Dict]:
        if candidate_matches is None:
            pool = enterprise_engine.filter_chunks(user, self.store.chunks) if user else self.store.chunks
            if not pool:
                return None
            candidate_matches = discovery_engine.find_candidates(resilience.embed_query(current_activity_text), pool)
        alert = discovery_engine.discover_forgotten_knowledge(
            current_activity_text, current_project, candidate_matches, dismissed_doc_names)
        if alert:
            enterprise_engine.audit(user, "echo_radar_alert", alert["alert"]["matched_doc_name"])
        return alert

    # ------------------------------------------------------------ decisions + graph
    def analyze_decisions(self, topic: str, chunks: Optional[List[Dict]] = None, user: Optional[UserContext] = None) -> Dict:
        if chunks is None:
            chunks = self.retrieve(topic, top_k=8, user=user)
        return decision_engine.analyze_decisions(topic, chunks)

    def graph(self, center: Optional[str] = None, depth: int = 2) -> Dict:
        merged = graph_engine.merge_graphs(self.store.graphs)
        out = graph_engine.to_frontend_graph(merged, center, depth)
        out["conflicts"] = decision_engine.graph_conflicts(merged["edges"])
        return out

    # ------------------------------------------------------------ resilience + analytics
    def embed_text(self, text: str) -> List[float]:
        return resilience.embed_query(text)

    def toggle_failover_simulation(self, enabled: bool) -> Dict:
        resilience.set_simulate_outage(enabled)
        return resilience.get_resilience_status()

    def health(self, force: bool = False) -> Dict:
        return {"providers": resilience.check_health(force), "status": resilience.get_resilience_status()}

    def analytics(self) -> Dict:
        return analytics_engine.summary()


orchestrator = EchoOrchestrator()