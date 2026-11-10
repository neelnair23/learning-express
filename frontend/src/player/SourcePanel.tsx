import type { Source } from "../lesson/types";

export function SourcePanel({ sources, heading }: { sources: Source[]; heading: string }) {
  return (
    <section className="panel" aria-labelledby="sources-heading">
      <h2 id="sources-heading">{heading}</h2>
      {sources.length === 0 ? (
        <p className="muted">No sources cited.</p>
      ) : (
        <ul className="sources">
          {sources.map((s) => (
            <li key={s.id}>
              <p className="source-title">
                {s.title}
                {s.locator && <span className="muted"> — {s.locator}</span>}
              </p>
              <blockquote>{s.excerpt}</blockquote>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
