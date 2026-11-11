import { useEffect, useRef } from "react";
import type { PracticeScene as Scene } from "../lesson/types";
import type { PracticeState } from "../player/flow";

interface Props {
  scene: Scene;
  /** The student's answer, owned by the lesson flow so it survives leaving the scene. */
  state: PracticeState;
  onChange: (state: PracticeState) => void;
}

/** Answered correctly: the practice is done and the lesson's advance control takes over as primary. */
export const isAnsweredCorrectly = (scene: Scene, state: PracticeState | undefined) =>
  !!state?.checked && state.selected === scene.correctIndex;

export function PracticeScene({ scene, state, onChange }: Props) {
  const { selected, checked } = state;
  const correct = isAnsweredCorrectly(scene, state);

  // Checking disables the button, so move keyboard focus to the feedback instead of
  // letting it fall to the page. Only after a check the student just made, never on revisit.
  const feedbackRef = useRef<HTMLParagraphElement>(null);
  const justChecked = useRef(false);
  useEffect(() => {
    if (checked && justChecked.current) feedbackRef.current?.focus();
    justChecked.current = false;
  }, [checked]);

  return (
    <form
      className="practice"
      onSubmit={(e) => {
        e.preventDefault();
        if (selected === null) return;
        justChecked.current = true;
        onChange({ selected, checked: true });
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
      {/* The task is the primary action until it's answered correctly. Nothing new to check
          until the answer changes. */}
      <button type="submit" className={correct ? "secondary" : "primary"} disabled={selected === null || checked}>
        Check answer
      </button>
      <div role="status" aria-live="polite" className="feedback-region">
        {checked && selected !== null && (
          <p ref={feedbackRef} tabIndex={-1} className={correct ? "feedback right" : "feedback wrong"}>
            <strong>{correct ? "Correct. " : "Not quite. "}</strong>
            {scene.choices[selected]!.feedback}
            {!correct && <span className="muted"> Pick another answer and check again.</span>}
          </p>
        )}
      </div>
    </form>
  );
}
