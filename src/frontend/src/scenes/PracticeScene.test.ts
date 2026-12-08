// AI attribution: written with Claude Code (Anthropic).
import { describe, expect, it } from "vitest";
import { withoutVerdict } from "./PracticeScene";

describe("withoutVerdict", () => {
  it("drops the model's own verdict, since the player already gives one", () => {
    expect(withoutVerdict("Correct! The step function turns on at 3.")).toBe("The step function turns on at 3.");
    expect(withoutVerdict("Incorrect. adding keeps it on.")).toBe("Adding keeps it on.");
  });

  it("keeps feedback that only starts with one of those words", () => {
    expect(withoutVerdict("Right triangles have one 90 degree angle.")).toBe("Right triangles have one 90 degree angle.");
    expect(withoutVerdict("Correct")).toBe("Correct");
  });
});
