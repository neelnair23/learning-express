// AI attribution: written with Claude Code (Anthropic).
import type { Lesson, Scene } from "../lesson/types";

const KIND: Record<Scene["type"], string> = {
  explanation: "Explanation",
  equations: "Worked steps",
  graph: "Hands-on graph",
  practice: "Practice question",
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** 1-based page numbers as compact ranges: [3, 4, 5, 8] -> "3–5, 8". */
export function pageRanges(pages: number[]): string {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j]! + 1) j++;
    out.push(j > i ? `${sorted[i]}–${sorted[j]}` : `${sorted[i]}`);
    i = j;
  }
  return out.join(", ");
}

/** How the lesson was made, from what the server recorded: retrieval and the quote check. */
function Provenance({ lesson }: { lesson: Lesson }) {
  const { retrieval } = lesson;
  const checked = lesson.sources.filter((s) => s.check === "verified" || s.check === "unverified");
  const verified = checked.filter((s) => s.check === "verified").length;
  if (!retrieval && checked.length === 0) return null;
  const picked = retrieval?.documents.reduce((n, d) => n + d.pages.length, 0) ?? 0;
  return (
    <ul className="provenance" aria-label="How this lesson was made">
      {retrieval && (
        <li>
          <strong>
            {plural(picked, "page")} of {retrieval.totalPages}
          </strong>{" "}
          picked by search as the most relevant to your question:{" "}
          {retrieval.documents.map((d, i) => (
            <span key={d.name}>
              {i > 0 && "; "}
              {d.name}, {d.pages.length === 1 ? "page" : "pages"} {pageRanges(d.pages)}
            </span>
          ))}
          .
        </li>
      )}
      {checked.length > 0 && (
        <li>
          <strong>
            {verified} of {plural(checked.length, "quote")}
          </strong>{" "}
          found word-for-word in your notes.
        </li>
      )}
    </ul>
  );
}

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
      <Provenance lesson={lesson} />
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
