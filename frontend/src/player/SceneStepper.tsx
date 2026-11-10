import type { Scene } from "../lesson/types";

interface Props {
  scenes: Scene[];
  current: number;
  finished: boolean;
  visited: number[];
  onSelect: (index: number) => void;
}

/**
 * Compact scene stepper: one numbered segment per scene, so it stays a single
 * row at 8+ scenes. The current scene's title is the stage heading, so the
 * segments carry titles only in their accessible names and tooltips.
 */
export function SceneStepper({ scenes, current, finished, visited, onSelect }: Props) {
  return (
    <nav aria-label="Lesson scenes">
      <ol className="stepper">
        {scenes.map((s, i) => {
          const isCurrent = i === current && !finished;
          const wasVisited = visited.includes(i);
          const state = isCurrent ? "current" : wasVisited ? "visited" : "ahead";
          return (
            <li key={s.id}>
              <button
                type="button"
                className={`segment ${state}`}
                aria-current={isCurrent ? "step" : undefined}
                title={s.title}
                onClick={() => onSelect(i)}
              >
                <span aria-hidden="true">{i + 1}</span>
                <span className="visually-hidden">
                  Scene {i + 1}: {s.title}
                  {state === "visited" ? " (visited)" : ""}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
