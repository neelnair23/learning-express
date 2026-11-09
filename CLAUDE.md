# Visual Tutor — project notes for Claude

A local-first interactive visual tutor. A student supplies study materials and
a question, and the app teaches one concept through short visual scenes,
narration, and a practice question. Multi-subject eventually; it starts with algebra.

## Status

**Milestone 1 (done):** a lesson player that renders one hand-authored sample
lesson (`backend/data/lessons/quadratic-parameter.json`, which teaches how `a` changes `y = ax²`).
There are no model calls, PDF upload, or speech yet. Don't add them unless a later milestone asks.

## Architecture

```
backend/ (Python 3.11+, FastAPI)
  app/lesson_schema.py   Pydantic lesson schema: SOURCE OF TRUTH for lesson JSON
  app/lesson_store.py    Local-file storage: data/lessons/<id>.json, validated on load
  app/main.py            HTTP API: GET /api/health, /api/lessons, /api/lessons/{id}
  data/lessons/          Lesson documents (JSON, camelCase keys)
  tests/                 pytest: schema accepts the samples, rejects bad lessons, API works
frontend/ (React + TypeScript + Vite)
  src/lesson/types.ts    TS mirror of the schema (keep it in sync by hand)
  src/lesson/api.ts      fetches /api/lessons/{id} (Vite proxies /api to :8000)
  src/player/            LessonPlayer layout, usePlayback (scene/step/timer), Transcript, SourcePanel
  src/scenes/            One fixed component per scene type, plus SceneView (type → component)
  src/math/functions.ts  Registry of graphable function families + sampling helpers
  src/components/Tex.tsx KaTeX renderer
```

Lesson model: `Lesson → scenes[] → steps[]`. Every scene has timed `steps`,
each with `narration` and `durationMs`. Play/pause walks through a scene's
steps, and the transcript shows the narration for each step. Each scene lists
`sourceRefs` that point into `lesson.sources`.

Scene types:
- `explanation`: each step reveals one paragraph of `segments` (`highlight: true` renders as `<mark>`).
- `equations`: each step reveals one KaTeX `latex` line plus an optional `note`.
- `graph`: `function` names a registry entry (only `quadratic`, which is y = a·x², for now). `parameter`
  defines the slider, and each step sets the parameter `value`. The curve is computed in code and drawn as SVG.
- `practice`: multiple choice with a `feedback` explanation for every choice.

Planned module boundaries (not built yet). Keep each one independent:
- model access (Ollama) → produces lesson JSON only, validated by `Lesson`
- document extraction (study materials → `sources` excerpts)
- narration (Kokoro TTS: step narration → audio files)
- rendering (frontend, consumes validated lessons only)

## Constraints (do not violate)

- **Lessons are data, never code.** The model generates lesson JSON only. No
  `eval`, no generated JS/HTML/SVG, no model-chosen components. New behaviour
  means a new scene `type` or a new function-registry entry, added by a human.
- Validate every lesson against `Lesson` (Pydantic, `extra="forbid"`) before serving it.
- Math graphs are computed from parameters in code. Never use generated images for graphs.
- KaTeX runs with `trust: false`. Keep it that way, since lesson LaTeX is untrusted input.
- Local only: Ollama for LLMs, Kokoro for TTS, local files for storage. No paid AI APIs.
- Accessibility: native controls, labelled inputs, visible focus, `aria-live`
  for feedback, honour `prefers-reduced-motion`. Keyboard shortcuts must not
  fire while focus is in a form control.
- Keep it small. Don't add a dependency when a few lines will do.

When changing the schema, update all of these together:
`backend/app/lesson_schema.py`, `frontend/src/lesson/types.ts`, the sample
lesson(s), and `GRAPH_FUNCTIONS` ↔ `frontend/src/math/functions.ts` if graph functions change.

## Commands

Backend (run from `backend/`; on Windows use `.venv\Scripts\python`, on macOS/Linux `.venv/bin/python`):
```
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
.venv\Scripts\python -m pytest -q
```

Frontend (run from `frontend/`):
```
npm install
npm run dev         # http://localhost:5173 (needs the backend running)
npm test            # vitest (jsdom)
npm run typecheck   # tsc, strict
npm run build       # typecheck + production build
```

URL options: `?lesson=<id>` picks a lesson (default `quadratic-parameter`). `?scene=<n>` opens scene n, counting from 1.

## Gotchas

- Vite listens on `localhost` (may be IPv6 `::1`), so `curl 127.0.0.1:5173` fails. Use `localhost`.
- The frontend test imports the sample lesson JSON straight from `backend/data/`.
- pytest prints a Starlette deprecation warning about `httpx` in TestClient. It's harmless.
