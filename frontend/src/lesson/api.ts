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
