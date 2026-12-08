# AI attribution: written with Claude Code (Anthropic).
"""The lesson schema as a model sees it.

The stored schema (app.lesson_schema.Lesson) stays the authority: every generated
lesson is validated against it. What we send to a model is a copy that is
(1) tightened for generation (at least 3 scenes) and (2) adapted to what the
provider's structured-output feature supports.

The upper bound (MAX_SCENES) lives in the prompt only. Gemini rejects the whole
request ("400 Request contains an invalid argument") when the scenes array has a
maxItems of 5 or more, presumably because four scene variants x up to N items
compiles to too large a constraint. minItems alone is accepted.
"""

from __future__ import annotations

import copy
from typing import Any

from ..lesson_schema import Lesson

MIN_SCENES = 3
MAX_SCENES = 6  # asked for in the prompt; deliberately not a schema maxItems (see above)


def generation_schema() -> dict[str, Any]:
    schema = copy.deepcopy(Lesson.model_json_schema(by_alias=True))
    scenes = schema["properties"]["scenes"]
    scenes["minItems"] = MIN_SCENES
    scenes.pop("maxItems", None)
    # The citation check result is the server's to set, not the model's.
    schema["$defs"]["Source"]["properties"].pop("check", None)
    # So is the retrieval record. Removing it entirely keeps the schema the model sees
    # identical to the one the evaluation ran with.
    schema["properties"].pop("retrieval", None)
    for name in ("Retrieval", "RetrievedDocument"):
        schema["$defs"].pop(name, None)
    return schema


def for_gemini(schema: dict[str, Any]) -> dict[str, Any]:
    """Gemini enforces `enum` and `anyOf` but its docs list neither `const` nor
    `oneOf`/`discriminator`; rewrite those (the Pydantic check afterwards is exact)."""
    out = copy.deepcopy(schema)

    def walk(node: Any) -> None:
        if isinstance(node, dict):
            node.pop("discriminator", None)
            if "const" in node:
                node["enum"] = [node.pop("const")]
            if "oneOf" in node:
                node["anyOf"] = node.pop("oneOf")
            for value in node.values():
                walk(value)
        elif isinstance(node, list):
            for value in node:
                walk(value)

    walk(out)
    return out
