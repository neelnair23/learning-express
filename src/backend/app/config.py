# AI attribution: written with Claude Code (Anthropic).
"""Settings from the environment, with src/backend/.env as a local fallback.

src/backend/.env is git-ignored; it holds GEMINI_API_KEY on a developer's machine.
Real environment variables always win over the file.
"""

from __future__ import annotations

import os
from pathlib import Path

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"

# 3.6-flash first: it reliably answers in ~15-25 s with correct maths. 3.8-flash is
# usually at capacity on the free tier and, when it answers, can take over 2 minutes.
DEFAULT_GEMINI_MODELS = ("gemini-3.6-flash", "gemini-3.8-flash", "gemini-3.5-flash-lite")


def load_env_file(path: Path = ENV_FILE) -> None:
    """Read KEY=VALUE lines into os.environ without overriding existing variables."""
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8-sig").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip("\"'"))


def gemini_api_key() -> str | None:
    return os.environ.get("GEMINI_API_KEY") or None


# Answer sections in textbooks often span 8-10 pages; see results/summary.md.
DEFAULT_RETRIEVAL_PAGES = 10


def gemini_models() -> tuple[str, ...]:
    """Models to try in order (fallback chain). Override with GEMINI_MODELS=a,b,c."""
    configured = os.environ.get("GEMINI_MODELS", "")
    models = tuple(m.strip() for m in configured.split(",") if m.strip())
    return models or DEFAULT_GEMINI_MODELS


def retrieval_pages() -> int:
    """How many PDF pages retrieval sends the model (RAG). Override with RETRIEVAL_PAGES=n."""
    try:
        return max(1, int(os.environ.get("RETRIEVAL_PAGES", "")))
    except ValueError:
        return DEFAULT_RETRIEVAL_PAGES


# Prompt version for lessons (app.generation.prompt.PROMPTS). "fewshot" took verified
# citations from 83% to 100% with no loss in key facts; see results/summary.md.
DEFAULT_LESSON_PROMPT = "fewshot"


def lesson_prompt() -> str:
    """Prompt version the app uses. Override with LESSON_PROMPT=baseline|strict|fewshot."""
    return os.environ.get("LESSON_PROMPT", "").strip() or DEFAULT_LESSON_PROMPT


def narration_enabled() -> bool:
    """Spoken narration (Kokoro, local). Turn off with NARRATION=off."""
    return os.environ.get("NARRATION", "").strip().lower() not in ("off", "0", "false", "no")
