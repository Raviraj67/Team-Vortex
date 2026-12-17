"""Central settings. Loads backend/.env no matter where you run Python from."""
import os
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[2]  # .../backend
load_dotenv(BACKEND_DIR / ".env")
load_dotenv()  # also honour a .env in the current folder

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GROQ_API_KEY = os.getenv("GROQ_API_KEY", "").strip()

PRIMARY_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "gemini-embedding-001")
FALLBACK_MODEL = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")
EMBEDDING_DIM = int(os.getenv("EMBEDDING_DIM", "768"))

# Cosine similarity needed before Echo Radar may fire an alert.
# gemini-embedding-001 scores for "related" text are often 0.65-0.85, so tune
# this with your real dataset (the test script prints the raw scores).
DISCOVERY_THRESHOLD = float(os.getenv("DISCOVERY_THRESHOLD") or os.getenv("RADAR_THRESHOLD", "0.75"))

LLM_TIMEOUT_SECONDS = int(os.getenv("LLM_TIMEOUT_SECONDS", "40"))
AUDIT_LOG_PATH = BACKEND_DIR / "audit_log.jsonl"