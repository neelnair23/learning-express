"""Citation checker tests. AI attribution: written with Claude Code (Anthropic)."""

from app.grounding import check_sources, normalize

PAGES = [
    "Chapter 3 Functions\nA function is a relation in which each input has exactly one output.",
    "The vertex of a parabola is its turning point. If the parabola opens up, the vertex\n"
    "represents the lowest point on the graph, or the minimum value of the quadratic func-\ntion.",
    "Given a quadratic function in general form, the axis of symmetry passes through the",
    "vertex and divides the parabola into two mirror images.",
]


def check(excerpt: str):
    return check_sources([("s", excerpt)], PAGES)[0]


def test_normalize_keeps_prose_words_and_drops_maths():
    assert normalize("f(x) = ax^2 + bx + c, the VERTEX (h, k)") == "the vertex"
    assert normalize("quadratic func-\ntion") == "quadratic function"


def test_exact_quote_is_verified_on_its_page():
    c = check("If the parabola opens up, the vertex represents the lowest point on the graph")
    assert (c.status, c.page) == ("verified", 1)


def test_quote_survives_line_breaks_hyphenation_and_maths():
    c = check("the minimum value of the quadratic function f(x) = ax^2")
    assert c.status == "verified"


def test_quote_straddling_a_page_break_is_verified():
    c = check("the axis of symmetry passes through the vertex and divides the parabola")
    assert (c.status, c.page) == ("verified", 2)


def test_invented_quote_is_unverified():
    c = check("Parabolas were first studied by Menaechmus while trying to double the cube")
    assert c.status == "unverified"


def test_too_short_quote_is_not_judged():
    assert check("the vertex").status == "too_short"
