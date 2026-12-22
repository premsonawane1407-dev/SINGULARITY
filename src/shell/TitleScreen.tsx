import { useSimulationStore } from '../stores/simulationStore';
import { Logo } from './Logo';
import { shellStore } from './shellStore';

/** The first thing seen: the name over the live black hole, and one thing to do. */
export function TitleScreen() {
  const status = useSimulationStore((s) => s.status);
  return (
    <section className="screen title-screen" aria-label="Title" data-testid="title-screen" onClick={() => shellStore.getState().go('menu')}>
      <div className="title-block">
        <p className="eyebrow-wide">An interactive space observatory</p>
        <Logo size="xl" />
      </div>
      <button type="button" className="press-start" data-sound="none" autoFocus>
        Press any key
      </button>
      {status === 'initializing' ? <Calibrating /> : <p className="title-foot">Version {__APP_VERSION__} · headphones recommended</p>}
    </section>
  );
}

/** Shown while the black hole's shader is still compiling. The bar says "working", not how far: that cannot be known. */
export function Calibrating() {
  return (
    <p className="calibrating" role="status">
      <span className="calibrating-bar" aria-hidden="true" />
      Calibrating the lensing engine — the first start can take half a minute
    </p>
  );
}
