"""Generation pipeline tests. No network: a fake model stands in for Gemini."""

import base64
import http.client
import io
import json
import urllib.error

import pytest
from fastapi.testclient import TestClient

import app.main as main
from app.generation.providers import Attachment, GeminiProvider, GenerationUnavailable
from app.generation.schema import for_gemini, generation_schema
from app.lesson_store import DEFAULT_LESSON_DIR, LessonStore

SAMPLE = json.loads((DEFAULT_LESSON_DIR / "quadratic-parameter.json").read_text(encoding="utf-8"))
client = TestClient(main.app)


class FakeModel:
    """Returns queued raw outputs in order and records what it was asked."""

    def __init__(self, *outputs: str):
        self.outputs = list(outputs)
        self.calls: list[dict] = []

    def generate(self, *, instructions, attachments, schema, feedback=None):
        self.calls.append({"instructions": instructions, "attachments": list(attachments), "feedback": feedback})
        return self.outputs.pop(0), "fake-model"


@pytest.fixture
def temp_store(tmp_path, monkeypatch):
    store = LessonStore(tmp_path)
    monkeypatch.setattr(main, "store", store)
    return store


@pytest.fixture
def use_model():
    def install(model):
        main.app.dependency_overrides[main.get_generator] = lambda: model
        return model

    yield install
    main.app.dependency_overrides.clear()


def b64(data: bytes) -> str:
    return base64.b64encode(data).decode()


# --- endpoint ------------------------------------------------------------------


def test_generates_validates_saves_and_serves_a_lesson(temp_store, use_model):
    model = use_model(FakeModel(json.dumps(SAMPLE)))
    res = client.post(
        "/api/lessons/generate",
        json={
            "question": "How does a change the graph?",
            "notes": "y = a x^2 ...",
            "files": [{"name": "notes.png", "mimeType": "image/png", "data": b64(b"\x89PNG fake")}],
        },
    )
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["model"] == "fake-model"
    assert body["id"].startswith("how-a-shapes-the-parabola") and body["id"] != SAMPLE["id"]
    # The model saw the question, the notes, and the image bytes.
    call = model.calls[0]
    assert "How does a change the graph?" in call["instructions"] and "y = a x^2" in call["instructions"]
    assert call["attachments"][0] == Attachment("notes.png", "image/png", b"\x89PNG fake")
    # Saved and immediately servable by the normal endpoint.
    lesson = client.get(f"/api/lessons/{body['id']}").json()
    assert lesson["title"] == SAMPLE["title"] and len(lesson["scenes"]) == 4


def test_retries_once_with_validation_feedback(temp_store, use_model):
    broken = json.loads(json.dumps(SAMPLE))
    broken["scenes"][3]["correctIndex"] = 9
    model = use_model(FakeModel(json.dumps(broken), json.dumps(SAMPLE)))
    res = client.post("/api/lessons/generate", json={"question": "Explain a", "notes": "notes"})
    assert res.status_code == 201
    assert model.calls[0]["feedback"] is None
    assert "correctIndex out of range" in model.calls[1]["feedback"]


def test_gives_up_after_repeated_invalid_output(temp_store, use_model):
    use_model(FakeModel("not json", json.dumps({"schemaVersion": 1})))
    res = client.post("/api/lessons/generate", json={"question": "Explain a", "notes": "notes"})
    assert res.status_code == 502
    assert res.json()["errors"]  # what failed is reported
    assert temp_store.list_ids() == []  # nothing invalid is saved


def test_requires_materials(temp_store, use_model):
    use_model(FakeModel())
    res = client.post("/api/lessons/generate", json={"question": "Explain a"})
    assert res.status_code == 400


def test_rejects_unsupported_files(temp_store, use_model):
    use_model(FakeModel())
    res = client.post(
        "/api/lessons/generate",
        json={"question": "Explain a", "files": [{"name": "a.exe", "mimeType": "application/x-msdownload", "data": b64(b"MZ")}]},
    )
    assert res.status_code == 415


def test_rejects_oversized_uploads(temp_store, use_model, monkeypatch):
    use_model(FakeModel())
    monkeypatch.setattr(main, "MAX_TOTAL_BYTES", 10)
    res = client.post(
        "/api/lessons/generate",
        json={"question": "Explain a", "files": [{"name": "big.pdf", "mimeType": "application/pdf", "data": b64(b"x" * 11)}]},
    )
    assert res.status_code == 413


def test_explains_missing_api_key(temp_store, monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    res = client.post("/api/lessons/generate", json={"question": "Explain a", "notes": "notes"})
    assert res.status_code == 503
    assert "GEMINI_API_KEY" in res.json()["detail"]


def test_busy_models_become_a_503(temp_store, use_model):
    class Busy:
        def generate(self, **_):
            raise GenerationUnavailable("Every Gemini model is busy")

    use_model(Busy())
    res = client.post("/api/lessons/generate", json={"question": "Explain a", "notes": "notes"})
    assert res.status_code == 503 and "busy" in res.json()["detail"]


def test_unexpected_crash_still_explains_itself(temp_store, use_model):
    class Broken:
        def generate(self, **_):
            raise RuntimeError("something odd")

    use_model(Broken())
    res = client.post("/api/lessons/generate", json={"question": "Explain a", "notes": "notes"})
    assert res.status_code == 500
    body = res.json()
    assert "Something went wrong while making the lesson" in body["detail"]
    assert body["errors"] == ["RuntimeError: something odd"]


# --- schema adaptation ---------------------------------------------------------


def test_gemini_schema_drops_unsupported_keywords():
    adapted = json.dumps(for_gemini(generation_schema()))
    for keyword in ('"const"', '"oneOf"', '"discriminator"'):
        assert keyword not in adapted
    scenes = generation_schema()["properties"]["scenes"]
    assert scenes["minItems"] == 3
    assert "maxItems" not in scenes  # Gemini 400s on maxItems >= 5 for this array; the prompt asks for <= 6
    assert '"enum": ["quadratic"]' in adapted


# --- Gemini provider (fake transport) --------------------------------------------


class FakeResponse(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def gemini_ok(text: str) -> FakeResponse:
    return FakeResponse(json.dumps({"candidates": [{"content": {"parts": [{"text": text}]}}]}).encode())


def http_error(code: int) -> urllib.error.HTTPError:
    return urllib.error.HTTPError("https://example", code, "err", {}, io.BytesIO(b"{}"))


def test_provider_falls_back_when_a_model_is_busy():
    seen = []

    def opener(req, timeout):
        model = req.full_url.split("/models/")[1].split(":")[0]
        seen.append(model)
        if model == "big":
            raise http_error(503)
        return gemini_ok('{"ok": true}')

    provider = GeminiProvider("k", ["big", "small"], opener=opener, sleep=lambda s: None)
    text, model = provider.generate(instructions="x", attachments=[], schema={})
    assert (text, model) == ('{"ok": true}', "small")
    assert seen == ["big", "big", "small"]  # one retry on the busy model, then fall through


def test_provider_reports_bad_key_and_total_unavailability():
    def bad_key(req, timeout):
        raise http_error(403)

    with pytest.raises(GenerationUnavailable, match="API key"):
        GeminiProvider("k", ["m"], opener=bad_key).generate(instructions="x", attachments=[], schema={})

    def always_busy(req, timeout):
        raise http_error(429)

    with pytest.raises(GenerationUnavailable, match="busy"):
        GeminiProvider("k", ["a", "b"], opener=always_busy, sleep=lambda s: None).generate(
            instructions="x", attachments=[], schema={}
        )


@pytest.mark.parametrize(
    "failure",
    [TimeoutError("The read operation timed out"), ConnectionResetError(10054, "reset"), http.client.IncompleteRead(b"")],
)
def test_provider_moves_on_after_network_failures(failure):
    def opener(req, timeout):
        if "/models/big:" in req.full_url:
            raise failure
        return gemini_ok('{"ok": true}')

    provider = GeminiProvider("k", ["big", "small"], opener=opener, sleep=lambda s: None)
    assert provider.generate(instructions="x", attachments=[], schema={}) == ('{"ok": true}', "small")


def test_provider_treats_an_unreadable_reply_as_unavailable():
    def opener(req, timeout):
        return FakeResponse(b"<html>proxy error</html>")

    with pytest.raises(GenerationUnavailable, match="unreadable reply"):
        GeminiProvider("k", ["m"], opener=opener).generate(instructions="x", attachments=[], schema={})


def test_provider_sends_files_inline_and_never_puts_the_key_in_the_url():
    captured = {}

    def opener(req, timeout):
        captured["url"] = req.full_url
        captured["headers"] = dict(req.header_items())
        captured["body"] = json.loads(req.data)
        return gemini_ok("{}")

    GeminiProvider("secret-key", ["m"], opener=opener).generate(
        instructions="teach", attachments=[Attachment("n.pdf", "application/pdf", b"%PDF")], schema={"type": "object"}
    )
    assert "secret-key" not in captured["url"]
    assert captured["headers"]["X-goog-api-key"] == "secret-key"
    parts = captured["body"]["contents"][0]["parts"]
    assert parts[0]["inline_data"] == {"mime_type": "application/pdf", "data": b64(b"%PDF")}
    assert captured["body"]["generationConfig"]["responseJsonSchema"] == {"type": "object"}


# --- Prompt versions (AI attribution: written with Claude Code, Anthropic) ---

def test_prompt_versions_extend_the_baseline():
    from app.generation.prompt import build_instructions

    base = build_instructions("How does a change y = ax^2?", "my notes")
    strict = build_instructions("How does a change y = ax^2?", "my notes", "strict")
    fewshot = build_instructions("How does a change y = ax^2?", "my notes", "fewshot")
    assert "Citation rules (strict)" not in base
    assert "Citation rules (strict)" in strict and "Examples" not in strict
    assert "Citation rules (strict)" in fewshot and "GOOD source" in fewshot
    for text in (base, strict, fewshot):
        assert text.endswith("Student's pasted notes:\nmy notes")


def test_unknown_prompt_version_is_rejected():
    from app.generation.prompt import build_instructions

    with pytest.raises(ValueError):
        build_instructions("q", "", "nope")
