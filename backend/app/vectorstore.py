import hashlib, logging, re
from collections import Counter
from functools import lru_cache
from pinecone import Pinecone, ServerlessSpec
from . import config

log = logging.getLogger("answerdesk")
# \w alone splits Devanagari words at vowel signs, so include the block explicitly
TOKEN = re.compile(r"[\wऀ-ॣ०-ॿ]+")


@lru_cache
def client() -> Pinecone:
    return Pinecone(api_key=config.PINECONE_API_KEY)


@lru_cache
def index():
    pc = client()
    if config.INDEX_NAME not in pc.list_indexes().names():
        pc.create_index(name=config.INDEX_NAME, dimension=config.EMBED_DIM, metric="dotproduct",
                        spec=ServerlessSpec(cloud=config.CLOUD, region=config.REGION))
    return pc.Index(config.INDEX_NAME)


def embed(texts: list[str], input_type: str) -> list[list[float]]:
    out = []
    for i in range(0, len(texts), 64):
        res = client().inference.embed(model=config.EMBED_MODEL, inputs=texts[i:i + 64],
                                       parameters={"input_type": input_type, "truncate": "END"})
        out += [d["values"] for d in res.data]
    return out


def sparse(text: str, scale: float = 1.0) -> dict | None:
    """Hashed term-frequency keyword vector; works for any language."""
    weights = Counter()
    for word, tf in Counter(TOKEN.findall(text.lower())).items():
        idx = int(hashlib.md5(word.encode()).hexdigest()[:8], 16)
        weights[idx] += scale * tf / (tf + 1.2)
    if not weights:
        return None
    return {"indices": list(weights), "values": list(weights.values())}


def upsert(tenant: str, chunks: list[dict]):
    vectors = embed([c["text"] for c in chunks], "passage")
    records = []
    for c, v in zip(chunks, vectors):
        meta = {k: c[k] for k in ("text", "source", "page", "section") if c.get(k)}
        rec = {"id": c["id"], "values": v, "metadata": meta}
        if sv := sparse(c["text"]):
            rec["sparse_values"] = sv
        records.append(rec)
    for i in range(0, len(records), 100):
        index().upsert(vectors=records[i:i + 100], namespace=tenant)


def delete(tenant: str, ids: list[str]):
    for i in range(0, len(ids), 1000):
        index().delete(ids=ids[i:i + 1000], namespace=tenant)


def search(tenant: str, query: str, top_k=20, top_n=5, alpha=0.7):
    """Hybrid search then rerank. Returns (hits, reranked)."""
    dense = [x * alpha for x in embed([query], "query")[0]]
    kwargs = dict(vector=dense, top_k=top_k, namespace=tenant, include_metadata=True)
    if sv := sparse(query, 1 - alpha):
        kwargs["sparse_vector"] = sv
    hits = [dict(m.metadata) for m in index().query(**kwargs).matches]
    if not hits:
        return [], False
    try:
        res = client().inference.rerank(
            model=config.RERANK_MODEL, query=query, documents=[{"text": h["text"]} for h in hits],
            top_n=min(top_n, len(hits)), return_documents=False, parameters={"truncate": "END"})
        return [{**hits[r.index], "score": r.score} for r in res.data], True
    except Exception:
        log.exception("Rerank failed, using hybrid search order")
        return hits[:top_n], False
