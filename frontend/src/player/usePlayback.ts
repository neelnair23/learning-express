import { useCallback, useEffect, useState } from "react";
import type { Lesson } from "../lesson/types";

/**
 * Scene/step navigation plus a timer that advances through a scene's
 * timed steps while playing. Playback stops at the last step of a scene;
 * moving to another scene always resets to its first step, paused.
 */
export function usePlayback(lesson: Lesson, initialScene = 0) {
  const [sceneIndex, setSceneIndex] = useState(
    Math.min(Math.max(0, initialScene), lesson.scenes.length - 1),
  );
  const [stepIndex, setStepIndex] = useState(0);
  const [playing, setPlaying] = useState(false);

  const scene = lesson.scenes[sceneIndex]!;
  const lastStep = scene.steps.length - 1;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (stepIndex < lastStep) setStepIndex(stepIndex + 1);
      else setPlaying(false);
    }, scene.steps[stepIndex]!.durationMs);
    return () => window.clearTimeout(timer);
  }, [playing, stepIndex, lastStep, scene]);

  const goToScene = useCallback(
    (i: number) => {
      if (i < 0 || i >= lesson.scenes.length) return;
      setSceneIndex(i);
      setStepIndex(0);
      setPlaying(false);
    },
    [lesson.scenes.length],
  );

  const goToStep = useCallback(
    (i: number) => {
      setStepIndex(Math.max(0, Math.min(lastStep, i)));
      setPlaying(false);
    },
    [lastStep],
  );

  const togglePlay = useCallback(() => {
    if (playing) {
      setPlaying(false);
      return;
    }
    // Replay from the start if we're already at the end of the scene.
    if (stepIndex >= lastStep) setStepIndex(0);
    setPlaying(true);
  }, [playing, stepIndex, lastStep]);

  const pause = useCallback(() => setPlaying(false), []);

  return {
    scene,
    sceneIndex,
    stepIndex,
    playing,
    sceneCount: lesson.scenes.length,
    goToScene,
    goToStep,
    togglePlay,
    pause,
    nextScene: () => goToScene(sceneIndex + 1),
    prevScene: () => goToScene(sceneIndex - 1),
  };
}
