// AI attribution: written with Claude Code (Anthropic).
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import stress from "../../../backend/tests/fixtures/stress-lesson.json";
import type { Lesson } from "../lesson/types";
import { LessonPlayer } from "./LessonPlayer";

// Worst-case content (validated by the backend tests): 8 scenes, near-limit
// titles, narration past the caption clamp, a very wide equation, 6 choices,
// many sources, one uncited scene, accents and emoji.
const lesson = stress as unknown as Lesson;
const scene = (n: number) => screen.getByRole("button", { name: new RegExp(`^Scene ${n}:`) });

describe("player under worst-case content", () => {
  it("renders every scene without crashing and keeps long labels accessible", async () => {
    const user = userEvent.setup();
    render(<LessonPlayer lesson={lesson} />);
    expect(screen.getByRole("heading", { level: 2, name: lesson.concept })).toBeInTheDocument();
    for (let n = 1; n <= lesson.scenes.length; n++) {
      await user.click(scene(n));
      expect(screen.getByRole("heading", { level: 2, name: lesson.scenes[n - 1]!.title })).toBeInTheDocument();
    }
    // Station names are truncated visually but keep their full text in the tooltip and accessible name.
    expect(scene(1)).toHaveAttribute("title", lesson.scenes[0]!.title);
  });

  it("clamps long narration behind a toggle", async () => {
    const user = userEvent.setup();
    render(<LessonPlayer lesson={lesson} urlPosition={{ scene: 2 }} />);
    const toggle = screen.getByRole("button", { name: "Show full narration" });
    expect(document.querySelector(".caption p")).toHaveClass("clamped");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(document.querySelector(".caption p")).not.toHaveClass("clamped");
  });

  it("says when a scene cites none of the notes", () => {
    render(<LessonPlayer lesson={lesson} urlPosition={{ scene: 3 }} />);
    expect(screen.getByText("No excerpt from your notes is linked to this scene.")).toBeInTheDocument();
  });

  it("offers all six practice choices", () => {
    render(<LessonPlayer lesson={lesson} urlPosition={{ scene: 7 }} />);
    const group = screen.getByRole("group", { name: /Which of these deliberately long statements/ });
    expect(within(group).getAllByRole("radio")).toHaveLength(6);
  });
});
