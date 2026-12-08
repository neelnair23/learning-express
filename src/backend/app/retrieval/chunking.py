"""Split page texts into retrievable chunks that remember which page they came from.

Two strategies (compared in the evaluation):
  page     one chunk per page. Simple, but a page mixes topics and a long page's
           embedding gets diluted.
  window   sliding windows of WINDOW_WORDS words with OVERLAP_WORDS overlap, run
           across page breaks so a paragraph split over two pages stays together.
           Each chunk is attributed to the page where most of its words are.

AI attribution: written with Claude Code (Anthropic).
"""

from __future__ import annotations

import re
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal

Strategy = Literal["page", "window"]

WINDOW_WORDS = 180
OVERLAP_WORDS = 60
MIN_CHUNK_WORDS = 25  # skip near-empty pages (figures, blank versos)

_SPACE = re.compile(r"\s+")


@dataclass(frozen=True)
class Chunk:
    text: str
    page: int  # 0-based page index within the uploaded material


def _clean(text: str) -> str:
    text = re.sub(r"-\s*\n\s*", "", text)  # rejoin hyphenated line breaks
    return _SPACE.sub(" ", text).strip()


def chunk_pages(
    pages: Sequence[str],
    strategy: Strategy = "window",
    window: int = WINDOW_WORDS,
    overlap: int = OVERLAP_WORDS,
) -> list[Chunk]:
    if strategy == "page":
        out = []
        for i, page in enumerate(pages):
            text = _clean(page)
            if len(text.split()) >= MIN_CHUNK_WORDS:
                out.append(Chunk(text, i))
        return out

    if not 0 <= overlap < window:
        raise ValueError("overlap must be in [0, window)")
    words: list[str] = []
    owner: list[int] = []  # page index of each word
    for i, page in enumerate(pages):
        w = _clean(page).split()
        words += w
        owner += [i] * len(w)

    out = []
    step = window - overlap
    for start in range(0, max(len(words) - overlap, 1), step):
        piece = words[start:start + window]
        if len(piece) < MIN_CHUNK_WORDS:
            continue
        page = Counter(owner[start:start + window]).most_common(1)[0][0]
        out.append(Chunk(" ".join(piece), page))
    return out
