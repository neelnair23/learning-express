// AI attribution: written with Claude Code (Anthropic).
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import sample from "../../../backend/data/lessons/quadratic-parameter.json";
import type { Lesson } from "../lesson/types";
import { LessonPlayer } from "./LessonPlayer";

const lesson = sample as unknown as Lesson;
// Sample lesson: 4 scenes with 3, 4, 5, 1 steps (explanation, equations, graph, practice).

const stage = () => document.getElementById("scene-title")!.closest("section")!;
// Where the student is: current stepper segment + step counter, e.g. "2 · Step 1 of 4".
const progress = () =>
  `${document.querySelector('.station[aria-current="step"] .stop')!.textContent} · ${document.querySelector(".progress")!.textContent}`;
const continueBtn = () => screen.getByRole("button", { name: /^(Continue|Finish)$/ });
const backBtn = () => screen.getByRole("button", { name: "Back" });
const autoPlay = () => screen.getByRole("button", { name: "Auto-play" });
const scene = (n: number) => screen.getByRole("button", { name: new RegExp(`^Scene ${n}:`) });
const heading = (name: string) => screen.getByRole("heading", { level: 2, name });
const startBtn = () => screen.getByRole("button", { name: "Start the lesson" });
/** First visits open on the departure board; start the lesson from it. */
async function renderStarted(user: ReturnType<typeof userEvent.setup>) {
  const view = render(<LessonPlayer lesson={lesson} />);
  await user.click(startBtn());
  return view;
}

describe("LessonPlayer flow", () => {
  it("Continue and Back move by step and cross scene boundaries", async () => {
    const user = userEvent.setup();
    await renderStarted(user);
    expect(progress()).toBe("1 · Step 1 of 3");

    await user.click(continueBtn());
    expect(progress()).toBe("1 · Step 2 of 3");
    await user.click(continueBtn());
    await user.click(continueBtn());
    expect(heading("Why it works: plug in a point")).toBeInTheDocument();
    expect(progress()).toBe("2 · Step 1 of 4");

    await user.click(backBtn());
    expect(heading("One number, two jobs")).toBeInTheDocument();
    expect(progress()).toBe("1 · Step 3 of 3");
  });

  it("controls advertise their shortcuts", () => {
    render(<LessonPlayer lesson={lesson} urlPosition={{ scene: 0, step: 1 }} />);
    expect(continueBtn()).toHaveAttribute("aria-keyshortcuts", "ArrowRight");
    expect(backBtn()).toHaveAttribute("aria-keyshortcuts", "ArrowLeft");
    expect(autoPlay()).toHaveAttribute("aria-keyshortcuts", "Space");
  });

  it("merges the legend when the curve matches the reference", () => {
    render(<LessonPlayer lesson={lesson} urlPosition={{ scene: 2, step: 0 }} />);
    const legend = screen.getByRole("list", { name: "Legend" });
    expect(within(legend).getAllByRole("listitem")).toHaveLength(1);
    expect(within(legend).getByText("(same as reference)")).toBeInTheDocument();
  });

  it("arrow keys step through the lesson; Back past the first step returns to the departure board", async () => {
    const user = userEvent.setup();
    render(<LessonPlayer lesson={lesson} />);
    await user.keyboard("{ArrowRight}"); // depart
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
    expect(progress()).toBe("2 · Step 1 of 4");
    await user.keyboard("{ArrowLeft}");
    expect(progress()).toBe("1 · Step 3 of 3");

    await user.click(backBtn());
    await user.click(backBtn());
    await user.click(backBtn());
    // Back is removed on the departure board; focus moves to the way forward.
    expect(heading(lesson.concept)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    expect(startBtn()).toHaveFocus();
  });

  it("the stepper jumps to a scene and marks visited ones", async () => {
    const user = userEvent.setup();
    render(<LessonPlayer lesson={lesson} />);
    await user.click(scene(3));
    expect(heading("See it: drag a")).toBeInTheDocument();
    expect(scene(3)).toHaveAttribute("aria-current", "step");
    expect(scene(1)).toHaveAccessibleName(/\(visited\)/);
    expect(scene(2)).not.toHaveAccessibleName(/\(visited\)/);
  });

  it("captions narration where the stage has no prose of its own", async () => {
    const user = userEvent.setup();
    render(<LessonPlayer lesson={lesson} />);
    expect(document.querySelector(".caption")).toBeNull(); // explanation: the stage text is the content
    await user.click(scene(3));
    expect(document.querySelector(".caption")).toHaveTextContent(/^Here is y equals x squared/);
  });

  it("the transcript lists only reached steps and jumps back to them", async () => {
    const user = userEvent.setup();
    await renderStarted(user);
    expect(screen.getByText("Transcript · 3 steps")).toBeInTheDocument();
    const transcript = document.querySelector("details.transcript") as HTMLElement;
    expect(within(transcript).getAllByRole("button")).toHaveLength(1);
    expect(within(transcript).getByText("2 more steps ahead")).toBeInTheDocument();

    await user.click(continueBtn());
    expect(within(transcript).getAllByRole("button")).toHaveLength(2);
    await user.click(within(transcript).getAllByRole("button")[0]!);
    expect(progress()).toBe("1 · Step 1 of 3");
  });

  it("announces each revealed step, with the scene when crossing into one", async () => {
    const user = userEvent.setup();
    await renderStarted(user);
    const live = document.querySelector(".visually-hidden[aria-live]")!;
    expect(live).toHaveTextContent(/^Scene 1 of 4: One number, two jobs\. Step 1 of 3:/);
    await user.click(continueBtn());
    expect(live).toHaveTextContent(/^Step 2 of 3: The sign of a decides the direction/);
    await user.click(continueBtn());
    await user.click(continueBtn());
    expect(live).toHaveTextContent(/^Scene 2 of 4: Why it works: plug in a point\. Step 1 of 4:/);
  });

  it("renders equations with KaTeX, cumulatively", async () => {
    const user = userEvent.setup();
    render(<LessonPlayer lesson={lesson} urlPosition={{ scene: 1, step: 0 }} />);
    expect(stage().querySelectorAll(".katex")).toHaveLength(1);
    await user.click(continueBtn());
    await user.click(continueBtn());
    expect(stage().querySelectorAll(".katex")).toHaveLength(3);
  });
});

describe("auto-play", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("runs across scenes and stops at the graph's hands-on step", () => {
    render(<LessonPlayer lesson={lesson} urlPosition={{ scene: 1, step: 3 }} />);
    fireEvent.click(autoPlay());
    expect(autoPlay()).toHaveAttribute("aria-pressed", "true");
    act(() => vi.advanceTimersByTime(5000)); // last equations step -> graph
    expect(progress()).toBe("3 · Step 1 of 5");
    // Each step's timer is scheduled after the previous render, so advance one step at a time.
    for (let i = 0; i < 3; i++) act(() => vi.advanceTimersByTime(4500));
    expect(progress()).toBe("3 · Step 4 of 5");
    expect(autoPlay()).toHaveAttribute("aria-pressed", "true");
    act(() => vi.advanceTimersByTime(4500));
    expect(progress()).toBe("3 · Step 5 of 5");
    expect(autoPlay()).toHaveAttribute("aria-pressed", "false");
    for (let i = 0; i < 4; i++) act(() => vi.advanceTimersByTime(5000));
    expect(progress()).toBe("3 · Step 5 of 5");
  });

  it("stops when the student drags the slider", () => {
    render(<LessonPlayer lesson={lesson} urlPosition={{ scene: 2, step: 0 }} />);
    fireEvent.click(autoPlay());
    fireEvent.change(screen.getByRole("slider", { name: "Coefficient a" }), { target: { value: "-2" } });
    expect(autoPlay()).toHaveAttribute("aria-pressed", "false");
    act(() => vi.advanceTimersByTime(10000));
    expect(progress()).toBe("3 · Step 1 of 5");
  });

  it("Space toggles it when focus is not on a control", () => {
    render(<LessonPlayer lesson={lesson} />);
    fireEvent.keyDown(document.body, { key: " " });
    expect(autoPlay()).toHaveAttribute("aria-pressed", "true");
    fireEvent.keyDown(document.body, { key: " " });
    expect(autoPlay()).toHaveAttribute("aria-pressed", "false");
  });
});

describe("graph and practice state", () => {
  it("recomputes the graph from the slider and keeps the value across scenes", async () => {
    const user = userEvent.setup();
    render(<LessonPlayer lesson={lesson} urlPosition={{ scene: 2, step: 0 }} />);
    const curve = () => stage().querySelector("path.curve.main")!.getAttribute("d");
    const before = curve();
    fireEvent.change(screen.getByRole("slider", { name: "Coefficient a" }), { target: { value: "-2" } });
    expect(screen.getByText("a = -2", { selector: "output" })).toBeInTheDocument();
    expect(screen.getByText(/Opens downward, narrower than/)).toBeInTheDocument();
    expect(curve()).not.toBe(before);
    expect(screen.queryByText("(same as reference)")).toBeNull();

    await user.click(scene(4));
    await user.click(scene(3));
    expect(screen.getByRole("slider", { name: "Coefficient a" })).toHaveValue("-2");
  });

  it("gives explanatory feedback and keeps the answer when leaving the scene", async () => {
    const user = userEvent.setup();
    render(<LessonPlayer lesson={lesson} urlPosition={{ scene: 3 }} />);
    const check = screen.getByRole("button", { name: "Check answer" });
    expect(check).toBeDisabled();
    await user.click(screen.getByLabelText("Wider and opens upward"));
    await user.click(check);
    expect(screen.getByRole("status")).toHaveTextContent(/Not quite.*narrower/);
    expect(screen.getByRole("button", { name: "Check answer" })).toBeDisabled(); // nothing new to check
    await user.click(screen.getByLabelText("Narrower and opens downward"));
    expect(screen.getByRole("status")).toHaveTextContent("");
    await user.click(screen.getByRole("button", { name: "Check answer" }));
    expect(screen.getByRole("status")).toHaveTextContent(/Correct.*makes the parabola narrower.*flips it/);

    await user.click(scene(1));
    await user.click(scene(4));
    expect(screen.getByLabelText("Narrower and opens downward")).toBeChecked();
    expect(screen.getByRole("status")).toHaveTextContent(/Correct/);
  });
});

describe("departure board", () => {
  it("opens first visits on the concept, the route and the notes it is built from", async () => {
    const user = userEvent.setup();
    render(<LessonPlayer lesson={lesson} />);
    expect(heading(lesson.concept)).toBeInTheDocument();
    expect(screen.getByText(/4 stations, built from 3 excerpts of your notes across 2 documents/)).toBeInTheDocument();
    const route = screen.getByRole("list", { name: "Your route" });
    expect(within(route).getByText("Hands-on graph · 5 steps")).toBeInTheDocument();
    expect(within(route).getByText("Practice question")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Built from your notes" })).toBeInTheDocument();
    expect(document.querySelector('.station[aria-current="step"]')).toBeNull();

    await user.click(startBtn());
    expect(heading("One number, two jobs")).toBeInTheDocument();
    expect(progress()).toBe("1 · Step 1 of 3");
  });

  it("is skipped when a link names a position", () => {
    render(<LessonPlayer lesson={lesson} urlPosition={{ scene: 1 }} />);
    expect(heading("Why it works: plug in a point")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Start the lesson" })).toBeNull();
  });

  it("stations still jump straight to a scene", async () => {
    const user = userEvent.setup();
    render(<LessonPlayer lesson={lesson} />);
    await user.click(scene(4));
    expect(heading("Check your understanding")).toBeInTheDocument();
  });
});

describe("finishing, resume, restart", () => {
  it("the end of the line recaps the lesson, reports the practice result, and offers next steps", async () => {
    const user = userEvent.setup();
    render(<LessonPlayer lesson={lesson} urlPosition={{ scene: 3 }} />);
    await user.click(screen.getByLabelText("Narrower and opens downward"));
    await user.click(screen.getByRole("button", { name: "Check answer" }));
    await user.click(screen.getByRole("button", { name: "Finish" }));

    expect(screen.getByText(/You answered “Check your understanding” correctly/)).toBeInTheDocument();
    const recap = screen.getByRole("region", { name: "What you learned" });
    expect(within(recap).getByText("size of a").tagName).toBe("MARK");
    expect(document.querySelector(".station.terminus")).not.toBeNull();

    await user.click(screen.getByRole("button", { name: "Experiment on the graph" }));
    expect(heading("See it: drag a")).toBeInTheDocument();
    expect(progress()).toBe("3 · Step 5 of 5");
  });

  it("a wrong last answer is reported with a way back", async () => {
    const user = userEvent.setup();
    render(<LessonPlayer lesson={lesson} urlPosition={{ scene: 3 }} />);
    await user.click(screen.getByLabelText("Wider and opens upward"));
    await user.click(screen.getByRole("button", { name: "Check answer" }));
    // Not right yet: the question stays the task, so the way on is still "Skip question".
    await user.click(screen.getByRole("button", { name: "Skip question" }));
    expect(screen.getByText(/wasn't right yet/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try it again" }));
    expect(heading("Check your understanding")).toBeInTheDocument();
  });

  it("on practice, Check answer leads until answered correctly; then Finish takes over", async () => {
    const user = userEvent.setup();
    render(<LessonPlayer lesson={lesson} urlPosition={{ scene: 3 }} />);
    expect(screen.getByRole("button", { name: "Check answer" })).toHaveClass("primary");
    expect(screen.getByRole("button", { name: "Skip question" })).toHaveClass("secondary");
    expect(screen.queryByRole("button", { name: "Finish" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Auto-play" })).toBeNull(); // nothing plays on a question

    await user.click(screen.getByLabelText("Narrower and opens downward"));
    await user.click(screen.getByRole("button", { name: "Check answer" }));
    // Focus follows the result instead of falling to the page when the button disables.
    expect(document.activeElement).toHaveClass("feedback");
    expect(screen.getByRole("button", { name: "Check answer" })).toHaveClass("secondary");
    expect(screen.getByRole("button", { name: "Finish" })).toHaveClass("primary");
  });

  it("practice can be skipped; Skip question reaches an end state that says so", async () => {
    const user = userEvent.setup();
    render(<LessonPlayer lesson={lesson} urlPosition={{ scene: 3 }} />);
    await user.click(screen.getByRole("button", { name: "Skip question" }));
    expect(heading("Lesson complete")).toHaveFocus();
    expect(document.querySelector(".progress")).toBeNull();
    expect(screen.queryByRole("button", { name: "Auto-play" })).toBeNull();
    expect(screen.getByText(/You skipped “Check your understanding”/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Everything from your notes" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Go back to it" }));
    expect(heading("Check your understanding")).toBeInTheDocument();
  });

  it("resumes position and answers after a reload, and Restart clears them", async () => {
    const user = userEvent.setup();
    const first = await renderStarted(user);
    await user.click(continueBtn());
    await user.click(continueBtn());
    expect(window.location.search).toBe("?scene=1&step=3");
    first.unmount();

    // A returning student resumes in place, without the departure board.
    render(<LessonPlayer lesson={lesson} />);
    expect(progress()).toBe("1 · Step 3 of 3");

    await user.click(screen.getByRole("button", { name: "Restart lesson" }));
    expect(startBtn()).toBeInTheDocument();
    expect(window.location.search).toBe("?scene=1&step=1");
  });
});
