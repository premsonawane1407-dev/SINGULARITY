import { useEffect, useState } from 'react';
import { useSimulationStore } from '../../stores/simulationStore';
import { useUiStore } from '../../stores/uiStore';

/** The ray tracer is one large shader; compiling it takes seconds, and on some graphics cards the better part of a minute. */
function Compiling() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const id = window.setInterval(() => setSeconds(Math.floor((performance.now() - start) / 1000)), 500);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="status-toast loading" role="status" data-testid="status-initializing">
      <span>Compiling the ray tracer… {seconds} s</span>
      {seconds >= 6 ? <span className="small dim"> The first visit can take up to half a minute on some graphics cards; later visits are faster.</span> : null}
    </div>
  );
}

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
    return <Compiling />;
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
