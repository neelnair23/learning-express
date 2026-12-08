"""Download the OpenStax textbooks used by the evaluation test set.

OpenStax books are licensed CC BY 4.0 (https://openstax.org/license). The PDFs are
large, so they are not committed; run this once to fetch them into data/raw/.

    python data/download_openstax.py

AI attribution: written with Claude Code (Anthropic).
"""

from __future__ import annotations

import sys
import urllib.request
from pathlib import Path

BASE = "https://assets.openstax.org/oscms-prodcms/media/documents/"
BOOKS = {
    "college-algebra-2e": "college-algebra-2e_-_WEB.pdf",
    "calculus-volume-1": "calculus-volume-1_-_WEB.pdf",
    "introductory-statistics-2e": "introductory-statistics-2e_-_WEB.pdf",
    "biology-2e": "Biology-2e_-_WEB.pdf",
    "principles-microeconomics-3e": "principles-microeconomics-3e_-_WEB.pdf",
}
RAW = Path(__file__).resolve().parent / "raw"


def main() -> int:
    RAW.mkdir(exist_ok=True)
    for slug, filename in BOOKS.items():
        target = RAW / f"{slug}.pdf"
        if target.exists() and target.stat().st_size > 1_000_000:
            print(f"have {target.name}")
            continue
        print(f"downloading {slug} ...", flush=True)
        part = target.with_suffix(".part")
        req = urllib.request.Request(BASE + filename, headers={"User-Agent": "learning-express-eval"})
        with urllib.request.urlopen(req, timeout=300) as resp, open(part, "wb") as out:
            while chunk := resp.read(1 << 20):
                out.write(chunk)
        part.replace(target)
        print(f"  {target.stat().st_size // 1_000_000} MB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
