import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, PauseIcon, PlayIcon, RestartIcon } from "../components/icons";
import type { Lesson } from "../lesson/types";
import { SceneView } from "../scenes/SceneView";
import { EndState } from "./EndState";
import { graphValue, isLastStep, skippedPractice, type Position } from "./flow";
import { SceneStepper } from "./SceneStepper";
import { SourcePanel } from "./SourcePanel";
import { Transcript } from "./Transcript";
import { useLessonFlow } from "./useLessonFlow";

const LONG_CAPTION = 280;

interface Props {
  lesson: Lesson;
  /** Position from the URL (?scene=&step=); wins over a saved position. */
  urlPosition?: Partial<Position>;
}

export function LessonPlayer({ lesson, urlPosition }: Props) {
  const { state, scene, dispatch } = useLessonFlow(lesson, urlPosition);
  const { finished, autoPlay } = state;
  const sceneCount = lesson.scenes.length;
  const stepCount = scene.steps.length;
  const atStart = state.scene === 0 && state.step === 0 && !finished;

  const backRef = useRef<HTMLButtonElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);

  // Never leave keyboard focus on a button that just became disabled.
  useEffect(() => {
    if (atStart && document.activeElement === backRef.current) continueRef.current?.focus();
  }, [atStart]);

  // Announce each newly revealed step (and the scene, when crossing into one).
  const [announcement, setAnnouncement] = useState("");
  const prev = useRef({ scene: state.scene, step: state.step, finished });
  useEffect(() => {
    const p = prev.current;
    prev.current = { scene: state.scene, step: state.step, finished };
    if (p.scene === state.scene && p.step === state.step && p.finished === finished) return;
    if (finished) {
      setAnnouncement("Lesson complete.");
      return;
    }
    const s = lesson.scenes[state.scene]!;
    const prefix = p.scene !== state.scene || p.finished ? `Scene ${state.scene + 1} of ${sceneCount}: ${s.title}. ` : "";
    setAnnouncement(`${prefix}Step ${state.step + 1} of ${s.steps.length}: ${s.steps[state.step]!.narration}`);
  }, [lesson, state.scene, state.step, finished, sceneCount]);

  // Keyboard: ←/→ move by step, Space toggles auto-play. Ignored while a form
  // control has focus so they never fight sliders or radio groups.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        dispatch({ type: "continue" });
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        dispatch({ type: "back" });
      } else if (e.key === " " && !t?.closest("button, a, summary")) {
        e.preventDefault();
        dispatch({ type: "toggleAutoPlay" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dispatch]);

  const sources = finished
    ? lesson.sources
    : lesson.sources.filter((s) => scene.sourceRefs.includes(s.id));
  const narration = scene.steps[state.step]!.narration;

  return (
    <div className="player">
      <header className="masthead">
        <div className="masthead-row">
          <p className="wordmark">Visual Tutor</p>
          <h1 className="lesson-title">
            <span className="line-bullet" aria-hidden="true">
              {lesson.subject.charAt(0)}
            </span>
            {lesson.title}
          </h1>
          <button type="button" className="link restart" onClick={() => dispatch({ type: "restart" })}>
            <RestartIcon />
            Restart lesson
          </button>
        </div>
        <SceneStepper
          scenes={lesson.scenes}
          current={state.scene}
          finished={finished}
          visited={state.visited}
          onSelect={(index) => dispatch({ type: "goToScene", index })}
        />
      </header>

      <main>
        <section className="stage" aria-labelledby="scene-title">
          <div className="plate">
            {finished ? (
              <EndState
                lesson={lesson}
                skipped={skippedPractice(lesson, state)}
                onGoToScene={(index) => dispatch({ type: "goToScene", index })}
              />
            ) : (
              <SceneView
                key={scene.id}
                scene={scene}
                stepIndex={state.step}
                graphValue={graphValue(lesson, state)}
                onGraphChange={(value) => dispatch({ type: "setGraph", sceneId: scene.id, value })}
                practice={state.practice[scene.id]}
                onPracticeChange={(s) => dispatch({ type: "setPractice", sceneId: scene.id, state: s })}
              />
            )}
          </div>

          <div className="panel">
            {!finished && (
              <>
                <h2 id="scene-title">{scene.title}</h2>
                {/* On explanation scenes the stage text is the content; a caption would repeat it. */}
                {scene.type !== "explanation" && <Caption key={`${state.scene}-${state.step}`} text={narration} />}
                <StepTicks count={stepCount} current={state.step} />
              </>
            )}

            <div className="controls" role="group" aria-label="Lesson controls">
              {/* Shortcuts live on the controls they trigger: a tooltip for pointer users,
                  aria-keyshortcuts for screen readers. */}
              <button
                ref={backRef}
                type="button"
                className="secondary"
                onClick={() => dispatch({ type: "back" })}
                disabled={atStart}
                title="Back (←)"
                aria-keyshortcuts="ArrowLeft"
              >
                <ChevronLeft />
                Back
              </button>
              {!finished && (
                <button
                  ref={continueRef}
                  type="button"
                  className="primary"
                  onClick={() => dispatch({ type: "continue" })}
                  title={`${isLastStep(lesson, state) ? "Finish" : "Continue"} (→)`}
                  aria-keyshortcuts="ArrowRight"
                >
                  {isLastStep(lesson, state) ? "Finish" : "Continue"}
                  <ChevronRight />
                </button>
              )}
              {!finished && (
                <button
                  type="button"
                  className="toggle"
                  aria-pressed={autoPlay}
                  onClick={() => dispatch({ type: "toggleAutoPlay" })}
                  title="Auto-play (Space)"
                  aria-keyshortcuts="Space"
                >
                  {autoPlay ? <PauseIcon /> : <PlayIcon />}
                  <span className="toggle-label">Auto-play</span>
                </button>
              )}
            </div>

            {!finished && (
              <Transcript
                key={scene.id}
                steps={scene.steps}
                current={state.step}
                onSelect={(index) => dispatch({ type: "goToStep", index })}
              />
            )}

            <SourcePanel sources={sources} heading={finished ? "Everything from your notes" : "From your notes"} />
          </div>
        </section>

        <p className="visually-hidden" aria-live="polite">
          {announcement}
        </p>
      </main>
    </div>
  );
}

/** Where the student is inside the current station: one stop per step. */
function StepTicks({ count, current }: { count: number; current: number }) {
  return (
    <div className="step-ticks">
      <ol aria-hidden="true">
        {Array.from({ length: count }, (_, i) => (
          <li key={i} className={i < current ? "passed" : i === current ? "here" : undefined} />
        ))}
      </ol>
      <span className="progress">
        Step {current + 1} of {count}
      </span>
    </div>
  );
}

/** The current step's narration; long narration starts clamped. */
function Caption({ text }: { text: string }) {
  const long = text.length > LONG_CAPTION;
  const [open, setOpen] = useState(false);
  return (
    <div className="caption">
      <p className={long && !open ? "clamped" : undefined}>{text}</p>
      {long && (
        <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Show less" : "Show full narration"}
        </button>
      )}
    </div>
  );
}
