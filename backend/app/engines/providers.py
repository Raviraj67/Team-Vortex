"""AI boundary. Demo embeddings are deterministic lexical vectors, not Gemini."""
import hashlib
import math
import re
import httpx
from fastapi import HTTPException
from app.config import settings

DIMENSIONS = 768

def demo_embedding(value: str) -> list[float]:
    vector = [0.0] * DIMENSIONS
    for word in re.findall(r"\w+", value.casefold()):
        slot = int.from_bytes(hashlib.blake2s(word.encode(), digest_size=4).digest(), "big") % DIMENSIONS
        vector[slot] += 1
    norm = math.sqrt(sum(x*x for x in vector))
    if not norm:
        raise HTTPException(422, "Text contains no searchable words")
    return [x / norm for x in vector]

async def gemini(model: str, method: str, data: dict) -> dict:
    key = settings().gemini_api_key
    if not key:
        raise HTTPException(503, "Gemini is not configured")
    try:
        async with httpx.AsyncClient(timeout=35) as client:
            response = await client.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{model}:{method}",
                headers={"x-goog-api-key": key}, json=data)
        response.raise_for_status()
        return response.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, "AI provider temporarily unavailable") from None

def embedding_id() -> str:
    cfg = settings()
    return "demo-hash-768" if cfg.app_mode == "demo" else cfg.embedding_model

async def embed(value: str, *, query: bool = False) -> list[float]:
    cfg = settings()
    if cfg.app_mode == "demo":
        return demo_embedding(value)
    request = {"content": {"parts": [{"text": value}]}, "outputDimensionality": DIMENSIONS}
    if cfg.embedding_model == "gemini-embedding-001":
        request["taskType"] = "RETRIEVAL_QUERY" if query else "RETRIEVAL_DOCUMENT"
    result = await gemini(cfg.embedding_model, "embedContent", request)
    try:
        vector = result["embedding"]["values"]
        if len(vector) != DIMENSIONS or not all(math.isfinite(x) for x in vector) or not any(vector):
            raise ValueError("invalid vector")
    except (KeyError, TypeError, ValueError):
        raise HTTPException(502, "AI provider returned an invalid embedding") from None
    return vector

async def structured(system: str, payload: str, result_type):
    result = await gemini(settings().gemini_model, "generateContent", {
        "systemInstruction": {"parts": [{"text": system}]},
        "contents": [{"role": "user", "parts": [{"text": payload}]}],
        "generationConfig": {"responseMimeType": "application/json",
                             "responseJsonSchema": result_type.model_json_schema()},
    })
    try:
        parts = result["candidates"][0]["content"]["parts"]
        content = "".join(p.get("text", "") for p in parts if not p.get("thought", False))
        return result_type.model_validate_json(content)
    except (KeyError, IndexError, ValueError, TypeError):
        raise HTTPException(502, "AI provider did not return the expected response") from None
