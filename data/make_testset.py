"""Build data/testset.json: 25 questions over 5 OpenStax textbooks.

For each question we record:
  question   what a student would type
  section    the OpenStax section that answers it (by number, e.g. "5.1")
  key_facts  2-4 facts a correct lesson must convey (written by hand from the section)
  small_pages  0-based inclusive PDF page range of that section     -> "small" upload
  large_pages  ~3 chapters around it, trimmed to fit Gemini's inline
               request limit                                        -> "large" upload
  gold_pages   = small_pages: where the answer actually lives (used to score retrieval)

Page ranges are computed from each PDF's outline, so the file is reproducible:

    python data/download_openstax.py
    python data/make_testset.py
    python data/build_excerpts.py

AI attribution: written with Claude Code (Anthropic); questions and key facts drafted
by Claude Code and reviewed by the author.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pymupdf

DATA = Path(__file__).resolve().parent
RAW = DATA / "raw"

MAX_LARGE_PAGES = 120
MAX_LARGE_BYTES = 17_000_000  # Gemini caps a whole inline request at 20 MB

# (id, book, section number, question, key facts)
SPEC: list[tuple[str, str, str, str, list[str]]] = [
    # --- College Algebra 2e ---
    ("ca-quadratic-vertex", "college-algebra-2e", "5.1",
     "How do I find the vertex of a quadratic function, and what does it tell me?",
     ["Vertex (standard) form f(x) = a(x - h)^2 + k has vertex (h, k)",
      "For f(x) = ax^2 + bx + c the vertex's x-coordinate is h = -b/(2a)",
      "The vertex is a minimum if a > 0 and a maximum if a < 0"]),
    ("ca-transformations", "college-algebra-2e", "3.5",
     "How do vertical and horizontal shifts change the graph of a function?",
     ["g(x) = f(x) + k shifts the graph vertically by k (up if k > 0)",
      "g(x) = f(x - h) shifts the graph horizontally by h (right if h > 0)",
      "A horizontal shift moves the graph in the direction opposite to the sign inside the input"]),
    ("ca-log-properties", "college-algebra-2e", "6.5",
     "How do the product, quotient and power rules for logarithms work?",
     ["Product rule: log_b(MN) = log_b(M) + log_b(N)",
      "Quotient rule: log_b(M/N) = log_b(M) - log_b(N)",
      "Power rule: log_b(M^n) = n log_b(M)"]),
    ("ca-inverse-functions", "college-algebra-2e", "3.7",
     "How do I find the inverse of a function and check that it's right?",
     ["Only one-to-one functions have inverses",
      "To find the inverse, swap x and y and solve for y",
      "f^-1(f(x)) = x and f(f^-1(x)) = x confirm an inverse",
      "The graph of the inverse is the reflection of the graph across the line y = x"]),
    ("ca-complex-numbers", "college-algebra-2e", "2.4",
     "What is a complex number, and how do I multiply two complex numbers?",
     ["The imaginary unit i is defined by i^2 = -1 (i = sqrt(-1))",
      "A complex number has the form a + bi with real part a and imaginary part b",
      "Multiply like binomials (distribute/FOIL) and replace i^2 with -1"]),
    # --- Calculus Volume 1 ---
    ("calc-chain-rule", "calculus-volume-1", "3.6",
     "How do I use the chain rule to differentiate a composite function?",
     ["d/dx f(g(x)) = f'(g(x)) * g'(x)",
      "Differentiate the outer function evaluated at the inner function, then multiply by the derivative of the inner function"]),
    ("calc-limit-laws", "calculus-volume-1", "2.3",
     "How do the limit laws let me evaluate limits?",
     ["The limit of a sum, difference or product is the sum, difference or product of the limits",
      "The limit of a quotient is the quotient of the limits if the denominator's limit is not zero",
      "Limits of polynomial (and rational, where defined) functions can be found by direct substitution"]),
    ("calc-mean-value-theorem", "calculus-volume-1", "4.4",
     "What does the Mean Value Theorem say, and when does it apply?",
     ["f must be continuous on [a, b] and differentiable on (a, b)",
      "Then there is a c in (a, b) with f'(c) = (f(b) - f(a)) / (b - a)",
      "Rolle's theorem is the special case f(a) = f(b), giving f'(c) = 0"]),
    ("calc-ftc", "calculus-volume-1", "5.3",
     "What is the Fundamental Theorem of Calculus?",
     ["Part 1: if F(x) is the integral of f(t) from a to x, then F'(x) = f(x)",
      "Part 2: the integral of f from a to b equals F(b) - F(a) for any antiderivative F of f",
      "It connects differentiation and integration as inverse processes"]),
    ("calc-related-rates", "calculus-volume-1", "4.1",
     "How do I solve a related rates problem?",
     ["Write an equation relating the quantities, then differentiate both sides with respect to time t",
      "Use the chain rule (implicit differentiation) since each quantity depends on time",
      "Substitute the known values only after differentiating"]),
    # --- Introductory Statistics 2e ---
    ("stats-clt", "introductory-statistics-2e", "7.1",
     "What does the Central Limit Theorem say about sample means?",
     ["As the sample size n increases, the distribution of sample means approaches a normal distribution",
      "The mean of the sample means equals the population mean mu",
      "The standard deviation of the sample means is sigma / sqrt(n)"]),
    ("stats-binomial", "introductory-statistics-2e", "4.3",
     "When is a situation binomial, and how do I find its probabilities?",
     ["There is a fixed number n of independent trials",
      "Each trial has two outcomes (success/failure) with the same probability p",
      "The mean is np and the standard deviation is sqrt(npq), q = 1 - p"]),
    ("stats-t-interval", "introductory-statistics-2e", "8.2",
     "When should I use the Student's t-distribution for a confidence interval?",
     ["Use it when the population standard deviation is unknown and the sample standard deviation s is used",
      "Degrees of freedom are n - 1",
      "The t-distribution has thicker tails than the standard normal and approaches it as df grows"]),
    ("stats-independent-vs-exclusive", "introductory-statistics-2e", "3.2",
     "What's the difference between independent events and mutually exclusive events?",
     ["Independent: P(A AND B) = P(A)P(B), equivalently P(A|B) = P(A)",
      "Mutually exclusive: A and B cannot happen together, so P(A AND B) = 0"]),
    ("stats-standard-deviation", "introductory-statistics-2e", "2.7",
     "How is standard deviation calculated, and what does it measure?",
     ["Standard deviation measures how spread out data values are from the mean",
      "It is the square root of the variance",
      "The sample variance divides the sum of squared deviations by n - 1"]),
    # --- Biology 2e ---
    ("bio-glycolysis", "biology-2e", "7.2",
     "What happens during glycolysis?",
     ["Glycolysis breaks one glucose molecule into two pyruvate molecules",
      "It takes place in the cytoplasm and does not require oxygen",
      "It yields a net gain of 2 ATP and 2 NADH per glucose"]),
    ("bio-osmosis", "biology-2e", "5.2",
     "How does osmosis work, and what do hypertonic and hypotonic mean?",
     ["Osmosis is the diffusion of water across a semipermeable membrane",
      "Water moves from lower solute concentration to higher solute concentration",
      "In a hypotonic solution cells gain water; in a hypertonic solution they lose water"]),
    ("bio-enzymes", "biology-2e", "6.5",
     "How do enzymes speed up chemical reactions?",
     ["Enzymes lower the activation energy of a reaction",
      "The substrate binds to the enzyme's active site (induced fit)",
      "Enzymes are not consumed or changed by the reaction"]),
    ("bio-meiosis", "biology-2e", "11.1",
     "How is meiosis different from mitosis?",
     ["Meiosis has two rounds of division and produces four haploid cells",
      "Homologous chromosomes pair and cross over in prophase I",
      "Homologous chromosomes separate in meiosis I; sister chromatids separate in meiosis II"]),
    ("bio-translation", "biology-2e", "15.5",
     "How does translation build a protein from mRNA?",
     ["Ribosomes read mRNA three nucleotides (one codon) at a time",
      "tRNAs with matching anticodons bring the amino acids",
      "Translation starts at the AUG start codon and ends at a stop codon"]),
    # --- Principles of Microeconomics 3e ---
    ("micro-elasticity", "principles-microeconomics-3e", "5.1",
     "How do I calculate price elasticity of demand, and what does it mean?",
     ["Elasticity = percentage change in quantity / percentage change in price",
      "The midpoint method uses average values to compute percentage changes",
      "Elastic if greater than 1, inelastic if less than 1, unitary if equal to 1"]),
    ("micro-demand-shifts", "principles-microeconomics-3e", "3.2",
     "What makes a demand curve shift, versus a movement along the curve?",
     ["A change in the good's own price causes a movement along the demand curve",
      "Changes in income, tastes, population, expectations or prices of related goods shift the curve",
      "For a normal good higher income raises demand; for an inferior good it lowers demand"]),
    ("micro-price-ceiling", "principles-microeconomics-3e", "3.4",
     "What happens when the government sets a price ceiling?",
     ["A price ceiling is a legal maximum price",
      "It is binding when set below the equilibrium price",
      "A binding ceiling causes a shortage: quantity demanded exceeds quantity supplied"]),
    ("micro-ppf", "principles-microeconomics-3e", "2.2",
     "What does the production possibilities frontier show?",
     ["It shows the combinations of two goods a society can produce with its resources",
      "Its slope reflects opportunity cost; the bowed-out shape reflects increasing opportunity cost",
      "Points on the frontier are productively efficient; points inside are inefficient"]),
    ("micro-monopoly-output", "principles-microeconomics-3e", "9.2",
     "How does a monopoly decide how much to produce and what price to charge?",
     ["A monopoly produces the quantity where marginal revenue equals marginal cost",
      "It charges the price on the demand curve at that quantity",
      "Price is above marginal cost, so output is lower than in perfect competition (allocative inefficiency)"]),
]


def outline(doc: pymupdf.Document) -> list[tuple[int, str, int]]:
    """(depth, title, 0-based page) for every outline entry; depth 0 = chapter level."""
    return [(lvl - 1, title.strip(), page - 1) for lvl, title, page in doc.get_toc(simple=True) if page > 0]


def section_range(items, number: str) -> tuple[int, int, int]:
    """(first page, last page, index of the containing chapter) for section `number`."""
    for i, (depth, title, page) in enumerate(items):
        if depth == 1 and title.startswith(number + " "):
            end = next(p for d, _, p in items[i + 1:] if d <= 1 and p > page) - 1
            chapter = max(j for j in range(i) if items[j][0] == 0)
            return page, end, chapter
    raise KeyError(number)


def chapters(items) -> list[tuple[int, int]]:
    """(first, last) page of each top-level 'Chapter ...' entry."""
    tops = [(i, p) for i, (d, t, p) in enumerate(items) if d == 0]
    out = []
    for k, (i, p) in enumerate(tops):
        if items[i][1].lower().startswith("chapter"):
            nxt = tops[k + 1][1] if k + 1 < len(tops) else None
            out.append((p, (nxt - 1) if nxt else p))
    return out


def cut(doc: pymupdf.Document, first: int, last: int) -> bytes:
    """Pages first..last (inclusive) as a compact standalone PDF."""
    out = pymupdf.open()
    out.insert_pdf(doc, from_page=first, to_page=last)
    data = out.tobytes(garbage=4, deflate=True)
    out.close()
    return data


def large_range(doc, items, small: tuple[int, int]) -> tuple[int, int]:
    """The chapter before, the section's chapter and the chapter after, then trimmed from
    whichever end is farther from the section until it fits the page and byte limits."""
    chs = chapters(items)
    k = next(i for i, (a, b) in enumerate(chs) if a <= small[0] <= b)
    first = chs[max(k - 1, 0)][0]
    last = chs[min(k + 1, len(chs) - 1)][1]

    def trim(first, last):
        if small[0] - first > last - small[1]:
            return first + 1, last
        return first, last - 1

    while last - first + 1 > MAX_LARGE_PAGES:
        first, last = trim(first, last)
    while len(cut(doc, first, last)) > MAX_LARGE_BYTES:
        for _ in range(5):
            first, last = trim(first, last)
    return first, last


def main() -> int:
    cases = []
    cache: dict[str, tuple[pymupdf.Document, list]] = {}
    for cid, book, number, question, facts in SPEC:
        if book not in cache:
            doc = pymupdf.open(RAW / f"{book}.pdf")
            cache[book] = (doc, outline(doc))
        doc, items = cache[book]
        first, last, _ = section_range(items, number)
        large = large_range(doc, items, (first, last))
        cases.append({
            "id": cid,
            "book": book,
            "section": number,
            "question": question,
            "key_facts": facts,
            "small_pages": [first, last],
            "large_pages": list(large),
            "gold_pages": [first, last],
        })
        print(f"{cid:34s} small {first}-{last} ({last - first + 1}p)  large {large[0]}-{large[1]} ({large[1] - large[0] + 1}p)")
    out = {
        "description": "25 questions over 5 OpenStax textbooks (CC BY 4.0). Page numbers are 0-based PDF indices.",
        "source": "https://openstax.org",
        "cases": cases,
    }
    (DATA / "testset.json").write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
