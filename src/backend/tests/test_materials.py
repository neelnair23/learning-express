"""RAG material preparation and citation labels (no network, no embedding model).

AI attribution: written with Claude Code (Anthropic).
"""

import base64
import json

import pymupdf
from fastapi.testclient import TestClient

import app.main as main
from app.generation.providers import Attachment
from app.grounding import label_sources
from app.lesson_schema import Lesson
from app.lesson_store import DEFAULT_LESSON_DIR, LessonStore
from app.materials import prepare
from app.retrieval import RetrievalResult

SAMPLE = json.loads((DEFAULT_LESSON_DIR / "quadratic-parameter.json").read_text(encoding="utf-8"))
PAGE_TEXT = [f"Page {i}: the coefficient changes how steep and wide the parabola is drawn, example {i}." for i in range(12)]


def make_pdf(texts: list[str]) -> bytes:
    doc = pymupdf.open()
    for t in texts:
        doc.new_page().insert_text((72, 72), t, fontsize=9)
    return doc.tobytes()


def page_count(data: bytes) -> int:
    with pymupdf.open(stream=data, filetype="pdf") as doc:
        return doc.page_count


class StubRetriever:
    """Stands in for the MiniLM retriever: returns fixed page indices."""

    def __init__(self, pages, k=3, fail=False):
        self.pages, self.k, self.fail, self.questions = pages, k, fail, []

    def retrieve(self, question, pages):
        self.questions.append(question)
        if self.fail:
            raise RuntimeError("model download failed")
        return RetrievalResult(hits=[], pages=list(self.pages))


# --- prepare -------------------------------------------------------------------


def test_large_pdf_is_cut_down_to_the_retrieved_pages():
    pdf = Attachment("book.pdf", "application/pdf", make_pdf(PAGE_TEXT))
    got = prepare("how does a change it?", "", [pdf], StubRetriever([7, 2, 3]))
    assert len(got.attachments) == 1 and page_count(got.attachments[0].data) == 3
    assert got.info["retrieval"] == {"book.pdf": [3, 4, 8]}  # 1-based, reading order
    assert len(got.pages) == 12  # citations are checked against the whole upload


def test_pages_map_back_to_the_right_pdf():
    a = Attachment("a.pdf", "application/pdf", make_pdf(PAGE_TEXT[:4]))
    b = Attachment("b.pdf", "application/pdf", make_pdf(PAGE_TEXT[4:8]))
    got = prepare("q", "", [a, b], StubRetriever([5, 0]))  # page 2 of b, page 1 of a
    assert [x.name for x in got.attachments] == ["a.pdf", "b.pdf"]
    assert got.info["retrieval"] == {"a.pdf": [1], "b.pdf": [2]}


def test_small_upload_skips_retrieval():
    pdf = Attachment("notes.pdf", "application/pdf", make_pdf(PAGE_TEXT[:2]))
    retriever = StubRetriever([0])
    got = prepare("q", "", [pdf], retriever)
    assert got.attachments == [pdf] and retriever.questions == []


def test_retrieval_failure_falls_back_to_the_original_files():
    pdf = Attachment("book.pdf", "application/pdf", make_pdf(PAGE_TEXT))
    got = prepare("q", "", [pdf], StubRetriever([], fail=True))
    assert got.attachments == [pdf]


def test_images_text_and_broken_pdfs_pass_through():
    img = Attachment("slide.png", "image/png", b"\x89PNG")
    txt = Attachment("notes.txt", "text/plain", b"my own typed notes about parabolas")
    bad = Attachment("broken.pdf", "application/pdf", b"%PDF-not-really")
    got = prepare("q", "pasted notes", [img, txt, bad], StubRetriever([0]))
    assert set(a.name for a in got.attachments) == {"slide.png", "notes.txt", "broken.pdf"}
    assert got.has_images
    assert got.pages == ["pasted notes", "my own typed notes about parabolas"]


# --- citation labels -------------------------------------------------------------


def lesson_with(excerpts: list[str]) -> Lesson:
    data = json.loads(json.dumps(SAMPLE))
    base = data["sources"][0]
    data["sources"] = [dict(base, id=f"s{i}", excerpt=e) for i, e in enumerate(excerpts)]
    for scene in data["scenes"]:
        scene["sourceRefs"] = ["s0"]
    return Lesson.model_validate(data)


NOTES = ["The leading coefficient controls how wide or narrow the parabola opens, and its sign sets the direction."]


def test_labels_verified_unverified_and_too_short():
    lesson = lesson_with([
        "The leading coefficient controls how wide or narrow the parabola opens",
        "Parabolas are the graphs of every possible cubic function in algebra",
        "a > 0",
    ])
    checks = [s.check for s in label_sources(lesson, NOTES).sources]
    assert checks == ["verified", "unverified", "unchecked"]


def test_unfound_quotes_are_unchecked_when_images_were_uploaded():
    lesson = lesson_with(["Parabolas are the graphs of every possible cubic function in algebra"])
    assert label_sources(lesson, NOTES, has_images=True).sources[0].check == "unchecked"


def test_model_cannot_set_its_own_check(tmp_path, monkeypatch):
    """A model-written "check" is discarded; only the server's citation check sets it."""
    data = json.loads(json.dumps(SAMPLE))
    for s in data["sources"]:
        s["check"] = "verified"
    monkeypatch.setattr(main, "store", LessonStore(tmp_path))

    class Model:
        def generate(self, **_):
            return json.dumps(data), "fake-model"

    main.app.dependency_overrides[main.get_generator] = lambda: Model()
    main.app.dependency_overrides[main.get_retriever] = lambda: StubRetriever([0])
    try:
        notes = "nothing in here matches the sample lesson's excerpts at all, not one sentence of it"
        res = TestClient(main.app).post("/api/lessons/generate", json={"question": "Explain a", "notes": notes})
    finally:
        main.app.dependency_overrides.clear()
    assert res.status_code == 201
    saved = json.loads((tmp_path / f"{res.json()['id']}.json").read_text(encoding="utf-8"))
    assert {s["check"] for s in saved["sources"]} <= {"unverified", "unchecked"}


# --- retrieval record on the lesson -------------------------------------------------


def test_retrieval_record_lists_the_picked_pages():
    pdf = Attachment("book.pdf", "application/pdf", make_pdf(PAGE_TEXT))
    record = prepare("q", "", [pdf], StubRetriever([7, 2, 3])).retrieval_record()
    assert record.total_pages == 12
    assert [(d.name, d.pages) for d in record.documents] == [("book.pdf", [3, 4, 8])]


def test_no_retrieval_record_when_retrieval_was_skipped():
    pdf = Attachment("short.pdf", "application/pdf", make_pdf(PAGE_TEXT[:3]))
    assert prepare("q", "", [pdf], StubRetriever([0])).retrieval_record() is None


def test_generated_lesson_carries_the_servers_retrieval_record(tmp_path, monkeypatch):
    """The saved lesson says which pages retrieval picked; a model-written record is dropped."""
    data = json.loads(json.dumps(SAMPLE))
    data["retrieval"] = {"totalPages": 999, "documents": [{"name": "made-up.pdf", "pages": [1]}]}
    monkeypatch.setattr(main, "store", LessonStore(tmp_path))

    class Model:
        def generate(self, **_):
            return json.dumps(data), "fake-model"

    main.app.dependency_overrides[main.get_generator] = lambda: Model()
    main.app.dependency_overrides[main.get_retriever] = lambda: StubRetriever([7, 2, 3])
    pdf = base64.b64encode(make_pdf(PAGE_TEXT)).decode()
    try:
        res = TestClient(main.app).post(
            "/api/lessons/generate",
            json={"question": "Explain a", "files": [{"name": "book.pdf", "mimeType": "application/pdf", "data": pdf}]},
        )
    finally:
        main.app.dependency_overrides.clear()
    assert res.status_code == 201, res.text
    saved = json.loads((tmp_path / f"{res.json()['id']}.json").read_text(encoding="utf-8"))
    assert saved["retrieval"] == {"totalPages": 12, "documents": [{"name": "book.pdf", "pages": [3, 4, 8]}]}


def test_model_never_sees_the_server_only_fields():
    from app.generation.schema import generation_schema

    schema = json.dumps(generation_schema())
    assert "retrieval" not in schema and "Retrieval" not in schema and '"check"' not in schema



# --- hybrid search fusion ----------------------------------------------------------


def test_rrf_rewards_items_both_rankings_like():
    import numpy as np

    from app.retrieval.retriever import rrf

    dense = np.array([0.9, 0.1, 0.8, 0.2])  # ranks: item0 1st, item2 2nd, item3 3rd, item1 4th
    keyword = np.array([0.0, 9.0, 8.0, 1.0])  # ranks: item1 1st, item2 2nd, item3 3rd, item0 4th
    fused = rrf([dense, keyword])
    assert int(np.argmax(fused)) == 2  # 2nd in both beats 1st in one but last in the other
    assert fused[3] < fused[0] and fused[3] < fused[1]  # 3rd in both: below the one-sided winners


def test_app_uses_the_fewshot_prompt_by_default(tmp_path, monkeypatch):
    seen = []

    class Model:
        def generate(self, *, instructions, **_):
            seen.append(instructions)
            return json.dumps(SAMPLE), "fake-model"

    monkeypatch.setattr(main, "store", LessonStore(tmp_path))
    monkeypatch.delenv("LESSON_PROMPT", raising=False)
    main.app.dependency_overrides[main.get_generator] = lambda: Model()
    main.app.dependency_overrides[main.get_retriever] = lambda: StubRetriever([0])
    try:
        res = TestClient(main.app).post("/api/lessons/generate", json={"question": "Explain a", "notes": "notes"})
    finally:
        main.app.dependency_overrides.clear()
    assert res.status_code == 201
    assert "Citation rules (strict)" in seen[0] and "GOOD source" in seen[0]
