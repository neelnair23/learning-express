// AI attribution: written with Claude Code (Anthropic).
import type { Source } from "../lesson/types";

/** What the citation check found, in the student's terms. Nothing shows for lessons made before the check existed. */
const CHECK_TEXT: Record<NonNullable<Source["check"]>, { label: string; detail?: string }> = {
  verified: { label: "From your notes" },
  unverified: {
    label: "Not found word-for-word in your notes",
    detail: "This may be paraphrased, so check it against your materials.",
  },
  unchecked: {
    label: "Couldn't check this one",
    detail: "It may come from an image, or it's too short to match.",
  },
};

function CheckNote({ check }: { check: Source["check"] }) {
  if (!check) return null;
  const { label, detail } = CHECK_TEXT[check];
  return (
    <p className={`source-check source-check-${check}`}>
      <strong>{label}</strong>
      {detail && <span> {detail}</span>}
    </p>
  );
}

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
        <p className="no-sources">No excerpt from your notes is linked to this scene.</p>
      ) : (
        [...groups].map(([title, items]) => (
          <div key={title} className="source-doc">
            <p className="source-title">{title}</p>
            <ul>
              {items.map((s) => (
                <li key={s.id}>
                  {s.locator && <span className="locator">{s.locator}</span>}
                  <blockquote>{s.excerpt}</blockquote>
                  <CheckNote check={s.check} />
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}
