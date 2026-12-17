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
    cfg = settings()
    last_error: HTTPException | None = None
    if cfg.gemini_api_key:
        try:
            result = await gemini(cfg.gemini_model, "generateContent", {
                "systemInstruction": {"parts": [{"text": system}]},
                "contents": [{"role": "user", "parts": [{"text": payload}]}],
                "generationConfig": {"responseMimeType": "application/json",
                                     "responseJsonSchema": result_type.model_json_schema()},
            })
            parts = result["candidates"][0]["content"]["parts"]
            content = "".join(p.get("text", "") for p in parts if not p.get("thought", False))
            return result_type.model_validate_json(content)
        except HTTPException as exc:
            last_error = exc
        except (KeyError, IndexError, ValueError, TypeError):
            last_error = HTTPException(502, "AI provider did not return the expected response")
    else:
        last_error = HTTPException(503, "Gemini is not configured")

    if cfg.groq_api_key:
        import json
        schema_prompt = (
            f"{payload}\n\nReturn ONLY one valid JSON object matching this JSON schema:\n"
            f"{json.dumps(result_type.model_json_schema())}"
        )
        try:
            async with httpx.AsyncClient(timeout=35) as client:
                response = await client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={"Authorization": f"Bearer {cfg.groq_api_key}"},
                    json={
                        "model": cfg.groq_model,
                        "messages": [
                            {"role": "system", "content": system},
                            {"role": "user", "content": schema_prompt},
                        ],
                        "response_format": {"type": "json_object"},
                        "temperature": 0.2,
                    },
                )
            response.raise_for_status()
            content = response.json()["choices"][0]["message"]["content"]
            return result_type.model_validate_json(content)
        except (httpx.HTTPError, KeyError, IndexError, ValueError, TypeError):
            raise HTTPException(503, "AI provider temporarily unavailable") from None

    raise last_error
