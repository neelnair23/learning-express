// AI attribution: written with Claude Code (Anthropic).
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// jsdom has no media playback. By default audio "isn't supported", so narration reports
// itself unavailable and lessons run silent and timed; narration tests replace play().
Object.defineProperty(window.HTMLMediaElement.prototype, "play", {
  configurable: true,
  writable: true,
  value: () => {
    throw new DOMException("no audio in tests", "NotSupportedError");
  },
});
Object.defineProperty(window.HTMLMediaElement.prototype, "pause", { configurable: true, writable: true, value: () => {} });

afterEach(() => {
  cleanup();
  // The player persists progress and mirrors position into the URL; isolate tests.
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
});
