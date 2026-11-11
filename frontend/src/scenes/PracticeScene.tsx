import type { PracticeScene as Scene } from "../lesson/types";
import type { PracticeState } from "../player/flow";

interface Props {
  scene: Scene;
  /** The student's answer, owned by the lesson flow so it survives leaving the scene. */
  state: PracticeState;
  onChange: (state: PracticeState) => void;
}

export function PracticeScene({ scene, state, onChange }: Props) {
  const { selected, checked } = state;
  const correct = checked && selected === scene.correctIndex;

  return (
    <form
      className="practice"
      onSubmit={(e) => {
        e.preventDefault();
        if (selected !== null) onChange({ selected, checked: true });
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
              onChange={() => onChange({ selected: i, checked: false })}
            />
            <span>{choice.text}</span>
          </label>
        ))}
      </fieldset>
      {/* Nothing new to check until the answer changes. */}
      <button type="submit" className="secondary" disabled={selected === null || checked}>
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
