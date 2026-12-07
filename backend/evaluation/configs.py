"""Experiment configurations: how a test case's materials reach the lesson model.

Each config turns (case, size, excerpt PDF) into the generation inputs. Grounding is
always checked against the full excerpt the student "uploaded", whatever subset of
it the config actually sent to the model.

  whole-pdf   baseline: the entire uploaded PDF goes to Gemini (today's app behaviour)
  rag-pages   retrieve the best chunks, send Gemini only the PDF *pages* they came from
              (keeps equations and figures, which the text layer loses)
  rag-text    retrieve the best chunks, send Gemini only their extracted *text*
  rag-pages-k10
              rag-pages keeping 10 pages instead of 5 (iteration 2)
  rag-k10-strict / rag-k10-fewshot
              rag-pages-k10 with the stricter citation prompt / strict + few-shot examples

AI attribution: written with Claude Code (Anthropic).
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from app.generation.providers import Attachment
from app.retrieval import Retriever
from app.retrieval.pages import select_pages


@dataclass
class Inputs:
    notes: str = ""
    attachments: list[Attachment] = field(default_factory=list)
    info: dict[str, Any] = field(default_factory=dict)  # e.g. which pages retrieval picked
    prompt: str = "baseline"  # prompt version, see app.generation.prompt.PROMPTS


ConfigFn = Callable[[dict, str, bytes, list[str]], Inputs]


def whole_pdf(case: dict, size: str, pdf: bytes, pages: list[str]) -> Inputs:
    return Inputs(attachments=[Attachment(f"{case['book']}-{size}.pdf", "application/pdf", pdf)])


def rag(retriever: Retriever, mode: str, prompt: str = "baseline") -> ConfigFn:
    """Retrieve first, then send either the retrieved PDF pages or the chunk texts."""

    def fn(case: dict, size: str, pdf: bytes, pages: list[str]) -> Inputs:
        res = retriever.retrieve(case["question"], pages)
        info = {"pages": res.pages, "scores": [round(h.score, 3) for h in res.hits]}
        if mode == "pages":
            data = select_pages(pdf, res.pages)
            return Inputs(attachments=[Attachment("retrieved.pdf", "application/pdf", data)], info=info, prompt=prompt)
        notes = "\n\n".join(f"[Excerpt {i + 1}, page {h.chunk.page + 1}]\n{h.chunk.text}" for i, h in enumerate(res.hits))
        return Inputs(notes=notes, info=info, prompt=prompt)

    return fn


CONFIGS: dict[str, ConfigFn] = {
    "whole-pdf": whole_pdf,
    "rag-pages": rag(Retriever("minilm", "page", rerank=False), "pages"),
    "rag-text": rag(Retriever("minilm", "page", rerank=False), "text"),
    # Iteration 2: answer sections often span 8-10 pages, so 5 pages missed facts
    "rag-pages-k10": rag(Retriever("minilm", "page", rerank=False, k=10), "pages"),
    # Prompt versions, on the app's pipeline (rag-pages-k10); only the prompt differs
    "rag-k10-strict": rag(Retriever("minilm", "page", rerank=False, k=10), "pages", "strict"),
    "rag-k10-fewshot": rag(Retriever("minilm", "page", rerank=False, k=10), "pages", "fewshot"),
}
