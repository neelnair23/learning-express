import { useEffect, useState } from "react";
import { fetchLesson } from "./lesson/api";
import type { Lesson } from "./lesson/types";
import { LessonPlayer } from "./player/LessonPlayer";

const DEFAULT_LESSON = "quadratic-parameter";

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; lesson: Lesson };

export function App() {
  const params = new URLSearchParams(window.location.search);
  const lessonId = params.get("lesson") ?? DEFAULT_LESSON;
  const initialScene = Math.max(0, (Number(params.get("scene")) || 1) - 1); // ?scene is 1-based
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
  return <LessonPlayer lesson={state.lesson} initialScene={initialScene} />;
}
