import { useEffect, useState } from "react";
import { fetchLesson } from "./lesson/api";
import type { Lesson } from "./lesson/types";
import type { Position } from "./player/flow";
import { LessonPlayer } from "./player/LessonPlayer";

const DEFAULT_LESSON = "quadratic-parameter";

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; lesson: Lesson };

export function App() {
  const params = new URLSearchParams(window.location.search);
  const lessonId = params.get("lesson") ?? DEFAULT_LESSON;
  const urlPosition = readUrlPosition(params);
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    const ctrl = new AbortController();
    fetchLesson(lessonId, ctrl.signal)
      .then((lesson) => setState({ status: "ready", lesson }))
      .catch((err: unknown) => {
        if (ctrl.signal.aborted) return;
        setState({ status: "error", message: err instanceof Error ? err.message : String(err) });
      });
    return () => ctrl.abort();
  }, [lessonId]);

  if (state.status === "loading") return <p className="status-msg">Loading lesson…</p>;
  if (state.status === "error")
    return (
      <div className="status-msg" role="alert">
        <p>{state.message}</p>
        <p className="muted">Is the backend running on http://127.0.0.1:8000? See README.md.</p>
      </div>
    );
  return <LessonPlayer lesson={state.lesson} urlPosition={urlPosition} />;
}

/** ?scene=&step= are 1-based; absent or invalid means "no URL position". */
function readUrlPosition(params: URLSearchParams): Partial<Position> | undefined {
  const scene = Number.parseInt(params.get("scene") ?? "", 10);
  if (!Number.isFinite(scene)) return undefined;
  const step = Number.parseInt(params.get("step") ?? "", 10);
  return { scene: Math.max(0, scene - 1), step: Number.isFinite(step) ? Math.max(0, step - 1) : 0 };
}
