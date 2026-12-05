"""Memory Engine: parse -> chunk -> embed -> extract knowledge graph."""
import io
import logging
import re
from pathlib import Path
from typing import Dict, List

from app.engines import graph_engine
from app.engines import resilience_engine as llm
from app.engines.schemas import ExtractedKnowledge

log = logging.getLogger("echo.memory")
MAX_EXTRACTION_CHARS = 15000


# ---------------------------------------------------------------- parsing
def extract_text_from_bytes(data: bytes, filename: str) -> str:
    """Use this in FastAPI: await file.read() -> extract_text_from_bytes(data, file.filename)."""
    ext = Path(filename).suffix.lower()
    if ext == ".pdf":
        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(data))
        return "\n".join((page.extract_text() or "") for page in reader.pages)
    return data.decode("utf-8", errors="ignore")  # .md, .txt, .log, .json, transcripts


def extract_text_from_file(file_path: str) -> str:
    return extract_text_from_bytes(Path(file_path).read_bytes(), file_path)


# ---------------------------------------------------------------- chunking
def chunk_text(text: str, chunk_size: int = 900, overlap: int = 150) -> List[str]:
    """Overlapping chunks that prefer to break on paragraph/line/sentence ends."""
    text = re.sub(r"\r\n?", "\n", text).strip()
    chunks: List[str] = []
    start, n = 0, len(text)
    while start < n:
        end = min(start + chunk_size, n)
        if end < n:
            window = text[start:end]
            cut = max(window.rfind("\n\n"), window.rfind("\n"), window.rfind(". "))
            if cut > chunk_size * 0.5:
                end = start + cut + 1
        piece = text[start:end].strip()
        if piece:
            chunks.append(piece)
        if end >= n:
            break
        start = max(end - overlap, start + 1)
    return chunks


# ---------------------------------------------------------------- knowledge extraction
def extract_knowledge(text: str, doc_name: str, project_name: str):
    prompt = f"""
Analyze this organizational document and extract structured knowledge.

Document: {doc_name}
Project: {project_name}

RULES
- Only extract facts explicitly stated in the document. Do not guess.
- Node ids: lowercase snake_case with a type prefix (proj_, emp_, dec_, issue_, sol_, dept_).
- Node types: Person, Project, Decision, Issue, Solution, Department.
- Edge relations: SOLVED_BY (Issue -> Solution), SUPERSEDES (newer Decision -> older Decision),
  CONTRADICTS, OWNED_BY (thing -> Person), AFFECTS (Issue/Decision -> Project), PART_OF.
- Every edge source/target must be the id of a node you list.
- If the document replaces or reverses an earlier decision, add a SUPERSEDES or CONTRADICTS edge.

DOCUMENT
{text[:MAX_EXTRACTION_CHARS]}
"""
    knowledge, provider = llm.generate_structured(prompt, ExtractedKnowledge)
    return graph_engine.normalize_knowledge(knowledge, project_name), provider


def process_document(
    raw_text: str,
    doc_name: str,
    project_name: str,
    department: str = "General",
    visibility: str = "department",
    doc_date: str = "",
) -> Dict:
    """Full ingestion. Returns plain dicts ready for Member 2 to save in Postgres.

    If every LLM is down, chunks + embeddings are still produced and the document
    is flagged knowledge_extraction_failed=True so it can be re-processed later.
    """
    texts = chunk_text(raw_text)
    if not texts:
        raise ValueError("Document contains no extractable text")
    embeddings = llm.embed_documents(texts)

    meta = {
        "doc_name": doc_name,
        "project_name": project_name,
        "department": department,
        "visibility": visibility,
        "doc_date": doc_date,
    }
    chunks = [
        {"chunk_index": i, "content": t, "embedding": e, "metadata": dict(meta)}
        for i, (t, e) in enumerate(zip(texts, embeddings))
    ]

    failed = False
    try:
        knowledge, provider = extract_knowledge(raw_text, doc_name, project_name)
        knowledge_dict = knowledge.model_dump()
    except llm.AllProvidersFailed as e:
        log.error("Knowledge extraction skipped, providers down: %s", e)
        knowledge_dict = {"summary": "", "key_decisions": [], "key_issues": [], "nodes": [], "edges": []}
        provider, failed = "none", True

    return {
        "doc_name": doc_name,
        "project_name": project_name,
        "department": department,
        "visibility": visibility,
        "doc_date": doc_date,
        "knowledge": knowledge_dict,
        "chunks": chunks,
        "provider_used": provider,
        "knowledge_extraction_failed": failed,
    }


def get_embedding(text: str) -> List[float]:
    """Backwards-compatible helper for query embeddings."""
    return llm.embed_query(text)