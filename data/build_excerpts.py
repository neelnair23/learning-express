"""Cut the small and large excerpt PDFs for every test case in data/testset.json.

Each case names a textbook (downloaded by download_openstax.py) and two 0-based,
inclusive PDF page ranges:
  small  ~ the one section that answers the question (what a student might upload
           for a single homework topic)
  large  ~ several surrounding chapters (a student uploading a whole unit's material)

Excerpts are written to data/excerpts/<case id>-{small,large}.pdf.

    python data/build_excerpts.py

AI attribution: written with Claude Code (Anthropic).
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pymupdf

DATA = Path(__file__).resolve().parent
RAW = DATA / "raw"
OUT = DATA / "excerpts"


def cut(doc: pymupdf.Document, first: int, last: int, target: Path) -> None:
    out = pymupdf.open()
    out.insert_pdf(doc, from_page=first, to_page=last)
    out.save(target, garbage=4, deflate=True)
    out.close()


def main() -> int:
    cases = json.loads((DATA / "testset.json").read_text(encoding="utf-8"))["cases"]
    OUT.mkdir(exist_ok=True)
    docs: dict[str, pymupdf.Document] = {}
    for case in cases:
        book = case["book"]
        if book not in docs:
            docs[book] = pymupdf.open(RAW / f"{book}.pdf")
        doc = docs[book]
        for size in ("small", "large"):
            target = OUT / f"{case['id']}-{size}.pdf"
            if target.exists():
                continue
            first, last = case[f"{size}_pages"]
            cut(doc, first, last, target)
            print(f"{target.name}: {last - first + 1} pages, {target.stat().st_size / 1e6:.1f} MB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
