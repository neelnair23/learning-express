"""Narration: audio cache, background narration and the audio endpoint (fake voice, no Kokoro).

AI attribution: written with Claude Code (Anthropic).
"""

import json

import pytest
from fastapi.testclient import TestClient

import app.main as main
import app.narration as narration
from app.lesson_schema import Lesson
from app.lesson_store import DEFAULT_LESSON_DIR, LessonStore
from app.narration import AudioCache, NarrationUnavailable
from app.speech_text import spoken

SAMPLE = json.loads((DEFAULT_LESSON_DIR / "quadratic-parameter.json").read_text(encoding="utf-8"))
client = TestClient(main.app)


class FakeVoice:
    def __init__(self, fail=False):
        self.said, self.fail = [], fail

    def synthesize(self, text):
        if self.fail:
            raise NarrationUnavailable("no voice here")
        self.said.append(text)
        return b"RIFF" + text.encode()


@pytest.fixture
def cache(tmp_path):
    voice = FakeVoice()
    c = AudioCache(voice, tmp_path / "audio")
    main.app.dependency_overrides[main.get_audio_cache] = lambda: c
    yield c
    main.app.dependency_overrides.clear()


def test_each_line_is_synthesised_once(cache):
    first = cache.get("Hello there.")
    again = cache.get("Hello there.")
    assert first == again and first.read_bytes() == b"RIFFHello there."
    assert cache.synth.said == ["Hello there."]


def test_narrate_lesson_makes_every_step_in_order(cache):
    lesson = Lesson.model_validate(SAMPLE)
    lines = [spoken(step.narration) for scene in lesson.scenes for step in scene.steps]
    made = narration.narrate_lesson(cache, lesson)
    assert made == len(set(lines))
    assert cache.synth.said == list(dict.fromkeys(lines))  # lesson order, duplicates once


def test_audio_endpoint_serves_a_step(cache):
    res = client.get("/api/lessons/quadratic-parameter/audio/0/0")
    assert res.status_code == 200 and res.headers["content-type"] == "audio/wav"
    assert res.content == b"RIFF" + spoken(SAMPLE["scenes"][0]["steps"][0]["narration"]).encode()


def test_audio_endpoint_rejects_unknown_steps(cache):
    assert client.get("/api/lessons/quadratic-parameter/audio/0/99").status_code == 404
    assert client.get("/api/lessons/quadratic-parameter/audio/-1/0").status_code == 404
    assert client.get("/api/lessons/no-such-lesson/audio/0/0").status_code == 404


def test_audio_endpoint_reports_unavailable_narration(tmp_path):
    main.app.dependency_overrides[main.get_audio_cache] = lambda: None
    try:
        assert client.get("/api/lessons/quadratic-parameter/audio/0/0").status_code == 503
        broken = AudioCache(FakeVoice(fail=True), tmp_path)
        main.app.dependency_overrides[main.get_audio_cache] = lambda: broken
        assert client.get("/api/lessons/quadratic-parameter/audio/0/0").status_code == 503
    finally:
        main.app.dependency_overrides.clear()


def test_a_new_lesson_is_narrated_in_the_background(cache, tmp_path, monkeypatch):
    monkeypatch.setattr(main, "store", LessonStore(tmp_path / "lessons"))

    class Model:
        def generate(self, **_):
            return json.dumps(SAMPLE), "fake-model"

    class Retriever:
        k = 10

        def retrieve(self, *_):
            raise AssertionError("no PDFs, no retrieval")

    main.app.dependency_overrides[main.get_generator] = lambda: Model()
    main.app.dependency_overrides[main.get_retriever] = lambda: Retriever()
    res = client.post("/api/lessons/generate", json={"question": "Explain a", "notes": "some notes"})
    assert res.status_code == 201
    narration._worker.submit(lambda: None).result(timeout=10)  # wait for the queued job
    first_line = SAMPLE["scenes"][0]["steps"][0]["narration"]
    assert cache.path_for(first_line).exists()
