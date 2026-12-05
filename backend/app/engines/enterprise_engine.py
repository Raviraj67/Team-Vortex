"""Enterprise Engine: department isolation (RBAC) + audit trail.

Call filter_chunks() BEFORE any chunk is sent to an LLM, so restricted text never leaves the permission boundary.
Chunk/document metadata keys: department, visibility ("department" | "company"), shared_with (list of departments).
"""
import json
import threading
import time
from collections import deque
from typing import Deque, Dict, List

from app.engines import config
from app.engines.schemas import UserContext

_audit: Deque[dict] = deque(maxlen=500)
_lock = threading.Lock()


def _meta(item: Dict) -> Dict:
    m = dict(item.get("metadata") or {})
    for k in ("department", "visibility", "shared_with"):
        if k in item:
            m[k] = item[k]
    return m


def can_access(user: UserContext, item: Dict) -> bool:
    if user.role == "Admin":
        return True
    m = _meta(item)
    dept = (m.get("department") or "General").lower()
    allowed = {user.department.lower(), *(d.lower() for d in user.extra_departments)}
    if user.role == "Manager":
        allowed |= {d.lower() for d in user.extra_departments}
    return (
        dept in allowed
        or m.get("visibility") == "company"
        or user.department.lower() in {d.lower() for d in m.get("shared_with", [])}
    )


def filter_chunks(user: UserContext, chunks: List[Dict]) -> List[Dict]:
    return [c for c in chunks if can_access(user, c)]


def audit(user: UserContext | None, action: str, resource: str = "", detail: str = "") -> None:
    entry = {
        "time": time.strftime("%Y-%m-%d %H:%M:%S"),
        "user_id": user.user_id if user else "system",
        "role": user.role if user else "system",
        "department": user.department if user else "-",
        "action": action,
        "resource": resource,
        "detail": detail[:300],
    }
    with _lock:
        _audit.appendleft(entry)
        try:
            with open(config.AUDIT_LOG_PATH, "a", encoding="utf-8") as f:
                f.write(json.dumps(entry) + "\n")
        except OSError:
            pass  # auditing must never break a request


def get_audit_log(limit: int = 50) -> List[dict]:
    return list(_audit)[:limit]