"""Citation checking: does each quoted excerpt in a lesson really appear in the materials?

The lesson-writing model cites short verbatim excerpts (Lesson.sources). A model can
misquote or invent them, so every excerpt is located in the text of the uploaded
materials before the lesson is trusted.

Matching is fuzzy on purpose. PDF text extraction loses some characters, and
textbooks such as OpenStax draw equations as graphics, so a correct quote that
contains maths can't match the text layer exactly. We therefore compare *prose
words* only: both sides are lowercased and reduced to alphabetic words of 3+
letters, which drops variables, numbers and operators ("f(x) = ax^2 + bx" leaves
nothing). A quote is verified when a window of a page matches it with rapidfuzz
partial_ratio >= VERIFIED_SCORE. Quotes with fewer than MIN_WORDS prose words are
reported as too short to verify rather than counted either way.

AI attribution: written with Claude Code (Anthropic).
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal

import pymupdf
from rapidfuzz import fuzz

from .lesson_schema import Lesson

VERIFIED_SCORE = 90.0
MIN_WORDS = 4

_PROSE_WORD = re.compile(r"[a-z]{3,}")


def normalize(text: str) -> str:
    """Prose words (alphabetic, 3+ letters), lowercased and space-separated.
    Hyphenated line breaks ("deriva-\\ntive") are rejoined first."""
    text = re.sub(r"-\s*\n\s*", "", text.lower())
    return " ".join(_PROSE_WORD.findall(text))


def pdf_pages(data: bytes) -> list[str]:
    """The text layer of each page of a PDF."""
    with pymupdf.open(stream=data, filetype="pdf") as doc:
        return [page.get_text() for page in doc]


@dataclass(frozen=True)
class QuoteCheck:
    source_id: str
    status: Literal["verified", "unverified", "too_short"]
    score: float  # best partial-match score, 0-100
    page: int | None  # 0-based index of the best-matching page in the materials


def check_quote(source_id: str, excerpt: str, pages_norm: Sequence[str]) -> QuoteCheck:
    quote = normalize(excerpt)
    if len(quote.split()) < MIN_WORDS:
        return QuoteCheck(source_id, "too_short", 0.0, None)
    best_score, best_page = 0.0, None
    for i, page in enumerate(pages_norm):
        if quote in page:
            return QuoteCheck(source_id, "verified", 100.0, i)
    for i, page in enumerate(pages_norm):
        # A quote can straddle a page break: also try this page joined with the next.
        window = page if i + 1 == len(pages_norm) else f"{page} {pages_norm[i + 1]}"
        score = fuzz.partial_ratio(quote, window, score_cutoff=best_score)
        if score > best_score:
            best_score, best_page = score, i
    status = "verified" if best_score >= VERIFIED_SCORE else "unverified"
    return QuoteCheck(source_id, status, round(best_score, 1), best_page)


def check_sources(sources: Sequence[tuple[str, str]], pages: Sequence[str]) -> list[QuoteCheck]:
    """Check (source id, excerpt) pairs against the materials' page texts."""
    pages_norm = [normalize(p) for p in pages]
    return [check_quote(sid, excerpt, pages_norm) for sid, excerpt in sources]


def label_sources(lesson: Lesson, pages: Sequence[str], has_images: bool = False) -> Lesson:
    """A copy of `lesson` whose sources carry the citation check result the player shows.

    verified   - found in the uploaded text
    unverified - not found word-for-word (paraphrased, misquoted or invented)
    unchecked  - can't be judged: too short, no text was uploaded, or it may come
                 from an uploaded image, whose text we can't read
    """
    checks = {c.source_id: c.status for c in check_sources([(s.id, s.excerpt) for s in lesson.sources], pages)}

    def label(source_id: str) -> str:
        status = checks[source_id]
        if status == "verified":
            return "verified"
        if status == "too_short" or not any(p.strip() for p in pages) or has_images:
            return "unchecked"
        return "unverified"

    sources = [s.model_copy(update={"check": label(s.id)}) for s in lesson.sources]
    return lesson.model_copy(update={"sources": sources})
