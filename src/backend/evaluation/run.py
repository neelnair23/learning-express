"""Run one experiment configuration over the test set and save per-lesson results.

    cd src/backend
    .venv\\Scripts\\python -m evaluation.run --config whole-pdf
    .venv\\Scripts\\python -m evaluation.run --config whole-pdf --sizes small --limit 3

Writes results/<config>/<case>-<size>.json (one file per generated lesson). Jobs that
already have a result are skipped unless --force, and every model call is cached in
results/cache/, so an interrupted run resumes where it stopped.

AI attribution: written with Claude Code (Anthropic).
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

from app import config
from app.generation.providers import GeminiProvider, GenerationUnavailable
from app.generation.service import LessonGenerationFailed, generate_lesson
from app.grounding import check_sources, pdf_pages
from app.lesson_store import LessonStore

from .configs import CONFIGS
from .judge import JUDGE_SCHEMA, judge_instructions, parse_verdict
from .recorder import RecordingModel

REPO = Path(__file__).resolve().parents[3]  # src/backend/evaluation/run.py -> repo root
DATA = REPO / "data"
RESULTS = REPO / "results"
CACHE = RESULTS / "cache"

DEFAULT_MODEL = "gemini-3.6-flash"
UNAVAILABLE_RETRIES = 6
UNAVAILABLE_WAIT_S = 20


def load_cases() -> list[dict]:
    return json.loads((DATA / "testset.json").read_text(encoding="utf-8"))["cases"]


def with_retries(fn):
    """Call fn, waiting out rate limits / overload (GenerationUnavailable) a few times."""
    for attempt in range(UNAVAILABLE_RETRIES):
        try:
            return fn()
        except GenerationUnavailable as exc:
            if "API key" in str(exc) or attempt == UNAVAILABLE_RETRIES - 1:
                raise
            time.sleep(UNAVAILABLE_WAIT_S * (attempt + 1))
    raise AssertionError("unreachable")


def run_job(case: dict, size: str, cfg: str, gen: GeminiProvider, judge: GeminiProvider,
            model: str, judge_model: str, store: LessonStore) -> dict[str, Any]:
    pdf = (DATA / "excerpts" / f"{case['id']}-{size}.pdf").read_bytes()
    pages = pdf_pages(pdf)
    first_page = case[f"{size}_pages"][0]
    gold = range(case["gold_pages"][0] - first_page, case["gold_pages"][1] - first_page + 1)
    inputs = CONFIGS[cfg](case, size, pdf, pages)

    rec = RecordingModel(gen, model, CACHE)
    result: dict[str, Any] = {
        "case": case["id"], "size": size, "config": cfg, "model": model,
        "book": case["book"], "pages": len(pages), "retrieval": inputs.info,
        "prompt": inputs.prompt,
    }
    lesson = None
    try:
        lesson, _ = with_retries(lambda: generate_lesson(
            rec, store, question=case["question"], notes=inputs.notes, attachments=inputs.attachments,
            prompt=inputs.prompt,
        ))
        result["validation_errors"] = []
    except LessonGenerationFailed as exc:
        result["validation_errors"] = exc.errors

    result.update(
        valid=lesson is not None,
        attempts=len(rec.calls),
        first_try_valid=lesson is not None and len(rec.calls) == 1,
        latency_s=round(sum(c.latency_s for c in rec.calls), 2),
        prompt_tokens=sum(c.prompt_tokens for c in rec.calls),
        output_tokens=sum(c.output_tokens for c in rec.calls),
    )
    if lesson is None:
        return result

    checks = check_sources([(s.id, s.excerpt) for s in lesson.sources], pages)
    result["quotes"] = [
        {"id": c.source_id, "status": c.status, "score": c.score, "page": c.page,
         "on_gold": c.status == "verified" and c.page is not None and c.page in gold}
        for c in checks
    ]

    jrec = RecordingModel(judge, judge_model, CACHE)
    raw, _ = with_retries(lambda: jrec.generate(
        instructions=judge_instructions(case["question"], case["key_facts"], lesson),
        attachments=[], schema=JUDGE_SCHEMA,
    ))
    result["judge"] = parse_verdict(raw, len(case["key_facts"]))
    result["lesson"] = lesson.model_dump(by_alias=True, exclude_none=True)
    return result


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--config", required=True, choices=sorted(CONFIGS))
    ap.add_argument("--sizes", nargs="+", default=["small", "large"], choices=["small", "large"])
    ap.add_argument("--cases", help="comma-separated case ids (default: all)")
    ap.add_argument("--limit", type=int, help="only the first N cases")
    ap.add_argument("--workers", type=int, default=3)
    ap.add_argument("--model", default=DEFAULT_MODEL)
    ap.add_argument("--judge-model", default=DEFAULT_MODEL)
    ap.add_argument("--force", action="store_true", help="re-score jobs that already have results")
    args = ap.parse_args(argv)

    logging.basicConfig(level=logging.WARNING, format="%(levelname)s %(name)s: %(message)s")
    config.load_env_file()
    key = config.gemini_api_key()
    if not key:
        print("GEMINI_API_KEY is not set (src/backend/.env)", file=sys.stderr)
        return 2
    # One pinned model per role (no fallback chain) so every lesson in a comparison
    # comes from the same model.
    gen = GeminiProvider(key, [args.model], timeout=300)
    judge = GeminiProvider(key, [args.judge_model], timeout=300)

    cases = load_cases()
    if args.cases:
        wanted = set(args.cases.split(","))
        cases = [c for c in cases if c["id"] in wanted]
    if args.limit:
        cases = cases[: args.limit]

    out_dir = RESULTS / args.config
    out_dir.mkdir(parents=True, exist_ok=True)
    jobs = [(c, s) for c in cases for s in args.sizes
            if args.force or not (out_dir / f"{c['id']}-{s}.json").exists()]
    print(f"{args.config}: {len(jobs)} jobs ({len(cases)} cases x {args.sizes})", flush=True)

    failures = 0
    with tempfile.TemporaryDirectory() as tmp, ThreadPoolExecutor(args.workers) as pool:
        store = LessonStore(Path(tmp))
        futures = {
            pool.submit(run_job, c, s, args.config, gen, judge, args.model, args.judge_model, store): (c, s)
            for c, s in jobs
        }
        for fut in as_completed(futures):
            case, size = futures[fut]
            name = f"{case['id']}-{size}"
            try:
                res = fut.result()
            except Exception as exc:  # keep going; the job is retried on the next run
                failures += 1
                print(f"  FAILED {name}: {type(exc).__name__}: {exc}", flush=True)
                continue
            (out_dir / f"{name}.json").write_text(json.dumps(res, indent=1, ensure_ascii=False), encoding="utf-8")
            q = res.get("quotes", [])
            verified = sum(x["status"] == "verified" for x in q)
            facts = res.get("judge", {}).get("facts_covered", [])
            print(f"  {name:42s} valid={res['valid']!s:5} tries={res['attempts']} "
                  f"quotes {verified}/{len(q)} facts {sum(facts)}/{len(facts)} {res['latency_s']:.0f}s", flush=True)
    print(f"done, {failures} failed" if failures else "done", flush=True)
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
