# AI attribution: written with Claude Code (Anthropic).
"""Lesson document schema.

A lesson is pure data: the model (later) and humans (now) author JSON that
must validate against these classes. Nothing in a lesson is ever executed;
the frontend maps each scene ``type`` to a fixed React component and each
graph ``function`` to a fixed evaluator in its function registry.

JSON keys are camelCase (``durationMs``); Python attributes are snake_case.
"""

from __future__ import annotations

from typing import Annotated, Literal, Union

from pydantic import BaseModel, ConfigDict, Field, model_validator
from pydantic.alias_generators import to_camel

SCHEMA_VERSION = 1

Slug = Annotated[str, Field(pattern=r"^[a-z0-9][a-z0-9-]*$", max_length=64)]
ShortText = Annotated[str, Field(min_length=1, max_length=200)]
LongText = Annotated[str, Field(min_length=1, max_length=2000)]

# Graph function families the frontend knows how to evaluate.
# Must stay in sync with src/frontend/src/math/functions.ts.
GRAPH_FUNCTIONS: dict[str, tuple[str, ...]] = {
    "quadratic": ("a",),  # y = a * x^2
}


class Model(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, extra="forbid"
    )


# --- shared pieces -----------------------------------------------------------


class Source(Model):
    id: Slug
    title: ShortText
    locator: ShortText | None = None  # e.g. "Section 2.3, p. 41"
    excerpt: LongText
    # Set by the server's citation check (app.grounding), never by the model:
    # verified = found in the uploaded text; unverified = not found word-for-word;
    # unchecked = couldn't be checked (e.g. it may come from a screenshot).
    check: Literal["verified", "unverified", "unchecked"] | None = None


class Step(Model):
    """One timed beat of a scene: narration plus how long it stays up."""

    narration: LongText
    duration_ms: int = Field(ge=500, le=60_000)


class SceneBase(Model):
    id: Slug
    title: ShortText
    source_refs: list[Slug] = Field(default_factory=list)


# --- explanation -------------------------------------------------------------


class TextSegment(Model):
    text: Annotated[str, Field(min_length=1, max_length=1000)]
    highlight: bool = False


class ExplanationStep(Step):
    segments: list[TextSegment] = Field(min_length=1)


class ExplanationScene(SceneBase):
    type: Literal["explanation"]
    steps: list[ExplanationStep] = Field(min_length=1)


# --- equations ---------------------------------------------------------------


class EquationStep(Step):
    latex: Annotated[str, Field(min_length=1, max_length=500)]
    note: ShortText | None = None


class EquationScene(SceneBase):
    type: Literal["equations"]
    steps: list[EquationStep] = Field(min_length=1)


# --- graph -------------------------------------------------------------------


class GraphParameter(Model):
    name: Annotated[str, Field(pattern=r"^[a-z]$")]
    label: ShortText
    min: float
    max: float
    step: float = Field(gt=0)
    initial: float

    @model_validator(mode="after")
    def _check_bounds(self) -> GraphParameter:
        if self.min >= self.max:
            raise ValueError("parameter min must be less than max")
        if not self.min <= self.initial <= self.max:
            raise ValueError("parameter initial must be within [min, max]")
        return self


class GraphStep(Step):
    value: float  # parameter value shown during this step


class GraphScene(SceneBase):
    type: Literal["graph"]
    function: Literal["quadratic"]
    parameter: GraphParameter
    x_range: tuple[float, float]
    y_range: tuple[float, float]
    reference_value: float | None = None  # draws a dashed comparison curve
    steps: list[GraphStep] = Field(min_length=1)

    @model_validator(mode="after")
    def _check_graph(self) -> GraphScene:
        if self.parameter.name not in GRAPH_FUNCTIONS[self.function]:
            raise ValueError(
                f"function {self.function!r} has no parameter {self.parameter.name!r}"
            )
        for lo, hi, axis in (*self.x_range, "x"), (*self.y_range, "y"):
            if lo >= hi:
                raise ValueError(f"{axis}Range must be increasing")
        p = self.parameter
        for i, s in enumerate(self.steps):
            if not p.min <= s.value <= p.max:
                raise ValueError(f"step {i} value {s.value} outside [{p.min}, {p.max}]")
        return self


# --- practice ----------------------------------------------------------------


class PracticeChoice(Model):
    text: ShortText
    feedback: LongText  # why this choice is right or wrong


class PracticeScene(SceneBase):
    type: Literal["practice"]
    prompt: LongText
    choices: list[PracticeChoice] = Field(min_length=2, max_length=6)
    correct_index: int = Field(ge=0)
    steps: list[Step] = Field(min_length=1)

    @model_validator(mode="after")
    def _check_answer(self) -> PracticeScene:
        if self.correct_index >= len(self.choices):
            raise ValueError("correctIndex out of range")
        return self


# --- lesson ------------------------------------------------------------------

Scene = Annotated[
    Union[ExplanationScene, EquationScene, GraphScene, PracticeScene],
    Field(discriminator="type"),
]


class RetrievedDocument(Model):
    name: Annotated[str, Field(min_length=1, max_length=255)]
    pages: list[Annotated[int, Field(ge=1)]]  # 1-based page numbers sent to the model


class Retrieval(Model):
    """Which PDF pages retrieval picked for the model (set by the server, never the model)."""

    total_pages: int = Field(ge=0)  # pages across all uploaded PDFs
    documents: list[RetrievedDocument]


class Lesson(Model):
    schema_version: Literal[1]
    id: Slug
    title: ShortText
    subject: ShortText
    concept: ShortText
    sources: list[Source] = Field(default_factory=list)
    scenes: list[Scene] = Field(min_length=1)
    # Set by the server after retrieval (app.materials); absent when retrieval didn't run.
    retrieval: Retrieval | None = None

    @model_validator(mode="after")
    def _check_references(self) -> Lesson:
        source_ids = [s.id for s in self.sources]
        if len(set(source_ids)) != len(source_ids):
            raise ValueError("duplicate source id")
        scene_ids = [s.id for s in self.scenes]
        if len(set(scene_ids)) != len(scene_ids):
            raise ValueError("duplicate scene id")
        known = set(source_ids)
        for scene in self.scenes:
            missing = set(scene.source_refs) - known
            if missing:
                raise ValueError(f"scene {scene.id!r} cites unknown sources {sorted(missing)}")
        return self
