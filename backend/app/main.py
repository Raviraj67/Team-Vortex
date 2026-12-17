from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.api import analytics, discovery, graph, ingest, query, resilience, solutions
from app.config import settings
from app.db.session import engine
from app.backend_adapter import check_database

app = FastAPI(title="Project Echo API", description="Organizational knowledge and Echo Radar", version="1.0.0")
app.add_middleware(CORSMiddleware,
    allow_origins=[x.strip() for x in settings().cors_origins.split(",") if x.strip()],
    allow_methods=["GET","POST","PATCH"], allow_headers=["Authorization","Content-Type"])
for module in (ingest, query, graph, discovery, solutions, analytics, resilience):
    app.include_router(module.router)

@app.get("/")
async def root():
    return {"message":"Project Echo Backend is running","docs":"/docs"}

@app.get("/health")
async def health():
    result = await check_database(engine)
    cfg = settings()
    result["ai"] = {"mode": cfg.app_mode,
                    "generation": "extractive" if cfg.app_mode == "demo" else
                                  ("configured" if cfg.gemini_api_key else "not_configured"),
                    "fallback": "extractive_answer"}
    return JSONResponse(result, status_code=200 if result["status"]=="healthy" else 503)