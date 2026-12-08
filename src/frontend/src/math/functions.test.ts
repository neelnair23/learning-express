// AI attribution: written with Claude Code (Anthropic).
import { FUNCTIONS, formatNumber, sample, snap } from "./functions";

describe("quadratic family", () => {
  const f = (a: number) => (x: number) => FUNCTIONS.quadratic.evaluate(x, { a });

  it("computes y = a*x^2", () => {
    expect(f(1)(2)).toBe(4);
    expect(f(3)(2)).toBe(12);
    expect(f(0.5)(2)).toBe(2);
    expect(f(-1)(2)).toBe(-4);
  });

  it("height at x = 1 equals a", () => {
    for (const a of [-3, -0.5, 0, 0.7, 2.5]) expect(f(a)(1)).toBeCloseTo(a);
  });

  it("samples inclusive endpoints evenly", () => {
    const pts = sample(f(2), -4, 4, 9);
    expect(pts).toHaveLength(9);
    expect(pts[0]).toEqual({ x: -4, y: 32 });
    expect(pts[4]).toEqual({ x: 0, y: 0 });
    expect(pts[8]).toEqual({ x: 4, y: 32 });
  });
});

describe("number helpers", () => {
  it("snaps to the step without float noise", () => {
    expect(snap(0.30000000000000004, 0.1)).toBe(0.3);
    expect(snap(1.26, 0.1)).toBe(1.3);
    expect(snap(-2.04, 0.1)).toBe(-2);
  });
  it("formats compactly", () => {
    expect(formatNumber(2)).toBe("2");
    expect(formatNumber(0.5)).toBe("0.5");
    expect(formatNumber(-1.25)).toBe("-1.25");
  });
});
