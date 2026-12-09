# Learning Express

## What it Does

Learning Express is a study tool that helps you fully digest one idea at a time. A student uploads their own
materials (lecture slides, textbook PDFs, screenshots or pasted notes) and asks a
question about a specific concept. The app builds a short
visual lesson from those materials: explanations, step-by-step worked equations, an
interactive graph where it fits, and a practice question with feedback for every
answer. Each step is read aloud to help student comprehension.

Behind it is a four-stage ML pipeline:

1. **Retrieval (RAG):** a small embedding model running on your computer
   (all-MiniLM-L6-v2) scores every PDF page against the question and keeps the 10
   most relevant pages, which are cut out of the original PDF.
2. **Generation:** Google Gemini writes the lesson from those pages as JSON that must
   match a strict schema (one automatic retry with the validation errors if it doesn't).
3. **Grounding check:** every quote the lesson attributes to your notes is
   fuzzy-matched against the full upload, and the lesson labels each one as
   found in your notes, not found word for word, or impossible to check.
4. **Narration:** a local text-to-speech model (Kokoro-82M) reads each step,
   generated in the background as soon as the lesson is saved.

The main result: retrieval cuts the text Gemini has to read by about **9×**
(52,350 → 5,800 input tokens per lesson on large uploads) with no meaningful loss in
lesson quality, and a few-shot prompt raised verified quotes from **83% to 100%**.
See [Evaluation](#evaluation).

## Quick Start

You need Python 3.11+, Node.js 20+ and a free Gemini API key from
https://aistudio.google.com/apikey. Full instructions, including macOS/Linux, are in
[SETUP.md](SETUP.md).

```powershell
# 1. Backend (from the repo root)
python -m venv src/backend/.venv
src/backend/.venv/Scripts/python -m pip install -r requirements.txt
"GEMINI_API_KEY=your-key-here" | Set-Content -Encoding ascii src/backend/.env
cd src/backend
.venv/Scripts/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

```powershell
# 2. Frontend (a second terminal, from the repo root)
cd src/frontend
npm install
npm run dev
```

Open http://localhost:5173, click **Get started**, add a PDF or notes and a question,
and click **Make my lesson**. **Try the sample lesson** on the home screen works
without an API key.

## Video Links

- **Demo (3–5 min, no code):** https://youtu.be/OpxWiuHmiK0
- **Technical walkthrough (5–10 min):** https://youtu.be/1mpuG6mhi-Q

## Evaluation

Everything below is reproducible from `src/backend/evaluation/` and is analysed in
[`notebooks/analysis.ipynb`](notebooks/analysis.ipynb), which adds bootstrap
confidence intervals and error analysis.

**Test set.** 25 questions written against 5 OpenStax textbooks (College Algebra,
Calculus, Introductory Statistics, Biology, Microeconomics; CC BY 4.0). Each question
has 3 key facts a good lesson must cover and the gold pages that answer it. Every
question is run twice: with a **small** upload (just the relevant section, 3–31
pages) and a **large** one (a chapter-sized slice, 48–120 pages), which is where
retrieval matters.

**Metrics.** Valid lessons (schema), verified quotes (rapidfuzz match against the
upload), key-fact coverage and practice-question correctness (scored by an LLM judge,
Gemini with a fixed rubric), input tokens and latency. Retrieval itself is scored
separately against the gold pages (hit@1, hit@k, MRR).

### 1. Which retriever?

![Retrieval benchmark](results/figures/retrieval.png)

| Retriever | hit@1 | hit@k | MRR |
|---|---|---|---|
| **MiniLM, one chunk per page (used)** | **0.84** | 0.96 | **0.90** |
| BGE-small, per page | 0.80 | 0.96 | 0.86 |
| Hybrid (MiniLM + BM25, reciprocal rank fusion) | 0.76 | 0.96 | 0.83 |
| MiniLM, 180-word windows | 0.72 | 1.00 | 0.84 |
| MiniLM, windows + cross-encoder reranker | 0.72 | 1.00 | 0.83 |
| BM25 (keyword baseline), per page | 0.56 | 0.88 | 0.68 |

The small MiniLM model on whole pages beat a larger embedding model, keyword search,
hybrid search and a reranker. Full table: [`results/retrieval.md`](results/retrieval.md).

### 2. Whole PDF vs retrieval

![Whole PDF vs RAG](results/figures/rag_vs_whole.png)

Large uploads (25 questions each):

| Setup | Key facts | Verified quotes | Input tokens |
|---|---|---|---|
| Whole PDF sent to Gemini | 75% | 84% | 52,350 |
| RAG, 5 pages | 70% | 80% | 3,200 |
| **RAG, 10 pages (used)** | **73%** | **83%** | **5,800** |

The paired difference in key facts between 10-page RAG and the whole PDF is −2.0
points (95% bootstrap CI −10.7 to +6.0), and 19 of 25 questions scored the same. On
small uploads every setup scores 79–82%. Every lesson in every setup was valid on the
first try (250/250), and every practice question was judged correct.

### 3. Prompt iterations

![Prompt iterations](results/figures/iterations.png)

| Prompt (RAG, 10 pages, large uploads) | Verified quotes | Key facts |
|---|---|---|
| Baseline | 83% | 73% |
| Strict citation rules | 100% | 73% |
| **Few-shot example (used)** | **100%** | **75%** |

Across all runs with the baseline prompt, the 100 unverified quotes were near-miss rewordings of the
source (41), quotes containing math that the PDFs' text layer doesn't store as text
(44), and quotes with no close match anywhere in the upload (15)
([`results/figures/unverified_quotes.png`](results/figures/unverified_quotes.png)).
Showing the model one worked example of a correct citation (on a topic outside the
test set) brought verification to 100% without hurting coverage.

**Limitations.** 25 questions is small, so the confidence intervals are wide; the LLM
judge is a single model, so its scores carry its biases (the notebook discusses
this); each lesson was generated once, so some per-question differences are run-to-run
randomness; and the lessons come from one model family. Sending the retrieved pages as
extracted text instead of PDF pages covered more key facts on large uploads (+11
points at 5 pages, an interval that only just excludes zero), but the app keeps PDF
pages because these textbooks' text layer has no equations (they are drawn as images),
and the equation scenes need them.

**What it handles, and what it doesn't.** Learning Express is built to teach one concept
at a time from text-based materials. The evaluation covers five subjects (algebra,
calculus, statistics, biology, economics), and every lesson was valid with a correct
practice question. The main gaps:

- **Scanned or handwritten notes** have no text to search, so the whole file goes to
  Gemini and its quotes are marked unchecked rather than verified.
- **Diagrams and images** can be read by Gemini, but not searched or quote-checked.
- **Prose-heavy subjects depend more on retrieval.** When search found less than half of
  the answer section, biology and economics lessons covered 58% of key facts, versus 75%
  when it found more (notebook §5a); math lessons were less sensitive.
- **Interactive graphs** exist only for y = ax²; other topics get explanations, worked
  equations and practice without a graph.
- **Out of scope:** code, essay feedback, language learning and whole problem sets.
  Uploads are capped at 18 MB.

## How it Works

```
upload + question
   │
   ▼  src/backend/app/materials.py      MiniLM embeds each page → top 10 pages cut from the PDF
   ▼  src/backend/app/generation/       Gemini writes lesson JSON (schema-constrained, few-shot prompt)
   ▼  src/backend/app/grounding.py      each quote fuzzy-matched against the full upload → label
   ▼  src/backend/app/lesson_store.py   validated lesson saved as JSON
   ▼  src/backend/app/narration.py      Kokoro narrates every step in the background (cached WAVs)
   ▼  src/frontend/                     React player: scenes, KaTeX math, graph, practice, voice
```

Key design decisions:

- **Lessons are data, never code.** Gemini only produces JSON validated against a
  Pydantic schema; the frontend maps each scene type to a fixed component, and graphs
  are computed in code from parameters. Nothing generated is ever executed.
- **Retrieval picks pages, not text snippets.** Cutting real pages from the PDF keeps
  equations, tables and figures intact for Gemini to read (many textbook PDFs draw
  equations as images, so their extracted text has none).
- **Citations are checked against everything uploaded**, not just the retrieved pages,
  so a quote from page 40 still verifies even if retrieval sent pages 1–10.
- **Free and local where possible.** Retrieval and speech run on the CPU; Gemini's free
  tier is enough for the app because retrieval keeps each request small.

Research this builds on: retrieval-augmented generation (Lewis et al., 2020,
"Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks"); sentence
embeddings (Reimers & Gurevych, 2019, "Sentence-BERT"); long-context degradation as a
reason to send less text (Liu et al., 2023, "Lost in the Middle: How Language Models
Use Long Contexts"); reciprocal rank fusion (Cormack et al., 2009).

## Repository Layout

```
src/backend/    FastAPI app, ML pipeline, tests, evaluation code
src/frontend/   React + TypeScript lesson player
data/           test set (testset.json) and scripts that download and slice OpenStax PDFs
models/         models.yaml (every model and its role) and download_models.py
notebooks/      analysis.ipynb (charts, confidence intervals, error analysis)
results/        evaluation outputs, figures and cached model responses
docs/           visual design system (DESIGN.md)
videos/         video links
```

## Future Work

- **Follow-up questions during a lesson**, answered from the same sources. This needs
  the app to keep uploads (it currently discards them after generating) and its own
  grounding evaluation.
- **Broader inputs:** OCR for scanned and handwritten notes so they can be searched and
  quote-checked, and more graph types beyond y = ax².
- A larger, multi-annotator test set and a second judge model to reduce judge bias.

## Privacy

Uploads and questions are sent to Google's Gemini API (free tier), which may use them
to improve its products; the app says so on the upload page. Uploads are not stored
by the app: only the finished lesson (with short quoted excerpts) and its narration
are saved, locally.

See [ATTRIBUTION.md](ATTRIBUTION.md) for AI assistance, libraries, models and data
sources.
