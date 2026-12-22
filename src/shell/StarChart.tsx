import { useState } from 'react';
import { DESTINATIONS, OBJECTIVES, destinationOfZone, type Destination } from '../progress/catalogue';
import { useProgress } from '../progress/progressStore';
import { KeyHints } from './MainMenu';
import { useMenuNav } from './menuNav';
import { shellStore } from './shellStore';

/** A curved course between two places, bent whichever way keeps it clearest of the other places. */
function course(from: Destination, to: Destination): string {
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2;
  const others = DESTINATIONS.filter((d) => d !== from && d !== to);
  const clearance = ([cx, cy]: readonly [number, number]) => {
    let nearest = Infinity;
    for (let t = 0.1; t <= 0.9; t += 0.05) {
      const x = (1 - t) ** 2 * from.x + 2 * (1 - t) * t * cx + t ** 2 * to.x;
      const y = (1 - t) ** 2 * from.y + 2 * (1 - t) * t * cy + t ** 2 * to.y;
      // the chart is wider than it is tall: a percent across is longer than a percent down
      for (const d of others) nearest = Math.min(nearest, Math.hypot((d.x - x) * 1.6, d.y - y));
    }
    return nearest;
  };
  const bends: ReadonlyArray<readonly [number, number]> = [[mx, Math.min(from.y, to.y) - 14], [mx + 3, my + 4], [mx + 5, my + 14], [mx - 5, my - 10]];
  const [cx, cy] = bends.reduce((best, bend) => (clearance(bend) > clearance(best) ? bend : best));
  return `M ${from.x} ${from.y} Q ${cx} ${cy} ${to.x} ${to.y}`;
}

/** The map of places. Built ones can be flown to; the rest are shown for what they are: not charted yet. */
export function StarChart() {
  const lastZone = useProgress((s) => s.lastZone);
  const completed = useProgress((s) => s.completed);
  const here = destinationOfZone(lastZone ?? 'solar');
  const [selectedId, setSelected] = useState(destinationOfZone(lastZone ?? 'blackhole').id);
  const selected = DESTINATIONS.find((d) => d.id === selectedId)!;
  const objectives = OBJECTIVES.filter((o) => o.zone === selected.zone);
  const nav = useMenuNav<HTMLDivElement>();

  return (
    <section className="screen map-screen" aria-label="Star chart" data-testid="star-chart">
      <header className="map-head">
        <p className="eyebrow-wide">Navigation</p>
        <h2>Star chart</h2>
      </header>

      <div className="chart" ref={nav.ref} onKeyDown={nav.onKeyDown} onPointerOver={nav.onPointerOver}>
        <svg className="chart-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {[18, 32, 47, 63].map((r) => (
            <ellipse key={r} className="chart-ring" cx="16" cy="66" rx={r} ry={r * 0.9} />
          ))}
          {selected.id !== here.id ? <path className={`chart-course${selected.zone ? '' : ' is-unknown'}`} d={course(here, selected)} /> : null}
        </svg>
        {DESTINATIONS.map((d) => (
          <button
            key={d.id}
            type="button"
            data-nav
            data-testid={`node-${d.id}`}
            data-autofocus={d.id === selectedId ? true : undefined}
            data-sound={d.zone ? undefined : 'denied'}
            className={`node node-${d.zone ?? 'unknown'}${d.id === selectedId ? ' is-selected' : ''}`}
            style={{ left: `${d.x}%`, top: `${d.y}%` }}
            aria-pressed={d.id === selectedId}
            aria-label={d.zone ? d.name : `${d.name} (uncharted)`}
            onFocus={() => setSelected(d.id)}
            onClick={() => setSelected(d.id)}
          >
            <span className="node-mark" aria-hidden="true" />
            <span className="node-name">{d.zone ? d.name : 'Unresolved'}</span>
          </button>
        ))}
      </div>

      <aside className="chart-card glass" aria-live="polite" data-testid="chart-card">
        <p className="eyebrow">{selected.region}</p>
        <h3>{selected.name}</h3>
        <p className="chart-distance">{selected.distance}</p>
        <p className="chart-summary">{selected.summary}</p>
        {selected.zone ? (
          <>
            <ul className="objective-list">
              {objectives.map((o) => (
                <li key={o.id} className={completed.includes(o.id) ? 'is-done' : ''}>
                  {o.title}
                </li>
              ))}
            </ul>
            <button type="button" className="cta" data-sound="confirm" data-testid="set-course" onClick={() => shellStore.getState().travel(selected.zone!)}>
              Set course ▸
            </button>
          </>
        ) : (
          <p className="chart-uncharted">Signal unresolved. This destination is planned but has not been built yet.</p>
        )}
      </aside>

      <button type="button" className="ghost back" data-sound="back" data-testid="map-back" onClick={() => shellStore.getState().go('menu')}>
        ◂ Main menu
      </button>
      <KeyHints items={[['← →', 'Select'], ['Enter', 'Confirm'], ['Esc', 'Back']]} />
    </section>
  );
}
