// AI attribution: written with Claude Code (Anthropic).
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MathText, splitMath } from "./MathText";

const math = (text: string) => splitMath(text).filter((p) => p.kind === "math").map((p) => p.value);

describe("splitMath", () => {
  it("treats a bare expression as one piece of math", () => {
    expect(splitMath("u_3(t) - u_7(t)")).toEqual([{ kind: "math", value: "u_3(t) - u_7(t)" }]);
    expect(math("u_3(t) \\cdot u_7(t)")).toEqual(["u_3(t) \\cdot u_7(t)"]);
  });

  it("finds math inside a sentence and keeps the punctuation outside it", () => {
    expect(splitMath("The step u_3(t) turns it on, and subtracting u_7(t).")).toEqual([
      { kind: "text", value: "The step " },
      { kind: "math", value: "u_3(t)" },
      { kind: "text", value: " turns it on, and subtracting " },
      { kind: "math", value: "u_7(t)" },
      { kind: "text", value: "." },
    ]);
    expect(math("(see x^2)")).toEqual(["x^2"]);
  });

  it("uses $...$ when the text marks its math", () => {
    expect(splitMath("Solve $t = 3$ now")).toEqual([
      { kind: "text", value: "Solve " },
      { kind: "math", value: "t = 3" },
      { kind: "text", value: " now" },
    ]);
  });

  it("typesets a simple comparison so it stays on one line", () => {
    expect(splitMath("turns on at time t = 3 and off at t = 7?")).toEqual([
      { kind: "text", value: "turns on at time " },
      { kind: "math", value: "t = 3" },
      { kind: "text", value: " and off at " },
      { kind: "math", value: "t = 7" },
      { kind: "text", value: "?" },
    ]);
  });

  it("keeps a whole polynomial together, including its plain terms", () => {
    expect(splitMath("Find the vertex of f(x) = -x^2 + 6x - 4. Is it a maximum?")).toEqual([
      { kind: "text", value: "Find the vertex of " },
      { kind: "math", value: "f(x) = -x^2 + 6x - 4" },
      { kind: "text", value: ". Is it a maximum?" },
    ]);
    expect(math("Evaluating f(3) gives -(3)^2 + 6(3) - 4 = 5 here")).toEqual(["-(3)^2 + 6(3) - 4 = 5"]);
  });

  it("keeps coefficients written apart from their terms", () => {
    expect(math("g(t) = 3 u_2(t) - 3 u_7(t)")).toEqual(["g(t) = 3 u_2(t) - 3 u_7(t)"]);
  });

  it("doesn't pull ordinary words into an expression", () => {
    expect(math("The graph of y = x^2 is a parabola")).toEqual(["y = x^2"]);
    expect(math("so x^2 and a value")).toEqual(["x^2"]);
  });

  it("leaves ordinary prose and snake_case words alone", () => {
    for (const text of ["Adding two step functions keeps it on after time three.", "the my_var setting", "high-energy", "I am = to it"]) {
      expect(splitMath(text)).toEqual([{ kind: "text", value: text }]);
    }
  });
});

describe("MathText", () => {
  it("typesets math with KaTeX and keeps the words around it", () => {
    const { container } = render(<MathText text="Subtract u_7(t) to stop." />);
    expect(container.querySelector(".katex")).not.toBeNull();
    expect(container.textContent).toContain("Subtract");
    // What's shown is typeset (the source survives only in KaTeX's hidden screen-reader copy).
    expect(container.querySelector(".katex-html")!.textContent).not.toContain("_");
  });

  it("shows invalid LaTeX as written instead of an error", () => {
    const { container } = render(<MathText text="x^{2" />);
    expect(container.querySelector(".katex")).toBeNull();
    expect(container.textContent).toBe("x^{2");
  });
});
