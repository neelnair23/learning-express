import katex from "katex";
import "katex/dist/katex.min.css";
import { useMemo } from "react";

interface Props {
  latex: string;
  display?: boolean;
}

/**
 * Renders lesson-supplied LaTeX with KaTeX. `trust: false` (the default)
 * blocks \href, \includegraphics and similar commands, so the generated
 * markup is safe to inject even though the LaTeX comes from lesson data.
 */
export function Tex({ latex, display = false }: Props) {
  const html = useMemo(
    () => katex.renderToString(latex, { displayMode: display, throwOnError: false, trust: false }),
    [latex, display],
  );
  return <span className="tex" dangerouslySetInnerHTML={{ __html: html }} />;
}
