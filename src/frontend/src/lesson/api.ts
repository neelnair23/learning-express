// AI attribution: written with Claude Code (Anthropic).
import type { Lesson } from "./types";

export type LoadFailure = "not-found" | "invalid" | "unsupported" | "offline" | "timeout" | "server";

/** A lesson that couldn't be opened, classified so the UI can say why and what to do. */
export class LessonLoadError extends Error {
  constructor(
    readonly kind: LoadFailure,
    message: string,
    /** Field-level problems from the backend's validator ("scenes.2.steps.0.durationMs: …"). */
    readonly details: string[] = [],
  ) {
    super(message);
    this.name = "LessonLoadError";
  }
}

const TIMEOUT_MS = 15_000;

interface ValidationBody {
  errors?: { loc: string; msg: string }[];
}

// The backend validates lessons against the Pydantic schema before serving;
// every failure path here becomes a LessonLoadError with a kind.
export async function fetchLesson(id: string, signal?: AbortSignal): Promise<Lesson> {
  const timeout = new AbortController();
  const timer = window.setTimeout(() => timeout.abort(), TIMEOUT_MS);
  const onAbort = () => timeout.abort();
  signal?.addEventListener("abort", onAbort);

  let res: Response;
  try {
    res = await fetch(`/api/lessons/${encodeURIComponent(id)}`, { signal: timeout.signal });
  } catch (err) {
    if (signal?.aborted) throw err; // the caller cancelled; not a failure to report
    if (timeout.signal.aborted) throw new LessonLoadError("timeout", "The lesson server took too long to answer.");
    throw new LessonLoadError("offline", "Couldn't reach the lesson server.");
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }

  if (res.status === 404) throw new LessonLoadError("not-found", `There's no lesson called “${id}”.`);
  if (res.status === 422) {
    const body = (await res.json().catch(() => ({}))) as ValidationBody;
    const details = (body.errors ?? []).map((e) => `${e.loc}: ${e.msg}`);
    throw new LessonLoadError("invalid", "This lesson's file didn't pass its checks, so it can't be shown.", details);
  }
  if (!res.ok) throw new LessonLoadError("server", `The lesson server had a problem (HTTP ${res.status}).`);

  const lesson = (await res.json().catch(() => null)) as Lesson | null;
  if (!lesson || typeof lesson !== "object") {
    throw new LessonLoadError("server", "The lesson server sent something that isn't a lesson.");
  }
  if (lesson.schemaVersion !== 1) {
    throw new LessonLoadError(
      "unsupported",
      `This lesson uses a newer format (version ${String(lesson.schemaVersion)}) than this player understands.`,
    );
  }
  return lesson;
}

// --- generation ------------------------------------------------------------------

/** What the backend's generate endpoint accepts (mirrors app/main.py). */
export const ACCEPTED_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/heic",
  "image/heif",
  "text/plain",
  "text/markdown",
];
export const MAX_UPLOAD_BYTES = 18 * 1024 * 1024;

export interface GeneratedLesson {
  id: string;
  title: string;
  model: string;
}

export class GenerateError extends Error {
  constructor(
    message: string,
    readonly details: string[] = [],
  ) {
    super(message);
    this.name = "GenerateError";
  }
}

/** Browsers report .md files as "" or text/x-markdown; normalise to what the backend accepts. */
export function mimeTypeOf(file: File): string {
  const type = file.type.toLowerCase();
  if (type) return type === "text/x-markdown" ? "text/markdown" : type;
  if (/\.md$|\.markdown$/i.test(file.name)) return "text/markdown";
  if (/\.txt$/i.test(file.name)) return "text/plain";
  return "application/octet-stream";
}

function base64Of(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1] ?? "");
    reader.onerror = () => reject(new GenerateError(`Couldn't read “${file.name}”.`));
    reader.readAsDataURL(file);
  });
}

/** Send a question + materials; the backend generates, validates and saves the lesson. */
export async function generateLesson(
  input: { question: string; notes: string; files: File[] },
  signal?: AbortSignal,
): Promise<GeneratedLesson> {
  const files = await Promise.all(
    input.files.map(async (f) => ({ name: f.name, mimeType: mimeTypeOf(f), data: await base64Of(f) })),
  );
  let res: Response;
  try {
    res = await fetch("/api/lessons/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: input.question, notes: input.notes, files }),
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new GenerateError("Couldn't reach the lesson server. Make sure it's running, then try again.");
  }
  const body = (await res.json().catch(() => ({}))) as {
    detail?: unknown;
    errors?: string[];
  } & Partial<GeneratedLesson>;
  if (!res.ok) {
    const detail = typeof body.detail === "string" ? body.detail : `The lesson server had a problem (HTTP ${res.status}).`;
    throw new GenerateError(detail, Array.isArray(body.errors) ? body.errors : []);
  }
  if (!body.id) throw new GenerateError("The lesson server didn't return a lesson.");
  return { id: body.id, title: body.title ?? "", model: body.model ?? "" };
}
