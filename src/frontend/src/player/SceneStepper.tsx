// AI attribution: written with Claude Code (Anthropic).
import type { CSSProperties } from "react";
import type { Scene } from "../lesson/types";

interface Props {
  scenes: Scene[];
  current: number;
  /** On the departure board: nothing travelled yet, no current station. */
  intro?: boolean;
  finished: boolean;
  visited: number[];
  onSelect: (index: number) => void;
}

/**
 * The lesson's route: one station per scene on a single line. The travelled
 * stretch burns bright, the line ahead is dimmed, and the current station is
 * an interchange ring. Station names are visible on wide screens; narrow
 * screens keep only the current one so the route never shrinks to a
 * miniature.
 */
export function SceneStepper({ scenes, current, intro = false, finished, visited, onSelect }: Props) {
  const n = scenes.length;
  const reached = finished ? n - 1 : intro ? -1 : current;
  const style = {
    "--n": n,
    "--travelled": reached < 0 ? 0 : n > 1 ? reached / (n - 1) : 1,
  } as CSSProperties;

  return (
    <nav aria-label="Lesson scenes" className="route">
      <ol className="stations" style={style}>
        {scenes.map((s, i) => {
          // Stops follow position, like the line: behind you, here, or ahead.
          // Visit history only feeds the accessible name.
          const isCurrent = i === current && !finished && !intro;
          const wasVisited = visited.includes(i);
          const state = isCurrent ? "current" : i <= reached ? "passed" : "ahead";
          return (
            <li key={s.id}>
              <button
                type="button"
                className={`station ${state}${finished && i === n - 1 ? " terminus" : ""}`}
                aria-current={isCurrent ? "step" : undefined}
                title={s.title}
                onClick={() => onSelect(i)}
              >
                <span className="stop" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="station-name" aria-hidden="true">
                  {s.title}
                </span>
                <span className="visually-hidden">
                  Scene {i + 1}: {s.title}
                  {!isCurrent && wasVisited ? " (visited)" : ""}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="route-now" aria-hidden="true">
        {finished ? "Lesson complete" : intro ? "Before you start" : scenes[current]!.title}
      </p>
    </nav>
  );
}
