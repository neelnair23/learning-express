// Spoken narration: plays each step's Kokoro clip from the backend.
// AI attribution: written with Claude Code (Anthropic).
import { useCallback, useEffect, useRef, useState } from "react";

const VOICE_KEY = "learning-express:voice";

function readVoicePreference(): boolean {
  try {
    return window.localStorage.getItem(VOICE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function audioUrl(lessonId: string, scene: number, step: number): string {
  return `/api/lessons/${encodeURIComponent(lessonId)}/audio/${scene}/${step}`;
}

/**
 * Speaks the current step while `active` (not on the departure board or the end screen).
 *
 * `speaking` is true from the moment a step is reached until its clip ends, so auto-play
 * can wait for the voice instead of cutting it off. If narration can't play at all (the
 * backend has it turned off, the clip fails to load, no audio support), `available` turns
 * false and the lesson carries on silent and timed, as it did before narration existed.
 */
export function useNarration(lessonId: string, scene: number, step: number, active: boolean) {
  const [voiceOn, setVoiceOn] = useState(readVoicePreference);
  const [available, setAvailable] = useState(true);
  const [doneKey, setDoneKey] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const key = `${lessonId}:${scene}:${step}`;
  const playing = voiceOn && available && active;

  useEffect(() => {
    if (!playing) {
      audioRef.current?.pause();
      return;
    }
    const audio = audioRef.current ?? (audioRef.current = new Audio());
    let cancelled = false;
    const finish = () => !cancelled && setDoneKey(key);
    const fail = () => !cancelled && setAvailable(false);
    setDoneKey(null);
    audio.onended = finish;
    audio.onerror = fail;
    audio.src = audioUrl(lessonId, scene, step);

    let result: unknown;
    try {
      result = audio.play();
    } catch {
      fail();
      return;
    }
    if (!(result instanceof Promise)) {
      fail();
      return;
    }
    result.catch((err: unknown) => {
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError") finish(); // the browser blocked autoplay: skip this clip, keep the voice on
      else if (name !== "AbortError") fail(); // AbortError = we moved on before it started; harmless
    });
    return () => {
      cancelled = true;
      audio.pause();
    };
  }, [playing, key, lessonId, scene, step]);

  useEffect(() => () => audioRef.current?.pause(), []);

  const toggleVoice = useCallback(() => {
    setVoiceOn((on) => {
      try {
        window.localStorage.setItem(VOICE_KEY, on ? "off" : "on");
      } catch {
        /* the preference is a convenience */
      }
      return !on;
    });
  }, []);

  return { voiceOn, available, playing, speaking: playing && doneKey !== key, toggleVoice };
}
