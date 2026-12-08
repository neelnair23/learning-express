"""Narration: each step's `narration` line spoken by Kokoro, a local text-to-speech model.

This is the last stage of the pipeline: MiniLM (retrieval) -> Gemini (lesson) -> Kokoro
(speech). Kokoro-82M runs on the CPU at roughly twice real time, so a lesson's 15-25 lines
take well under a minute. To make audio "instant on click":

- right after a lesson is saved, a background worker narrates every step in lesson order
  (narrate_lesson_in_background), so the first steps are ready first;
- clips are cached on disk under data/audio/, keyed by a hash of (voice, text), so a line
  is only ever synthesised once and lessons that share a line share the clip;
- if a step is requested before its clip exists, it's synthesised on the spot (~2 s).

Kokoro is optional at runtime: if it isn't installed or can't load, narration reports
itself unavailable and the player falls back to timed, silent steps.

AI attribution: written with Claude Code (Anthropic).
"""

from __future__ import annotations

import hashlib
import io
import logging
import os
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Protocol

from .lesson_schema import Lesson
from .speech_text import spoken

log = logging.getLogger("learning_express.narration")

DEFAULT_AUDIO_DIR = Path(__file__).resolve().parent.parent / "data" / "audio"
VOICE = "af_heart"  # American English, Kokoro's highest-rated voice
SAMPLE_RATE = 24_000


class NarrationUnavailable(Exception):
    """Text-to-speech can't run here (Kokoro missing or failed to load)."""


class Synthesizer(Protocol):
    def synthesize(self, text: str) -> bytes:
        """WAV bytes for `text`."""
        ...


class KokoroSynthesizer:
    """Kokoro-82M, loaded on first use and kept. One clip at a time: the model isn't
    shared safely across threads, and on a CPU parallel synthesis wouldn't be faster."""

    def __init__(self, voice: str = VOICE) -> None:
        self.voice = voice
        self._pipeline = None
        self._lock = threading.Lock()

    def _load(self):
        if self._pipeline is None:
            try:
                from kokoro import KPipeline
            except ImportError as exc:
                raise NarrationUnavailable("Kokoro isn't installed (pip install kokoro soundfile)") from exc
            try:
                self._pipeline = KPipeline(lang_code="a", repo_id="hexgrad/Kokoro-82M")
            except Exception as exc:  # noqa: BLE001 - e.g. weights couldn't be downloaded
                raise NarrationUnavailable(f"Kokoro couldn't load: {exc}") from exc
        return self._pipeline

    def warm_up(self) -> None:
        with self._lock:
            self._load()

    def synthesize(self, text: str) -> bytes:
        import numpy as np
        import soundfile as sf

        with self._lock:
            pipeline = self._load()
            chunks = [audio.numpy() if hasattr(audio, "numpy") else audio
                      for _, _, audio in pipeline(text, voice=self.voice)]
        buf = io.BytesIO()
        sf.write(buf, np.concatenate(chunks) if chunks else np.zeros(1), SAMPLE_RATE, format="WAV", subtype="PCM_16")
        return buf.getvalue()


class AudioCache:
    """WAV clips on disk, one per distinct (voice, spoken text). Math in a line is written
    out as words first (speech_text.spoken), and the clip is keyed by that spoken form, so
    changing those rules makes fresh clips instead of serving stale ones."""

    def __init__(self, synth: Synthesizer, root: Path = DEFAULT_AUDIO_DIR, voice: str = VOICE) -> None:
        self.synth, self.root, self.voice = synth, root, voice

    def path_for(self, text: str) -> Path:
        digest = hashlib.sha256(f"{self.voice}\n{spoken(text)}".encode("utf-8")).hexdigest()[:24]
        return self.root / f"{digest}.wav"

    def get(self, text: str) -> Path:
        """The clip for `text`, synthesising it first if needed."""
        path = self.path_for(text)
        if not path.exists():
            data = self.synth.synthesize(spoken(text))
            path.parent.mkdir(parents=True, exist_ok=True)
            tmp = path.with_suffix(f".{os.getpid()}.{threading.get_ident()}.tmp")
            tmp.write_bytes(data)
            os.replace(tmp, path)  # atomic: a reader never sees half a file
        return path


_worker = ThreadPoolExecutor(max_workers=1, thread_name_prefix="narration")


def narrate_lesson(cache: AudioCache, lesson: Lesson) -> int:
    """Make the clip for every step, in lesson order. Returns how many were synthesised."""
    made = 0
    for scene in lesson.scenes:
        for step in scene.steps:
            if not cache.path_for(step.narration).exists():
                cache.get(step.narration)
                made += 1
    return made


def narrate_lesson_in_background(cache: AudioCache, lesson: Lesson) -> None:
    def job() -> None:
        try:
            made = narrate_lesson(cache, lesson)
            log.info("Narration ready for %s (%d new clips)", lesson.id, made)
        except NarrationUnavailable as exc:
            log.warning("No narration for %s: %s", lesson.id, exc)
        except Exception:  # noqa: BLE001 - narration must never break a lesson
            log.exception("Narration failed for %s", lesson.id)

    _worker.submit(job)
