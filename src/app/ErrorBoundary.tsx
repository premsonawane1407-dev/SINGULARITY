import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  failed: boolean;
}

/**
 * Last line of defence: if the interface itself throws while rendering, show a calm card with a way out instead
 * of a blank page. (GPU, WebGL and shader problems are handled earlier, by the status overlay.)
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error('[singularity] the interface stopped', error, info.componentStack);
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="status-card" role="alert" data-testid="status-crashed" style={{ position: 'fixed', inset: 'auto', top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }}>
        <h2>Something went wrong</h2>
        <p>The interface stopped unexpectedly. Reloading usually fixes it; the details are in the browser console.</p>
        <button type="button" className="chip chip-button" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    );
  }
}
