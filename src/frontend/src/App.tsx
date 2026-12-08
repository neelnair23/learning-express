// AI attribution: written with Claude Code (Anthropic).
import { useCallback, useEffect, useState } from "react";
import { fetchLesson, LessonLoadError, type LoadFailure } from "./lesson/api";
import { CreateLesson } from "./create/CreateLesson";
import { APP_NAME, CREATE_URL, Home } from "./home/Home";
import type { Lesson } from "./lesson/types";
import type { Position } from "./player/flow";
import { LessonErrorBoundary } from "./player/LessonErrorBoundary";
import { LessonPlayer } from "./player/LessonPlayer";
import { StatusScreen } from "./StatusScreen";

const DEFAULT_LESSON = "quadratic-parameter";

type State =
  | { status: "loading" }
  | { status: "error"; kind: LoadFailure; message: string; details: string[] }
  | { status: "ready"; lesson: Lesson };

/** What the student can do about each failure. */
const ADVICE: Record<LoadFailure, string> = {
  "not-found": "Check the link, create a new lesson, or open the sample lesson.",
  invalid: "The file needs fixing before it can be shown. The problems are listed below.",
  unsupported: `Update ${APP_NAME}, then try again.`,
  offline: `Make sure the ${APP_NAME} lesson server is running on this computer, then try again.`,
  timeout: "The lesson server may be busy. Try again in a moment.",
  server: "Try again. If it keeps happening, restart the lesson server.",
};

/** The bare URL is the home screen, ?new is "create a lesson", ?lesson=<id> opens one in the player. */
export function App() {
  const params = new URLSearchParams(window.location.search);
  const lessonId = params.get("lesson");
  if (params.has("new")) return <CreateLesson />;
  if (!lessonId) return <Home />;
  return <LessonRoute lessonId={lessonId} urlPosition={readUrlPosition(params)} />;
}

function LessonRoute({ lessonId, urlPosition }: { lessonId: string; urlPosition?: Partial<Position> }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    fetchLesson(lessonId, ctrl.signal)
      .then((lesson) => setState({ status: "ready", lesson }))
      .catch((err: unknown) => {
        if (ctrl.signal.aborted) return;
        if (err instanceof LessonLoadError) {
          setState({ status: "error", kind: err.kind, message: err.message, details: err.details });
        } else {
          setState({ status: "error", kind: "server", message: "Something went wrong opening this lesson.", details: [] });
        }
      });
    return () => ctrl.abort();
  }, [lessonId, attempt]);

  if (state.status === "loading") {
    return (
      <StatusScreen title="Opening your lesson…" busy>
        <p className="status-lead">Fetching it from the lesson server on this computer.</p>
      </StatusScreen>
    );
  }

  if (state.status === "error") {
    return (
      <StatusScreen title="This lesson couldn't be opened">
        <div role="alert">
          <p className="status-lead">{state.message}</p>
          <p className="status-advice">{ADVICE[state.kind]}</p>
        </div>
        {state.details.length > 0 && (
          <details className="status-details">
            <summary>What failed ({state.details.length})</summary>
            <ul>
              {state.details.map((d, i) => (
                <li key={i}>
                  <code>{d}</code>
                </li>
              ))}
            </ul>
          </details>
        )}
        <div className="status-actions">
          {state.kind !== "not-found" && state.kind !== "invalid" && (
            <button type="button" className="primary" onClick={retry}>
              Try again
            </button>
          )}
          <a className="button-link" href={CREATE_URL}>
            Create a lesson
          </a>
          {lessonId !== DEFAULT_LESSON && (
            <a className="button-link" href={`/?lesson=${DEFAULT_LESSON}`}>
              Open the sample lesson
            </a>
          )}
        </div>
      </StatusScreen>
    );
  }

  return (
    <LessonErrorBoundary lessonId={state.lesson.id}>
      <LessonPlayer lesson={state.lesson} urlPosition={urlPosition} />
    </LessonErrorBoundary>
  );
}

/** ?scene=&step= are 1-based; absent or invalid means "no URL position". */
function readUrlPosition(params: URLSearchParams): Partial<Position> | undefined {
  const scene = Number.parseInt(params.get("scene") ?? "", 10);
  if (!Number.isFinite(scene)) return undefined;
  const step = Number.parseInt(params.get("step") ?? "", 10);
  return { scene: Math.max(0, scene - 1), step: Number.isFinite(step) ? Math.max(0, step - 1) : 0 };
}
