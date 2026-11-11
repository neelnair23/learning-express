"""FastAPI entry point: serve validated lessons from local files."""

from __future__ import annotations

from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse

from .lesson_schema import Lesson
from .lesson_store import LessonInvalid, LessonNotFound, LessonStore

app = FastAPI(title="Visual Tutor API", version="0.1.0")
store = LessonStore()


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/lessons")
def list_lessons() -> list[str]:
    return store.list_ids()


@app.get(
    "/api/lessons/{lesson_id}",
    response_model=Lesson,
    response_model_by_alias=True,
    responses={404: {"description": "No such lesson"}, 422: {"description": "Lesson file failed validation"}},
)
def get_lesson(lesson_id: str):
    try:
        return store.load(lesson_id)
    except LessonNotFound:
        raise HTTPException(status_code=404, detail="Lesson not found") from None
    except LessonInvalid as exc:
        # The file exists but isn't a lesson the player can trust: say exactly what failed.
        return JSONResponse(
            status_code=422,
            content={"detail": "Lesson failed validation", "errors": exc.errors},
        )
