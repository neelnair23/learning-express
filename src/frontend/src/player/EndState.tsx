// AI attribution: written with Claude Code (Anthropic).
import { useEffect, useRef } from "react";
import type { Lesson } from "../lesson/types";
import type { PracticeState } from "./flow";

interface Props {
  lesson: Lesson;
  practice: Record<string, PracticeState>;
  onGoToScene: (index: number) => void;
  onGoTo: (scene: number, step: number) => void;
}

/**
 * End of the line: how the practice went, a recap built from the lesson's
 * own explanation paragraphs, and where to go next. Nothing here is
 * invented; every line comes from the lesson data or the student's answers.
 */
export function EndState({ lesson, practice, onGoToScene, onGoTo }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const recap = lesson.scenes.flatMap((s) => (s.type === "explanation" ? s.steps : []));
  const graphIndex = lesson.scenes.findIndex((s) => s.type === "graph");

  return (
    <div className="end-state">
      <h2 id="scene-title" ref={heading} tabIndex={-1}>
        Lesson complete
      </h2>
      <p className="lead">
        You reached the end of the line: all {lesson.scenes.length} stations of “{lesson.title}”.
      </p>

      {lesson.scenes.map((s, i) => {
        if (s.type !== "practice") return null;
        const answer = practice[s.id];
        if (answer?.checked && answer.selected === s.correctIndex) {
          return (
            <p key={s.id} className="outcome right">
              You answered “{s.title}” correctly.
            </p>
          );
        }
        if (answer?.checked) {
          return (
            <p key={s.id} className="outcome wrong">
              Your last answer to “{s.title}” wasn't right yet.{" "}
              <button type="button" className="link" onClick={() => onGoToScene(i)}>
                Try it again
              </button>
            </p>
          );
        }
        return (
          <p key={s.id} className="outcome skipped">
            You skipped “{s.title}”.{" "}
            <button type="button" className="link" onClick={() => onGoToScene(i)}>
              Go back to it
            </button>
          </p>
        );
      })}

      {recap.length > 0 && (
        <section className="recap" aria-labelledby="recap-heading">
          <h3 id="recap-heading">What you learned</h3>
          <ol className="stops explanation">
            {recap.map((step, i) => (
              <li key={i} className="passed">
                <p>
                  {step.segments.map((seg, j) =>
                    seg.highlight ? <mark key={j}>{seg.text}</mark> : <span key={j}>{seg.text}</span>,
                  )}
                </p>
              </li>
            ))}
            <li className="terminus" aria-hidden="true" />
          </ol>
        </section>
      )}

      <div className="end-actions">
        {graphIndex >= 0 && (
          <button
            type="button"
            className="primary"
            onClick={() => onGoTo(graphIndex, lesson.scenes[graphIndex]!.steps.length - 1)}
          >
            Experiment on the graph
          </button>
        )}
        <button type="button" className="secondary" onClick={() => onGoToScene(0)}>
          Review from the start
        </button>
      </div>
    </div>
  );
}
