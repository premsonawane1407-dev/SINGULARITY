import { useSimulationStore } from '../../stores/simulationStore';
import { useUiStore } from '../../stores/uiStore';

/** Graceful handling for missing WebGL2, lost contexts and shader failures. */
export function StatusOverlay() {
  const status = useSimulationStore((s) => s.status);
  const message = useSimulationStore((s) => s.statusMessage);
  const notice = useUiStore((s) => s.notice);

  if (status === 'running') {
    return notice ? (
      <div className="status-toast" role="status" data-testid="notice">
        {notice.text}
      </div>
    ) : null;
  }

  if (status === 'initializing') {
    return (
      <div className="status-toast" role="status" data-testid="status-initializing">
        Compiling ray-tracing shader…
      </div>
    );
  }

  if (status === 'context-lost') {
    return (
      <div className="status-toast warn" role="alert" data-testid="status-context-lost">
        {message}
      </div>
    );
  }

  const unsupported = status === 'unsupported';
  return (
    <div className="status-card" role="alert" data-testid={unsupported ? 'status-unsupported' : 'status-error'}>
      <h2>{unsupported ? 'This device cannot run the observatory' : 'The renderer stopped'}</h2>
      <p>{message}</p>
      {unsupported ? (
        <ul>
          <li>Use a current desktop version of Chrome, Edge, Firefox or Safari.</li>
          <li>Make sure hardware acceleration is turned on in the browser settings.</li>
          <li>Update your graphics drivers.</li>
        </ul>
      ) : (
        <button type="button" className="chip chip-button" onClick={() => window.location.reload()}>
          Reload
        </button>
      )}
    </div>
  );
}
