from io import BytesIO
from pathlib import Path
import re
from fastapi import HTTPException
from pypdf import PdfReader

MAX_BYTES = 4 * 1024 * 1024
MAX_CHUNKS = 60

def chunk_text(value: str, limit=1200, overlap=150):
    value = value.strip()
    step = limit - overlap
    for start in range(0, len(value), step):
        part = value[start:start+limit].strip()
        if part:
            yield part
        if start+limit >= len(value):
            break

def parse(filename: str, raw: bytes):
    if not raw or len(raw) > MAX_BYTES:
        raise HTTPException(413, "Use a non-empty file up to 4 MB")
    suffix = Path(filename).suffix.lower()
    if suffix not in (".pdf", ".txt", ".md"):
        raise HTTPException(415, "Upload PDF, Markdown, or TXT")
    if suffix == ".pdf":
        try:
            pdf = PdfReader(BytesIO(raw))
            if pdf.is_encrypted or len(pdf.pages) > 30:
                raise HTTPException(422, "Use an unencrypted PDF with at most 30 pages")
            sections = [(f"Page {i}", p.extract_text() or "") for i,p in enumerate(pdf.pages,1)]
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(422, "Could not read PDF text") from None
    else:
        try:
            value = raw.decode("utf-8-sig")
        except UnicodeError:
            raise HTTPException(422, "Save text as UTF-8") from None
        sections, body, title = [], [], "Text"
        for line in value.splitlines():
            heading = re.match(r"^#{1,6}\s+(.+)$", line) if suffix == ".md" else None
            if heading:
                sections.append((title, "\n".join(body)))
                title, body = heading[1][:180], []
            else:
                body.append(line)
        sections.append((title, "\n".join(body)))
    chunks = [(section, part) for section, value in sections for part in chunk_text(value)]
    if not chunks:
        raise HTTPException(422, "No text found. Scanned PDFs need OCR first.")
    if len(chunks) > MAX_CHUNKS:
        raise HTTPException(413, "Document too long for this demo. Split it into smaller files.")
    return chunks
