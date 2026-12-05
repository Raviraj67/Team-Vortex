"""Interactive backend smoke test. Adds one synthetic document; no secrets printed."""
from getpass import getpass, GetPassWarning
from pathlib import Path
import re
import warnings
from uuid import uuid4

import httpx
from dotenv import dotenv_values

BASE = "http://127.0.0.1:8000"

def main():
    cfg = dotenv_values(Path(__file__).with_name(".env"))
    url = (cfg.get("SUPABASE_URL") or "").rstrip("/")
    api_key = cfg.get("SUPABASE_ANON_KEY")
    if not re.fullmatch(r"https://[a-z0-9-]+\.supabase\.co", url) or not api_key:
        raise SystemExit("Set the Supabase project URL and anon/publishable key in backend/.env.")
    stamp = uuid4().hex[:8]
    filename = f"echo-smoke-test-{stamp}.txt"
    with httpx.Client(timeout=60) as client:
        health = client.get(BASE + "/health")
        print("Health:", health.status_code)
        if not health.is_success:
            raise SystemExit("Database health did not pass. Check the backend terminal.")
        email = input("Supabase test account email: ").strip()
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("error", GetPassWarning)
                password = getpass("Test account password (hidden): ")
        except GetPassWarning:
            raise SystemExit("Password cannot be hidden in this terminal. Run from PowerShell.") from None
        login = client.post(url + "/auth/v1/token", params={"grant_type":"password"},
                            headers={"apikey":api_key}, json={"email":email,"password":password})
        del password
        print("Sign-in:", login.status_code)
        if login.status_code != 200:
            raise SystemExit("Sign-in failed. Check the confirmed test user and password.")
        session = login.json()
        meta = (session.get("user") or {}).get("app_metadata") or {}
        if not meta.get("department"):
            raise SystemExit("The test user needs a department in Supabase app_metadata.")
        headers = {"Authorization":f"Bearer {session['access_token']}"}
        upload = client.post(BASE + "/api/ingest/", headers=headers,
                             data={"project_name":"Echo Smoke Test"},
                             files={"file":(filename, f"Project Echo smoke test {stamp}: the test marker is blue lighthouse.", "text/plain")})
        print("Upload:", upload.status_code)
        if upload.status_code != 201:
            if upload.status_code == 401: print("The backend rejected the Supabase session.")
            elif upload.status_code == 403: print("Check the test user's department in app_metadata.")
            elif upload.status_code == 503: print("The backend or embedding provider is unavailable.")
            raise SystemExit("Upload did not pass. Check the backend terminal.")
        data = upload.json()
        document_id = data.get("document_id")
        reply = client.post(BASE + "/api/query/", headers=headers,
                            json={"question":f"What is the test marker for Project Echo smoke test {stamp}?"})
        print("Query:", reply.status_code)
        if reply.status_code != 200:
            raise SystemExit("Query did not pass. Check the backend terminal.")
        payload = reply.json()
        cited = any(source.get("title") == filename or
                    (document_id is not None and source.get("document_id") == document_id)
                    for claim in payload.get("claims", []) for source in claim.get("citations", []))
        expected = "blue lighthouse" in (payload.get("answer") or "").casefold()
        print("Cited test file:", cited)
        print("Expected marker in answer:", expected)
        if cited and expected:
            print("PASS: Sign-in, upload, and cited query all work.")
        else:
            raise SystemExit("API responded, but the cited answer check did not pass.")

if __name__ == "__main__":
    try:
        main()
    except httpx.RequestError as exc:
        raise SystemExit(f"Connection failed ({type(exc).__name__}). Keep the backend running on port 8000.") from None
