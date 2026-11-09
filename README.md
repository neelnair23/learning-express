# Visual Tutor (milestone 1)

A local-first interactive visual tutor. This milestone is a working lesson
player for one hand-authored lesson: how the parameter `a` changes `y = ax²`.

## Prerequisites

- Python 3.11+ (tested with 3.12.3)
- Node.js 20+ (tested with 24.19.0, npm 11.17.0)

## Setup

```powershell
# from the repo root
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
cd ..\frontend
npm install
```

(macOS/Linux: use `.venv/bin/python` instead of `.venv\Scripts\python`.)

## Run (two terminals)

```powershell
# terminal 1: API on http://127.0.0.1:8000
cd backend
.venv\Scripts\python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

```powershell
# terminal 2: UI on http://localhost:5173
cd frontend
npm run dev
```

Open http://localhost:5173. Add `?scene=3` to go straight to the graph.

## Checks

```powershell
cd backend;  .venv\Scripts\python -m pytest -q
cd frontend; npm run typecheck; npm test; npm run build
```

## Using the player

- **← Previous scene / Next scene →**: or the arrow keys when focus isn't in a form control.
- **Play / Pause**: steps through the scene's timed visual steps. Space toggles it.
- **Transcript**: click any line to jump to that step.
- **Sources**: shows the study-material excerpts the current scene cites.
- **Graph**: drag the *Coefficient a* slider (or focus it and use the arrow keys).

See `CLAUDE.md` for architecture and constraints.
