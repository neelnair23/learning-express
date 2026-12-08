# Setup

Learning Express runs on your own computer: a Python backend (the ML pipeline and API)
and a React frontend (the lesson player). Allow about 15 minutes and ~3 GB of disk,
most of it for PyTorch.

## 1. Requirements

- **Python 3.11 or newer** (tested with 3.12.3)
- **Node.js 20 or newer** with npm (tested with Node 24.19.0)
- **A Gemini API key** (free): sign in at https://aistudio.google.com/apikey and click
  *Create API key*. The free tier is enough; no billing is needed to use the app. The key
  is only needed to *create* lessons; the sample lesson works without it.
- **Optional, for narration on Linux:** `espeak-ng` (`sudo apt install espeak-ng`).
  On Windows and macOS the Kokoro package brings what it needs.

## 2. Backend

From the repository root.

**Windows (PowerShell):**

```powershell
python -m venv src/backend/.venv
src/backend/.venv/Scripts/python -m pip install -r requirements.txt
"GEMINI_API_KEY=your-key-here" | Set-Content -Encoding ascii src/backend/.env
```

**macOS / Linux:**

```bash
python3 -m venv src/backend/.venv
src/backend/.venv/bin/python -m pip install -r requirements.txt
echo "GEMINI_API_KEY=your-key-here" > src/backend/.env
```

`src/backend/.env` is git-ignored; never commit your key. Real environment variables
override it.

Tip: to install a smaller CPU-only PyTorch, run this *before* the requirements:
`src/backend/.venv/Scripts/python -m pip install torch --index-url https://download.pytorch.org/whl/cpu`

**Optional, prefetch the local models** (otherwise they download on first use, ~420 MB):

```powershell
src/backend/.venv/Scripts/python models/download_models.py
```

**Start the backend:**

```powershell
cd src/backend
.venv/Scripts/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

(macOS/Linux: `.venv/bin/python`.) Wait for `Embedding model ready` and
`Narration model ready` in the log (about 15 seconds the first time).

## 3. Frontend

In a second terminal, from the repository root:

```powershell
cd src/frontend
npm install
npm run dev
```

Open **http://localhost:5173**. Use `localhost`, not `127.0.0.1`.

## 4. Use it

1. On the home screen, click **Get started**.
2. Type a question about one idea, add a PDF, images or notes, and click **Make my lesson**
   (usually 10–40 seconds).
3. Play the lesson: **Continue** moves one step at a time, **Voice** toggles narration,
   **Auto-play** advances on its own.

**Try the sample lesson** on the home screen opens a hand-written lesson that needs no key.

## 5. Tests

```powershell
cd src/backend;  .venv/Scripts/python -m pytest -q          # backend (fake model, no network)
cd src/frontend; npm test; npm run typecheck                 # frontend
```

## 6. Reproduce the evaluation (optional)

The evaluation calls Gemini about 500 times; with billing on it cost a few dollars. The
responses are cached in `results/cache/`, so re-running reuses them for free.

```powershell
# from the repository root, with the venv's python
src/backend/.venv/Scripts/python data/download_openstax.py      # the 5 OpenStax PDFs (CC BY 4.0)
src/backend/.venv/Scripts/python data/build_excerpts.py         # small/large upload slices
cd src/backend
.venv/Scripts/python -m evaluation.retrieval_eval               # retrieval benchmark → results/retrieval.md
.venv/Scripts/python -m evaluation.run --config rag-k10-fewshot # one experiment (configs in evaluation/configs.py)
.venv/Scripts/python -m evaluation.report                       # tables → results/summary.md
```

Then open `notebooks/analysis.ipynb` in Jupyter or VS Code (kernel: the venv's Python) and
run all cells.

## Troubleshooting

| Problem | Fix |
|---|---|
| "Lesson generation isn't set up yet" | `src/backend/.env` is missing or the backend wasn't restarted after creating it. |
| "Gemini rejected the API key" | Check the key in `src/backend/.env`; create a new one in AI Studio if needed. |
| "Every Gemini model is busy" | The free tier is often overloaded. Wait a minute and try again; your inputs are kept. |
| No Voice button | Narration couldn't load (Kokoro missing). Lessons still work, silently. |
| `PermissionError ... espeak-ng.dll` when the backend stops (Windows) | Harmless: a temp file can't be deleted at exit. |
| Frontend shows "lesson server isn't running" | Start the backend first (step 2). |
