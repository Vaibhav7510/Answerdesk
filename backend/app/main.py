import logging, os
from contextlib import asynccontextmanager
from typing import Literal
from fastapi import Depends, FastAPI, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from . import auth, config, ingest, rag
from .db import db, init

log = logging.getLogger("answerdesk")


@asynccontextmanager
async def lifespan(_):
    init()
    yield


app = FastAPI(title="AnswerDesk", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS,
                   allow_methods=["*"], allow_headers=["*"])
app.include_router(auth.router)


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=8000)


class Chat(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    history: list[Message] = Field(default=[], max_length=20)


@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/documents")
def documents(tenant: str = Depends(auth.current_tenant)):
    with db() as c:
        rows = c.execute("SELECT source, COUNT(*) FROM chunks WHERE tenant=? GROUP BY source", (tenant,)).fetchall()
    return [{"source": s, "chunks": n} for s, n in rows]


@app.post("/api/documents")
def upload(file: UploadFile, tenant: str = Depends(auth.current_tenant)):
    data = file.file.read(config.MAX_UPLOAD + 1)
    if len(data) > config.MAX_UPLOAD:
        raise HTTPException(413, "File is larger than 15 MB")
    name = os.path.basename((file.filename or "file").replace("\\", "/"))
    try:
        return ingest.ingest(tenant, name, data)
    except ValueError as e:
        raise HTTPException(400, str(e))
    except Exception:
        log.exception("Ingest failed")
        raise HTTPException(502, "Indexing failed. Check API keys and the server log.")


@app.delete("/api/documents/{name}")
def delete(name: str, tenant: str = Depends(auth.current_tenant)):
    ingest.remove(tenant, name)
    return {"deleted": name}


@app.post("/api/chat")
def chat(body: Chat, tenant: str = Depends(auth.current_tenant)):
    history = [m.model_dump() for m in body.history]
    return StreamingResponse(rag.answer(tenant, body.question, history), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
