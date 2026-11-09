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
