"""Retrieval-only benchmark: does retrieval find the pages that answer the question?

No lesson model is called, so every retriever variant can be compared cheaply.
Only the LARGE uploads are meaningful here: a small upload *is* the answering
section, so any retrieved page would be "correct".

    cd src/backend
    .venv\\Scripts\\python -m evaluation.retrieval_eval

Metrics over the 25 large uploads (gold = pages of the section that answers):
  hit@1      the top chunk comes from a gold page
  hit@k      at least one of the k kept chunks comes from a gold page
  precision  share of the distinct retrieved pages that are gold
  mrr        mean reciprocal rank of the first gold chunk (0 if none in the top k)
  ms         mean retrieval time per upload (embedding + search + rerank), CPU

Writes results/retrieval.csv and results/retrieval.md.

AI attribution: written with Claude Code (Anthropic).
"""

from __future__ import annotations

import argparse
import csv
import statistics
import sys
import time

from app.grounding import pdf_pages
from app.retrieval import Retriever

from .run import DATA, RESULTS, load_cases

VARIANTS: list[tuple[str, Retriever]] = [
    ("bm25 / window", Retriever("bm25", "window", rerank=False)),
    ("minilm / page", Retriever("minilm", "page", rerank=False)),
    ("minilm / window", Retriever("minilm", "window", rerank=False)),
    ("bge-small / page", Retriever("bge-small", "page", rerank=False)),
    ("bge-small / window", Retriever("bge-small", "window", rerank=False)),
    ("bge-small / window + rerank", Retriever("bge-small", "window", rerank=True)),
    ("minilm / window + rerank", Retriever("minilm", "window", rerank=True)),
    ("bm25 / window + rerank", Retriever("bm25", "window", rerank=True)),
    ("bm25 / page", Retriever("bm25", "page", rerank=False)),
    ("hybrid / page", Retriever("hybrid", "page", rerank=False)),
    # k=10: what the app sends (answer sections often span 8-10 pages)
    ("minilm / page, k=10", Retriever("minilm", "page", rerank=False, k=10)),
    ("hybrid / page, k=10", Retriever("hybrid", "page", rerank=False, k=10)),
]

COLUMNS = ["retriever", "hit@1", "hit@k", "precision", "mrr", "ms"]


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--only", nargs="+", help="run only these variants and merge them into the existing table")
    args = ap.parse_args(argv)
    variants = [v for v in VARIANTS if not args.only or v[0] in args.only]
    cases = load_cases()
    uploads = []
    for case in cases:
        pdf = (DATA / "excerpts" / f"{case['id']}-large.pdf").read_bytes()
        first = case["large_pages"][0]
        gold = set(range(case["gold_pages"][0] - first, case["gold_pages"][1] - first + 1))
        uploads.append((case, pdf_pages(pdf), gold))

    # Warm up model loading so it doesn't count against the first variant's timing.
    for _, r in variants:
        r.retrieve("warm up", ["warm up text " * 30])

    table = []
    for name, retriever in variants:
        hit1 = hitk = prec = rr = 0.0
        times = []
        for case, pages, gold in uploads:
            t = time.perf_counter()
            res = retriever.retrieve(case["question"], pages)
            times.append(time.perf_counter() - t)
            on_gold = [h.chunk.page in gold for h in res.hits]
            hit1 += bool(on_gold and on_gold[0])
            hitk += any(on_gold)
            prec += sum(p in gold for p in res.pages) / max(len(res.pages), 1)
            rr += next((1 / (i + 1) for i, g in enumerate(on_gold) if g), 0.0)
        n = len(uploads)
        row = {"retriever": name, "hit@1": round(hit1 / n, 3), "hit@k": round(hitk / n, 3),
               "precision": round(prec / n, 3), "mrr": round(rr / n, 3),
               "ms": round(1000 * statistics.fmean(times))}
        table.append(row)
        print(row, flush=True)

    if args.only:  # keep the other variants' earlier rows, in VARIANTS order
        old = {}
        if (RESULTS / "retrieval.csv").exists():
            with open(RESULTS / "retrieval.csv", newline="", encoding="utf-8") as fh:
                old = {r["retriever"]: r for r in csv.DictReader(fh)}
        old.update({r["retriever"]: r for r in table})
        table = [old[name] for name, _ in VARIANTS if name in old]

    with open(RESULTS / "retrieval.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=COLUMNS)
        w.writeheader()
        w.writerows(table)
    md = ["| " + " | ".join(COLUMNS) + " |", "|" + "---|" * len(COLUMNS)]
    md += ["| " + " | ".join(str(r[c]) for c in COLUMNS) + " |" for r in table]
    (RESULTS / "retrieval.md").write_text("\n".join(md) + "\n", encoding="utf-8")
    print("\n".join(md))
    return 0


if __name__ == "__main__":
    sys.exit(main())
