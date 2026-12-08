"""Prepare a student's uploads for the lesson model: retrieval-augmented generation.

    uploads + question
      -> PDF pages as text (PyMuPDF)
      -> retrieval: embed every page and the question (MiniLM), keep the best pages
      -> cut those pages out of the original PDFs (keeps equations drawn as graphics)
      -> the model sees only the retrieved pages; images and text files pass through

Design choices, measured in src/backend/evaluation (results/retrieval.md, results/summary.md):
- one chunk per page with MiniLM, no reranker: the most accurate retriever we tested
  and about 6x faster than BGE-small; the cross-encoder reranker made results worse
- send PDF *pages*, not extracted text: OpenStax-style textbooks draw equations as
  images, so the text layer has no maths in it

Grounding needs the opposite: `pages` holds the text of *everything* uploaded, so a
quote is checked against the whole upload, not just the part retrieval picked.

AI attribution: written with Claude Code (Anthropic).
"""

from __future__ import annotations

import logging
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any

import pymupdf

from .generation.providers import Attachment
from .lesson_schema import Retrieval, RetrievedDocument
from .retrieval import Retriever
from .retrieval.pages import select_pages

log = logging.getLogger("learning_express.materials")


@dataclass
class Prepared:
    attachments: list[Attachment]  # what the lesson model is sent
    pages: list[str]  # text of all uploaded materials, for the citation check
    has_images: bool = False  # image text can't be checked
    info: dict[str, Any] = field(default_factory=dict)

    def retrieval_record(self) -> Retrieval | None:
        """What retrieval picked, for the lesson (shown to the student); None if it didn't run."""
        picked = self.info.get("retrieval")
        if not isinstance(picked, dict):
            return None
        return Retrieval(
            total_pages=self.info.get("pdf_pages", 0),
            documents=[RetrievedDocument(name=name, pages=pages) for name, pages in picked.items()],
        )


def _pdf_text(data: bytes) -> list[str] | None:
    """Text of each page, or None when the file can't be parsed as a PDF."""
    try:
        with pymupdf.open(stream=data, filetype="pdf") as doc:
            return [page.get_text() for page in doc]
    except Exception:  # noqa: BLE001 - a broken PDF still goes to the model as-is
        return None


def prepare(
    question: str,
    notes: str,
    attachments: Sequence[Attachment],
    retriever: Retriever,
) -> Prepared:
    pdfs: list[tuple[Attachment, list[str]]] = []
    passthrough: list[Attachment] = []
    text_pages: list[str] = [notes] if notes.strip() else []
    has_images = False

    for a in attachments:
        if a.mime_type == "application/pdf":
            text = _pdf_text(a.data)
            if text is None:
                passthrough.append(a)
            else:
                pdfs.append((a, text))
        else:
            passthrough.append(a)
            if a.mime_type.startswith("text/"):
                text_pages.append(a.data.decode("utf-8", errors="replace"))
            else:
                has_images = True

    # Every page of every PDF, in one list, remembering where each came from.
    index: list[tuple[int, int]] = [(d, p) for d, (_, text) in enumerate(pdfs) for p in range(len(text))]
    all_pages = [pdfs[d][1][p] for d, p in index]
    pages_for_check = all_pages + text_pages
    info: dict[str, Any] = {"pdf_pages": len(all_pages)}

    if len(all_pages) <= retriever.k:
        # Already small enough: retrieval would keep every page anyway.
        info["retrieval"] = "skipped (upload is small)"
        return Prepared([a for a, _ in pdfs] + passthrough, pages_for_check, has_images, info)

    try:
        result = retriever.retrieve(question, all_pages)
    except Exception:  # noqa: BLE001 - e.g. the embedding model couldn't load
        log.exception("Retrieval failed; sending the original files instead")
        info["retrieval"] = "failed; sent the original files"
        return Prepared([a for a, _ in pdfs] + passthrough, pages_for_check, has_images, info)
    if not result.pages:
        # No usable text layer (e.g. a scanned PDF): let the model read the files itself.
        info["retrieval"] = "no text to search; sent the original files"
        return Prepared([a for a, _ in pdfs] + passthrough, pages_for_check, has_images, info)

    chosen: dict[int, list[int]] = {}
    for i in result.pages:
        d, p = index[i]
        chosen.setdefault(d, []).append(p)
    sliced = [
        Attachment(pdfs[d][0].name, "application/pdf", select_pages(pdfs[d][0].data, pages))
        for d, pages in sorted(chosen.items())
    ]
    info["retrieval"] = {pdfs[d][0].name: sorted(p + 1 for p in pages) for d, pages in chosen.items()}
    log.info("Retrieved %d of %d pages: %s", len(result.pages), len(all_pages), info["retrieval"])
    return Prepared(sliced + passthrough, pages_for_check, has_images, info)
