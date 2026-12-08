// AI attribution: written with Claude Code (Anthropic).
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import sample from "../../../backend/data/lessons/quadratic-parameter.json";
import type { Lesson } from "../lesson/types";
import { Departure, pageRanges } from "./Departure";

const base = sample as unknown as Lesson;

describe("pageRanges", () => {
  it("joins runs of pages", () => {
    expect(pageRanges([8, 3, 4, 5, 10, 11])).toBe("3–5, 8, 10–11");
    expect(pageRanges([7])).toBe("7");
  });
});

describe("Departure provenance", () => {
  it("says which pages retrieval picked and how many quotes were found", () => {
    const lesson: Lesson = {
      ...base,
      retrieval: { totalPages: 48, documents: [{ name: "biology.pdf", pages: [12, 13, 14, 30] }] },
      sources: base.sources.map((s, i) => ({ ...s, check: i === 0 ? "unverified" : "verified" })),
    };
    render(<Departure lesson={lesson} />);
    const list = screen.getByRole("list", { name: "How this lesson was made" });
    expect(list).toHaveTextContent("4 pages of 48 picked by search");
    expect(list).toHaveTextContent("biology.pdf, pages 12–14, 30");
    expect(list).toHaveTextContent(`${base.sources.length - 1} of ${base.sources.length} quotes found word-for-word`);
  });

  it("shows nothing for a hand-made lesson with no retrieval or checks", () => {
    render(<Departure lesson={base} />);
    expect(screen.queryByRole("list", { name: "How this lesson was made" })).toBeNull();
  });
});
