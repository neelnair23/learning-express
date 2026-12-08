// AI attribution: written with Claude Code (Anthropic).
import { useEffect, useId, useRef, useState, type ClipboardEvent, type DragEvent, type FormEvent } from "react";
import { ACCEPTED_TYPES, GenerateError, MAX_UPLOAD_BYTES, generateLesson, mimeTypeOf } from "../lesson/api";
import { APP_NAME } from "../home/Home";

interface Props {
  /** Where to go once the lesson exists (defaults to opening it in the player). */
  onCreated?: (id: string) => void;
}

const formatBytes = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / (1024 * 1024)).toFixed(1)} MB`);

/**
 * "Create a lesson": a question plus the student's materials (PDFs, screenshots,
 * text files, pasted notes). Screenshots can be pasted straight from the clipboard.
 */
/** The pipeline, as shown while a lesson is made (see backend/app/main.py `generate`). */
export function pipelineSteps(files: File[]): string[] {
  const hasPdf = files.some((f) => mimeTypeOf(f) === "application/pdf");
  return [
    hasPdf ? "Finding the pages that best match your question" : "Reading your materials",
    "Writing the lesson with Gemini",
    "Checking each quote against your notes",
    "Recording the narration",
  ];
}

export function CreateLesson({ onCreated = (id) => window.location.assign(`/?lesson=${encodeURIComponent(id)}`) }: Props) {
  const [question, setQuestion] = useState("");
  const [notes, setNotes] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [problem, setProblem] = useState<{ message: string; details: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [dragging, setDragging] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const inputId = useId();

  useEffect(() => {
    if (!busy) return;
    const started = Date.now();
    const timer = window.setInterval(() => setElapsed(Math.round((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [busy]);
  useEffect(() => () => abort.current?.abort(), []);

  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
  const canSubmit = question.trim().length >= 3 && (notes.trim().length > 0 || files.length > 0) && !busy;

  function addFiles(incoming: File[]) {
    const rejected = incoming.filter((f) => !ACCEPTED_TYPES.includes(mimeTypeOf(f)));
    const accepted = incoming.filter((f) => ACCEPTED_TYPES.includes(mimeTypeOf(f)));
    const next = [...files, ...accepted];
    const size = next.reduce((sum, f) => sum + f.size, 0);
    if (rejected.length) {
      setProblem({ message: `Can't use ${rejected.map((f) => `“${f.name}”`).join(", ")}: use PDFs, images or text files.`, details: [] });
    } else if (size > MAX_UPLOAD_BYTES) {
      setProblem({ message: `That's more than ${formatBytes(MAX_UPLOAD_BYTES)} in total. Remove a file or use smaller ones.`, details: [] });
      return;
    } else {
      setProblem(null);
    }
    setFiles(next);
  }

  function onPaste(e: ClipboardEvent<HTMLFormElement>) {
    const pasted = Array.from(e.clipboardData.files);
    if (pasted.length === 0) return; // ordinary text paste into a field
    e.preventDefault();
    // Clipboard screenshots arrive as "image.png"; give them distinguishable names.
    const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, "");
    addFiles(pasted.map((f, i) => (f.name === "image.png" ? new File([f], `screenshot-${stamp}${i ? `-${i}` : ""}.png`, { type: f.type }) : f)));
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    addFiles(Array.from(e.dataTransfer.files));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setElapsed(0);
    setProblem(null);
    abort.current = new AbortController();
    try {
      const lesson = await generateLesson({ question: question.trim(), notes, files }, abort.current.signal);
      onCreated(lesson.id);
    } catch (err) {
      if (abort.current?.signal.aborted) {
        setProblem({ message: "Stopped. Your question and files are still here.", details: [] });
      } else if (err instanceof GenerateError) {
        setProblem({ message: err.message, details: err.details });
      } else {
        setProblem({ message: "Something went wrong making the lesson. Try again.", details: [] });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="player">
      <header className="masthead">
        <div className="masthead-row">
          <a className="wordmark" href="/">
            {APP_NAME}
          </a>
          <h1 className="lesson-title">Create a lesson</h1>
        </div>
      </header>

      <main>
        <form className="stage create" onSubmit={onSubmit} onPaste={onPaste} aria-labelledby="create-title" aria-busy={busy || undefined}>
          <div className="plate create-plate">
            <h2 id="create-title">What do you want to understand?</h2>
            <label className="field-label" htmlFor={`${inputId}-q`}>
              Your question
            </label>
            <input
              id={`${inputId}-q`}
              className="text-input"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g. How does a change the graph of y = ax²?"
              maxLength={500}
              required
              disabled={busy}
            />

            <p className="field-label" id={`${inputId}-m`}>
              Your materials
            </p>
            <div
              className={`dropzone${dragging ? " dragging" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              aria-describedby={`${inputId}-m`}
            >
              <p>
                Drop PDFs, screenshots or notes here, or{" "}
                <label className="file-pick" htmlFor={`${inputId}-f`}>
                  choose files
                </label>
                . You can also paste a screenshot with <kbd>Ctrl</kbd>+<kbd>V</kbd>.
              </p>
              <input
                id={`${inputId}-f`}
                className="visually-hidden"
                type="file"
                multiple
                accept={[...ACCEPTED_TYPES, ".md", ".txt"].join(",")}
                disabled={busy}
                onChange={(e) => {
                  addFiles(Array.from(e.target.files ?? []));
                  e.target.value = "";
                }}
              />
            </div>
            {files.length > 0 && (
              <ul className="file-list" aria-label="Files to learn from">
                {files.map((f, i) => (
                  <li key={`${f.name}-${i}`}>
                    <span className="file-name">{f.name}</span>
                    <span className="file-size">{formatBytes(f.size)}</span>
                    <button
                      type="button"
                      className="link"
                      disabled={busy}
                      onClick={() => setFiles(files.filter((_, j) => j !== i))}
                      aria-label={`Remove ${f.name}`}
                    >
                      Remove
                    </button>
                  </li>
                ))}
                <li className="file-total">{formatBytes(totalBytes)} of {formatBytes(MAX_UPLOAD_BYTES)}</li>
              </ul>
            )}

            <label className="field-label" htmlFor={`${inputId}-n`}>
              Or paste notes <span className="optional">(optional)</span>
            </label>
            <textarea
              id={`${inputId}-n`}
              className="text-input notes-input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={6}
              maxLength={50000}
              disabled={busy}
            />

            <div className="create-actions">
              <button type="submit" className="primary" disabled={!canSubmit}>
                {busy ? "Making your lesson…" : "Make my lesson"}
              </button>
              {busy && (
                <button type="button" className="secondary" onClick={() => abort.current?.abort()}>
                  Stop
                </button>
              )}
            </div>

            <div role="status" aria-live="polite" className="create-status">
              {busy && (
                <>
                  <ol className="pipeline" aria-label="Making your lesson">
                    {pipelineSteps(files).map((label, i) => {
                      // Search takes about a second, so after 2 s the model is writing. The
                      // quote check and narration run once the lesson comes back.
                      const at = elapsed < 2 ? 0 : 1;
                      const state = i < at ? "done" : i === at ? "active" : "next";
                      return (
                        <li key={label} className={state} aria-current={state === "active" ? "step" : undefined}>
                          {label}
                          {state === "active" && "…"}
                        </li>
                      );
                    })}
                  </ol>
                  <p className="muted">
                    <span className="elapsed">{elapsed} s</span> · this usually takes 10–40 seconds.
                  </p>
                </>
              )}
            </div>
            {problem && (
              <div role="alert" className="create-problem">
                <p>{problem.message}</p>
                {problem.details.length > 0 && (
                  <details>
                    <summary>What failed ({problem.details.length})</summary>
                    <ul>
                      {problem.details.map((d, i) => (
                        <li key={i}>
                          <code>{d}</code>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            )}
          </div>

          <aside className="panel create-panel">
            <h2 className="sources-heading">What works best</h2>
            <ul className="tips">
              <li>Ask about one idea, not a whole chapter.</li>
              <li>Add the pages or screenshots that cover it: lecture slides, textbook pages, your own notes.</li>
              <li>PDFs, PNG, JPEG, WebP and HEIC images, and .txt or .md files, up to {formatBytes(MAX_UPLOAD_BYTES)} in total.</li>
            </ul>
            <p className="privacy-note">
              Your question and files are sent to Google's Gemini (free tier) to write the lesson. Google may use them to
              improve its products, so don't upload anything sensitive.
            </p>
          </aside>
        </form>
      </main>
    </div>
  );
}
