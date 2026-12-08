// AI attribution: written with Claude Code (Anthropic).
import sample from "../../../backend/data/lessons/quadratic-parameter.json";
import type { Lesson } from "../lesson/types";
import {
  freshState,
  graphValue,
  initialState,
  isStopPoint,
  makeReducer,
  restore,
  serialize,
  type FlowAction,
  type FlowState,
} from "./flow";

const lesson = sample as unknown as Lesson;
const reduce = makeReducer(lesson);
const run = (state: FlowState, ...actions: FlowAction[]) => actions.reduce(reduce, state);
/** Past the departure board, at scene 1, step 1. */
const started = () => run(freshState(lesson), { type: "continue" });
const cont = (n: number, auto = false): FlowAction[] => Array.from({ length: n }, () => ({ type: "continue", auto }));
// Sample lesson: scenes 0..3 with 3, 4, 5, 1 steps; scene 2 is the graph, scene 3 practice.

describe("departure board", () => {
  it("opens first visits, departs on Continue, and is where Back past the first step leads", () => {
    const fresh = freshState(lesson);
    expect(fresh).toMatchObject({ intro: true, scene: 0, step: 0 });
    const s = run(fresh, { type: "continue" });
    expect(s).toMatchObject({ intro: false, scene: 0, step: 0 });
    expect(run(s, { type: "back" }).intro).toBe(true);
    expect(run(fresh, { type: "goToScene", index: 2 })).toMatchObject({ intro: false, scene: 2 });
  });

  it("is remembered for resume and skipped by a URL position", () => {
    expect(restore(lesson, serialize(lesson, freshState(lesson)))!.intro).toBe(true);
    expect(restore(lesson, serialize(lesson, started()))!.intro).toBe(false);
    expect(initialState(lesson, null, { scene: 1 }).intro).toBe(false);
  });

  it("goTo lands on an exact step", () => {
    expect(run(started(), { type: "goTo", scene: 2, step: 4 })).toMatchObject({ scene: 2, step: 4, intro: false });
  });
});

describe("continue / back", () => {
  it("walks steps, crosses scene boundaries, and finishes", () => {
    let s = run(started(), ...cont(3));
    expect([s.scene, s.step]).toEqual([1, 0]);
    s = run(s, { type: "back" });
    expect([s.scene, s.step]).toEqual([0, 2]);
    s = run(started(), ...cont(3 + 4 + 5));
    expect([s.scene, s.step]).toEqual([3, 0]);
    s = run(s, ...cont(1));
    expect(s.finished).toBe(true);
    expect(run(s, ...cont(1))).toBe(s); // no-op once finished
    s = run(s, { type: "back" });
    expect([s.finished, s.scene, s.step]).toEqual([false, 3, 0]);
  });

  it("back at the very start returns to the departure board", () => {
    const s = run(started(), { type: "back" });
    expect([s.scene, s.step, s.intro]).toEqual([0, 0, true]);
  });

  it("tracks visited scenes", () => {
    const s = run(started(), { type: "goToScene", index: 2 });
    expect(s.visited).toEqual([0, 2]);
  });
});

describe("graph values", () => {
  it("follow the narration's steps unless the student moved the slider", () => {
    let s = run(started(), { type: "goToScene", index: 2 });
    expect(graphValue(lesson, s)).toBe(1);
    s = run(s, ...cont(1));
    expect(graphValue(lesson, s)).toBe(3);
    // Leaving and returning without touching the slider: the step's value, matching the narration.
    s = run(s, { type: "goToScene", index: 3 }, { type: "goToScene", index: 2 });
    expect(graphValue(lesson, s)).toBe(1);
    // The student's own value survives leaving and returning...
    s = run(s, { type: "setGraph", sceneId: "explore", value: -2.5 });
    s = run(s, { type: "goToScene", index: 3 }, { type: "goToScene", index: 2 });
    expect(graphValue(lesson, s)).toBe(-2.5);
    // ...until the step changes, which hands the graph back to the narration.
    s = run(s, ...cont(1));
    expect(graphValue(lesson, s)).toBe(3);
    expect(s.graph.explore).toBeUndefined();
  });
});

describe("auto-play", () => {
  it("stops on arriving at the graph's last step and at practice", () => {
    expect(isStopPoint(lesson, { scene: 2, step: 4 })).toBe(true);
    expect(isStopPoint(lesson, { scene: 2, step: 3 })).toBe(false);
    expect(isStopPoint(lesson, { scene: 3, step: 0 })).toBe(true);

    let s = run(started(), { type: "goToScene", index: 2 }, { type: "setAutoPlay", on: true });
    s = run(s, ...cont(3, true));
    expect([s.step, s.autoPlay]).toEqual([3, true]);
    s = run(s, ...cont(1, true));
    expect([s.step, s.autoPlay]).toEqual([4, false]);

    // Starting at a stop point is allowed; it stops again on reaching practice.
    s = run(s, { type: "setAutoPlay", on: true }, ...cont(1, true));
    expect([s.scene, s.autoPlay]).toEqual([3, false]);
  });

  it("never runs on a practice question (advancing would skip it)", () => {
    const atPractice = run(started(), { type: "goToScene", index: 3 });
    expect(run(atPractice, { type: "setAutoPlay", on: true }).autoPlay).toBe(false);
    expect(run(atPractice, { type: "toggleAutoPlay" }).autoPlay).toBe(false);
  });

  it("turns off when the student acts", () => {
    const on = run(started(), { type: "setAutoPlay", on: true });
    expect(run(on, { type: "back" }).autoPlay).toBe(false);
    expect(run(on, { type: "goToStep", index: 1 }).autoPlay).toBe(false);
    expect(run(on, { type: "goToScene", index: 1 }).autoPlay).toBe(false);
    expect(run(on, { type: "setGraph", sceneId: "explore", value: 2 }).autoPlay).toBe(false);
    expect(run(on, { type: "setPractice", sceneId: "check", state: { selected: 1, checked: false } }).autoPlay).toBe(false);
    expect(run(on, ...cont(1)).autoPlay).toBe(true); // a manual Continue keeps it running
  });
});

describe("practice", () => {
  it("can be skipped: Finish works without an answer, and an answer is kept once checked", () => {
    let s = run(started(), { type: "goToScene", index: 3 }, ...cont(1));
    expect(s.finished).toBe(true);
    expect(s.practice.check).toBeUndefined();
    s = run(s, { type: "setPractice", sceneId: "check", state: { selected: 0, checked: true } });
    expect(s.practice.check).toEqual({ selected: 0, checked: true });
  });
});

describe("persistence", () => {
  it("round-trips position, graph value, and answers (but not auto-play)", () => {
    const s = run(
      freshState(lesson),
      { type: "goToScene", index: 2 },
      ...cont(2),
      { type: "setGraph", sceneId: "explore", value: -1.5 },
      { type: "setPractice", sceneId: "check", state: { selected: 2, checked: true } },
      { type: "setAutoPlay", on: true },
    );
    const back = restore(lesson, serialize(lesson, s))!;
    expect(back).toMatchObject({ scene: 2, step: 2, autoPlay: false, practice: { check: { selected: 2, checked: true } } });
    expect(graphValue(lesson, back)).toBe(-1.5);
  });

  it("discards saved state that no longer matches the lesson or is malformed", () => {
    const saved = JSON.parse(serialize(lesson, freshState(lesson)));
    expect(restore(lesson, JSON.stringify({ ...saved, sceneIds: ["other"] }))).toBeNull();
    expect(restore(lesson, "not json")).toBeNull();
    expect(restore(lesson, null)).toBeNull();
    const clamped = restore(
      lesson,
      JSON.stringify({ ...saved, scene: 99, step: -4, graph: { explore: 50 }, practice: { check: { selected: 9, checked: true } } }),
    )!;
    expect([clamped.scene, clamped.step]).toEqual([3, 0]);
    expect(clamped.graph.explore).toBe(3);
    expect(clamped.practice.check).toEqual({ selected: null, checked: false });
  });

  it("an explicit URL position wins over saved state", () => {
    const saved = serialize(lesson, run(started(), ...cont(5)));
    expect(initialState(lesson, saved, { scene: 2, step: 1 })).toMatchObject({ scene: 2, step: 1 });
    expect(initialState(lesson, saved)).toMatchObject({ scene: 1, step: 2 });
  });
});
