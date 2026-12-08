// AI attribution: written with Claude Code (Anthropic).
import katex from "katex";
import "katex/dist/katex.min.css";
import { Fragment, useMemo } from "react";

export interface Piece {
  kind: "text" | "math";
  value: string;
}

// A token that is clearly LaTeX: a subscript or power on a single symbol (u_3, x^2, e^{-5s},
// (x+1)^2) or a backslash command (\cdot, \frac). "my_var" isn't: its "_" follows a whole word.
const MATHY = /(^|[^A-Za-z])[A-Za-z0-9)\]}][_^]|\\[A-Za-z]+/;
// Operators that join two math tokens into one expression: "u_3(t) - u_7(t)".
const JOINER = /^(?:[+\-−=<>×·/]|≤|≥|\\cdot|\\times|\\pm)$/;
const RELATION = /^(?:[=<>≤≥≠])$/;
const SIMPLE = /^(?:-?\d+(?:\.\d+)?|[A-Za-z])$/; // a number or a single variable
// A plain term that can continue an expression once one has started: 6x, 4, 2.5, 6(3), x, f(x).
const TERM = /^-?(?:\d+(?:\.\d+)?[A-Za-z]?|[A-Za-z])(?:\([^()\s]*\))?$/;
const NUMBER = /^-?\d+(?:\.\d+)?$/;
const LEAD =/^[("“'[]+/;

function splitPunctuation(word: string): [string, string, string] {
  const lead = word.match(LEAD)?.[0] ?? "";
  let core = word.slice(lead.length);
  let trail = "";
  // Peel trailing punctuation, but keep a ")" that closes a "(" inside the token.
  while (core.length > 0) {
    const last = core[core.length - 1]!;
    if (".,;:!?\"”'".includes(last)) {
      trail = last + trail;
      core = core.slice(0, -1);
    } else if (last === ")" && (core.match(/\(/g)?.length ?? 0) < (core.match(/\)/g)?.length ?? 0)) {
      trail = last + trail;
      core = core.slice(0, -1);
    } else break;
  }
  return [lead, core, trail];
}

/** Split lesson text into plain text and inline math. `$...$` marks math explicitly; without
 *  it, runs of LaTeX-looking tokens are found, since the model often writes math bare. */
export function splitMath(text: string): Piece[] {
  if (/\$[^$]+\$/.test(text)) {
    return text
      .split(/\$([^$]+)\$/)
      .map((value, i): Piece => ({ kind: i % 2 ? "math" : "text", value }))
      .filter((p) => p.value !== "");
  }

  const tokens = text.split(/(\s+)/); // words at even indexes, whitespace at odd
  const pieces: Piece[] = [];
  const pushText = (value: string) => {
    if (!value) return;
    const last = pieces[pieces.length - 1];
    if (last?.kind === "text") last.value += value;
    else pieces.push({ kind: "text", value });
  };

  for (let i = 0; i < tokens.length; i += 2) {
    const [lead, core, trail] = splitPunctuation(tokens[i]!);
    // A simple comparison like "t = 3" or "x < y": typeset it so it never splits over two lines.
    const rel = tokens[i + 2];
    const rhs = tokens[i + 4] === undefined ? null : splitPunctuation(tokens[i + 4]!);
    if (trail === "" && /^[A-Za-z]$/.test(core) && rel && RELATION.test(rel) && rhs && !rhs[0] && SIMPLE.test(rhs[1])) {
      pushText(lead);
      pieces.push({ kind: "math", value: `${core} ${rel} ${rhs[1]}` });
      pushText(rhs[2] + (tokens[i + 5] ?? ""));
      i += 4;
      continue;
    }
    if (!MATHY.test(core)) {
      pushText(tokens[i]! + (tokens[i + 1] ?? ""));
      continue;
    }
    // Extend the expression over "<op> <math>" pairs while they continue it.
    const parts = [core];
    let end = i;
    let endTrail = trail;
    while (endTrail === "") {
      const op = tokens[end + 2];
      const next = tokens[end + 4];
      if (op === undefined || next === undefined) break;
      if (!JOINER.test(op) && !MATHY.test(op)) break;
      if (MATHY.test(op) && !JOINER.test(op)) {
        // A math token straight after another, e.g. "u_3(t) \cdot u_7(t)" where \cdot is mathy.
        const [, c, t] = splitPunctuation(op);
        parts.push(c);
        end += 2;
        endTrail = t;
        continue;
      }
      const [nLead, nCore, nTrail] = splitPunctuation(next);
      if (!JOINER.test(op) || nLead || !(MATHY.test(nCore) || TERM.test(nCore))) break;
      parts.push(op, nCore);
      end += 4;
      endTrail = nTrail;
      // A coefficient written apart from its term: "- 3 u_7(t)".
      const after = tokens[end + 2];
      if (endTrail === "" && NUMBER.test(nCore) && after !== undefined && MATHY.test(after) && !JOINER.test(after)) {
        const [aLead, aCore, aTrail] = splitPunctuation(after);
        if (!aLead) {
          parts.push(aCore);
          end += 2;
          endTrail = aTrail;
        }
      }
    }
    // Extend backwards over plain terms the expression continues: "f(x) = -x^2", "3 u_2(t)".
    if (!lead) {
      let start = i;
      const plain = (k: number) => {
        const tok = tokens[k];
        if (tok === undefined) return false;
        const [l, c, t] = splitPunctuation(tok);
        return !l && !t && TERM.test(c);
      };
      if (start >= 2 && NUMBER.test(tokens[start - 2] ?? "")) start -= 2; // coefficient
      while (start >= 4 && JOINER.test(tokens[start - 2]!) && plain(start - 4)) start -= 4;
      const prefix = tokens.slice(start, i).join("");
      const last = pieces[pieces.length - 1];
      if (start < i && last?.kind === "text" && last.value.endsWith(prefix)) {
        last.value = last.value.slice(0, -prefix.length);
        if (!last.value) pieces.pop();
        parts.unshift(...tokens.slice(start, i).filter((_, k) => k % 2 === 0));
      }
    }
    pushText(lead);
    pieces.push({ kind: "math", value: parts.join(" ") });
    pushText(endTrail + (tokens[end + 1] ?? ""));
    i = end;
  }
  return pieces;
}

function renderMath(latex: string): string | null {
  try {
    return katex.renderToString(latex, { throwOnError: true, trust: false });
  } catch {
    return null; // not valid LaTeX after all: show it as written
  }
}

/** Lesson text with any inline math typeset by KaTeX (`trust: false`, like `Tex`). */
export function MathText({ text }: { text: string }) {
  const pieces = useMemo(
    () => splitMath(text).map((p) => (p.kind === "math" ? { ...p, html: renderMath(p.value) } : { ...p, html: null })),
    [text],
  );
  return (
    <>
      {pieces.map((p, i) =>
        p.html ? (
          <span key={i} className="tex inline-math" dangerouslySetInnerHTML={{ __html: p.html }} />
        ) : (
          <Fragment key={i}>{p.value}</Fragment>
        ),
      )}
    </>
  );
}
