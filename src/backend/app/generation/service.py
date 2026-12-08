# AI attribution: written with Claude Code (Anthropic).
"""Generate -> validate -> (retry with feedback) -> save."""

from __future__ import annotations

import json
import logging
import re
import secrets
from collections.abc import Callable, Sequence

from pydantic import ValidationError

from ..lesson_schema import Lesson
from ..lesson_store import LessonStore, describe_validation_error
from .prompt import build_feedback, build_instructions
from .providers import Attachment, LessonModel
from .schema import for_gemini, generation_schema

MAX_ATTEMPTS = 2

log = logging.getLogger("learning_express.generation")


class LessonGenerationFailed(Exception):
    """The model answered, but never with a valid lesson."""

    def __init__(self, errors: list[str]) -> None:
        super().__init__("model output failed validation")
        self.errors = errors


def lesson_id(title: str) -> str:
    """A unique, slug-shaped id for a new lesson, e.g. 'how-a-shapes-the-parabola-3f9a1c'."""
    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:48].strip("-") or "lesson"
    return f"{slug}-{secrets.token_hex(3)}"


def generate_lesson(
    model: LessonModel,
    store: LessonStore,
    *,
    question: str,
    notes: str = "",
    attachments: Sequence[Attachment] = (),
    prompt: str = "baseline",
    finalize: Callable[[Lesson], Lesson] | None = None,
) -> tuple[Lesson, str]:
    """`finalize` runs on the validated lesson before it is saved (e.g. citation labels)."""
    instructions = build_instructions(question, notes, prompt)
    schema = for_gemini(generation_schema())
    feedback: str | None = None
    errors: list[str] = []

    for attempt in range(1, MAX_ATTEMPTS + 1):
        raw, model_name = model.generate(
            instructions=instructions, attachments=attachments, schema=schema, feedback=feedback
        )
        try:
            data = json.loads(raw)
            if not isinstance(data, dict):
                raise ValueError("top level is not an object")
            # The server owns ids: unique, slug-shaped, never chosen by the model.
            data["id"] = lesson_id(str(data.get("title", "lesson")))
            # Citation check results and the retrieval record are the server's to set.
            data.pop("retrieval", None)
            for source in data.get("sources") or []:
                if isinstance(source, dict):
                    source.pop("check", None)
            lesson = Lesson.model_validate(data)
        except (json.JSONDecodeError, ValueError) as exc:
            if isinstance(exc, ValidationError):
                errors = [f"{e['loc']}: {e['msg']}" for e in describe_validation_error(exc)]
            else:
                errors = [f"(response): not valid JSON - {exc}"]
            log.warning(
                "Lesson %d/%d from %s failed validation (%d problems): %s",
                attempt, MAX_ATTEMPTS, model_name, len(errors), "; ".join(errors[:5]),
            )
            feedback = build_feedback(errors)
            continue
        if finalize is not None:
            lesson = finalize(lesson)
        path = store.save(lesson)
        log.info("Saved lesson %s (%d scenes) to %s", lesson.id, len(lesson.scenes), path.name)
        return lesson, model_name

    raise LessonGenerationFailed(errors)
