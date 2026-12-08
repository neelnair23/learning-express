# AI attribution: written with Claude Code (Anthropic).
"""Instructions for the lesson-writing model."""

from __future__ import annotations

from .schema import MAX_SCENES, MIN_SCENES

# The app is now called Learning Express, but the prompt keeps its original wording on
# purpose: it's the exact text the evaluation measured (results/), and the cached runs are
# keyed by it. Students never see this string.
_RULES = f"""\
You are Visual Tutor. Write ONE short visual lesson that teaches the single concept a college
student is asking about, as JSON matching the response schema exactly.

Materials
- The student's materials are the attached files and any pasted notes. Ground the lesson in them.
- `sources`: short verbatim excerpts (under 300 characters each) copied from the materials, one per
  distinct idea you rely on. Give each a lowercase-hyphen `id`, the document's `title`, and a `locator`
  (page, section, slide or "Screenshot") when you can tell. Every scene cites at least one source id
  in `sourceRefs`.

Shape
- {MIN_SCENES} to {MAX_SCENES} scenes. Start with an `explanation` scene. End with a `practice` scene.
- `explanation`: 2-4 steps; each step is one paragraph as `segments`, with exactly one short key
  phrase marked `"highlight": true`.
- `equations`: use for derivations or worked examples; one LaTeX line per step in `latex`
  (KaTeX-compatible: no \\begin{{align}}, no $ delimiters), with an optional short `note`.
- `graph`: ONLY ONE function family exists, `quadratic` (y = a*x^2) with parameter `a`.
  Include a graph scene only when the concept is about how a changes y = a x^2; otherwise use no
  graph scene. When used: parameter name "a", label "Coefficient a", min -3, max 3, step 0.1,
  initial 1, xRange [-4, 4], yRange [-8, 8], referenceValue 1, and 3-5 steps whose `value`s
  (within [-3, 3]) illustrate the idea, each narrated.
- `practice`: one multiple-choice question that checks the concept, 4 choices, a feedback sentence
  for EVERY choice explaining why it is right or wrong, and `correctIndex`. One step whose
  narration gives a hint without revealing the answer.
- Every step has `narration` (1-2 sentences, spoken style, plain words, no LaTeX) and `durationMs`
  between 3000 and 7000.
- `schemaVersion` is 1. `title` is short; `subject` is the field (e.g. "Algebra", "Biology");
  `concept` is one line naming what the student will learn. ids are lowercase-with-hyphens.

Quality
- Be precise and correct. Prefer the materials' own terms and notation. Do not contradict them.
- Teach the concept, don't summarise the whole document.
"""


# Prompt versions compared in the evaluation (src/backend/evaluation). "baseline" is the
# original prompt and must stay byte-identical so cached evaluation calls still match.
#
# "strict" targets the main citation failure seen in the baseline run: excerpts that
# mix in equations or paraphrase, so they can't be found in the materials.
_STRICT = """\
Citation rules (strict)
- Every `sources` excerpt must be copied character-for-character from ONE passage of running prose
  in the materials: a complete sentence or clause of 12-40 words.
- Never quote equations, symbols, table cells, figure labels or captions; pick a nearby prose
  sentence that states the same idea in words.
- Do not paraphrase, shorten with "...", fix wording, or join sentences from different places.
- If the materials have no prose sentence for an idea, do not cite it as a source and do not
  teach it as if the materials said it.
- `locator` is the page number printed on that page when one is visible."""

# "fewshot" = strict + worked examples of good and bad excerpts. The topic (Newton's
# second law) is deliberately outside the test set so the examples can't leak answers.
_FEWSHOT = _STRICT + """

Examples (the materials here are a physics chapter; your topic will differ)
Materials say: "Newton's second law states that the acceleration of a system is directly
proportional to and in the same direction as the net external force acting on the system,
and inversely proportional to its mass. In equation form, F_net = ma."
GOOD source:
  {"id": "second-law", "title": "College Physics, Ch. 4", "locator": "p. 128",
   "excerpt": "the acceleration of a system is directly proportional to and in the same direction as the net external force acting on the system"}
BAD (paraphrased): "acceleration is proportional to force and inversely proportional to mass"
BAD (equation):    "In equation form, F_net = ma."
BAD (stitched):    "Newton's second law states ... inversely proportional to its mass\""""

PROMPTS: dict[str, str] = {
    "baseline": "",
    "strict": _STRICT,
    "fewshot": _FEWSHOT,
}


def build_instructions(question: str, notes: str, prompt: str = "baseline") -> str:
    if prompt not in PROMPTS:
        raise ValueError(f"unknown prompt version {prompt!r}; choose from {sorted(PROMPTS)}")
    rules = _RULES + ("\n" + PROMPTS[prompt] + "\n" if PROMPTS[prompt] else "")
    parts = [rules, f"Student's question: {question.strip()}"]
    if notes.strip():
        parts.append(f"Student's pasted notes:\n{notes.strip()}")
    return "\n\n".join(parts)


def build_feedback(errors: list[str]) -> str:
    listed = "\n".join(f"- {e}" for e in errors[:20])
    return (
        "Your previous JSON did not pass validation:\n"
        f"{listed}\n"
        "Return the complete corrected lesson JSON."
    )
