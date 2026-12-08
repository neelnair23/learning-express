// AI attribution: written with Claude Code (Anthropic).
import katex from "katex";
import "katex/dist/katex.min.css";
import { useEffect, useMemo, useRef } from "react";

interface Props {
  latex: string;
  display?: boolean;
}

/**
 * Renders lesson-supplied LaTeX with KaTeX. `trust: false` (the default)
 * blocks \href, \includegraphics and similar commands, so the generated
 * markup is safe to inject even though the LaTeX comes from lesson data.
 *
 * A display equation wider than its column scrolls sideways; when it does,
 * it becomes a focusable, labelled region so keyboard users can scroll it too.
 */
export function Tex({ latex, display = false }: Props) {
  const html = useMemo(
    () => katex.renderToString(latex, { displayMode: display, throwOnError: false, trust: false }),
    [latex, display],
  );
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!display) return;
    const box = ref.current?.querySelector<HTMLElement>(".katex-display");
    if (!box) return;
    const update = () => {
      if (box.scrollWidth > box.clientWidth + 1) {
        box.tabIndex = 0;
        box.setAttribute("role", "region");
        box.setAttribute("aria-label", "Equation (scrolls sideways)");
      } else {
        box.removeAttribute("tabindex");
        box.removeAttribute("role");
        box.removeAttribute("aria-label");
      }
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(box);
    return () => ro.disconnect();
  }, [html, display]);

  return <span ref={ref} className="tex" dangerouslySetInnerHTML={{ __html: html }} />;
}
