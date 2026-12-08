# Learning Express — project notes for Claude

An interactive visual tutor. A student supplies study materials (notes, PDFs,
screenshots) and a question, and the app teaches one concept through short
visual scenes, narration, and a practice question. Multi-subject eventually; it
starts with algebra.

## Status

This is the author's final project for an applied ML course (see README.md). The
full pipeline is built and evaluated:

1. **Retrieval (RAG):** PDF pages are embedded locally with MiniLM and the 10
   most relevant are cut out of the original PDF (`app/materials.py`).
2. **Generation:** Gemini (free tier) writes lesson JSON from those pages with the
   few-shot citation prompt, constrained by a JSON schema; one retry on
   validation errors.
3. **Grounding:** every quoted excerpt is fuzzy-matched against the full upload
   and labelled verified / unverified / unchecked (`app/grounding.py`).
4. **Narration:** Kokoro-82M speaks each step in the background after save; clips
   are cached on disk and served per step (`app/narration.py`).

The evaluation (`src/backend/evaluation/`, `results/`, `notebooks/analysis.ipynb`)
compares whole-PDF vs RAG and three prompt versions on 25 OpenStax questions.

## Architecture

```
src/backend/ (Python 3.11+, FastAPI)
  app/lesson_schema.py   Pydantic lesson schema: SOURCE OF TRUTH for lesson JSON
  app/lesson_store.py    Local-file storage: data/lessons/<id>.json, validated on load, atomic save()
  app/main.py            HTTP API: GET /api/health, /api/lessons, /api/lessons/{id},
                         /api/lessons/{id}/audio/{scene}/{step}; POST /api/lessons/generate
  app/config.py          Env settings; reads src/backend/.env (git-ignored) for GEMINI_API_KEY
  app/materials.py       RAG step: page text, retrieval, cut the chosen pages from the PDF
  app/retrieval/         Embedders (MiniLM, BGE), BM25, hybrid (RRF), optional reranker
  app/grounding.py       Citation check (rapidfuzz partial_ratio >= 90) + labels
  app/narration.py       Kokoro TTS, disk cache keyed by spoken text, background worker
  app/speech_text.py     Math -> words before speech (f(x) -> "f of x", y'' -> "y double prime")
  app/generation/        Model access, kept independent of the rest:
    providers.py           LessonModel protocol + GeminiProvider (HTTPS, model fallback chain,
                           one retry on 500/503; 429 → next model; 401/403 → "bad key")
    schema.py              Lesson schema as the model sees it (server-only fields removed)
    prompt.py              Prompt versions: baseline, strict, fewshot (the app uses fewshot)
    service.py             generate → validate → retry with errors → assign id → finalize → save
  evaluation/            Experiment runner, LLM judge, retrieval benchmark, report
  data/lessons/          Lesson documents (JSON, camelCase keys); generated ones are git-ignored
  tests/                 pytest (fake model and fake voice, no network)
src/frontend/ (React + TypeScript + Vite)
  src/home/Home.tsx      Home screen (the bare URL); APP_NAME, CREATE_URL
  src/lesson/types.ts    TS mirror of the schema (keep it in sync by hand)
  src/lesson/api.ts      fetchLesson + generateLesson (Vite proxies /api to :8000)
  src/create/            CreateLesson page (?new): question, files, notes, pipeline progress
  src/player/            LessonPlayer layout; flow.ts (pure navigation/auto-play/resume rules) +
                         useLessonFlow / useAutoPlay; useNarration (voice); SceneStepper,
                         Transcript, SourcePanel, Departure, EndState
  src/scenes/            One fixed component per scene type, plus SceneView (type → component)
  src/math/functions.ts  Registry of graphable function families + sampling helpers
  src/components/        Tex (KaTeX display) and MathText (inline math inside lesson text)
models/                  models.yaml (every model used) + download_models.py
docs/                    DESIGN.md (visual system), PRODUCT.md (product context)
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

Module boundaries. Keep each one independent:
- model access (`app/generation/`, built): the `LessonModel` protocol, implemented by
  `GeminiProvider`. It produces lesson JSON only, which is validated by `Lesson`. Swapping
  providers (e.g. back to Ollama) means a new class behind the same protocol.
- document extraction: for now Gemini reads the files directly and writes the `sources`
  excerpts itself. There's no separate extraction step.
- narration (Kokoro TTS: step narration → audio files; not built yet)
- rendering (frontend, consumes validated lessons only)

## Constraints (do not violate)

- **Lessons are data, never code.** The model generates lesson JSON only. No
  `eval`, no generated JS/HTML/SVG, no model-chosen components. New behaviour
  means a new scene `type` or a new function-registry entry, added by a human.
- Validate every lesson against `Lesson` (Pydantic, `extra="forbid"`) before serving it.
- Math graphs are computed from parameters in code. Never use generated images for graphs.
- KaTeX runs with `trust: false`. Keep it that way, since lesson LaTeX is untrusted input.
- Free only, no paid AI APIs. Lesson generation uses **Gemini's free tier**: the
  student's uploads and question go to Google, and the Create page says so. Keep
  the API key server-side only, in `src/backend/.env`, sent in the `x-goog-api-key`
  header (never in a URL, the frontend, logs or git). Kokoro (local) for TTS, local files for storage.
- Model output is untrusted: validate it, never trust its `id` (the server assigns
  ids), and keep the graph registry the only source of graph behaviour.
- Accessibility: native controls, labelled inputs, visible focus, `aria-live`
  for feedback, honour `prefers-reduced-motion`. Keyboard shortcuts must not
  fire while focus is in a form control.
- Keep it small. Don't add a dependency when a few lines will do.
- **Visual system: `docs/DESIGN.md` is the authority** (world: "Midnight Line", the
  lesson as a transit line). Tokens live on `:root` in `src/frontend/src/styles.css`.
  Light and dark are both first-class and follow `prefers-color-scheme`. Fonts
  are self-hosted via `@fontsource` (Barlow, Barlow Condensed); never load them
  from a CDN. Product context for design work is in `docs/PRODUCT.md`.

When changing the schema, update all of these together:
`src/backend/app/lesson_schema.py`, `src/frontend/src/lesson/types.ts`, the sample
lesson(s), and `GRAPH_FUNCTIONS` ↔ `src/frontend/src/math/functions.ts` if graph functions change.

## Commands

Backend (run from `src/backend/`; on Windows use `.venv\Scripts\python`, on macOS/Linux `.venv/bin/python`):
```
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt   # same as the top-level requirements.txt
.venv\Scripts\python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
.venv\Scripts\python -m pytest -q
```

Lesson generation needs a free Gemini API key (https://aistudio.google.com/apikey) in
`src/backend/.env` as `GEMINI_API_KEY=...`. Restart the backend after adding it; without a key,
`POST /api/lessons/generate` returns 503 with setup advice. An optional `GEMINI_MODELS`
(comma-separated) overrides the fallback chain in `app/config.py`. Tests never call Gemini.

Frontend (run from `src/frontend/`):
```
npm install
npm run dev         # http://localhost:5173 (needs the backend running)
npm test            # vitest (jsdom)
npm run typecheck   # tsc, strict
npm run build       # typecheck + production build
```

URL options: the bare URL is the home screen (`src/home/Home.tsx`: pitch, the pipeline
as a route, Get started, sample lesson); `?new` is the Create page. `?lesson=<id>` opens a lesson in the
player (the sample is `?lesson=quadratic-parameter`; generated lessons get
`<title-slug>-<6 hex>` ids). `?scene=<n>&step=<m>` opens that position, counting from 1. Saved progress lives
in localStorage under `learning-express:lesson:<id>`. Use "Restart lesson" or clear
site data to reset it.

## Failure handling

- **Backend:** `GET /api/lessons/{id}` returns 404 for unknown ids and **422**
  for a file that isn't valid JSON or fails the schema. The 422 body is
  `{"detail": ..., "errors": [{"loc": "scenes.1.steps.0.latex", "msg": ...}]}`,
  with JSON-style paths (scene-type tags stripped).
- **Generation:** `POST /api/lessons/generate` returns 400 (no notes or files,
  bad base64), 415 (file type), 413 (over 18 MB total), 503 (no key, bad key,
  Gemini unreachable or every model busy) and 502 with `errors` when the model's
  lesson still fails validation after the retry. The Create page shows the
  `detail` (and `errors` under a disclosure) and keeps the student's inputs.
- **Frontend:** `fetchLesson` turns every failure into a `LessonLoadError` with a
  `kind` (`not-found`, `invalid`, `unsupported`, `offline`, `timeout` after 15s,
  `server`). `App.tsx` shows a student-facing `StatusScreen` for each kind, with
  advice, the validator's field errors, and Try again where retrying can help.
  `LessonErrorBoundary` catches render crashes and offers "Start this lesson
  over", which clears that lesson's saved state.
- **Stress fixture:** `src/backend/tests/fixtures/stress-lesson.json` is a synthetic
  worst-case lesson: 8 scenes, near-limit text, a very wide equation, 6
  choices, an uncited scene, unicode and emoji. pytest validates it, and
  `src/frontend/src/player/stress.test.tsx` renders it. To eyeball it, copy it to
  `src/backend/data/lessons/stress-test.json`, open `?lesson=stress-test`, then
  delete the copy.

## Gotchas

- Vite listens on `localhost` (may be IPv6 `::1`), so `curl 127.0.0.1:5173` fails. Use `localhost`.
- The frontend tests import lesson JSON straight from `src/backend/data/` and `src/backend/tests/fixtures/`.
- Don't write source files with a non-atomic shell redirect (`cat > file`)
  while the Vite dev server is running. Vite can pick up the half-written file
  and keep serving that broken module until the file changes again.
- pytest prints a Starlette deprecation warning about `httpx` in TestClient. It's harmless.
- Gemini's free tier often answers 503 "high demand". The provider retries once and
  then falls through the model chain; a full lesson takes roughly 5-30 s.
- Gemini rejects the whole request with a bare "400 Request contains an invalid
  argument" when the `scenes` array has `maxItems` ≥ 5. So the schema sent to it has
  only `minItems: 3`, and "at most 6 scenes" is asked for in the prompt.
- Default model order is 3.6-flash → 3.8-flash → 3.5-flash-lite. 3.8-flash is usually at
  capacity and can exceed the 120 s timeout when it does answer.
- Generation steps (each model tried, HTTP errors with Gemini's message, timings,
  validation failures) are logged to the uvicorn terminal; the key never is.
- Gemini ignores JSON Schema `const`, so `schema.for_gemini` rewrites it to a one-value
  `enum`. Without that it invents graph functions like `"a * x^2"`.
- Uploads travel as base64 JSON, not multipart, to avoid adding `python-multipart`.
- On Windows, a process that used Kokoro prints `PermissionError ... espeak-ng.dll` at exit
  (phonemizer can't delete its temp copy of the DLL). Harmless; the audio is fine.
- Kokoro reads text literally, so math goes through `app/speech_text.spoken()` first. The audio
  cache is keyed by the spoken form, so changing those rules regenerates clips automatically.
- The Gemini prompt still says "You are Visual Tutor" (the app's old name) on purpose: it is the
  exact text the evaluation measured, and the cached runs in `results/cache/` are keyed by it.
