import type { Lesson, Scene } from "../lesson/types";

const KIND: Record<Scene["type"], string> = {
  explanation: "Explanation",
  equations: "Worked steps",
  graph: "Hands-on graph",
  practice: "Practice question",
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * The departure board: shown before the first scene on a first visit. It
 * names the concept, shows the whole route, and says what the lesson is
 * built from; everything on it comes from the lesson data.
 */
export function Departure({ lesson }: { lesson: Lesson }) {
  const docs = new Set(lesson.sources.map((s) => s.title)).size;
  return (
    <div className="departure">
      <h2 id="scene-title">{lesson.concept}</h2>
      <p className="lead">
        A short visual lesson in {plural(lesson.scenes.length, "station")}
        {lesson.sources.length > 0
          ? `, built from ${plural(lesson.sources.length, "excerpt")} of your notes across ${plural(docs, "document")}.`
          : ". It doesn't cite your notes yet."}
      </p>
      <ol className="stops route-list" aria-label="Your route">
        {lesson.scenes.map((s, i) => (
          <li key={s.id} className="upcoming">
            <p className="stop-title">
              <span className="visually-hidden">Station {i + 1}: </span>
              {s.title}
            </p>
            <p className="stop-meta">
              {s.type === "practice" ? KIND.practice : `${KIND[s.type]} · ${plural(s.steps.length, "step")}`}
            </p>
          </li>
        ))}
        <li className="terminus" aria-hidden="true" />
      </ol>
    </div>
  );
}
