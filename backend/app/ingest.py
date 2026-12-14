import hashlib, io, re
from docx import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from pypdf import PdfReader
from . import vectorstore
from .db import db

splitter = RecursiveCharacterTextSplitter(chunk_size=900, chunk_overlap=150,
                                          separators=["\n\n", "\n", "। ", ". ", " ", ""])
HEADING = re.compile(r"^(#{1,6}\s+.+|\d+(\.\d+)*[.)]?\s+[A-Z].{0,80}|[A-Z][A-Z0-9 &/-]{3,80})$")


def _sections(text: str, page=None, section=""):
    buf = []
    for line in text.splitlines():
        if HEADING.match(line.strip()):
            if buf:
                yield page, section, "\n".join(buf)
            section, buf = line.strip().lstrip("# "), []
        buf.append(line)
    if buf:
        yield page, section, "\n".join(buf)


def parse(name: str, data: bytes):
    ext = name.lower().rsplit(".", 1)[-1]
    if ext == "pdf":
        for n, p in enumerate(PdfReader(io.BytesIO(data)).pages, 1):
            yield from _sections(p.extract_text() or "", page=n)
    elif ext == "docx":  # DOCX has no fixed pages, so we cite the section
        doc = Document(io.BytesIO(data))
        section, buf = "", []
        for p in doc.paragraphs:
            if p.style.name.startswith("Heading"):
                if buf:
                    yield None, section, "\n".join(buf)
                section, buf = p.text, []
            buf.append(p.text)
        if buf:
            yield None, section, "\n".join(buf)
        for t in doc.tables:
            yield None, "Table", "\n".join(" | ".join(c.text for c in r.cells) for r in t.rows)
    elif ext in ("txt", "md"):
        yield from _sections(data.decode("utf-8-sig", errors="replace"))
    else:
        raise ValueError("Only PDF, DOCX, TXT and MD files are supported")


def chunk(name: str, data: bytes) -> list[dict]:
    chunks = {}
    for page, section, text in parse(name, data):
        for piece in splitter.split_text(text):
            cid = hashlib.sha256(f"{name}|{page}|{section}|{piece}".encode()).hexdigest()[:40]
            chunks[cid] = {"id": cid, "text": piece, "source": name, "page": page, "section": section}
    return list(chunks.values())


def ingest(tenant: str, name: str, data: bytes) -> dict:
    """Incremental: only embed new chunks, delete chunks that disappeared."""
    chunks = chunk(name, data)
    if not chunks:
        raise ValueError("No text found (scanned PDFs need OCR first)")
    with db() as c:
        old = {r[0] for r in c.execute("SELECT chunk_id FROM chunks WHERE tenant=? AND source=?", (tenant, name))}
    ids = {x["id"] for x in chunks}
    new = [x for x in chunks if x["id"] not in old]
    if new:
        vectorstore.upsert(tenant, new)
    if old - ids:
        vectorstore.delete(tenant, list(old - ids))
    with db() as c:
        c.execute("DELETE FROM chunks WHERE tenant=? AND source=?", (tenant, name))
        c.executemany("INSERT INTO chunks VALUES(?,?,?)", [(tenant, name, i) for i in ids])
    return {"source": name, "added": len(new), "removed": len(old - ids), "unchanged": len(ids & old)}


def remove(tenant: str, name: str):
    with db() as c:
        ids = [r[0] for r in c.execute("SELECT chunk_id FROM chunks WHERE tenant=? AND source=?", (tenant, name))]
    if ids:
        vectorstore.delete(tenant, ids)
    with db() as c:
        c.execute("DELETE FROM chunks WHERE tenant=? AND source=?", (tenant, name))
