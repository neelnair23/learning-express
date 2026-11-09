import type { ExplanationScene as Scene } from "../lesson/types";

export function ExplanationScene({ scene, stepIndex }: { scene: Scene; stepIndex: number }) {
  return (
    <div className="explanation">
      {scene.steps.slice(0, stepIndex + 1).map((step, i) => (
        <p key={i} className={i === stepIndex ? "reveal current" : "reveal"}>
          {step.segments.map((seg, j) => (seg.highlight ? <mark key={j}>{seg.text}</mark> : <span key={j}>{seg.text}</span>))}
        </p>
      ))}
    </div>
  );
}
