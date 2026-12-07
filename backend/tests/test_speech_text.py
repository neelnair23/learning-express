"""Math written out as words before Kokoro speaks it. Cases are real narration lines from the
evaluation set (trimmed), plus a few symbols and LaTeX the model could produce.

AI attribution: written with Claude Code (Anthropic).
"""

import pytest

from app.narration import AudioCache
from app.speech_text import spoken


@pytest.mark.parametrize(
    "written, said",
    [
        ("f(x) = 3x - 5", "f of x equals 3x minus 5"),
        ("f(x) = ax^2 + bx + c", "f of x equals a x squared plus bx plus c"),
        ("h = -b / (2a)", "h equals negative b over (2a)"),
        ("k = f(h)", "k equals f of h"),
        ("h(x) = cos(5x^2)", "h of x equals cosine of (5x squared)"),
        ("the derivative dx/dt", "the derivative d x d t"),
        ("the interval [-1, 1]", "the interval [negative 1, 1]"),
        ("the mean μ = np", "the mean mu equals np"),
        ("y = ax²", "y equals a x squared"),
        ("y ≤ 3", "y is at most 3"),
        ("e^(2x) and x^n", "e to the power 2x and x to the power n"),
        (r"area $\pi r^{2}$", "area pi r squared"),
        (r"\frac{1}{2} \cdot x", "(1) over (2) times x"),
        ("the ratio 3/4", "the ratio 3 over 4"),
        ("opportunity cost—the value", "opportunity cost, the value"),
    ],
)
def test_math_is_spoken(written, said):
    assert spoken(written) == said


@pytest.mark.parametrize(
    "text",
    [
        "High-energy electrons are passed along.",
        "Use the slider and/or the buttons.",
        "Every graph is a parabola whose vertex sits at the origin (0, 0).",
    ],
)
def test_ordinary_prose_is_left_alone(text):
    assert spoken(text) == text


def test_nad_plus():
    assert spoken("electrons go to NAD+ to form NADH.") == "electrons go to NAD plus to form NADH."


def test_voice_gets_the_spoken_form(tmp_path):
    said = []

    class Voice:
        def synthesize(self, text):
            said.append(text)
            return b"RIFF"

    cache = AudioCache(Voice(), tmp_path)
    cache.get("f(x) = x^2")
    assert said == ["f of x equals x squared"]
    # Same spoken form, same clip.
    assert cache.path_for("f(x) = x^2") == cache.path_for("f(x)=x^2")
