import { useEffect } from "react";
import type { Lesson } from "../lesson/types";
import { SceneView } from "../scenes/SceneView";
import { SourcePanel } from "./SourcePanel";
import { Transcript } from "./Transcript";
import { usePlayback } from "./usePlayback";

export function LessonPlayer({ lesson, initialScene = 0 }: { lesson: Lesson; initialScene?: number }) {
  const pb = usePlayback(lesson, initialScene);
  const { scene, sceneIndex, stepIndex, sceneCount } = pb;
  const sources = lesson.sources.filter((s) => scene.sourceRefs.includes(s.id));
  const stepCount = scene.steps.length;

  // Keyboard shortcuts, ignored while typing in or adjusting a form control
  // so they never fight with sliders, radios, or buttons.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (e.key === "ArrowRight") pb.nextScene();
      else if (e.key === "ArrowLeft") pb.prevScene();
      else if (e.key === " " && !t?.closest("button, a")) {
        e.preventDefault();
        pb.togglePlay();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pb]);

  return (
    <div className="player">
      <header className="lesson-header">
        <p className="eyebrow">{lesson.subject}</p>
        <h1>{lesson.title}</h1>
      </header>

      <div className="layout">
        <main className="stage-column">
          <nav aria-label="Lesson scenes">
            <ol className="scene-tabs">
              {lesson.scenes.map((s, i) => (
                <li key={s.id}>
                  <button
                    type="button"
                    aria-current={i === sceneIndex ? "step" : undefined}
                    onClick={() => pb.goToScene(i)}
                  >
                    <span className="tab-num">{i + 1}</span> {s.title}
                  </button>
                </li>
              ))}
            </ol>
          </nav>

          <section className="stage" aria-labelledby="scene-title">
            <h2 id="scene-title">{scene.title}</h2>
            <SceneView key={scene.id} scene={scene} stepIndex={stepIndex} onInteract={pb.pause} />
          </section>

          <div className="controls" role="group" aria-label="Playback controls">
            <button type="button" onClick={pb.prevScene} disabled={sceneIndex === 0}>
              ← Previous scene
            </button>
            <button type="button" className="primary play" onClick={pb.togglePlay} aria-pressed={pb.playing}>
              {pb.playing ? "❚❚ Pause" : "▶ Play"}
            </button>
            <button type="button" onClick={pb.nextScene} disabled={sceneIndex === sceneCount - 1}>
              Next scene →
            </button>
            <div className="progress">
              <span>
                Scene {sceneIndex + 1} of {sceneCount} · Step {stepIndex + 1} of {stepCount}
              </span>
              <progress max={stepCount} value={stepIndex + 1} aria-label="Step progress" />
            </div>
          </div>
          <p className="hint">
            Keyboard: <kbd>←</kbd>/<kbd>→</kbd> change scene, <kbd>Space</kbd> play/pause, <kbd>Tab</kbd> to reach
            every control.
          </p>
          <p className="visually-hidden" aria-live="polite">
            Scene {sceneIndex + 1} of {sceneCount}: {scene.title}
          </p>
        </main>

        <aside className="side-column">
          <Transcript steps={scene.steps} current={stepIndex} onSelect={pb.goToStep} />
          <SourcePanel sources={sources} />
        </aside>
      </div>
    </div>
  );
}
