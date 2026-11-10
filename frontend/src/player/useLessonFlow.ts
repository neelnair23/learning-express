import { useEffect, useMemo, useReducer } from "react";
import type { Lesson } from "../lesson/types";
import { initialState, makeReducer, serialize, storageKey, type Position } from "./flow";

// Storage can be unavailable (private mode, blocked site data); the lesson
// must work regardless, so every access is guarded.
function readSaved(lessonId: string): string | null {
  try {
    return window.localStorage.getItem(storageKey(lessonId));
  } catch {
    return null;
  }
}
function writeSaved(lessonId: string, value: string) {
  try {
    window.localStorage.setItem(storageKey(lessonId), value);
  } catch {
    /* resume is a convenience; ignore storage failures */
  }
}

/** Keep ?scene=&step= (1-based) in the address bar so refreshes and links land in place. */
function syncUrl(pos: Position) {
  try {
    const url = new URL(window.location.href);
    const scene = String(pos.scene + 1);
    const step = String(pos.step + 1);
    if (url.searchParams.get("scene") === scene && url.searchParams.get("step") === step) return;
    url.searchParams.set("scene", scene);
    url.searchParams.set("step", step);
    window.history.replaceState(window.history.state, "", url);
  } catch {
    /* non-essential */
  }
}

export function useLessonFlow(lesson: Lesson, urlPosition?: Partial<Position>) {
  const reducer = useMemo(() => makeReducer(lesson), [lesson]);
  const [state, dispatch] = useReducer(reducer, undefined, () =>
    initialState(lesson, readSaved(lesson.id), urlPosition),
  );

  const scene = lesson.scenes[state.scene]!;

  // Auto-play: wait out the current step's duration, then continue.
  useEffect(() => {
    if (!state.autoPlay || state.finished) return;
    const timer = window.setTimeout(
      () => dispatch({ type: "continue", auto: true }),
      state.intro ? 1500 : scene.steps[state.step]!.durationMs,
    );
    return () => window.clearTimeout(timer);
  }, [state.autoPlay, state.finished, state.intro, state.scene, state.step, scene]);

  // serialize() leaves auto-play out: a resumed lesson never starts playing on its own.
  const snapshot = serialize(lesson, state);
  useEffect(() => writeSaved(lesson.id, snapshot), [lesson.id, snapshot]);

  useEffect(() => syncUrl({ scene: state.scene, step: state.step }), [state.scene, state.step]);

  return { state, scene, dispatch };
}
