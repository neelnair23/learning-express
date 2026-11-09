import type { Scene } from "../lesson/types";
import { EquationScene } from "./EquationScene";
import { ExplanationScene } from "./ExplanationScene";
import { GraphScene } from "./GraphScene";
import { PracticeScene } from "./PracticeScene";

interface Props {
  scene: Scene;
  stepIndex: number;
  onInteract: () => void;
}

/** Maps each lesson scene type to its fixed renderer. */
export function SceneView({ scene, stepIndex, onInteract }: Props) {
  switch (scene.type) {
    case "explanation":
      return <ExplanationScene scene={scene} stepIndex={stepIndex} />;
    case "equations":
      return <EquationScene scene={scene} stepIndex={stepIndex} />;
    case "graph":
      return <GraphScene scene={scene} stepIndex={stepIndex} onInteract={onInteract} />;
    case "practice":
      return <PracticeScene scene={scene} />;
    default: {
      const unknown: never = scene;
      return <p role="alert">Unsupported scene type: {(unknown as { type: string }).type}</p>;
    }
  }
}
