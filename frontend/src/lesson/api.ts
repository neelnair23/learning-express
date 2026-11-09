import type { Lesson } from "./types";

// The backend validates lessons against the Pydantic schema before serving.
export async function fetchLesson(id: string, signal?: AbortSignal): Promise<Lesson> {
  const res = await fetch(`/api/lessons/${encodeURIComponent(id)}`, { signal });
  if (!res.ok) throw new Error(`Could not load lesson "${id}" (HTTP ${res.status})`);
  const lesson = (await res.json()) as Lesson;
  if (lesson.schemaVersion !== 1) {
    throw new Error(`Unsupported lesson schema version ${String(lesson.schemaVersion)}`);
  }
  return lesson;
}
