"""Summarise results/<config>/*.json into one table per (config, size).

    cd src/backend
    .venv\\Scripts\\python -m evaluation.report            # all configs
    .venv\\Scripts\\python -m evaluation.report whole-pdf  # some configs

Writes results/summary.csv and results/summary.md and prints the markdown table.

Metrics (means over lessons; "of valid" = only lessons that passed validation):
  valid          lesson passed schema validation (within 2 attempts)
  first_try      passed on the first attempt (no retry needed)
  quotes_ok      cited excerpts found in the uploaded materials (verified / checkable)
  on_target      verified excerpts that come from the section that answers the question
  facts          key facts conveyed correctly (LLM judge)
  practice_ok    practice question's marked answer is right (LLM judge)
  errors         factual errors per lesson (LLM judge)
  latency_s      median seconds of model time per lesson (incl. retry)
  prompt_tok     mean input tokens per lesson

AI attribution: written with Claude Code (Anthropic).
"""

from __future__ import annotations

import csv
import json
import statistics
import sys
from pathlib import Path

from .run import RESULTS

COLUMNS = ["config", "size", "n", "valid", "first_try", "quotes_ok", "on_target", "facts",
           "practice_ok", "errors", "latency_s", "prompt_tok"]


def _mean(xs: list[float]) -> float | None:
    return round(statistics.fmean(xs), 3) if xs else None


def summarise(rows: list[dict]) -> dict:
    valid = [r for r in rows if r["valid"]]
    checkable = verified = on_target = 0
    for r in valid:
        for q in r.get("quotes", []):
            if q["status"] != "too_short":
                checkable += 1
                verified += q["status"] == "verified"
                on_target += q["on_gold"]
    return {
        "n": len(rows),
        "valid": _mean([r["valid"] for r in rows]),
        "first_try": _mean([r["first_try_valid"] for r in rows]),
        "quotes_ok": round(verified / checkable, 3) if checkable else None,
        "on_target": round(on_target / verified, 3) if verified else None,
        "facts": _mean([statistics.fmean(r["judge"]["facts_covered"]) for r in valid]),
        "practice_ok": _mean([r["judge"]["practice_correct"] for r in valid]),
        "errors": _mean([len(r["judge"]["errors"]) for r in valid]),
        "latency_s": round(statistics.median(r["latency_s"] for r in rows), 1) if rows else None,
        "prompt_tok": round(statistics.fmean(r["prompt_tokens"] for r in rows)) if rows else None,
    }


def load(config: str) -> list[dict]:
    return [json.loads(p.read_text(encoding="utf-8")) for p in sorted((RESULTS / config).glob("*.json"))]


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    configs = argv or sorted(p.name for p in RESULTS.iterdir() if p.is_dir() and p.name != "cache")
    table = []
    for cfg in configs:
        rows = load(cfg)
        for size in ("small", "large"):
            sub = [r for r in rows if r["size"] == size]
            if sub:
                table.append({"config": cfg, "size": size, **summarise(sub)})

    with open(RESULTS / "summary.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=COLUMNS)
        w.writeheader()
        w.writerows(table)
    md = ["| " + " | ".join(COLUMNS) + " |", "|" + "---|" * len(COLUMNS)]
    md += ["| " + " | ".join("" if row[c] is None else str(row[c]) for c in COLUMNS) + " |" for row in table]
    (RESULTS / "summary.md").write_text("\n".join(md) + "\n", encoding="utf-8")
    print("\n".join(md))
    return 0


if __name__ == "__main__":
    sys.exit(main())
