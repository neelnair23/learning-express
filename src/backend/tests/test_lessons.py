# AI attribution: written with Claude Code (Anthropic).
import copy
import json

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.lesson_schema import Lesson
from app.lesson_store import DEFAULT_LESSON_DIR
from app.main import app

client = TestClient(app)
SAMPLE_PATH = DEFAULT_LESSON_DIR / "quadratic-parameter.json"


def sample() -> dict:
    return json.loads(SAMPLE_PATH.read_text(encoding="utf-8"))


@pytest.mark.parametrize("path", sorted(DEFAULT_LESSON_DIR.glob("*.json")), ids=lambda p: p.stem)
def test_every_stored_lesson_validates(path):
    Lesson.model_validate(json.loads(path.read_text(encoding="utf-8")))


def test_sample_covers_all_scene_types():
    types = {s.type for s in Lesson.model_validate(sample()).scenes}
    assert types == {"explanation", "equations", "graph", "practice"}


def test_api_serves_lesson_with_camel_case_keys():
    res = client.get("/api/lessons/quadratic-parameter")
    assert res.status_code == 200
    body = res.json()
    assert body["schemaVersion"] == 1
    graph = next(s for s in body["scenes"] if s["type"] == "graph")
    assert graph["xRange"] == [-4, 4]
    assert "durationMs" in graph["steps"][0]


def test_api_lists_and_404s():
    assert "quadratic-parameter" in client.get("/api/lessons").json()
    assert client.get("/api/lessons/does-not-exist").status_code == 404
    assert client.get("/api/lessons/..%2Fsecrets").status_code == 404


def _mutate(fn) -> dict:
    data = copy.deepcopy(sample())
    fn(data)
    return data


def _scene(data, type_):
    return next(s for s in data["scenes"] if s["type"] == type_)


@pytest.mark.parametrize(
    "mutation",
    [
        pytest.param(lambda d: d["scenes"][0].update(type="script"), id="unknown-scene-type"),
        pytest.param(lambda d: d["scenes"][0].update(code="alert(1)"), id="extra-field"),
        pytest.param(lambda d: d["scenes"][0]["sourceRefs"].append("nope"), id="unknown-source"),
        pytest.param(lambda d: _scene(d, "practice").update(correctIndex=9), id="bad-answer"),
        pytest.param(lambda d: _scene(d, "graph")["steps"][0].update(value=50), id="value-oob"),
        pytest.param(lambda d: _scene(d, "graph").update(function="exec"), id="unknown-fn"),
        pytest.param(lambda d: _scene(d, "graph")["parameter"].update(name="b"), id="bad-param"),
        pytest.param(lambda d: d["scenes"][1].update(id=d["scenes"][0]["id"]), id="dup-scene"),
    ],
)
def test_invalid_lessons_are_rejected(mutation):
    with pytest.raises(ValidationError):
        Lesson.model_validate(_mutate(mutation))


# --- error responses ------------------------------------------------------------

FIXTURES = __import__("pathlib").Path(__file__).parent / "fixtures"


def test_stress_fixture_validates():
    # The worst-case lesson the frontend is hardened against must itself be a valid lesson.
    Lesson.model_validate(json.loads((FIXTURES / "stress-lesson.json").read_text(encoding="utf-8")))


@pytest.fixture
def temp_store(tmp_path, monkeypatch):
    import app.main as main
    from app.lesson_store import LessonStore

    monkeypatch.setattr(main, "store", LessonStore(tmp_path))
    return tmp_path


def test_invalid_lesson_returns_422_with_field_errors(temp_store):
    data = sample()
    data["scenes"][0]["steps"][0]["durationMs"] = 5
    (temp_store / "broken.json").write_text(json.dumps(data), encoding="utf-8")
    res = client.get("/api/lessons/broken")
    assert res.status_code == 422
    body = res.json()
    assert body["detail"] == "Lesson failed validation"
    assert {"loc": "scenes.0.steps.0.durationMs", "msg": "Input should be greater than or equal to 500"} in body["errors"]


def test_malformed_json_returns_422(temp_store):
    (temp_store / "garbled.json").write_text("{ not json", encoding="utf-8")
    res = client.get("/api/lessons/garbled")
    assert res.status_code == 422
    assert res.json()["errors"][0]["loc"] == "(file)"
