import type { Step } from "../lesson/types";

interface Props {
  steps: Step[];
  current: number;
  onSelect: (i: number) => void;
}

export function Transcript({ steps, current, onSelect }: Props) {
  return (
    <section className="panel" aria-labelledby="transcript-heading">
      <h2 id="transcript-heading">Transcript</h2>
      <ol className="transcript">
        {steps.map((step, i) => (
          <li key={i}>
            <button
              type="button"
              className={i === current ? "line current" : i < current ? "line past" : "line"}
              aria-current={i === current ? "step" : undefined}
              onClick={() => onSelect(i)}
            >
              <span className="visually-hidden">Step {i + 1}: </span>
              {step.narration}
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
