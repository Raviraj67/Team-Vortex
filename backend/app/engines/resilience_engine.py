"""Resilience Engine: LLM failover, embeddings, health checks.

Every other engine calls generate_structured() / embed_*() from here, so
failover and monitoring work app-wide.
"""
import json
import logging
import math
import re
import threading
import time
from collections import deque
from typing import Any, Deque, Dict, List, Tuple, Type, TypeVar

from pydantic import BaseModel

from app.engines import config

log = logging.getLogger("echo.resilience")
T = TypeVar("T", bound=BaseModel)

DEFAULT_SYSTEM = (
    "You are Project Echo, an enterprise organizational intelligence AI. "
    "Follow the instructions exactly and never invent facts."
)


class AllProvidersFailed(RuntimeError):
    """Raised when both the primary and fallback LLM fail."""


_lock = threading.Lock()
_clients: Dict[str, Any] = {}
_events: Deque[dict] = deque(maxlen=50)
_health_cache: Dict[str, Any] = {"at": 0.0, "data": None}
_state: Dict[str, Any] = {
    "simulate_primary_outage": False,
    "total_calls": 0,
    "failover_count": 0,
    "last_provider_used": "none",
    "last_error": "",
}


# ---------------------------------------------------------------- helpers
def _log(kind: str, message: str) -> None:
    _events.appendleft({"time": time.strftime("%H:%M:%S"), "type": kind, "message": message})
    log.warning("[%s] %s", kind, message)


def _gemini():
    if "gemini" not in _clients:
        if not config.GEMINI_API_KEY:
            raise RuntimeError("GEMINI_API_KEY is not set (check backend/.env)")
        from google import genai
        from google.genai import types

        _clients["gemini"] = genai.Client(
            api_key=config.GEMINI_API_KEY,
            http_options=types.HttpOptions(timeout=config.LLM_TIMEOUT_SECONDS * 1000),
        )
    return _clients["gemini"]


def _groq():
    if "groq" not in _clients:
        if not config.GROQ_API_KEY:
            raise RuntimeError("GROQ_API_KEY is not set (check backend/.env)")
        from groq import Groq

        _clients["groq"] = Groq(api_key=config.GROQ_API_KEY, timeout=config.LLM_TIMEOUT_SECONDS)
    return _clients["groq"]


def _parse(schema: Type[T], text: str) -> T:
    text = (text or "").strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text, flags=re.S).strip()
    try:
        return schema.model_validate_json(text)
    except Exception:
        start, end = text.find("{"), text.rfind("}")
        if start != -1 and end > start:
            return schema.model_validate_json(text[start : end + 1])
        raise


def _schema_prompt(prompt: str, schema: Type[BaseModel]) -> str:
    return (
        f"{prompt}\n\nReturn ONLY one valid JSON object (no markdown, no commentary) "
        f"that matches this JSON schema exactly. Every field is required:\n"
        f"{json.dumps(schema.model_json_schema())}"
    )


def _call_gemini(prompt: str, schema: Type[T], system: str, temperature: float, use_schema: bool) -> T:
    from google.genai import types

    cfg: Dict[str, Any] = dict(
        system_instruction=system,
        response_mime_type="application/json",
        temperature=temperature,
    )
    if use_schema:
        cfg["response_schema"] = schema
        contents = prompt
    else:
        contents = _schema_prompt(prompt, schema)
    resp = _gemini().models.generate_content(
        model=config.PRIMARY_MODEL,
        contents=contents,
        config=types.GenerateContentConfig(**cfg),
    )
    if not resp.text:
        raise RuntimeError("Gemini returned an empty response")
    return _parse(schema, resp.text)


def _call_groq(prompt: str, schema: Type[T], system: str, temperature: float) -> T:
    comp = _groq().chat.completions.create(
        model=config.FALLBACK_MODEL,
        messages=[
            {"role": "system", "content": system},
            {"role": "user", "content": _schema_prompt(prompt, schema)},
        ],
        response_format={"type": "json_object"},
        temperature=temperature,
    )
    return _parse(schema, comp.choices[0].message.content)


def _looks_like_schema_error(err: Exception) -> bool:
    msg = str(err).lower()
    return "invalid_argument" in msg or "schema" in msg or "400" in msg


# ---------------------------------------------------------------- public API
def set_simulate_outage(enabled: bool) -> None:
    """Flip this from an admin endpoint during the live failover demo."""
    _state["simulate_primary_outage"] = bool(enabled)
    _log("demo", f"Primary LLM outage simulation {'ENABLED' if enabled else 'disabled'}")


def generate_structured(
    prompt: str,
    response_schema: Type[T],
    system_instruction: str = DEFAULT_SYSTEM,
    temperature: float = 0.2,
) -> Tuple[T, str]:
    """Structured JSON generation. Gemini first, Groq if Gemini fails.

    Returns (pydantic_object, provider_label). Raises AllProvidersFailed.
    """
    with _lock:
        _state["total_calls"] += 1
    errors: List[str] = []
    primary_failed = False

    if _state["simulate_primary_outage"]:
        errors.append("gemini: simulated outage")
        primary_failed = True
    elif not config.GEMINI_API_KEY:
        errors.append("gemini: GEMINI_API_KEY missing")
        primary_failed = True
    else:
        for use_schema in (True, False):
            try:
                obj = _call_gemini(prompt, response_schema, system_instruction, temperature, use_schema)
                label = f"gemini ({config.PRIMARY_MODEL})"
                _state["last_provider_used"] = label
                return obj, label
            except Exception as e:  # noqa: BLE001
                errors.append(f"gemini: {type(e).__name__}: {str(e)[:200]}")
                primary_failed = True
                if use_schema and _looks_like_schema_error(e):
                    continue  # retry once without response_schema
                break

    if primary_failed:
        _log("failover", f"Primary LLM failed ({errors[-1]}). Trying fallback.")

    if config.GROQ_API_KEY:
        for _ in range(2):
            try:
                obj = _call_groq(prompt, response_schema, system_instruction, temperature)
                label = f"groq-fallback ({config.FALLBACK_MODEL})"
                with _lock:
                    _state["failover_count"] += 1
                    _state["last_provider_used"] = label
                return obj, label
            except Exception as e:  # noqa: BLE001
                errors.append(f"groq: {type(e).__name__}: {str(e)[:200]}")
    else:
        errors.append("groq: GROQ_API_KEY missing")

    _state["last_error"] = " | ".join(errors)[-500:]
    _log("outage", "ALL LLM providers failed")
    raise AllProvidersFailed(" | ".join(errors))


def _normalize(vec: List[float]) -> List[float]:
    norm = math.sqrt(sum(x * x for x in vec)) or 1.0
    return [x / norm for x in vec]


def embed_texts(texts: List[str], task_type: str = "RETRIEVAL_DOCUMENT") -> List[List[float]]:
    """Batch-embed with gemini-embedding-001 at 768 dims (normalized)."""
    if not texts:
        return []
    from google.genai import types

    client = _gemini()
    out: List[List[float]] = []
    for i in range(0, len(texts), 50):
        batch = texts[i : i + 50]
        last_err: Exception | None = None
        for attempt in range(3):
            try:
                resp = client.models.embed_content(
                    model=config.EMBEDDING_MODEL,
                    contents=batch,
                    config=types.EmbedContentConfig(
                        output_dimensionality=config.EMBEDDING_DIM, task_type=task_type
                    ),
                )
                out.extend(_normalize(list(e.values)) for e in resp.embeddings)
                break
            except Exception as e:  # noqa: BLE001
                last_err = e
                time.sleep(1.5 * (attempt + 1))
        else:
            raise RuntimeError(f"Embedding failed: {last_err}")
    return out


def embed_documents(texts: List[str]) -> List[List[float]]:
    return embed_texts(texts, "RETRIEVAL_DOCUMENT")


def embed_query(text: str) -> List[float]:
    return embed_texts([text], "RETRIEVAL_QUERY")[0]


def cosine_similarity(a: List[float], b: List[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    return dot / (na * nb) if na and nb else 0.0


def get_resilience_status() -> Dict[str, Any]:
    """Cheap, no-network status for the Echo Infrastructure Monitor."""
    return {
        **_state,
        "gemini_configured": bool(config.GEMINI_API_KEY),
        "groq_configured": bool(config.GROQ_API_KEY),
        "primary_model": config.PRIMARY_MODEL,
        "fallback_model": config.FALLBACK_MODEL,
        "recent_events": list(_events)[:15],
    }


def check_health(force: bool = False) -> Dict[str, Any]:
    """Live provider ping (free calls: model lookup). Cached for 30 seconds."""
    if not force and _health_cache["data"] and time.time() - _health_cache["at"] < 30:
        return _health_cache["data"]

    def ping(name: str, fn) -> Dict[str, Any]:
        t0 = time.time()
        try:
            fn()
            return {"status": "operational", "latency_ms": int((time.time() - t0) * 1000)}
        except Exception as e:  # noqa: BLE001
            return {"status": "down", "error": str(e)[:150]}

    gemini = (
        {"status": "simulated_outage"}
        if _state["simulate_primary_outage"]
        else ping("gemini", lambda: _gemini().models.get(model=config.PRIMARY_MODEL))
        if config.GEMINI_API_KEY
        else {"status": "not_configured"}
    )
    groq = ping("groq", lambda: _groq().models.list()) if config.GROQ_API_KEY else {"status": "not_configured"}
    ok = [p["status"] == "operational" for p in (gemini, groq)]
    data = {
        "gemini": gemini,
        "groq": groq,
        "overall": "healthy" if all(ok) else "degraded" if any(ok) else "down",
        "failover_count": _state["failover_count"],
        "checked_at": time.strftime("%H:%M:%S"),
    }
    _health_cache.update(at=time.time(), data=data)
    return data