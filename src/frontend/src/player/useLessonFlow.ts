// AI attribution: written with Claude Code (Anthropic).
import { useEffect, useMemo, useReducer } from "react";
import type { Lesson } from "../lesson/types";
import { initialState, makeReducer, serialize, storageKey, type FlowAction, type FlowState, type Position } from "./flow";
import type { Scene } from "../lesson/types";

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

  // serialize() leaves auto-play out: a resumed lesson never starts playing on its own.
  const snapshot = serialize(lesson, state);
  useEffect(() => writeSaved(lesson.id, snapshot), [lesson.id, snapshot]);

  useEffect(() => syncUrl({ scene: state.scene, step: state.step }), [state.scene, state.step]);

  return { state, scene, dispatch };
}

/** Pause after the voice finishes a step before auto-play moves on. */
export const AFTER_VOICE_MS = 600;

/**
 * Auto-play: continue after the current step. With the voice on, wait until it has finished
 * speaking (plus a short pause); otherwise wait out the step's durationMs.
 */
export function useAutoPlay(
  state: FlowState,
  scene: Scene,
  dispatch: (action: FlowAction) => void,
  voice: { playing: boolean; speaking: boolean } = { playing: false, speaking: false },
) {
  useEffect(() => {
    if (!state.autoPlay || state.finished || voice.speaking) return;
    const delay = state.intro ? 1500 : voice.playing ? AFTER_VOICE_MS : scene.steps[state.step]!.durationMs;
    const timer = window.setTimeout(() => dispatch({ type: "continue", auto: true }), delay);
    return () => window.clearTimeout(timer);
  }, [state.autoPlay, state.finished, state.intro, state.scene, state.step, scene, dispatch, voice.playing, voice.speaking]);
}
