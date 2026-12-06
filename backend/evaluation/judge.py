"""LLM-as-judge scoring of a generated lesson against hand-written key facts.

The judge sees the lesson as plain text plus the case's key facts (never the
generation prompt or the materials) and returns:
  key_facts       which of the expected facts the lesson conveys correctly
  practice_ok     whether the practice question's marked answer is actually correct
                  and the only correct choice
  errors          factually wrong statements in the lesson

Known limitation (documented in the README): the judge is itself a Gemini model, so
it may share blind spots with the generator. Spot-checked by hand.

AI attribution: written with Claude Code (Anthropic).
"""

from __future__ import annotations

import json
from typing import Any

from app.lesson_schema import Lesson

JUDGE_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "key_facts": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "index": {"type": "integer"},
                    "covered": {"type": "boolean"},
                },
                "required": ["index", "covered"],
            },
        },
        "practice_correct": {"type": "boolean"},
        "practice_reason": {"type": "string"},
        "errors": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["key_facts", "practice_correct", "practice_reason", "errors"],
}

_INSTRUCTIONS = """\
You are grading a short lesson that an AI tutor wrote for a college student. Be strict and literal.

Question the student asked:
{question}

Key facts a correct lesson should convey (numbered from 0):
{facts}

The lesson:
{lesson}

Return JSON:
- key_facts: one entry per key fact (index 0..{last}); covered = true only if the lesson states that
  fact (in any wording or notation) correctly. Missing or wrong = false.
- practice_correct: true only if the choice marked CORRECT really is correct and no other choice is
  also correct.
- practice_reason: one sentence explaining your practice_correct verdict.
- errors: every statement in the lesson that is factually or mathematically wrong (quote it briefly).
  Empty list if none. Do not list omissions or style issues.
"""


def render_lesson(lesson: Lesson) -> str:
    """The lesson as plain text, in scene order."""
    lines = [f"Title: {lesson.title}", f"Concept: {lesson.concept}"]
    for n, scene in enumerate(lesson.scenes, 1):
        lines.append(f"\n[Scene {n}: {scene.type} - {scene.title}]")
        if scene.type == "explanation":
            for step in scene.steps:
                lines.append("".join(seg.text for seg in step.segments))
        elif scene.type == "equations":
            for step in scene.steps:
                lines.append(f"  {step.latex}" + (f"   ({step.note})" if step.note else ""))
        elif scene.type == "graph":
            for step in scene.steps:
                lines.append(f"  a = {step.value}: {step.narration}")
        elif scene.type == "practice":
            lines.append(scene.prompt)
            for i, choice in enumerate(scene.choices):
                mark = "  <- marked CORRECT" if i == scene.correct_index else ""
                lines.append(f"  ({chr(65 + i)}) {choice.text}{mark}")
                lines.append(f"      feedback: {choice.feedback}")
    return "\n".join(lines)


def judge_instructions(question: str, key_facts: list[str], lesson: Lesson) -> str:
    facts = "\n".join(f"{i}. {f}" for i, f in enumerate(key_facts))
    return _INSTRUCTIONS.format(
        question=question, facts=facts, lesson=render_lesson(lesson), last=len(key_facts) - 1
    )


def parse_verdict(raw: str, n_facts: int) -> dict[str, Any]:
    data = json.loads(raw)
    covered = {int(k["index"]): bool(k["covered"]) for k in data.get("key_facts", []) if isinstance(k, dict)}
    return {
        "facts_covered": [covered.get(i, False) for i in range(n_facts)],
        "practice_correct": bool(data.get("practice_correct")),
        "practice_reason": str(data.get("practice_reason", "")),
        "errors": [str(e) for e in data.get("errors", [])],
    }
