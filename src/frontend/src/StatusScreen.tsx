// AI attribution: written with Claude Code (Anthropic).
import type { ReactNode } from "react";
import { APP_NAME } from "./home/Home";

/**
 * Full-page status (loading, errors) in the player's own frame: the enamel
 * masthead and a single plate, so a failure still looks like the product.
 */
export function StatusScreen({ title, children, busy = false }: { title: string; children?: ReactNode; busy?: boolean }) {
  return (
    <div className="player">
      <header className="masthead">
        <div className="masthead-row">
          <a className="wordmark" href="/">
            {APP_NAME}
          </a>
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
