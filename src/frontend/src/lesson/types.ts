// AI attribution: written with Claude Code (Anthropic).
// TypeScript mirror of backend/app/lesson_schema.py (the source of truth).
// Lessons are data only; each scene `type` maps to a fixed React component.

export interface Source {
  id: string;
  title: string;
  locator?: string | null;
  excerpt: string;
  /** Set by the server's citation check, never by the model. */
  check?: "verified" | "unverified" | "unchecked" | null;
}

export interface Step {
  narration: string;
  durationMs: number;
}

interface SceneBase {
  id: string;
  title: string;
  sourceRefs: string[];
}

export interface TextSegment {
  text: string;
  highlight?: boolean;
}

export interface ExplanationScene extends SceneBase {
  type: "explanation";
  steps: (Step & { segments: TextSegment[] })[];
}

export interface EquationScene extends SceneBase {
  type: "equations";
  steps: (Step & { latex: string; note?: string | null })[];
}

export interface GraphParameter {
  name: string;
  label: string;
  min: number;
  max: number;
  step: number;
  initial: number;
}

export interface GraphScene extends SceneBase {
  type: "graph";
  function: "quadratic";
  parameter: GraphParameter;
  xRange: [number, number];
  yRange: [number, number];
  referenceValue?: number | null;
  steps: (Step & { value: number })[];
}

export interface PracticeChoice {
  text: string;
  feedback: string;
}

export interface PracticeScene extends SceneBase {
  type: "practice";
  prompt: string;
  choices: PracticeChoice[];
  correctIndex: number;
  steps: Step[];
}

export type Scene = ExplanationScene | EquationScene | GraphScene | PracticeScene;

export interface Lesson {
  schemaVersion: 1;
  id: string;
  title: string;
  subject: string;
  concept: string;
  sources: Source[];
  scenes: Scene[];
  /** Set by the server: the PDF pages retrieval picked for the model. Absent if it didn't run. */
  retrieval?: Retrieval | null;
}

export interface Retrieval {
  totalPages: number;
  documents: { name: string; pages: number[] }[];
}
