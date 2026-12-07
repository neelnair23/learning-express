"""FastAPI entry point: serve validated lessons from local files, and generate new ones."""

from __future__ import annotations

import base64
import binascii
import logging
import os
import threading
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from . import config
from .generation.providers import Attachment, GeminiProvider, GenerationUnavailable, LessonModel
from .generation.service import LessonGenerationFailed, generate_lesson
from .grounding import label_sources
from .lesson_schema import Lesson
from .lesson_store import LessonInvalid, LessonNotFound, LessonStore
from .materials import prepare
from .retrieval import Retriever

config.load_env_file()

# Generation steps go to the uvicorn terminal, in uvicorn's style. The API key is never logged.
log = logging.getLogger("visual_tutor")
if not log.handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("%(levelname)-9s %(message)s"))
    log.addHandler(_handler)
    log.setLevel(logging.INFO)
    log.propagate = False

def _warm_up_embedder() -> None:
    """Load the embedding model in the background so the first lesson isn't slowed by it."""
    if os.environ.get("VT_NO_WARMUP"):
        return

    def load() -> None:
        try:
            from .retrieval.retriever import _embedder

            _embedder("minilm")
            log.info("Embedding model ready")
        except Exception:  # noqa: BLE001 - retrieval falls back to the original files
            log.exception("Couldn't load the embedding model; lessons will use the original files")

    threading.Thread(target=load, daemon=True).start()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    _warm_up_embedder()
    yield


app = FastAPI(title="Visual Tutor API", version="0.3.0", lifespan=lifespan)
store = LessonStore()


def get_retriever() -> Retriever:
    """The app's retriever: MiniLM, one chunk per page, no reranker (the best setup
    in results/retrieval.md)."""
    return Retriever("minilm", "page", rerank=False, k=config.retrieval_pages())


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


# --- generation ------------------------------------------------------------------

# Files the model reads directly. Text files are passed through as text/plain.
ALLOWED_TYPES = {
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/webp",
    "image/heic",
    "image/heif",
    "text/plain",
    "text/markdown",
}
# Gemini caps a request with inline data at 20 MB; leave room for the prompt and schema.
MAX_TOTAL_BYTES = 18 * 1024 * 1024


class UploadedFile(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    name: str = Field(min_length=1, max_length=200)
    mime_type: str = Field(alias="mimeType", max_length=100)
    data: str = Field(description="base64-encoded file bytes")


class GenerateRequest(BaseModel):
    question: str = Field(min_length=3, max_length=500)
    notes: str = Field(default="", max_length=50_000)
    files: list[UploadedFile] = Field(default_factory=list, max_length=10)


class GenerateResponse(BaseModel):
    id: str
    title: str
    model: str


def get_generator() -> LessonModel:
    key = config.gemini_api_key()
    if not key:
        raise HTTPException(
            status_code=503,
            detail="Lesson generation isn't set up yet: add GEMINI_API_KEY to backend/.env and restart the backend.",
        )
    return GeminiProvider(key, config.gemini_models())


@app.post("/api/lessons/generate", status_code=201, response_model=GenerateResponse)
def generate(
    req: GenerateRequest,
    generator: LessonModel = Depends(get_generator),
    retriever: Retriever = Depends(get_retriever),
):
    if not req.notes.strip() and not req.files:
        raise HTTPException(status_code=400, detail="Add some notes or at least one file to learn from.")

    attachments: list[Attachment] = []
    total = 0
    for f in req.files:
        mime = f.mime_type.lower()
        if mime not in ALLOWED_TYPES:
            raise HTTPException(
                status_code=415,
                detail=f"“{f.name}” isn't a supported file type. Use PDFs, images (PNG, JPEG, WebP, HEIC) or text files.",
            )
        try:
            data = base64.b64decode(f.data, validate=True)
        except (binascii.Error, ValueError):
            raise HTTPException(status_code=400, detail=f"“{f.name}” couldn't be read.") from None
        total += len(data)
        if total > MAX_TOTAL_BYTES:
            raise HTTPException(
                status_code=413,
                detail=f"Files are too large together (limit {MAX_TOTAL_BYTES // (1024 * 1024)} MB). Remove some or use smaller ones.",
            )
        attachments.append(Attachment(f.name, "text/plain" if mime == "text/markdown" else mime, data))

    log.info(
        "Generating a lesson: %d-char question, %d chars of notes, files: %s",
        len(req.question), len(req.notes),
        ", ".join(f"{a.name} ({a.mime_type}, {len(a.data) // 1024} KB)" for a in attachments) or "none",
    )
    try:
        # RAG: send the model only the most relevant PDF pages; check citations against everything.
        prepared = prepare(req.question, req.notes, attachments, retriever)
        lesson, model_name = generate_lesson(
            generator, store, question=req.question, notes=req.notes, attachments=prepared.attachments,
            prompt=config.lesson_prompt(),
            finalize=lambda lesson: label_sources(lesson, prepared.pages, prepared.has_images),
        )
        log.info(
            "Citations: %s",
            ", ".join(f"{s.id}={s.check}" for s in lesson.sources) or "none",
        )
    except GenerationUnavailable as exc:
        log.warning("Generation unavailable: %s", exc)
        raise HTTPException(status_code=503, detail=str(exc)) from None
    except LessonGenerationFailed as exc:
        return JSONResponse(
            status_code=502,
            content={
                "detail": "The model couldn't produce a valid lesson this time. Try again, or make the question more specific.",
                "errors": exc.errors,
            },
        )
    except Exception as exc:
        # Anything unexpected: full traceback in the terminal, a readable message for the student.
        log.exception("Lesson generation crashed")
        return JSONResponse(
            status_code=500,
            content={
                "detail": "Something went wrong while making the lesson. Try again; if it keeps happening, "
                "the backend terminal shows what failed.",
                "errors": [f"{type(exc).__name__}: {exc}"[:300]],
            },
        )
    return GenerateResponse(id=lesson.id, title=lesson.title, model=model_name)
