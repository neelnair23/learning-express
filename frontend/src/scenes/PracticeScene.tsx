import { useState } from "react";
import type { PracticeScene as Scene } from "../lesson/types";

export function PracticeScene({ scene }: { scene: Scene }) {
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const correct = checked && selected === scene.correctIndex;

  return (
    <form
      className="practice"
      onSubmit={(e) => {
        e.preventDefault();
        if (selected !== null) setChecked(true);
      }}
    >
      <fieldset>
        <legend>{scene.prompt}</legend>
        {scene.choices.map((choice, i) => (
          <label key={i} className={`choice${checked && selected === i ? (correct ? " right" : " wrong") : ""}`}>
            <input
              type="radio"
              name={`practice-${scene.id}`}
              value={i}
              checked={selected === i}
              onChange={() => {
                setSelected(i);
                setChecked(false);
              }}
            />
            <span>{choice.text}</span>
          </label>
        ))}
      </fieldset>
      <button type="submit" className="primary" disabled={selected === null}>
        Check answer
      </button>
      <div role="status" aria-live="polite" className="feedback-region">
        {checked && selected !== null && (
          <p className={correct ? "feedback right" : "feedback wrong"}>
            <strong>{correct ? "Correct. " : "Not quite. "}</strong>
            {scene.choices[selected]!.feedback}
            {!correct && <span className="muted"> Pick another answer and check again.</span>}
          </p>
        )}
      </div>
    </form>
  );
}
