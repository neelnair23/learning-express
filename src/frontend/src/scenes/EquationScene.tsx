// AI attribution: written with Claude Code (Anthropic).
import { MathText } from "../components/MathText";
import { Tex } from "../components/Tex";
import type { EquationScene as Scene } from "../lesson/types";

/** The derivation as stops on a vertical line; steps still ahead stay as empty stops. */
export function EquationScene({ scene, stepIndex }: { scene: Scene; stepIndex: number }) {
  return (
    <ol className="stops equations">
      {scene.steps.map((step, i) =>
        i <= stepIndex ? (
          <li key={i} className={i === stepIndex ? "reveal current" : "reveal passed"}>
            <Tex latex={step.latex} display />
            {step.note && <p className="note"><MathText text={step.note} /></p>}
          </li>
        ) : (
          <li key={i} className="ahead" aria-hidden="true" />
        ),
      )}
      {/* Terminus: the line always runs to the plate's foot and ends in a bar. */}
      <li className="terminus" aria-hidden="true" />
    </ol>
  );
}
