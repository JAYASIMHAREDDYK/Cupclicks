"""Lazy local MiniLM encoding and persistent, model-versioned vector caching."""

import asyncio
import hashlib
import os

from backend.services.codex_provider import InferenceError


MODEL = "sentence-transformers/all-MiniLM-L6-v2"
# Pin the model files independently of Python dependencies.
REVISION = "c9745ed1d9f207416be6d2e6f8de32d1f16199bf"


class Embeddings:
    def __init__(self, store):
        self.store = store
        self.model = None
        self.lock = asyncio.Lock()

    def _encode(self, texts):
        from sentence_transformers import SentenceTransformer

        if self.model is None:
            configured = os.environ.get("HIREGRAPH_EMBEDDING_PATH")
            options = {} if configured else {"revision": REVISION}
            self.model = SentenceTransformer(configured or MODEL, device="cpu", local_files_only=True, **options)
        return self.model.encode(texts, normalize_embeddings=True, show_progress_bar=False).tolist()

    async def vectors(self, texts):
        keys = {}
        for value in texts:
            if value.strip():
                identity = f'{MODEL}:{REVISION}:{os.getenv("HIREGRAPH_EMBEDDING_PATH", "")}:{value}'
                keys[value] = hashlib.sha256(identity.encode()).hexdigest()
        output = {}
        async with self.lock:
            pending = []
            for value, key in keys.items():
                vector = self.store.get("embedding", key)
                if vector is None:
                    pending.append(value)
                else:
                    output[value] = vector
            if pending:
                try:
                    vectors = await asyncio.to_thread(self._encode, pending)
                except (ImportError, OSError, RuntimeError, ValueError) as exc:
                    raise InferenceError("embedding_unavailable",
                                         "Local all-MiniLM-L6-v2 embeddings are unavailable.") from exc
                for value, vector in zip(pending, vectors, strict=True):
                    self.store.put("embedding", keys[value], vector)
                    output[value] = vector
        return output


def cosine(left, right):
    return sum(a * b for a, b in zip(left, right, strict=True))
