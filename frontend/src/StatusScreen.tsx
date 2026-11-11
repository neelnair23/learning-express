import type { ReactNode } from "react";

/**
 * Full-page status (loading, errors) in the player's own frame: the enamel
 * masthead and a single plate, so a failure still looks like the product.
 */
export function StatusScreen({ title, children, busy = false }: { title: string; children?: ReactNode; busy?: boolean }) {
  return (
    <div className="player">
      <header className="masthead">
        <div className="masthead-row">
          <p className="wordmark">Visual Tutor</p>
        </div>
      </header>
      <main>
        <section className="status-plate plate" aria-labelledby="status-title" aria-busy={busy || undefined}>
          <h1 id="status-title">{title}</h1>
          {children}
        </section>
      </main>
    </div>
  );
}
