// AI attribution: written with Claude Code (Anthropic).
import { fetchLesson, LessonLoadError } from "./api";

const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

async function failure(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (err) {
    expect(err).toBeInstanceOf(LessonLoadError);
    return err as LessonLoadError;
  }
  throw new Error("expected fetchLesson to fail");
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("fetchLesson failure classification", () => {
  it("404 → not-found", async () => {
    vi.stubGlobal("fetch", () => json(404, { detail: "Lesson not found" }));
    expect((await failure(fetchLesson("nope"))).kind).toBe("not-found");
  });

  it("422 → invalid, with the backend's field errors as details", async () => {
    vi.stubGlobal("fetch", () =>
      json(422, { detail: "Lesson failed validation", errors: [{ loc: "scenes.0.steps.0.durationMs", msg: "too small" }] }),
    );
    const err = await failure(fetchLesson("broken"));
    expect(err.kind).toBe("invalid");
    expect(err.details).toEqual(["scenes.0.steps.0.durationMs: too small"]);
  });

  it("500 → server", async () => {
    vi.stubGlobal("fetch", () => json(500, {}));
    expect((await failure(fetchLesson("x"))).kind).toBe("server");
  });

  it("network failure → offline", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    expect((await failure(fetchLesson("x"))).kind).toBe("offline");
  });

  it("a newer schema version → unsupported", async () => {
    vi.stubGlobal("fetch", () => json(200, { schemaVersion: 2 }));
    expect((await failure(fetchLesson("x"))).kind).toBe("unsupported");
  });

  it("no answer within 15 s → timeout", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", (_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => init.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")))),
    );
    const pending = failure(fetchLesson("slow"));
    await vi.advanceTimersByTimeAsync(15_000);
    expect((await pending).kind).toBe("timeout");
  });
});
