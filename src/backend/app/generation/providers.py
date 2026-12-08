# AI attribution: written with Claude Code (Anthropic).
"""Model access. A provider turns (instructions, attachments, schema) into raw JSON text.

Only GeminiProvider exists today; the LessonModel protocol keeps the rest of the
pipeline provider-agnostic (a local Ollama provider can drop in later).
"""

from __future__ import annotations

import base64
import http.client
import json
import logging
import threading
import time
import urllib.error
import urllib.request
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from typing import Any, Protocol

log = logging.getLogger("learning_express.generation")


@dataclass(frozen=True)
class Attachment:
    name: str
    mime_type: str
    data: bytes


class GenerationUnavailable(Exception):
    """No model could be reached or used right now (not configured, busy, rejected key)."""


class LessonModel(Protocol):
    def generate(
        self,
        *,
        instructions: str,
        attachments: Sequence[Attachment],
        schema: dict[str, Any],
        feedback: str | None = None,
    ) -> tuple[str, str]:
        """Return (raw JSON text, name of the model that produced it)."""
        ...


GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
_RETRYABLE = {429, 500, 503}


class GeminiProvider:
    """Gemini over plain HTTPS with a model fallback chain.

    The free tier often answers 503 ("high demand") or 429 for the larger models,
    so each model gets one quick retry before falling through to the next.
    """

    def __init__(
        self,
        api_key: str,
        models: Sequence[str],
        *,
        timeout: float = 120,
        opener: Callable[..., Any] = urllib.request.urlopen,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        if not models:
            raise ValueError("at least one model is required")
        self._key = api_key
        self._models = tuple(models)
        self._timeout = timeout
        self._open = opener
        self._sleep = sleep
        self._local = threading.local()

    @property
    def last_usage(self) -> dict[str, Any]:
        """Gemini's usageMetadata (token counts) for this thread's most recent answer."""
        return getattr(self._local, "usage", {})

    def generate(self, *, instructions, attachments, schema, feedback=None):
        parts: list[dict[str, Any]] = [
            {"inline_data": {"mime_type": a.mime_type, "data": base64.b64encode(a.data).decode()}} for a in attachments
        ]
        parts.append({"text": instructions})
        if feedback:
            parts.append({"text": feedback})
        body = json.dumps(
            {
                "contents": [{"role": "user", "parts": parts}],
                "generationConfig": {
                    "responseMimeType": "application/json",
                    "responseJsonSchema": schema,
                    "temperature": 0.3,
                },
            }
        ).encode()

        problems: list[str] = []
        for model in self._models:
            for attempt in range(2):
                log.info("Asking %s (attempt %d, %d KB request)", model, attempt + 1, len(body) // 1024)
                started = time.monotonic()
                try:
                    text = self._call(model, body)
                except urllib.error.HTTPError as err:
                    code = err.code
                    log.warning("%s answered HTTP %s: %s", model, code, _error_message(err))
                    if code in (401, 403):
                        raise GenerationUnavailable(
                            "Gemini rejected the API key. Check GEMINI_API_KEY in src/backend/.env."
                        ) from None
                    problems.append(f"{model}: HTTP {code}")
                    if code in _RETRYABLE and attempt == 0 and code != 429:
                        self._sleep(3)
                        continue
                    break  # next model
                except urllib.error.URLError as err:
                    if isinstance(err.reason, TimeoutError):
                        log.warning("%s timed out connecting", model)
                        problems.append(f"{model}: timed out")
                        break
                    log.warning("Couldn't reach Gemini: %s", err.reason)
                    raise GenerationUnavailable("Couldn't reach Gemini. Check the internet connection.") from None
                except (OSError, http.client.HTTPException) as err:
                    # Timeouts while reading, dropped connections, TLS failures: try the next model.
                    what = "timed out" if isinstance(err, TimeoutError) else f"connection failed ({type(err).__name__})"
                    log.warning("%s %s after %.1fs: %s", model, what, time.monotonic() - started, err)
                    problems.append(f"{model}: {what}")
                    break
                except _EmptyResponse as err:
                    log.warning("%s gave no usable answer: %s", model, err)
                    problems.append(f"{model}: {err}")
                    break
                log.info("%s answered in %.1fs (%d chars)", model, time.monotonic() - started, len(text))
                return text, model
        raise GenerationUnavailable(
            "Every Gemini model is busy or unavailable right now (" + "; ".join(problems) + "). Try again in a minute."
        )

    def _call(self, model: str, body: bytes) -> str:
        req = urllib.request.Request(
            GEMINI_URL.format(model=model),
            data=body,
            headers={"Content-Type": "application/json", "x-goog-api-key": self._key},
            method="POST",
        )
        with self._open(req, timeout=self._timeout) as resp:
            raw = resp.read()
        try:
            payload = json.loads(raw)
        except ValueError:
            raise _EmptyResponse("unreadable reply") from None
        if not isinstance(payload, dict):
            raise _EmptyResponse("unreadable reply")
        candidates = payload.get("candidates") or []
        if not candidates:
            reason = (payload.get("promptFeedback") or {}).get("blockReason", "no candidates")
            raise _EmptyResponse(f"declined ({reason})")
        self._local.usage = payload.get("usageMetadata") or {}
        text = "".join(p.get("text", "") for p in (candidates[0].get("content") or {}).get("parts", []))
        if not text.strip():
            raise _EmptyResponse(f"empty answer ({candidates[0].get('finishReason', 'unknown')})")
        return text


class _EmptyResponse(Exception):
    pass


def _error_message(err: urllib.error.HTTPError) -> str:
    """Gemini's own explanation from an error body, kept short for the log."""
    try:
        body = json.loads(err.read() or b"{}")
        message = (body.get("error") or {}).get("message") or ""
    except Exception:  # the body is only diagnostic; never let it mask the real error
        message = ""
    return message[:300] or str(err.reason)
