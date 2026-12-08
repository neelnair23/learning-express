"""Cut the retrieved pages out of an uploaded PDF.

Retrieval works on the text layer, but the text layer drops equations that are
drawn as graphics. Sending the model the original *pages* keeps them.

AI attribution: written with Claude Code (Anthropic).
"""

from __future__ import annotations

from collections.abc import Sequence

import pymupdf


def select_pages(pdf: bytes, pages: Sequence[int]) -> bytes:
    """A new PDF holding `pages` (0-based) of `pdf`, in reading order."""
    with pymupdf.open(stream=pdf, filetype="pdf") as doc:
        doc.select(sorted(set(pages)))
        return doc.tobytes(garbage=4, deflate=True)
