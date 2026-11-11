# Visual Tutor (milestone 2)

An interactive visual tutor. Give it a question and your study materials (PDFs,
screenshots, notes) and it writes a short lesson with explanations, step-by-step
equations, an interactive graph where it fits, and a practice question, then
plays it.

Lessons are written by Google Gemini's **free tier**. Your uploads and question
are sent to Google, which may use them to improve its products. Don't upload
anything you wouldn't want reviewed. Lessons and progress are stored locally.

## Prerequisites

- Python 3.11+ (tested with 3.12.3)
- Node.js 20+ (tested with 24.19.0, npm 11.17.0)
- A free Gemini API key from https://aistudio.google.com/apikey (only needed to create lessons)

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

Create `backend/.env` containing one line (the file is git-ignored):

```
GEMINI_API_KEY=your-key-here
```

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

Restart the backend after creating or changing `backend/.env`.

## Creating a lesson

1. Open http://localhost:5173.
2. Type your question, e.g. "How does a change the graph of y = ax²?"
3. Add material: choose or drop PDFs, images or `.txt`/`.md` files, paste a
   screenshot (Ctrl+V), or paste notes into the text box. At least one is needed.
4. Click **Make my lesson**. It usually takes 5-30 seconds, and the lesson opens when it's ready.

If Gemini is busy, you'll see a message asking you to try again in a minute.
Your inputs are kept.

The hand-written sample lesson is at http://localhost:5173/?lesson=quadratic-parameter.

## Checks

```powershell
cd backend;  .venv\Scripts\python -m pytest -q
cd frontend; npm run typecheck; npm test; npm run build
```

The tests use a fake model and never call Gemini.

## Using the player

- **Continue / Back** move one step at a time and carry on into the next or previous scene. On the last step, Continue reads **Finish**. The arrow keys do the same when focus isn't in a form control.
- **Numbered stepper**: jump to any scene. Visited scenes are tinted.
- **Auto-play**: optional. It advances on each step's timing and pauses at hands-on moments (the graph's last step, the practice question) or when you act. Space toggles it.
- **Transcript**: collapsed under the controls. It lists the steps you've reached; click one to jump back.
- **Sources**: shows the study-material excerpts the current scene cites.
- **Graph**: drag the *Coefficient a* slider (or focus it and use the arrow keys).
- **Progress is saved** in this browser. Refreshing resumes where you were, and **Restart lesson** clears it.
- **New lesson** in the header goes back to the Create page.

See `CLAUDE.md` for architecture and constraints.
