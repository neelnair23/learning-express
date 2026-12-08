"""Embedding search with optional cross-encoder reranking.

Stage 1 (bi-encoder): the question and every chunk are embedded independently by a
sentence-transformer; chunks are ranked by cosine similarity. Fast, because chunk
embeddings don't depend on the question, but the question and passage never "see"
each other.

Stage 2 (cross-encoder, optional): the top CANDIDATES chunks are re-scored by a model
that reads (question, chunk) together. More accurate, too slow to run on every chunk,
which is why it only reranks stage 1's shortlist.

Hybrid search (embedder="hybrid") ranks chunks twice, by meaning (MiniLM) and by
keywords (BM25), and merges the two rankings with reciprocal rank fusion (RRF):
score = sum over rankings of 1 / (RRF_K + rank). Keywords catch exact terms
("hypotonic", "midpoint method") that embeddings can blur; embeddings catch
paraphrases that keywords miss. RRF needs no score scaling or weights.

Models are loaded once per process and kept (loading takes seconds; inference on a
120-page upload takes well under a second for MiniLM-sized models on CPU).

AI attribution: written with Claude Code (Anthropic).
"""

from __future__ import annotations

import math
import re
import threading
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass, field
from functools import lru_cache

import numpy as np

from .chunking import Chunk, Strategy, chunk_pages

# Embedding models compared in the evaluation. Some models expect an instruction
# prefix on the query (not on passages).
EMBEDDERS: dict[str, str] = {
    "minilm": "sentence-transformers/all-MiniLM-L6-v2",
    "bge-small": "BAAI/bge-small-en-v1.5",
}
QUERY_PREFIX: dict[str, str] = {
    "bge-small": "Represent this sentence for searching relevant passages: ",
}
RERANKER = "cross-encoder/ms-marco-MiniLM-L-6-v2"

CANDIDATES = 20
RRF_K = 60  # the constant from Cormack et al. (2009); dampens the weight of top ranks
_load_lock = threading.Lock()

_TOKEN = re.compile(r"[a-z0-9]+")
_STOP = frozenset(
    "a an and are as at be by do does for from how i in is it of on or that the this to what when "
    "where which why with my me can should does".split()
)


def _tokens(text: str) -> list[str]:
    return [t for t in _TOKEN.findall(text.lower()) if t not in _STOP]


def bm25_scores(query: str, docs: Sequence[str], k1: float = 1.5, b: float = 0.75) -> np.ndarray:
    """Okapi BM25: the classic keyword-matching baseline (no learned model)."""
    toks = [_tokens(d) for d in docs]
    n = len(toks)
    avgdl = sum(map(len, toks)) / max(n, 1)
    df: Counter[str] = Counter()
    for t in toks:
        df.update(set(t))
    scores = np.zeros(n)
    for term in set(_tokens(query)):
        if term not in df:
            continue
        idf = math.log(1 + (n - df[term] + 0.5) / (df[term] + 0.5))
        for i, t in enumerate(toks):
            tf = t.count(term)
            if tf:
                scores[i] += idf * tf * (k1 + 1) / (tf + k1 * (1 - b + b * len(t) / avgdl))
    return scores


@lru_cache(maxsize=None)
def _embedder(name: str):
    from sentence_transformers import SentenceTransformer

    with _load_lock:
        return SentenceTransformer(EMBEDDERS[name], device="cpu")


@lru_cache(maxsize=None)
def _reranker():
    from sentence_transformers import CrossEncoder

    with _load_lock:
        return CrossEncoder(RERANKER, device="cpu")


def dense_scores(embedder: str, question: str, texts: Sequence[str]) -> np.ndarray:
    """Cosine similarity between the question and each text (bi-encoder embeddings)."""
    model = _embedder(embedder)
    q = model.encode([QUERY_PREFIX.get(embedder, "") + question], normalize_embeddings=True)
    c = model.encode(list(texts), normalize_embeddings=True, batch_size=32)
    return (c @ q.T).ravel()


def rrf(score_lists: Sequence[np.ndarray], k: int = RRF_K) -> np.ndarray:
    """Reciprocal rank fusion: each list votes 1/(k + rank) for every item (rank 1 = best)."""
    fused = np.zeros(len(score_lists[0]))
    for scores in score_lists:
        ranks = np.empty(len(scores), dtype=int)
        ranks[np.argsort(-scores, kind="stable")] = np.arange(1, len(scores) + 1)
        fused += 1.0 / (k + ranks)
    return fused


@dataclass(frozen=True)
class Hit:
    chunk: Chunk
    score: float


@dataclass
class RetrievalResult:
    hits: list[Hit]  # best first
    pages: list[int] = field(default_factory=list)  # distinct pages of the hits, best first


@dataclass(frozen=True)
class Retriever:
    embedder: str = "bge-small"
    strategy: Strategy = "window"
    rerank: bool = True
    k: int = 5  # chunks kept after (optional) reranking

    def retrieve(self, question: str, pages: Sequence[str]) -> RetrievalResult:
        chunks = chunk_pages(pages, self.strategy)
        if not chunks:
            return RetrievalResult([])
        texts = [ch.text for ch in chunks]
        if self.embedder == "bm25":
            sims = bm25_scores(question, texts)
        elif self.embedder == "hybrid":
            sims = rrf([dense_scores("minilm", question, texts), bm25_scores(question, texts)])
        else:
            sims = dense_scores(self.embedder, question, texts)
        order = np.argsort(-sims)[: CANDIDATES if self.rerank else self.k]
        hits = [Hit(chunks[i], float(sims[i])) for i in order]

        if self.rerank:
            scores = _reranker().predict([(question, h.chunk.text) for h in hits])
            hits = [Hit(h.chunk, float(s)) for h, s in sorted(zip(hits, scores), key=lambda t: -t[1])]
            hits = hits[: self.k]

        seen: list[int] = []
        for h in hits:
            if h.chunk.page not in seen:
                seen.append(h.chunk.page)
        return RetrievalResult(hits, seen)
