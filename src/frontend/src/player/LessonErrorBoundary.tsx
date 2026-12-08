// AI attribution: written with Claude Code (Anthropic).
import { Component, type ErrorInfo, type ReactNode } from "react";
import { StatusScreen } from "../StatusScreen";
import { storageKey } from "./flow";

interface Props {
  lessonId: string;
  children: ReactNode;
}

/**
 * Last line of defence: if a lesson that passed validation still breaks the
 * player, show a recoverable message instead of a blank page. Saved progress
 * is the most likely culprit, so "Start this lesson over" clears it.
 */
export class LessonErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Lesson player crashed", error, info.componentStack);
  }

  private startOver = () => {
    try {
      window.localStorage.removeItem(storageKey(this.props.lessonId));
    } catch {
      /* storage unavailable; reloading still helps */
    }
    window.location.assign(window.location.pathname + (this.props.lessonId ? `?lesson=${encodeURIComponent(this.props.lessonId)}` : ""));
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <StatusScreen title="Something went wrong showing this lesson">
        <div role="alert">
          <p className="status-lead">The lesson loaded, but the player hit a problem displaying it.</p>
          <p className="status-advice">Starting over clears your saved place in this lesson, which usually fixes it.</p>
        </div>
        <div className="status-actions">
          <button type="button" className="primary" onClick={this.startOver}>
            Start this lesson over
          </button>
        </div>
      </StatusScreen>
    );
  }
}
