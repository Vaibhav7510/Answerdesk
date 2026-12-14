"""API tests. Pinecone and the LLM are faked, so no keys or network are needed."""
from types import SimpleNamespace as NS
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from app import auth, config, rag, vectorstore
from app.main import app

USER = {"username": "tester", "password": "password123", "tenant": "demo"}
DOC = b"# Refund Policy\nRefunds can be requested within 7 days."


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "DB_PATH", str(tmp_path / "test.db"))
    monkeypatch.setattr(config, "JWT_SECRET", "test-secret-" * 4)
    auth.failures.clear()
    store = {}
    pc, index, llm = MagicMock(), MagicMock(), MagicMock()
    pc.inference.embed.side_effect = lambda **k: NS(data=[{"values": [0.1] * 1024} for _ in k["inputs"]])
    pc.inference.rerank.side_effect = lambda **k: NS(data=[NS(index=0, score=0.9)])
    index.upsert.side_effect = lambda vectors, namespace: store.update({v["id"]: v for v in vectors})
    index.query.side_effect = lambda **k: NS(matches=[NS(metadata=v["metadata"]) for v in store.values()])
    llm.stream.return_value = [NS(content="Within 7 days.")]
    monkeypatch.setattr(vectorstore, "client", lambda: pc)
    monkeypatch.setattr(vectorstore, "index", lambda: index)
    monkeypatch.setattr(rag, "llm", lambda: llm)
    with TestClient(app) as c:
        yield c


def signed_in(client):
    token = client.post("/api/auth/register", json=USER).json()["token"]
    return {"Authorization": f"Bearer {token}"}


def test_reupload_is_incremental(client):
    headers = signed_in(client)
    first, second = (client.post("/api/documents", headers=headers, files={"file": ("p.txt", DOC)}).json()
                     for _ in range(2))
    assert first["added"] == 1
    assert (second["added"], second["unchanged"]) == (0, 1)


def test_chat_streams_answer(client):
    headers = signed_in(client)
    client.post("/api/documents", headers=headers, files={"file": ("p.txt", DOC)})
    body = client.post("/api/chat", headers=headers, json={"question": "Refund period?"}).text
    assert "Within 7 days." in body and "event: done" in body


def test_empty_workspace_says_not_found(client):
    body = client.post("/api/chat", headers=signed_in(client), json={"question": "Refund period?"}).text
    assert rag.NOT_FOUND["en"] in body


def test_login_locks_after_five_failures(client):
    signed_in(client)
    wrong = {"username": "tester", "password": "wrong-password"}
    codes = [client.post("/api/auth/login", json=wrong).status_code for _ in range(6)]
    assert codes == [401] * 5 + [429]


def test_documents_need_a_token(client):
    assert client.get("/api/documents").status_code in (401, 403)
