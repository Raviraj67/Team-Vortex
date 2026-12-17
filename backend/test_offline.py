"""Offline tests for the current FastAPI backend. No .env or live services."""
import asyncio
import socket
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import dotenv
import httpx
from fastapi import HTTPException

def denied(*args, **kwargs):
    raise AssertionError("A network connection was attempted by an offline test")

def setUpModule():
    global loop, app, adapter, auth, db_session, retrieval, discovery, review
    # Windows bootstraps the event loop with a local socket pair before the guard.
    loop = asyncio.new_event_loop()
    unittest.addModuleCleanup(loop.close)
    for target, name in ((socket.socket,"connect"), (socket.socket,"connect_ex"),
                         (socket,"getaddrinfo"), (socket,"gethostbyname")):
        guard = patch.object(target, name, new=denied)
        guard.start()
        unittest.addModuleCleanup(guard.stop)
    # Member 1's helpers load dotenv at import; disable it for this process.
    guard = patch.object(dotenv, "load_dotenv", return_value=False)
    guard.start()
    unittest.addModuleCleanup(guard.stop)
    from app import config
    config_value = config.Settings(_env_file=None, app_mode="cloud", database_url="",
                                    supabase_url="", supabase_anon_key="", gemini_api_key="")
    guard = patch.object(config, "settings", return_value=config_value)
    guard.start()
    unittest.addModuleCleanup(guard.stop)
    from app.main import app
    from app import backend_adapter as adapter
    from app.api import auth
    from app.db import session as db_session
    from app.engines import retrieval_engine as retrieval, discovery_engine as discovery, review_engine as review

async def api_request(method, path, **kwargs):
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://offline.test") as client:
        return await client.request(method, path, **kwargs)

def fake_row():
    return {"document_id":"doc-test","chunk_id":"chunk-test","title":"test.txt",
            "section":"Test","source_date":"2026-01-01","project_name":"Archived",
            "content":"The test marker is blue lighthouse.","similarity":0.92}

def actor():
    return adapter.Actor("test-user", "engineering", False)

class BackendOfflineTests(unittest.TestCase):
    def test_startup_and_schema(self):
        for route in ("/", "/docs", "/openapi.json"):
            with self.subTest(route=route):
                self.assertEqual(loop.run_until_complete(api_request("GET",route)).status_code,200)
        schema = loop.run_until_complete(api_request("GET","/openapi.json")).json()
        for route in ("/api/query/","/api/discovery/check","/api/ingest/","/api/graph/","/api/solutions/","/api/resilience/"):
            self.assertIn(route,schema["paths"])

    def test_health_reports_intentional_offline_database(self):
        r = loop.run_until_complete(api_request("GET","/health"))
        self.assertEqual(r.status_code,503)
        self.assertEqual(r.json()["database"],"not_configured")

    def test_protected_routes_reject_missing_token(self):
        for route in ("/api/ingest/documents","/api/analytics/","/api/graph/","/api/solutions/"):
            with self.subTest(route=route):
                self.assertEqual(loop.run_until_complete(api_request("GET",route)).status_code,401)
        response = loop.run_until_complete(api_request("POST","/api/query/",json={"question":"What is the marker?"}))
        self.assertEqual(response.status_code,401)

    def test_query_route_returns_citation_without_old_orchestrator(self):
        row = fake_row()
        app.dependency_overrides[auth.current_actor] = actor
        app.dependency_overrides[db_session.get_db] = lambda: None
        try:
            with patch.object(retrieval,"search",AsyncMock(return_value=[row])), patch.object(
                    retrieval,"answer",AsyncMock(side_effect=HTTPException(503))), patch(
                    "app.api.query.load_edges", AsyncMock(return_value=[])):
                response = loop.run_until_complete(api_request("POST","/api/query/",json={"question":"What is the marker?"}))
        finally:
            app.dependency_overrides.pop(auth.current_actor,None)
            app.dependency_overrides.pop(db_session.get_db,None)
        self.assertEqual(response.status_code,200)
        self.assertEqual(response.json()["claims"][0]["citations"][0]["chunk_id"],row["chunk_id"])
        self.assertEqual(response.json()["mode"],"extractive_fallback")
        self.assertIn("blue lighthouse",response.json()["answer"])

    def test_empty_query_stays_grounded(self):
        with patch.object(retrieval,"search",AsyncMock(return_value=[])):
            claims,_=loop.run_until_complete(adapter.grounded_answer(None,actor(),"Unknown fact?"))
        self.assertEqual(claims,[])

    def test_discovery_maps_only_eligible_citations(self):
        row=fake_row()
        def gate(context,project,candidates):
            self.assertEqual(project,"New")
            self.assertEqual(len(candidates),1)
            return {"alert":{"should_notify":True,
                             "matched_doc_name":candidates[0]["doc_name"],
                             "why_relevant":"Matches the synthetic issue."}}
        with patch.object(retrieval,"search",AsyncMock(return_value=[row])), patch.object(
                discovery,"discover_forgotten_knowledge",side_effect=gate):
            result=loop.run_until_complete(adapter.find_alert(None,actor(),"New","Synthetic issue"))
        self.assertEqual(result["source"]["chunk_id"],row["chunk_id"])
        with patch.object(retrieval,"search",AsyncMock(return_value=[row])), patch.object(
                discovery,"discover_forgotten_knowledge",return_value={"alert":{"should_notify":True,"matched_doc_name":"not a candidate"}}):
            self.assertIsNone(loop.run_until_complete(adapter.find_alert(None,actor(),"New","Synthetic issue")))

    def test_review_preserves_original_and_maps_proposal(self):
        with patch.object(review,"review_solution",return_value={"review":{
                "ai_proposed_improvement":"Synthetic proposed fix","original_assessment":"Needs review","scores":{}}}) as provider:
            result=loop.run_until_complete(adapter.propose_review("Synthetic issue","Original fix","Demo"))
        self.assertEqual(provider.call_args.args[1],"Original fix")
        self.assertEqual(provider.call_args.kwargs["project_name"],"Demo")
        self.assertEqual(result["suggested_fix"],"Synthetic proposed fix")

    def test_analytics_uses_verified_department_scope(self):
        execute=AsyncMock(return_value=SimpleNamespace(mappings=lambda:SimpleNamespace(one=lambda:{"documents":1,"chunks":2,"projects":1})))
        result=loop.run_until_complete(adapter.overview(SimpleNamespace(execute=execute),actor()))
        statement,params=execute.await_args.args
        self.assertIn("d.department = :department",str(statement))
        self.assertEqual(params,{"department":"engineering","is_admin":False})
        self.assertEqual(result["documents"],1)


class EngineRegressionTests(unittest.TestCase):
    def test_direct_demo_query_returns_cited_excerpts_without_generation(self):
        weak_row = dict(fake_row(), chunk_id="weak", similarity=0.19)
        blank_row = dict(fake_row(), chunk_id="blank", content="  ")
        row = dict(fake_row(), content="Evidence. " * 100, similarity=0.2)
        second = dict(fake_row(), chunk_id="second")
        third = dict(fake_row(), chunk_id="third")
        rows = [weak_row, blank_row, row, second, third]
        with patch.object(retrieval, "settings", return_value=SimpleNamespace(app_mode="demo")), patch.object(
                retrieval, "structured", AsyncMock(side_effect=AssertionError("Generation in demo mode"))):
            claims = loop.run_until_complete(retrieval.answer("What is the marker?", rows))
            self.assertEqual(loop.run_until_complete(retrieval.answer("Unknown?", [weak_row])), [])
        self.assertEqual([c["citations"][0]["chunk_id"] for c in claims], ["chunk-test", "second"])
        self.assertEqual(claims[0]["text"], row["content"][:600])
        self.assertEqual(claims[0]["citations"], [retrieval.citation(row)])

    def test_standalone_orchestrator_falls_back_on_generation_failure(self):
        from app.engines import orchestrator

        row = fake_row()
        question = "What is the marker?"
        with patch.object(orchestrator, "search", AsyncMock(return_value=[row])) as search, patch.object(
                retrieval, "structured", AsyncMock(side_effect=HTTPException(503))):
            claims, mode = loop.run_until_complete(orchestrator.grounded_answer(None, actor(), question))
        search.assert_awaited_once_with(None, actor(), question)
        self.assertEqual(mode, "extractive_fallback")
        self.assertEqual(claims, [{"text": row["content"], "citations": [retrieval.citation(row)]}])

    def test_standalone_orchestrator_preserves_unexpected_http_errors(self):
        from app.engines import orchestrator

        with patch.object(orchestrator, "search", AsyncMock(return_value=[fake_row()])), patch.object(
                retrieval, "structured", AsyncMock(side_effect=HTTPException(422))):
            with self.assertRaises(HTTPException) as error:
                loop.run_until_complete(orchestrator.grounded_answer(None, actor(), "What is the marker?"))
        self.assertEqual(error.exception.status_code, 422)

    def test_decision_conflicts_keep_sources_and_ignore_unrelated_edges(self):
        from app.engines import decision_engine

        supersedes = {"id": "e1", "relation": "SUPERSEDES", "chunk_id": "rfc"}
        contradicts = {"relation": "CONTRADICTS", "source": "new", "target": "old", "context": "Different policy"}
        extra_evidence = dict(supersedes, id="e2", chunk_id="minutes")
        unrelated = {"id": "e3", "relation": "SOLVED_BY"}
        edges = [supersedes, contradicts, supersedes.copy(), unrelated, {}, extra_evidence]
        expected = [supersedes, contradicts, extra_evidence]
        self.assertEqual(decision_engine.graph_conflicts(edges), expected)
        self.assertEqual(adapter.decision_links(edges), expected)
        self.assertEqual(decision_engine.graph_conflicts([]), [])

if __name__ == "__main__":
    unittest.main(verbosity=2)
