// AI attribution: written with Claude Code (Anthropic).
// Lesson flow: where the student is, what they've done, and how they move.
// Pure functions so the rules (step/scene boundaries, auto-play stop points,
// resume) can be tested without rendering.

import type { Lesson } from "../lesson/types";

export interface PracticeState {
  selected: number | null;
  checked: boolean;
}

export interface FlowState {
  scene: number;
  step: number;
  /** The departure board shown before the first scene (first visits only). */
  intro: boolean;
  finished: boolean;
  autoPlay: boolean;
  visited: number[];
  /** Values the student set with a graph's slider, per graph scene id. */
  graph: Record<string, number>;
  /** Practice answer per practice scene id. */
  practice: Record<string, PracticeState>;
}

export interface Position {
  scene: number;
  step: number;
}

export type FlowAction =
  | { type: "continue"; auto?: boolean }
  | { type: "back" }
  | { type: "goToScene"; index: number }
  | { type: "goToStep"; index: number }
  | { type: "goTo"; scene: number; step: number }
  | { type: "setAutoPlay"; on: boolean }
  | { type: "toggleAutoPlay" }
  | { type: "setGraph"; sceneId: string; value: number }
  | { type: "setPractice"; sceneId: string; state: PracticeState }
  | { type: "restart" };

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Steps where auto-play hands control back to the student. */
export function isStopPoint(lesson: Lesson, { scene, step }: Position): boolean {
  const s = lesson.scenes[scene]!;
  if (s.type === "practice") return true;
  return s.type === "graph" && step === s.steps.length - 1;
}

/** On a practice scene (past the departure board): the student answers, nothing plays. */
export function onPractice(lesson: Lesson, state: { scene: number; intro: boolean }): boolean {
  return !state.intro && lesson.scenes[state.scene]!.type === "practice";
}

export function isLastStep(lesson: Lesson, { scene, step }: Position): boolean {
  return scene === lesson.scenes.length - 1 && step === lesson.scenes[scene]!.steps.length - 1;
}

/** The value a graph scene shows: the student's slider value, else the current step's. */
export function graphValue(lesson: Lesson, state: FlowState, sceneIndex = state.scene): number | undefined {
  const s = lesson.scenes[sceneIndex]!;
  if (s.type !== "graph") return undefined;
  const step = sceneIndex === state.scene ? state.step : 0;
  return state.graph[s.id] ?? s.steps[step]!.value;
}

/**
 * Move to a position. Changing step inside a graph scene hands the graph back
 * to the narration (the student's slider value is dropped); leaving and
 * returning keeps it.
 */
function moveTo(lesson: Lesson, state: FlowState, scene: number, step: number): FlowState {
  const s = lesson.scenes[scene]!;
  const stepChangedInScene = scene === state.scene && step !== state.step && !state.finished;
  let graph = state.graph;
  if (s.type === "graph" && stepChangedInScene && s.id in graph) {
    graph = { ...graph };
    delete graph[s.id];
  }
  const visited = state.visited.includes(scene) ? state.visited : [...state.visited, scene].sort((a, b) => a - b);
  return { ...state, scene, step, intro: false, finished: false, graph, visited };
}

export function freshState(lesson: Lesson): FlowState {
  const base: FlowState = {
    scene: 0,
    step: 0,
    intro: true,
    finished: false,
    autoPlay: false,
    visited: [],
    graph: {},
    practice: {},
  };
  return { ...moveTo(lesson, { ...base, scene: -1 }, 0, 0), intro: true };
}

export function makeReducer(lesson: Lesson) {
  return function reduce(state: FlowState, action: FlowAction): FlowState {
    switch (action.type) {
      case "continue": {
        if (state.finished) return state;
        if (state.intro) return { ...state, intro: false }; // depart: the first stop is already scene 1, step 1
        const steps = lesson.scenes[state.scene]!.steps.length;
        if (state.step < steps - 1 || state.scene < lesson.scenes.length - 1) {
          const next: Position =
            state.step < steps - 1 ? { scene: state.scene, step: state.step + 1 } : { scene: state.scene + 1, step: 0 };
          const moved = moveTo(lesson, state, next.scene, next.step);
          // Auto-play stops when it *arrives* at a moment that needs the student.
          return action.auto && isStopPoint(lesson, next) ? { ...moved, autoPlay: false } : moved;
        }
        return { ...state, finished: true, autoPlay: false };
      }
      case "back": {
        if (state.intro) return { ...state, autoPlay: false };
        if (state.finished) return { ...state, finished: false, autoPlay: false };
        if (state.step > 0) return { ...moveTo(lesson, state, state.scene, state.step - 1), autoPlay: false };
        if (state.scene > 0) {
          const prev = state.scene - 1;
          return { ...moveTo(lesson, state, prev, lesson.scenes[prev]!.steps.length - 1), autoPlay: false };
        }
        return { ...state, intro: true, autoPlay: false }; // back past the first step: the departure board
      }
      case "goToScene": {
        if (action.index < 0 || action.index >= lesson.scenes.length) return state;
        return { ...moveTo(lesson, state, action.index, 0), autoPlay: false };
      }
      case "goToStep": {
        const steps = lesson.scenes[state.scene]!.steps.length;
        return { ...moveTo(lesson, state, state.scene, clamp(action.index, 0, steps - 1)), autoPlay: false };
      }
      case "goTo": {
        const scene = clamp(action.scene, 0, lesson.scenes.length - 1);
        const step = clamp(action.step, 0, lesson.scenes[scene]!.steps.length - 1);
        return { ...moveTo(lesson, state, scene, step), autoPlay: false };
      }
      // Auto-play never runs on a practice question: advancing there would skip it.
      case "setAutoPlay":
        return state.finished || onPractice(lesson, state) ? state : { ...state, autoPlay: action.on };
      case "toggleAutoPlay":
        return state.finished || onPractice(lesson, state) ? state : { ...state, autoPlay: !state.autoPlay };
      case "setGraph":
        return { ...state, autoPlay: false, graph: { ...state.graph, [action.sceneId]: action.value } };
      case "setPractice":
        return { ...state, autoPlay: false, practice: { ...state.practice, [action.sceneId]: action.state } };
      case "restart":
        return freshState(lesson);
    }
  };
}

// --- persistence ---------------------------------------------------------------

const STORAGE_VERSION = 1;
export const storageKey = (lessonId: string) => `learning-express:lesson:${lessonId}`;

interface Saved {
  v: number;
  sceneIds: string[];
  scene: number;
  step: number;
  intro?: boolean;
  finished: boolean;
  visited: number[];
  graph: Record<string, number>;
  practice: Record<string, PracticeState>;
}

export function serialize(lesson: Lesson, state: FlowState): string {
  const saved: Saved = {
    v: STORAGE_VERSION,
    sceneIds: lesson.scenes.map((s) => s.id),
    scene: state.scene,
    step: state.step,
    intro: state.intro,
    finished: state.finished,
    visited: state.visited,
    graph: state.graph,
    practice: state.practice,
  };
  return JSON.stringify(saved);
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * Rebuild state from saved JSON. Anything that doesn't match the current
 * lesson (scenes changed, values out of range, malformed data) is dropped.
 */
export function restore(lesson: Lesson, raw: string | null): FlowState | null {
  if (!raw) return null;
  let saved: Partial<Saved>;
  try {
    saved = JSON.parse(raw) as Partial<Saved>;
  } catch {
    return null;
  }
  const ids = lesson.scenes.map((s) => s.id);
  if (
    saved.v !== STORAGE_VERSION ||
    !Array.isArray(saved.sceneIds) ||
    saved.sceneIds.length !== ids.length ||
    saved.sceneIds.some((id, i) => id !== ids[i])
  ) {
    return null;
  }

  const graph: Record<string, number> = {};
  const practice: Record<string, PracticeState> = {};
  for (const s of lesson.scenes) {
    const g = saved.graph?.[s.id];
    if (s.type === "graph" && isNum(g)) graph[s.id] = clamp(g, s.parameter.min, s.parameter.max);
    const p = saved.practice?.[s.id];
    if (s.type === "practice" && p && typeof p === "object") {
      const selected = isNum(p.selected) && p.selected >= 0 && p.selected < s.choices.length ? p.selected : null;
      practice[s.id] = { selected, checked: selected !== null && p.checked === true };
    }
  }

  const scene = isNum(saved.scene) ? clamp(Math.trunc(saved.scene), 0, ids.length - 1) : 0;
  const steps = lesson.scenes[scene]!.steps.length;
  const step = isNum(saved.step) ? clamp(Math.trunc(saved.step), 0, steps - 1) : 0;
  const visited = Array.isArray(saved.visited)
    ? [...new Set(saved.visited.filter((i) => isNum(i) && i >= 0 && i < ids.length))].sort((a, b) => a - b)
    : [];

  return {
    scene,
    step,
    intro: saved.intro === true,
    finished: saved.finished === true,
    autoPlay: false,
    visited: visited.includes(scene) ? visited : [...visited, scene].sort((a, b) => a - b),
    graph,
    practice,
  };
}

/** Initial state: an explicit URL position wins over saved state, which wins over a fresh start. */
export function initialState(lesson: Lesson, saved: string | null, urlPosition?: Partial<Position>): FlowState {
  const base = restore(lesson, saved) ?? freshState(lesson);
  if (urlPosition?.scene === undefined) return base;
  const scene = clamp(urlPosition.scene, 0, lesson.scenes.length - 1);
  const step = clamp(urlPosition.step ?? 0, 0, lesson.scenes[scene]!.steps.length - 1);
  // Entering from a link counts as arriving, so a student's slider value is kept.
  return moveTo(lesson, { ...base, finished: true }, scene, step);
}
