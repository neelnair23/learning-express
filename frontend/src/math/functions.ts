// Registry of graphable function families. Lessons pick one by name and
// supply parameter values; they never supply code. Keep the names in sync
// with GRAPH_FUNCTIONS in backend/app/lesson_schema.py.

type Params = Record<string, number>;

export interface FunctionFamily {
  latex: string;
  evaluate: (x: number, p: Params) => number;
}

export const FUNCTIONS = {
  quadratic: {
    latex: "y = a x^2",
    evaluate: (x, p) => (p.a ?? 0) * x * x,
  },
} satisfies Record<string, FunctionFamily>;

export type FunctionName = keyof typeof FUNCTIONS;

export interface Point {
  x: number;
  y: number;
}

/** Evenly sample f over [x0, x1] (inclusive) with `count` points. */
export function sample(f: (x: number) => number, x0: number, x1: number, count = 201): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i < count; i++) {
    const x = x0 + ((x1 - x0) * i) / (count - 1);
    pts.push({ x, y: f(x) });
  }
  return pts;
}

/** Round to the parameter's step so floats like 0.30000000000000004 don't leak into the UI. */
export function snap(value: number, step: number): number {
  const decimals = Math.max(0, -Math.floor(Math.log10(step)));
  return Number((Math.round(value / step) * step).toFixed(decimals));
}

export function formatNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, "");
}
