// AI attribution: written with Claude Code (Anthropic).
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { LessonErrorBoundary } from "./player/LessonErrorBoundary";

const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

afterEach(() => vi.unstubAllGlobals());

describe("App routing", () => {
  it("opens the home screen at the bare URL, with the way in and the sample", () => {
    window.history.replaceState(null, "", "/");
    render(<App />);
    expect(screen.getByRole("heading", { level: 1, name: /Turn your notes into a short lesson/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Get started" })).toHaveAttribute("href", "/?new");
    expect(screen.getByRole("link", { name: "Try the sample lesson" })).toHaveAttribute("href", "/?lesson=quadratic-parameter");
    expect(screen.getByRole("heading", { name: "How it works" })).toBeInTheDocument();
  });

  it("opens the Create page at ?new, without the sample link", () => {
    window.history.replaceState(null, "", "/?new");
    render(<App />);
    expect(screen.getByRole("heading", { level: 1, name: "Create a lesson" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Try the sample lesson" })).toBeNull();
    expect(screen.getByRole("link", { name: "Learning Express" })).toHaveAttribute("href", "/");
  });
});

describe("App load states", () => {
  beforeEach(() => window.history.replaceState(null, "", "/?lesson=some-lesson"));

  it("explains an invalid lesson and lists what failed, without a pointless retry", async () => {
    vi.stubGlobal("fetch", () =>
      json(422, { detail: "Lesson failed validation", errors: [{ loc: "scenes.1.steps.0.latex", msg: "Field required" }] }),
    );
    render(<App />);
    expect(await screen.findByRole("heading", { name: "This lesson couldn't be opened" })).toBeInTheDocument();
    expect(screen.getByText(/didn't pass its checks/)).toBeInTheDocument();
    expect(screen.getByText("What failed (1)")).toBeInTheDocument();
    expect(screen.getByText("scenes.1.steps.0.latex: Field required")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("offers Try again when the server can't be reached, and retries", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(() => Promise.reject(new TypeError("Failed to fetch")));
    vi.stubGlobal("fetch", fetchMock);
    render(<App />);
    expect(await screen.findByText(/Couldn't reach the lesson server/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/Couldn't reach the lesson server/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("LessonErrorBoundary", () => {
  it("replaces a crashed player with a recoverable message", () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const Boom = () => {
      throw new Error("boom");
    };
    render(
      <LessonErrorBoundary lessonId="quadratic-parameter">
        <Boom />
      </LessonErrorBoundary>,
    );
    expect(screen.getByRole("heading", { name: "Something went wrong showing this lesson" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start this lesson over" })).toBeInTheDocument();
    quiet.mockRestore();
  });
});
