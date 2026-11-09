"""FastAPI entry point. Milestone 1: serve validated, hand-authored lessons."""

from __future__ import annotations

from fastapi import FastAPI, HTTPException

from .lesson_schema import Lesson
from .lesson_store import LessonNotFound, LessonStore

app = FastAPI(title="Visual Tutor API", version="0.1.0")
store = LessonStore()


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/lessons")
def list_lessons() -> list[str]:
    return store.list_ids()


@app.get("/api/lessons/{lesson_id}", response_model=Lesson, response_model_by_alias=True)
def get_lesson(lesson_id: str) -> Lesson:
    try:
        return store.load(lesson_id)
    except LessonNotFound:
        raise HTTPException(status_code=404, detail="Lesson not found") from None
