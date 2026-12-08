"""Turn written math in a narration line into words Kokoro can say.

Kokoro reads text literally: "f(x) = ax^2" would come out as "f x a x caret two". Gemini
writes most narration in words already (about 1% of steps in the evaluation set had
symbols), so this is a small set of rewrites for the symbols that do show up, applied just
before speech. The on-screen narration and captions are unchanged.

The rules are deliberately conservative: a hyphen inside a word ("high-energy") or a slash
between words ("and/or") is left alone, and anything not recognised is passed through.

AI attribution: written with Claude Code (Anthropic).
"""

from __future__ import annotations

import re

_SYMBOLS = {
    "≤": " is at most ", "≥": " is at least ", "≠": " does not equal ", "≈": " is about ",
    "×": " times ", "·": " times ", "÷": " divided by ", "±": " plus or minus ",
    "√": " square root of ", "∞": " infinity ", "→": " goes to ", "∫": " the integral of ",
    "∑": " the sum of ", "π": " pi ", "θ": " theta ", "α": " alpha ", "β": " beta ",
    "γ": " gamma ", "δ": " delta ", "Δ": " delta ", "λ": " lambda ", "μ": " mu ",
    "σ": " sigma ", "Σ": " sigma ", "ω": " omega ", "ε": " epsilon ",
    "²": "^2", "³": "^3", "−": "-", "—": ", ", "–": "-",
}

_LATEX = [
    (re.compile(r"\\frac\{([^{}]*)\}\{([^{}]*)\}"), r"(\1) over (\2)"),
    (re.compile(r"\\sqrt\{([^{}]*)\}"), r"square root of \1"),
    (re.compile(r"\\(?:cdot|times)\b"), " times "),
    (re.compile(r"\\(pi|theta|alpha|beta|gamma|delta|lambda|mu|sigma|omega|epsilon)\b"), r" \1 "),
    (re.compile(r"\\(?:left|right)\b"), ""),
    (re.compile(r"\\(sin|cos|tan|ln|log)\b"), r"\1"),
    (re.compile(r"\^\{([^{}]*)\}"), r"^\1"),
    (re.compile(r"[{}$\\]"), " "),
]

_FUNCTIONS = {"sin": "sine", "cos": "cosine", "tan": "tangent", "ln": "natural log", "log": "log"}
_POWERS = {"2": "squared", "3": "cubed"}
_ARG = r"[A-Za-z0-9.]+"  # a short argument: a variable or a number


def _power(m: re.Match) -> str:
    exp = m.group(2).strip("()")
    return f"{m.group(1)} {_POWERS.get(exp) or f'to the power {exp}'}"


def _slash(m: re.Match) -> str:
    left, right = m.group(1), m.group(2)
    # Two ordinary words ("and/or", "km/h" is fine either way): leave them be.
    if left.isalpha() and right.isalpha() and len(left) > 1 and len(right) > 1:
        return m.group(0)
    return f"{left} over {right}"


def spoken(text: str) -> str:
    """`text` with math symbols written out as words."""
    for sym, words in _SYMBOLS.items():
        text = text.replace(sym, words)
    for pattern, repl in _LATEX:
        text = pattern.sub(repl, text)

    # Derivatives: dy/dx -> "d y d x"
    text = re.sub(r"\bd([A-Za-z])\s*/\s*d([A-Za-z])\b", r"d \1 d \2", text)
    # Powers: x^2 -> "x squared", (x+1)^n -> "... to the power n". A coefficient written
    # against its variable is split first, so "ax^2" isn't read as the word "axe".
    text = re.sub(r"\b([a-z])([a-z])(?=\s*\^)", r"\1 \2", text)
    text = re.sub(r"([A-Za-z0-9)])\s*\^\s*(\([^()]+\)|-?[A-Za-z0-9.]+)", _power, text)
    # Named functions: sin(u) -> "sine of u", ln x -> "natural log of x"
    text = re.sub(r"\b(sin|cos|tan|ln|log)\s*\(", lambda m: f"{_FUNCTIONS[m.group(1)]} of (", text)
    # Primes: y'' -> "y double prime" (Kokoro garbles the quote marks). A letter's own
    # apostrophe in a word ("Newton's") isn't touched: a prime is never followed by a letter.
    text = re.sub(r"\b([A-Za-z])(?:'''|‴)(?![A-Za-z])", r"\1 triple prime", text)
    text = re.sub(r"\b([A-Za-z])(?:''|″|”)(?![A-Za-z])", r"\1 double prime", text)
    text = re.sub(r"\b([A-Za-z])(?:'|′)(?![A-Za-z])", r"\1 prime", text)
    # Subscripts: u_3(t) -> "u sub 3 of t", x_1 -> "x sub 1"
    # (LaTeX braces were already turned into spaces above, so "x_{2}" arrives as "x_ 2 ".)
    text = re.sub(rf"\b([A-Za-z])_\s*([A-Za-z0-9]+)\s*\(({_ARG})\)", r"\1 sub \2 of \3", text)
    text = re.sub(r"\b([A-Za-z])_\s*([A-Za-z0-9]+)", r"\1 sub \2", text)
    # Function notation, one-letter name and a short argument: f(x) -> "f of x", Y(s) -> "Y of s"
    text = re.sub(rf"\b([A-Za-z])(?: prime| double prime)?\(({_ARG})\)",
                  lambda m: f"{m.group(0)[:-len(m.group(2)) - 2]} of {m.group(2)}", text)
    # Operators
    text = re.sub(r"\s*=\s*", " equals ", text)
    text = re.sub(r"(?<=[\w)])\s*\+(?=\s*[\w(])", " plus ", text)  # NAD+ at a word end stays
    text = re.sub(r"(\w+)\+", r"\1 plus", text)
    text = re.sub(r"\s+-\s+", " minus ", text)
    text = re.sub(r"(^|[\s(\[=,])-(?=[\w(])", r"\1negative ", text)
    text = re.sub(r"(?<=[\w)])\s*\*\s*(?=[\w(])", " times ", text)
    text = re.sub(r"([\w)]+)\s*/\s*([\w(]+)", _slash, text)
    text = re.sub(r"(?<=\d),(?=\d{3}\b)", "", text)  # 1,000 -> 1000

    text = re.sub(r"\s{2,}", " ", text).strip()
    return _variable_a(text)


# Words that can follow the variable "a" but never the article "a" ("if a is negative",
# "a equals 2", "from a to b"). The article is always followed by a noun or adjective.
_AFTER_VARIABLE = (
    "equals|squared|cubed|plus|minus|times|over|is|sub|prime|double|and|or|to|in|has|gets|"
    "changes|increases|decreases|becomes|was|will|can|must|should|would|determines|controls|"
    "affects|makes|stays|goes|than|by|of"
)
_VARIABLE_A = re.compile(rf"\ba\b(?=\s*(?:$|[.,;:!?)]|(?:{_AFTER_VARIABLE})\b|[A-Za-z](?=$|\s|[.,;:!?)])))")


def _variable_a(text: str) -> str:
    """Say a variable named "a" as the letter ("ay"); Kokoro would read it as the article "uh".
    Uses Kokoro's inline pronunciation markup, so this is the last step before speech."""
    return _VARIABLE_A.sub("[a](/ˈA/)", text)
