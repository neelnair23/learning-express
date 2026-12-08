"""A LessonModel wrapper that caches, times and records every model call.

Caching makes experiments reproducible and cheap to re-run: an identical request
(same model, instructions, attachments, schema and feedback) is answered from
results/cache/ instead of the API. The cache is committed, so the reported numbers
can be regenerated without an API key.

AI attribution: written with Claude Code (Anthropic).
"""

from __future__ import annotations

import hashlib
import json
import time
from collections.abc import Sequence
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

from app.generation.providers import Attachment, GeminiProvider


@dataclass
class Call:
    model: str
    latency_s: float
    prompt_tokens: int
    output_tokens: int
    cached: bool


@dataclass
class RecordingModel:
    """Wraps one GeminiProvider for one test case (so `calls` belongs to that case)."""

    inner: GeminiProvider
    model_name: str
    cache_dir: Path
    calls: list[Call] = field(default_factory=list)

    def generate(
        self,
        *,
        instructions: str,
        attachments: Sequence[Attachment],
        schema: dict[str, Any],
        feedback: str | None = None,
    ) -> tuple[str, str]:
        key = _key(self.model_name, instructions, attachments, schema, feedback)
        path = self.cache_dir / f"{key}.json"
        if path.exists():
            hit = json.loads(path.read_text(encoding="utf-8"))
            self.calls.append(Call(hit["model"], hit["latency_s"], hit["prompt_tokens"], hit["output_tokens"], True))
            return hit["text"], hit["model"]

        started = time.monotonic()
        text, model = self.inner.generate(
            instructions=instructions, attachments=attachments, schema=schema, feedback=feedback
        )
        usage = self.inner.last_usage
        call = Call(
            model=model,
            latency_s=round(time.monotonic() - started, 2),
            prompt_tokens=int(usage.get("promptTokenCount", 0)),
            output_tokens=int(usage.get("candidatesTokenCount", 0)) + int(usage.get("thoughtsTokenCount", 0)),
            cached=False,
        )
        self.calls.append(call)
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        record = {"text": text, **{k: v for k, v in asdict(call).items() if k != "cached"}}
        path.write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")
        return text, model


def _key(model: str, instructions: str, attachments: Sequence[Attachment], schema: dict, feedback: str | None) -> str:
    h = hashlib.sha256()
    for part in (model, instructions, feedback or "", json.dumps(schema, sort_keys=True)):
        h.update(part.encode())
        h.update(b"\0")
    for a in attachments:
        h.update(a.mime_type.encode())
        h.update(hashlib.sha256(a.data).digest())
    return h.hexdigest()[:32]
