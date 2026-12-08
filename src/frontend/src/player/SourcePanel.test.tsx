// AI attribution: written with Claude Code (Anthropic).
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SourcePanel } from "./SourcePanel";
import type { Source } from "../lesson/types";

const base = { title: "Algebra notes", locator: "p. 12" };

describe("SourcePanel citation checks", () => {
  it("labels each excerpt with what the citation check found", () => {
    const sources: Source[] = [
      { ...base, id: "a", excerpt: "Found quote", check: "verified" },
      { ...base, id: "b", excerpt: "Paraphrased quote", check: "unverified" },
      { ...base, id: "c", excerpt: "Screenshot quote", check: "unchecked" },
    ];
    render(<SourcePanel sources={sources} heading="From your notes" />);
    expect(screen.getByText("From your notes", { selector: "strong" })).toBeTruthy();
    expect(screen.getByText("Not found word-for-word in your notes")).toBeTruthy();
    expect(screen.getByText(/may be paraphrased/)).toBeTruthy();
    expect(screen.getByText("Couldn't check this one")).toBeTruthy();
  });

  it("shows no label for lessons made before the check existed", () => {
    render(<SourcePanel sources={[{ ...base, id: "a", excerpt: "Old quote" }]} heading="Sources" />);
    expect(document.querySelector(".source-check")).toBeNull();
  });
});
