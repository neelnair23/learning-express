# AI attribution: written with Claude Code (Anthropic).
"""Local-file lesson storage: one validated JSON document per lesson."""

from __future__ import annotations

import json
import re
from pathlib import Path

from pydantic import ValidationError

from .lesson_schema import Lesson

DEFAULT_LESSON_DIR = Path(__file__).resolve().parent.parent / "data" / "lessons"
_SAFE_ID = re.compile(r"^[a-z0-9][a-z0-9-]*$")


class LessonNotFound(Exception):
    pass


class LessonInvalid(Exception):
    """The lesson file exists but isn't a valid lesson (bad JSON or schema errors)."""

    def __init__(self, lesson_id: str, errors: list[dict[str, str]]) -> None:
        super().__init__(f"lesson {lesson_id!r} is invalid")
        self.lesson_id = lesson_id
        self.errors = errors


# Pydantic puts the discriminated-union tag into error paths
# ("scenes.0.explanation.steps..."); lesson authors think in JSON paths.
_SCENE_TAGS = {"explanation", "equations", "graph", "practice"}


def describe_validation_error(err: ValidationError) -> list[dict[str, str]]:
    # "scenes.2.steps.0.durationMs" style locations, matching the JSON keys.
    out = []
    for e in err.errors(include_url=False):
        loc = list(e["loc"])
        if len(loc) > 2 and loc[0] == "scenes" and isinstance(loc[1], int) and loc[2] in _SCENE_TAGS:
            del loc[2]
        out.append({"loc": ".".join(str(part) for part in loc), "msg": e["msg"]})
    return out


class LessonStore:
    def __init__(self, root: Path = DEFAULT_LESSON_DIR) -> None:
        self.root = root

    def list_ids(self) -> list[str]:
        return sorted(p.stem for p in self.root.glob("*.json"))

    def load(self, lesson_id: str) -> Lesson:
        # Reject anything that is not a plain slug so ids can't escape root.
        if not _SAFE_ID.match(lesson_id):
            raise LessonNotFound(lesson_id)
        path = self.root / f"{lesson_id}.json"
        if not path.is_file():
            raise LessonNotFound(lesson_id)
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError) as exc:
            raise LessonInvalid(lesson_id, [{"loc": "(file)", "msg": f"Not valid JSON: {exc}"}]) from None
        try:
            return Lesson.model_validate(data)
        except ValidationError as exc:
            raise LessonInvalid(lesson_id, describe_validation_error(exc)) from None

    def save(self, lesson: Lesson) -> Path:
        """Write a validated lesson as <id>.json (camelCase keys, the same shape the API serves)."""
        if not _SAFE_ID.match(lesson.id):
            raise ValueError(f"unsafe lesson id {lesson.id!r}")
        self.root.mkdir(parents=True, exist_ok=True)
        path = self.root / f"{lesson.id}.json"
        data = lesson.model_dump(mode="json", by_alias=True, exclude_none=True)
        tmp = path.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        tmp.replace(path)  # atomic: a half-written lesson is never visible
        return path
