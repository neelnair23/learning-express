// AI attribution: written with Claude Code (Anthropic).
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import sample from "../../../backend/data/lessons/quadratic-parameter.json";
import type { Lesson } from "../lesson/types";
import { LessonPlayer } from "./LessonPlayer";
import { AFTER_VOICE_MS } from "./useLessonFlow";

const lesson = sample as unknown as Lesson;
const proto = window.HTMLMediaElement.prototype;
const originalPlay = proto.play;
let audio: HTMLMediaElement | null;
let played: string[];

const voiceButton = () => screen.queryByRole("button", { name: "Voice" });

beforeEach(() => {
  audio = null;
  played = [];
  proto.play = function (this: HTMLMediaElement) {
    audio = this;
    played.push(new URL(this.src).pathname);
    return Promise.resolve();
  };
});
afterEach(() => {
  proto.play = originalPlay;
  vi.useRealTimers();
});

const finishClip = () => act(() => void audio!.dispatchEvent(new Event("ended")));

describe("narration", () => {
  it("reads the current step aloud from the backend's clip", () => {
    render(<LessonPlayer lesson={lesson} urlPosition={{ scene: 0, step: 0 }} />);
    expect(voiceButton()).toHaveAttribute("aria-pressed", "true");
    expect(played.at(-1)).toBe("/api/lessons/quadratic-parameter/audio/0/0");
    fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
    expect(played.at(-1)).toBe("/api/lessons/quadratic-parameter/audio/0/1");
  });

  it("auto-play waits for the voice to finish before moving on", () => {
    vi.useFakeTimers();
    render(<LessonPlayer lesson={lesson} urlPosition={{ scene: 0, step: 0 }} />);
    fireEvent.click(screen.getByRole("button", { name: "Auto-play" }));
    const before = played.length;
    act(() => vi.advanceTimersByTime(20000)); // far past durationMs: still speaking, so it waits
    expect(played.length).toBe(before);
    finishClip();
    act(() => vi.advanceTimersByTime(AFTER_VOICE_MS));
    expect(played.at(-1)).toBe("/api/lessons/quadratic-parameter/audio/0/1");
  });

  it("can be turned off, and remembers that", () => {
    const { unmount } = render(<LessonPlayer lesson={lesson} urlPosition={{ scene: 0, step: 0 }} />);
    fireEvent.click(voiceButton()!);
    expect(voiceButton()).toHaveAttribute("aria-pressed", "false");
    const count = played.length;
    fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
    expect(played.length).toBe(count); // silent
    unmount();
    render(<LessonPlayer lesson={lesson} urlPosition={{ scene: 0, step: 0 }} />);
    expect(voiceButton()).toHaveAttribute("aria-pressed", "false");
  });

  it("hides the voice control when narration can't play", () => {
    proto.play = () => {
      throw new DOMException("unsupported", "NotSupportedError");
    };
    render(<LessonPlayer lesson={lesson} urlPosition={{ scene: 0, step: 0 }} />);
    expect(voiceButton()).toBeNull();
    expect(document.getElementById("scene-title")).toHaveTextContent(lesson.scenes[0]!.title); // the lesson itself is unaffected
  });

  it("stays quiet on the departure board", () => {
    render(<LessonPlayer lesson={lesson} />);
    expect(played).toEqual([]);
  });
});
