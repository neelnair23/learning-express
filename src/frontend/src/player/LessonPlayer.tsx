// AI attribution: written with Claude Code (Anthropic).
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, PauseIcon, PlayIcon, RestartIcon, SpeakerIcon, SpeakerOffIcon } from "../components/icons";
import { APP_NAME, CREATE_URL } from "../home/Home";
import type { Lesson } from "../lesson/types";
import { isAnsweredCorrectly } from "../scenes/PracticeScene";
import { SceneView } from "../scenes/SceneView";
import { Departure } from "./Departure";
import { EndState } from "./EndState";
import { graphValue, isLastStep, onPractice, type Position } from "./flow";
import { SceneStepper } from "./SceneStepper";
import { SourcePanel } from "./SourcePanel";
import { Transcript } from "./Transcript";
import { useAutoPlay, useLessonFlow } from "./useLessonFlow";
import { useNarration } from "./useNarration";

const LONG_CAPTION = 280;

interface Props {
  lesson: Lesson;
  /** Position from the URL (?scene=&step=); wins over a saved position. */
  urlPosition?: Partial<Position>;
}

export function LessonPlayer({ lesson, urlPosition }: Props) {
  const { state, scene, dispatch } = useLessonFlow(lesson, urlPosition);
  const { finished, autoPlay, intro } = state;
  const voice = useNarration(lesson.id, state.scene, state.step, !intro && !finished);
  useAutoPlay(state, scene, dispatch, voice);
  const sceneCount = lesson.scenes.length;
  const stepCount = scene.steps.length;
  const atStart = intro;

  const backRef = useRef<HTMLButtonElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);

  // Arriving back at the departure board removes Back; keep focus on the way forward.
  const wasIntro = useRef(intro);
  useEffect(() => {
    if (intro && !wasIntro.current) continueRef.current?.focus();
    wasIntro.current = intro;
  }, [intro]);

  // Announce each newly revealed step (and the scene, when crossing into one).
  const [announcement, setAnnouncement] = useState("");
  const prev = useRef({ scene: state.scene, step: state.step, finished, intro });
  useEffect(() => {
    const p = prev.current;
    prev.current = { scene: state.scene, step: state.step, finished, intro };
    if (p.scene === state.scene && p.step === state.step && p.finished === finished && p.intro === intro) return;
    if (finished) {
      setAnnouncement("Lesson complete.");
      return;
    }
    if (intro) {
      setAnnouncement(`Before you start: ${lesson.concept}.`);
      return;
    }
    const s = lesson.scenes[state.scene]!;
    const prefix =
      p.scene !== state.scene || p.finished || p.intro ? `Scene ${state.scene + 1} of ${sceneCount}: ${s.title}. ` : "";
    setAnnouncement(`${prefix}Step ${state.step + 1} of ${s.steps.length}: ${s.steps[state.step]!.narration}`);
  }, [lesson, state.scene, state.step, finished, intro, sceneCount]);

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

  const sources = finished || intro
    ? lesson.sources
    : lesson.sources.filter((s) => scene.sourceRefs.includes(s.id));
  const narration = scene.steps[state.step]!.narration;
  // On an unanswered (or not-yet-right) practice question, the question is the task:
  // the advance control steps back to a secondary "Skip question".
  const skippingPractice =
    !intro && !finished && scene.type === "practice" && !isAnsweredCorrectly(scene, state.practice[scene.id]);
  const continueLabel = intro
    ? "Start the lesson"
    : skippingPractice
      ? "Skip question"
      : isLastStep(lesson, state)
        ? "Finish"
        : "Continue";

  return (
    <div className="player">
      <header className="masthead">
        <div className="masthead-row">
          <a className="wordmark" href="/">
            {APP_NAME}
          </a>
          <h1 className="lesson-title">
            <span className="line-bullet" aria-hidden="true">
              {lesson.subject.charAt(0)}
            </span>
            {lesson.title}
          </h1>
          <div className="masthead-actions">
            <button type="button" className="link restart" onClick={() => dispatch({ type: "restart" })}>
              <RestartIcon />
              Restart lesson
            </button>
            <a className="masthead-link" href={CREATE_URL}>
              New lesson
            </a>
          </div>
        </div>
        <SceneStepper
          scenes={lesson.scenes}
          current={state.scene}
          intro={intro}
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
                practice={state.practice}
                onGoToScene={(index) => dispatch({ type: "goToScene", index })}
                onGoTo={(scene, step) => dispatch({ type: "goTo", scene, step })}
              />
            ) : intro ? (
              <Departure lesson={lesson} />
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
            {intro && (
              <p className="how-it-works">
                <strong>Continue</strong> moves one step at a time, and <strong>Back</strong> retraces it.{" "}
                <strong>Auto-play</strong> rides the line for you and stops when it's your turn.
                {voice.available && <> <strong>Voice</strong> reads each step aloud.</>}
              </p>
            )}
            {!finished && !intro && (
              <>
                <h2 id="scene-title">{scene.title}</h2>
                {/* On explanation scenes the stage text is the content; a caption would repeat it. */}
                {scene.type !== "explanation" && <Caption key={`${state.scene}-${state.step}`} text={narration} />}
                {stepCount > 1 && <StepTicks count={stepCount} current={state.step} />}
              </>
            )}

            <div className="controls" role="group" aria-label="Lesson controls">
              {/* Shortcuts live on the controls they trigger: a tooltip for pointer users,
                  aria-keyshortcuts for screen readers. */}
              {!intro && (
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
              )}
              {!finished && (
                <button
                  ref={continueRef}
                  type="button"
                  className={skippingPractice ? "secondary" : "primary"}
                  onClick={() => dispatch({ type: "continue" })}
                  title={`${continueLabel} (→)`}
                  aria-keyshortcuts="ArrowRight"
                >
                  {continueLabel}
                  <ChevronRight />
                </button>
              )}
              {!finished && !onPractice(lesson, state) && (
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
              {!finished && voice.available && (
                <button
                  type="button"
                  className="toggle"
                  aria-pressed={voice.voiceOn}
                  onClick={voice.toggleVoice}
                  title={voice.voiceOn ? "Voice on: each step is read aloud" : "Voice off"}
                >
                  {voice.voiceOn ? <SpeakerIcon /> : <SpeakerOffIcon />}
                  <span className="toggle-label">Voice</span>
                </button>
              )}
            </div>

            {!finished && !intro && (
              <Transcript
                key={scene.id}
                steps={scene.steps}
                current={state.step}
                onSelect={(index) => dispatch({ type: "goToStep", index })}
              />
            )}

            {/* A practice question normally cites nothing; an empty panel there would read as an error. */}
            {(intro || finished || scene.type !== "practice" || sources.length > 0) && (
              <SourcePanel
                sources={sources}
                heading={intro ? "Built from your notes" : finished ? "Everything from your notes" : "From your notes"}
              />
            )}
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
