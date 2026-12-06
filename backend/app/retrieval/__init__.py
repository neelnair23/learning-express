"""Retrieval over a student's uploaded materials (the "R" in RAG).

Pipeline: page texts -> chunks -> bi-encoder embedding search (top CANDIDATES)
-> optional cross-encoder rerank (top K) -> the pages those chunks came from.

AI attribution: the retrieval package was written with Claude Code (Anthropic).
"""

from .chunking import Chunk, chunk_pages
from .retriever import Retriever, RetrievalResult

__all__ = ["Chunk", "chunk_pages", "Retriever", "RetrievalResult"]
