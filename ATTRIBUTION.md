# Attribution

## AI assistance

> **Author: edit this section into your own words before submitting.** It is a draft
> written by the AI assistant from the project history; correct anything that doesn't
> match what you did.

This project was built with substantial help from an AI coding assistant,
**Claude (Anthropic), used through Claude Code**.

- **What the AI did:** wrote most of the code (the retrieval, grounding and narration
  pipeline, the Gemini integration, the evaluation harness and LLM judge, the React
  player and its UI), the tests, the analysis notebook and its charts, and first drafts
  of the documentation.
- **What the author did:** chose the project and its direction; defined the product
  flow (RAG always on, quote checking, narration ready right after a lesson is created);
  made the design calls (for example how unverified quotes are labelled, the app's name,
  which features to add or cut); decided which experiments to run and approved the
  evaluation budget; ran, tested and critiqued the app; and edited the documentation.
  _[Add anything else you did yourself.]_
- **How AI-written code is marked:** source files written with the assistant carry an
  `AI attribution` comment at the top.
- **Gemini** (Google) is part of the product, as the lesson writer and the evaluation's
  judge; it was not used as a development assistant.

**What was checked and corrected along the way.** Several AI-proposed claims were tested
against the data and changed when they didn't hold up:

- A hypothesis that long answer sections hurt 5-page retrieval wasn't supported, so the
  analysis was replaced with a coverage-by-subject analysis that was (notebook §5a).
- An early claim that sending PDF pages vs extracted text made no difference was wrong
  (text scored +11 points on large uploads); the notebook and README now report it.
- A draft README line describing unverified quotes as "almost all paraphrases" was
  corrected to the measured breakdown (math notation, near-miss rewordings, no match).
- Metric definitions in the notebook were aligned with `src/backend/evaluation/report.py`
  so every number agrees across the notebook, results and README.

## Models

All models are pretrained and used as-is; none were trained or fine-tuned for this
project. Details and roles: [`models/models.yaml`](models/models.yaml).

| Model | Source | License |
|---|---|---|
| all-MiniLM-L6-v2 (retrieval) | sentence-transformers, Hugging Face | Apache-2.0 |
| Kokoro-82M (narration) | hexgrad, Hugging Face | Apache-2.0 |
| Gemini Flash (lesson writer, judge) | Google Gemini API | Gemini API terms |
| bge-small-en-v1.5 (evaluation only) | BAAI, Hugging Face | MIT |
| ms-marco-MiniLM-L-6-v2 (evaluation only) | cross-encoder, Hugging Face | Apache-2.0 |

## Data

The evaluation uses five free textbooks from **OpenStax** (Rice University), licensed
under **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/). The PDFs are
downloaded by `data/download_openstax.py` and are not stored in this repository.

- *College Algebra 2e*, https://openstax.org/details/books/college-algebra-2e
- *Calculus Volume 1*, https://openstax.org/details/books/calculus-volume-1
- *Introductory Statistics 2e*, https://openstax.org/details/books/introductory-statistics-2e
- *Biology 2e*, https://openstax.org/details/books/biology-2e
- *Principles of Microeconomics 3e*, https://openstax.org/details/books/principles-microeconomics-3e

The 25 questions, key facts and gold pages in `data/testset.json` were written for this
project with AI assistance. Short excerpts quoted in lessons and results come from these
books under the same license.

## Libraries

**Backend (Python):** FastAPI (MIT), Uvicorn (BSD-3), Pydantic (MIT), PyMuPDF (AGPL-3.0),
RapidFuzz (MIT), NumPy (BSD-3), sentence-transformers (Apache-2.0), PyTorch (BSD-3),
huggingface_hub (Apache-2.0), Kokoro (Apache-2.0) with misaki (Apache-2.0) and
espeak-ng (GPL-3.0) for phonemes, soundfile (BSD-3), pandas (BSD-3), Matplotlib
(Matplotlib license), pytest (MIT), HTTPX (BSD-3).

**Frontend (TypeScript):** React (MIT), Vite (MIT), TypeScript (Apache-2.0), KaTeX (MIT),
Barlow and Barlow Condensed fonts via Fontsource (SIL OFL 1.1), Vitest (MIT), Testing
Library (MIT), jsdom (MIT).

## Research

- Lewis et al., 2020. *Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks.* NeurIPS.
- Reimers & Gurevych, 2019. *Sentence-BERT: Sentence Embeddings using Siamese BERT-Networks.* EMNLP.
- Liu et al., 2023. *Lost in the Middle: How Language Models Use Long Contexts.* (TACL 2024.)
- Cormack, Clarke & Büttcher, 2009. *Reciprocal Rank Fusion Outperforms Condorcet and Individual Rank Learning Methods.* SIGIR.
- Robertson & Zaragoza, 2009. *The Probabilistic Relevance Framework: BM25 and Beyond.*
