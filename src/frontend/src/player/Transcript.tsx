// AI attribution: written with Claude Code (Anthropic).
import type { Step } from "../lesson/types";

interface Props {
  steps: Step[];
  current: number;
  onSelect: (i: number) => void;
}

/**
 * Collapsed transcript of the current scene. Only steps already reached are
 * listed (each jumps back to that step), so it never gets ahead of the stage.
 */
export function Transcript({ steps, current, onSelect }: Props) {
  const ahead = steps.length - 1 - current;
  return (
    <details className="transcript">
      <summary>
        Transcript · {steps.length} {steps.length === 1 ? "step" : "steps"}
      </summary>
      <ol>
        {steps.slice(0, current + 1).map((step, i) => (
          <li key={i}>
            <button
              type="button"
              className={i === current ? "line current" : "line"}
              aria-current={i === current ? "step" : undefined}
              onClick={() => onSelect(i)}
            >
              <span className="line-num">Step {i + 1}</span>
              {step.narration}
            </button>
          </li>
        ))}
      </ol>
      {ahead > 0 && (
        <p className="muted transcript-ahead">
          {ahead} more {ahead === 1 ? "step" : "steps"} ahead
        </p>
      )}
    </details>
  );
}
