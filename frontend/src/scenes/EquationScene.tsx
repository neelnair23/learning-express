import { Tex } from "../components/Tex";
import type { EquationScene as Scene } from "../lesson/types";

export function EquationScene({ scene, stepIndex }: { scene: Scene; stepIndex: number }) {
  return (
    <ol className="equations">
      {scene.steps.slice(0, stepIndex + 1).map((step, i) => (
        <li key={i} className={i === stepIndex ? "reveal current" : "reveal"}>
          <Tex latex={step.latex} display />
          {step.note && <p className="note">{step.note}</p>}
        </li>
      ))}
    </ol>
  );
}
