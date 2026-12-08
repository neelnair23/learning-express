# AI attribution: written with Claude Code (Anthropic).
"""FastAPI entry point: serve validated lessons from local files, and generate new ones."""

from __future__ import annotations

import base64
import binascii
import logging
import os
import threading
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from . import config
from .generation.providers import Attachment, GeminiProvider, GenerationUnavailable, LessonModel
from .generation.service import LessonGenerationFailed, generate_lesson
from .grounding import label_sources
from .lesson_schema import Lesson
from .lesson_store import LessonInvalid, LessonNotFound, LessonStore
from .materials import prepare
from .narration import AudioCache, KokoroSynthesizer, NarrationUnavailable, narrate_lesson_in_background
from .retrieval import Retriever

config.load_env_file()

# Generation steps go to the uvicorn terminal, in uvicorn's style. The API key is never logged.
log = logging.getLogger("learning_express")
if not log.handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("%(levelname)-9s %(message)s"))
    log.addHandler(_handler)
    log.setLevel(logging.INFO)
    log.propagate = False

# Narration clips (Kokoro). None when narration is turned off.
audio_cache: AudioCache | None = AudioCache(KokoroSynthesizer()) if config.narration_enabled() else None


def get_audio_cache() -> AudioCache | None:
    return audio_cache


def _warm_up_models() -> None:
    """Load the embedding model and Kokoro in the background so the first lesson isn't slowed."""
    if os.environ.get("VT_NO_WARMUP"):
        return

    def load() -> None:
        try:
            from .retrieval.retriever import _embedder

            _embedder("minilm")
            log.info("Embedding model ready")
        except Exception:  # noqa: BLE001 - retrieval falls back to the original files
            log.exception("Couldn't load the embedding model; lessons will use the original files")
        if audio_cache is not None and isinstance(audio_cache.synth, KokoroSynthesizer):
            try:
                audio_cache.synth.warm_up()
                log.info("Narration model ready")
            except NarrationUnavailable as exc:
                log.warning("Narration is off: %s", exc)

    threading.Thread(target=load, daemon=True).start()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    _warm_up_models()
    yield


app = FastAPI(title="Learning Express API", version="0.3.0", lifespan=lifespan)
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


@app.get(
    "/api/lessons/{lesson_id}/audio/{scene}/{step}",
    response_class=FileResponse,
    responses={404: {"description": "No such lesson or step"}, 503: {"description": "Narration unavailable"}},
)
def step_audio(lesson_id: str, scene: int, step: int, cache: AudioCache | None = Depends(get_audio_cache)):
    """The spoken narration for one step (WAV). Usually pre-made right after the lesson was
    created; otherwise synthesised now (~2 s)."""
    try:
        lesson = store.load(lesson_id)
    except (LessonNotFound, LessonInvalid):
        raise HTTPException(status_code=404, detail="Lesson not found") from None
    if not (0 <= scene < len(lesson.scenes) and 0 <= step < len(lesson.scenes[scene].steps)):
        raise HTTPException(status_code=404, detail="No such step")
    if cache is None:
        raise HTTPException(status_code=503, detail="Narration is turned off")
    try:
        path = cache.get(lesson.scenes[scene].steps[step].narration)
    except NarrationUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from None
    # The clip is fixed for this text and voice, so browsers may keep it.
    return FileResponse(path, media_type="audio/wav", headers={"Cache-Control": "public, max-age=86400"})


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
            detail="Lesson generation isn't set up yet: add GEMINI_API_KEY to src/backend/.env and restart the backend.",
        )
    return GeminiProvider(key, config.gemini_models())


@app.post("/api/lessons/generate", status_code=201, response_model=GenerateResponse)
def generate(
    req: GenerateRequest,
    generator: LessonModel = Depends(get_generator),
    retriever: Retriever = Depends(get_retriever),
    cache: AudioCache | None = Depends(get_audio_cache),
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
            finalize=lambda lesson: label_sources(lesson, prepared.pages, prepared.has_images).model_copy(
                update={"retrieval": prepared.retrieval_record()}
            ),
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
    if cache is not None:
        narrate_lesson_in_background(cache, lesson)  # audio ready by the time the student presses play
    return GenerateResponse(id=lesson.id, title=lesson.title, model=model_name)
