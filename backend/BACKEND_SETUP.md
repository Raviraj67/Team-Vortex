# Project Echo: Member 2
The API uses the existing Supabase tables. No migration was run. Evidence-linked graph edges live in document_chunks.metadata. Only newly indexed documents have those relationships. The solutions routes require an admin because the existing table has no department or user ownership. original_fix is never overwritten.

From backend with the current venv active:
    python -m pip install -r requirements.txt
    python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

Open http://127.0.0.1:8000/docs. Check /health first. For cloud endpoints, configure SUPABASE_URL, SUPABASE_ANON_KEY and GEMINI_API_KEY privately and keep DATABASE_URL. Authentication needs a Supabase user access token (not the anon key). Assign department and optionally echo_role=admin through trusted Supabase app_metadata, not through the signup form. Configure CORS_ORIGINS for your frontend origin(s). Do not commit .env.

Demo mode uses deterministic keyword embeddings and a separate DEMO_TOKEN. It is for an isolated local demo database only, never a shared Supabase deployment. Do not mix cloud and demo embeddings. Use approved or synthetic documents for the demo.

First flow: upload a synthetic Markdown document to POST /api/ingest/ with its original date and project; GET /api/ingest/documents confirms indexing. Then use POST /api/discovery/check with related context from a different project. No AI-generated review is enabled yet; Member 1 can integrate it into the separate ai_proposed_fix field.
