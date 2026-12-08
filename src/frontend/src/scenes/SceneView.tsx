// AI attribution: written with Claude Code (Anthropic).
import type { Scene } from "../lesson/types";
import type { PracticeState } from "../player/flow";
import { EquationScene } from "./EquationScene";
import { ExplanationScene } from "./ExplanationScene";
import { GraphScene } from "./GraphScene";
import { PracticeScene } from "./PracticeScene";

const NO_ANSWER: PracticeState = { selected: null, checked: false };

interface Props {
  scene: Scene;
  stepIndex: number;
  graphValue: number | undefined;
  onGraphChange: (value: number) => void;
  practice: PracticeState | undefined;
  onPracticeChange: (state: PracticeState) => void;
}

/** Maps each lesson scene type to its fixed renderer. */
export function SceneView({ scene, stepIndex, graphValue, onGraphChange, practice, onPracticeChange }: Props) {
  switch (scene.type) {
    case "explanation":
      return <ExplanationScene scene={scene} stepIndex={stepIndex} />;
    case "equations":
      return <EquationScene scene={scene} stepIndex={stepIndex} />;
    case "graph":
      return (
        <GraphScene scene={scene} value={graphValue ?? scene.steps[stepIndex]!.value} onChange={onGraphChange} />
      );
    case "practice":
      return <PracticeScene scene={scene} state={practice ?? NO_ANSWER} onChange={onPracticeChange} />;
    default: {
      const unknown: never = scene;
      return <p role="alert">Unsupported scene type: {(unknown as { type: string }).type}</p>;
    }
  }
}
