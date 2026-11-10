import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => {
  cleanup();
  // The player persists progress and mirrors position into the URL; isolate tests.
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
});
