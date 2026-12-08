// AI attribution: written with Claude Code (Anthropic).
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CreateLesson } from "./CreateLesson";

const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

const question = () => screen.getByLabelText("Your question");
const submit = () => screen.getByRole("button", { name: /Make my lesson|Making your lesson/ });

afterEach(() => vi.unstubAllGlobals());

describe("CreateLesson", () => {
  it("needs a question and some material before it can submit", async () => {
    const user = userEvent.setup();
    render(<CreateLesson onCreated={() => {}} />);
    expect(submit()).toBeDisabled();
    await user.type(question(), "How does a change the graph?");
    expect(submit()).toBeDisabled(); // no notes or files yet
    await user.type(screen.getByLabelText(/Or paste notes/), "y = a x^2");
    expect(submit()).toBeEnabled();
  });

  it("sends the question, notes and files, then opens the new lesson", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn((_url: string, _init: RequestInit) =>
      json(201, { id: "how-a-shapes-it-1a2b3c", title: "How a shapes it", model: "gemini-x" }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const onCreated = vi.fn();
    render(<CreateLesson onCreated={onCreated} />);

    await user.type(question(), "How does a change the graph?");
    const png = new File([new Uint8Array([137, 80, 78, 71])], "slide.png", { type: "image/png" });
    await user.upload(screen.getByLabelText("choose files"), png);
    expect(within(screen.getByRole("list", { name: "Files to learn from" })).getByText("slide.png")).toBeInTheDocument();
    await user.click(submit());

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith("how-a-shapes-it-1a2b3c"));
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/lessons/generate");
    const body = JSON.parse(String(init.body));
    expect(body.question).toBe("How does a change the graph?");
    expect(body.files).toEqual([{ name: "slide.png", mimeType: "image/png", data: "iVBORw==" }]);
  });

  it("accepts a screenshot pasted from the clipboard", async () => {
    render(<CreateLesson onCreated={() => {}} />);
    const shot = new File([new Uint8Array([1, 2, 3])], "image.png", { type: "image/png" });
    fireEvent.paste(question(), { clipboardData: { files: [shot], getData: () => "" } });
    const list = screen.getByRole("list", { name: "Files to learn from" });
    expect(within(list).getByText(/^screenshot-\d{6}\.png$/)).toBeInTheDocument();
  });

  it("refuses unsupported files and lets you remove added ones", async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<CreateLesson onCreated={() => {}} />);
    await user.upload(screen.getByLabelText("choose files"), new File(["MZ"], "tool.exe", { type: "application/x-msdownload" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/Can't use “tool.exe”/);
    await user.upload(screen.getByLabelText("choose files"), new File(["notes"], "notes.md", { type: "" }));
    await user.click(screen.getByRole("button", { name: "Remove notes.md" }));
    expect(screen.queryByRole("list", { name: "Files to learn from" })).toBeNull();
  });

  it("explains a failure from the server and keeps the inputs", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", () => json(503, { detail: "Every Gemini model is busy right now. Try again in a minute." }));
    render(<CreateLesson onCreated={() => {}} />);
    await user.type(question(), "How does a change the graph?");
    await user.type(screen.getByLabelText(/Or paste notes/), "y = a x^2");
    await user.click(submit());
    expect(await screen.findByRole("alert")).toHaveTextContent("Every Gemini model is busy");
    expect(question()).toHaveValue("How does a change the graph?");
    expect(submit()).toBeEnabled();
  });

  it("shows progress while the lesson is being written", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", () => new Promise(() => {})); // never resolves
    render(<CreateLesson onCreated={() => {}} />);
    await user.type(question(), "How does a change the graph?");
    await user.type(screen.getByLabelText(/Or paste notes/), "y = a x^2");
    await user.click(submit());
    const steps = screen.getByRole("list", { name: "Making your lesson" });
    expect(steps).toHaveTextContent(/Reading your materials.*Writing the lesson with Gemini.*Checking each quote/);
    expect(steps.querySelector("[aria-current=step]")).toHaveTextContent("Reading your materials");
    expect(screen.getByRole("button", { name: "Stop" })).toBeInTheDocument();
  });
});
