import type { Source } from "../lesson/types";

/** Excerpts from the student's materials, grouped by the document they came from. */
export function SourcePanel({ sources, heading }: { sources: Source[]; heading: string }) {
  const groups = new Map<string, Source[]>();
  for (const s of sources) groups.set(s.title, [...(groups.get(s.title) ?? []), s]);

  return (
    <section className="sources" aria-labelledby="sources-heading">
      <h2 id="sources-heading" className="sources-heading">
        {heading}
      </h2>
      {sources.length === 0 ? (
        <p className="no-sources">This scene doesn't cite your notes.</p>
      ) : (
        [...groups].map(([title, items]) => (
          <div key={title} className="source-doc">
            <p className="source-title">{title}</p>
            <ul>
              {items.map((s) => (
                <li key={s.id}>
                  {s.locator && <span className="locator">{s.locator}</span>}
                  <blockquote>{s.excerpt}</blockquote>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}
