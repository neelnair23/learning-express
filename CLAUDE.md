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
  src/player/            LessonPlayer layout; flow.ts (pure navigation/auto-play/resume rules) +
                         useLessonFlow (timer, localStorage, URL sync); SceneStepper, Transcript,
                         SourcePanel, EndState
  src/scenes/            One fixed component per scene type, plus SceneView (type → component)
  src/math/functions.ts  Registry of graphable function families + sampling helpers
  src/components/Tex.tsx KaTeX renderer
```

Lesson model: `Lesson → scenes[] → steps[]`. Every scene has `steps`, each
with `narration` and `durationMs`. Each scene lists `sourceRefs` that point into
`lesson.sources`.

A first visit opens on a **departure board** (`Departure.tsx`). It shows the
lesson's `concept`, the route of scenes with their step counts, the notes the
lesson is built from, and "Start the lesson". Returning students (saved state)
and URL positions skip it, and Back past the first step returns to it. The **end
of the line** (`EndState.tsx`) reports each practice result (correct, not yet,
or skipped), recaps the explanation paragraphs under "What you learned", and
offers "Experiment on the graph" and "Review from the start". All of its content
is derived from lesson data, so nothing is invented.

Lesson flow (student-paced): **Continue** is the primary control. It moves to
the next step, carries on into the next scene, and reads **Finish** on the last
step. Back mirrors it, and ←/→ do the same. Auto-play is an optional toggle that
waits each step's `durationMs`. It stops on reaching a graph scene's last step
or a practice scene, and whenever the student acts (Space toggles it). It is
hidden, and can't be turned on, on practice scenes. On a practice question,
**Check answer** is the primary action until it's answered correctly. Until
then, the advance control is a secondary **Skip question**, and after a correct
answer it goes back to being Continue/Finish. After a check, focus moves to the
feedback. Practice can be skipped, and the end state says so. Position, slider values and practice
answers persist in localStorage per lesson. The URL mirrors `?scene=&step=`, and
an explicit URL position wins over saved state. The current narration shows as
a caption under the stage, except on explanation scenes, where the stage text is
the content. The transcript is a collapsed section that lists only steps already
reached. Shortcuts are advertised on their controls (tooltip plus
`aria-keyshortcuts`), not in a separate hint line.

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
- **Visual system: `DESIGN.md` is the authority** (world: "Midnight Line", the
  lesson as a transit line). Tokens live on `:root` in `frontend/src/styles.css`.
  Light and dark are both first-class and follow `prefers-color-scheme`. Fonts
  are self-hosted via `@fontsource` (Barlow, Barlow Condensed); never load them
  from a CDN. Product context for design work is in `PRODUCT.md`, and the
  surface's direction contract is in `.impeccable/surfaces/frontend-src.md`.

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

URL options: `?lesson=<id>` picks a lesson (default `quadratic-parameter`).
`?scene=<n>&step=<m>` opens that position, counting from 1. Saved progress lives
in localStorage under `visual-tutor:lesson:<id>`. Use "Restart lesson" or clear
site data to reset it.

## Failure handling

- **Backend:** `GET /api/lessons/{id}` returns 404 for unknown ids and **422**
  for a file that isn't valid JSON or fails the schema. The 422 body is
  `{"detail": ..., "errors": [{"loc": "scenes.1.steps.0.latex", "msg": ...}]}`,
  with JSON-style paths (scene-type tags stripped).
- **Frontend:** `fetchLesson` turns every failure into a `LessonLoadError` with a
  `kind` (`not-found`, `invalid`, `unsupported`, `offline`, `timeout` after 15s,
  `server`). `App.tsx` shows a student-facing `StatusScreen` for each kind, with
  advice, the validator's field errors, and Try again where retrying can help.
  `LessonErrorBoundary` catches render crashes and offers "Start this lesson
  over", which clears that lesson's saved state.
- **Stress fixture:** `backend/tests/fixtures/stress-lesson.json` is a synthetic
  worst-case lesson: 8 scenes, near-limit text, a very wide equation, 6
  choices, an uncited scene, unicode and emoji. pytest validates it, and
  `frontend/src/player/stress.test.tsx` renders it. To eyeball it, copy it to
  `backend/data/lessons/stress-test.json`, open `?lesson=stress-test`, then
  delete the copy.

## Gotchas

- Vite listens on `localhost` (may be IPv6 `::1`), so `curl 127.0.0.1:5173` fails. Use `localhost`.
- The frontend tests import lesson JSON straight from `backend/data/` and `backend/tests/fixtures/`.
- Don't write source files with a non-atomic shell redirect (`cat > file`)
  while the Vite dev server is running. Vite can pick up the half-written file
  and keep serving that broken module until the file changes again.
- pytest prints a Starlette deprecation warning about `httpx` in TestClient. It's harmless.
