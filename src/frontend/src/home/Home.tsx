// AI attribution: written with Claude Code (Anthropic).
import type { CSSProperties } from "react";
import { ChevronRight } from "../components/icons";

export const APP_NAME = "Learning Express";
export const CREATE_URL = "/?new";
export const SAMPLE_URL = "/?lesson=quadratic-parameter";

/** The pipeline behind every lesson, as stations on one line (see backend/app/main.py `generate`). */
const ROUTE = [
  { name: "Your notes", detail: "PDFs, screenshots or pasted notes, and one question about them." },
  { name: "Search", detail: "A small model on this computer reads every page and keeps the ones that best match your question." },
  { name: "Lesson", detail: "Gemini writes a short lesson from those pages: explanations, worked steps and a practice question." },
  { name: "Check", detail: "Every quote in the lesson is matched against your notes and marked if it isn't found word for word." },
  { name: "Narration", detail: "A voice model on this computer reads each step aloud." },
];

/**
 * The front door: what the app does, the route every lesson takes, and the way in. The
 * masthead route is the pipeline itself, fully lit, ending at the terminus.
 */
export function Home() {
  const style = { "--n": ROUTE.length, "--travelled": 1 } as CSSProperties;
  return (
    <div className="home">
      <header className="masthead">
        <div className="masthead-row">
          <a className="wordmark" href="/">
            {APP_NAME}
          </a>
        </div>
        <div className="route" aria-hidden="true">
          <ol className="stations" style={style}>
            {ROUTE.map((stop, i) => (
              <li key={stop.name}>
                <span className={`station passed${i === ROUTE.length - 1 ? " terminus" : ""}`}>
                  <span className="stop">{i + 1}</span>
                  <span className="station-name">{stop.name}</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="route-now">From your notes to a narrated lesson</p>
        </div>
      </header>

      <main>
        <section className="stage home-stage" aria-labelledby="home-title">
          <div className="plate home-plate">
            <h1 id="home-title">Turn your notes into a short lesson you can watch, hear and practice.</h1>
            <p className="lead">
              Upload your slides, textbook pages or notes and ask about one idea. {APP_NAME} finds the pages that
              matter, builds a step-by-step visual lesson from them, checks its quotes against your notes and reads it
              aloud.
            </p>
            <div className="home-actions">
              <a className="button-link primary" href={CREATE_URL}>
                Get started
                <ChevronRight />
              </a>
              <a className="button-link" href={SAMPLE_URL}>
                Try the sample lesson
              </a>
            </div>
          </div>

          <aside className="panel home-panel" aria-labelledby="how-heading">
            <h2 id="how-heading" className="sources-heading">
              How it works
            </h2>
            <ol className="stops route-list">
              {ROUTE.map((stop, i) => (
                <li key={stop.name} className="upcoming">
                  <p className="stop-title">
                    <span className="visually-hidden">Stop {i + 1}: </span>
                    {stop.name}
                  </p>
                  <p className="stop-meta">{stop.detail}</p>
                </li>
              ))}
              <li className="terminus" aria-hidden="true" />
            </ol>
          </aside>
        </section>
      </main>
    </div>
  );
}
