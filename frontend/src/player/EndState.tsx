import { useEffect, useRef } from "react";
import type { Lesson } from "../lesson/types";

interface Props {
  lesson: Lesson;
  skipped: number[];
  onGoToScene: (index: number) => void;
}

/**
 * Minimal end of lesson. Its full content (recap, sources used, next steps)
 * is designed in a later pass; this guarantees the lesson ends somewhere
 * instead of on a disabled button.
 */
export function EndState({ lesson, skipped, onGoToScene }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  return (
    <div className="end-state">
      <h2 id="scene-title" ref={heading} tabIndex={-1}>
        Lesson complete
      </h2>
      <p>
        You worked through all {lesson.scenes.length} scenes of “{lesson.title}”.
      </p>
      {skipped.map((i) => (
        <p key={i} className="skipped">
          You skipped “{lesson.scenes[i]!.title}”.{" "}
          <button type="button" className="link" onClick={() => onGoToScene(i)}>
            Go back to it
          </button>
        </p>
      ))}
      <button type="button" className="secondary" onClick={() => onGoToScene(0)}>
        Review from the start
      </button>
    </div>
  );
}
