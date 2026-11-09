import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import sample from "../../../backend/data/lessons/quadratic-parameter.json";
import type { Lesson } from "../lesson/types";
import { LessonPlayer } from "./LessonPlayer";

const lesson = sample as unknown as Lesson;

function renderPlayer() {
  return render(<LessonPlayer lesson={lesson} />);
}
const stage = () => document.getElementById("scene-title")!.closest("section")!;

describe("LessonPlayer", () => {
  it("navigates scenes with buttons and arrow keys", async () => {
    const user = userEvent.setup();
    renderPlayer();
    expect(screen.getByRole("heading", { name: "One number, two jobs" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /previous scene/i })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: /next scene/i }));
    expect(screen.getByRole("heading", { name: "Why it works: plug in a point" })).toBeInTheDocument();

    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("heading", { name: "See it: drag a" })).toBeInTheDocument();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("heading", { name: "Why it works: plug in a point" })).toBeInTheDocument();
  });

  it("shows highlighted text, transcript, and cited sources", () => {
    renderPlayer();
    expect(screen.getByText("y = ax²").tagName).toBe("MARK");
    const transcript = screen.getByRole("region", { name: "Transcript" });
    expect(within(transcript).getAllByRole("button")).toHaveLength(3);
    const sources = screen.getByRole("region", { name: "Sources for this scene" });
    expect(within(sources).getByText(/Section 2.1, p. 14/)).toBeInTheDocument();
    expect(within(sources).queryByText(/Question 4/)).not.toBeInTheDocument();
  });

  it("plays timed steps and stops at the end of the scene", () => {
    vi.useFakeTimers();
    try {
      renderPlayer();
      const play = screen.getByRole("button", { name: /play/i });
      expect(screen.getByText(/Step 1 of 3/)).toBeInTheDocument();
      fireEvent.click(play);
      expect(play).toHaveAttribute("aria-pressed", "true");
      act(() => vi.advanceTimersByTime(5000));
      expect(screen.getByText(/Step 2 of 3/)).toBeInTheDocument();
      act(() => vi.advanceTimersByTime(5000));
      expect(screen.getByText(/Step 3 of 3/)).toBeInTheDocument();
      act(() => vi.advanceTimersByTime(6000));
      expect(play).toHaveAttribute("aria-pressed", "false");
      expect(screen.getByText(/Step 3 of 3/)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("renders equations with KaTeX, cumulatively", async () => {
    const user = userEvent.setup();
    renderPlayer();
    await user.click(screen.getByRole("button", { name: /Why it works/ }));
    expect(stage().querySelectorAll(".katex")).toHaveLength(1);
    const transcript = screen.getByRole("region", { name: "Transcript" });
    await user.click(within(transcript).getAllByRole("button")[2]!);
    expect(stage().querySelectorAll(".katex")).toHaveLength(3);
  });

  it("recomputes the graph from the slider", async () => {
    const user = userEvent.setup();
    renderPlayer();
    await user.click(screen.getByRole("button", { name: /See it/ }));
    const slider = screen.getByRole("slider", { name: "Coefficient a" });
    const curve = () => stage().querySelector("path.curve.main")!.getAttribute("d");
    const before = curve();

    fireEvent.change(slider, { target: { value: "-2" } });
    expect(screen.getByText("a = -2", { selector: "output" })).toBeInTheDocument();
    expect(screen.getByText(/Opens downward, narrower than/)).toBeInTheDocument();
    expect(curve()).not.toBe(before);
    expect(screen.getByRole("img", { name: /y = -2 x squared/ })).toBeInTheDocument();

    fireEvent.change(slider, { target: { value: "0.5" } });
    expect(screen.getByText(/Opens upward, wider than/)).toBeInTheDocument();
  });

  it("gives explanatory feedback on the practice question", async () => {
    const user = userEvent.setup();
    renderPlayer();
    await user.click(screen.getByRole("button", { name: /Check your understanding/ }));
    const check = screen.getByRole("button", { name: "Check answer" });
    expect(check).toBeDisabled();

    await user.click(screen.getByLabelText("Wider and opens upward"));
    await user.click(check);
    expect(screen.getByRole("status")).toHaveTextContent(/Not quite.*narrower/);

    await user.click(screen.getByLabelText("Narrower and opens downward"));
    expect(screen.getByRole("status")).toHaveTextContent("");
    await user.click(check);
    expect(screen.getByRole("status")).toHaveTextContent(/Correct.*a < 0 flips it/);
  });
});
