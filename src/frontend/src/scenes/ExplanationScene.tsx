// AI attribution: written with Claude Code (Anthropic).
import { MathText } from "../components/MathText";
import type { ExplanationScene as Scene } from "../lesson/types";

/**
 * Paragraphs ride a vertical line, one stop per step: reached stops carry
 * their text, the current one wears the interchange ring, and the stops
 * still ahead stay on the line, empty, and a terminus ends the line at the
 * plate's foot, so the route runs the plate's full height on every step.
 */
export function ExplanationScene({ scene, stepIndex }: { scene: Scene; stepIndex: number }) {
  return (
    <ol className="stops explanation">
      {scene.steps.map((step, i) =>
        i <= stepIndex ? (
          <li key={i} className={i === stepIndex ? "reveal current" : "reveal passed"}>
            <p>
              {step.segments.map((seg, j) =>
                seg.highlight ? (
                  <mark key={j}>
                    <MathText text={seg.text} />
                  </mark>
                ) : (
                  <span key={j}>
                    <MathText text={seg.text} />
                  </span>
                ),
              )}
            </p>
          </li>
        ) : (
          <li key={i} className="ahead" aria-hidden="true" />
        ),
      )}
      {/* Terminus: the line always runs to the plate's foot and ends in a bar. */}
      <li className="terminus" aria-hidden="true" />
    </ol>
  );
}
