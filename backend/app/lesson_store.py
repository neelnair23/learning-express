"""Local-file lesson storage: one validated JSON document per lesson."""

from __future__ import annotations

import json
import re
from pathlib import Path

from .lesson_schema import Lesson

DEFAULT_LESSON_DIR = Path(__file__).resolve().parent.parent / "data" / "lessons"
_SAFE_ID = re.compile(r"^[a-z0-9][a-z0-9-]*$")


class LessonNotFound(Exception):
    pass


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
        data = json.loads(path.read_text(encoding="utf-8"))
        return Lesson.model_validate(data)
