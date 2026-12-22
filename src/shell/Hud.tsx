/** What every place shows: where you are, what there is to do, and the way out. */
import { OBJECTIVES, destinationOfZone, type ZoneId } from '../progress/catalogue';
import { useProgress } from '../progress/progressStore';
import { shellStore } from './shellStore';

export function ZoneHeader({ zone }: { zone: ZoneId }) {
  const completed = useProgress((s) => s.completed);
  const place = destinationOfZone(zone);
  const open = OBJECTIVES.filter((o) => o.zone === zone && !completed.includes(o.id));
  return (
    <header className="hud-zone">
      <p className="eyebrow-wide">
        {place.region} · {place.distance}
      </p>
      <h2>{place.name}</h2>
      <ul className="hud-objectives" aria-label="Open objectives" data-testid="hud-objectives">
        {open.slice(0, 3).map((o) => (
          <li key={o.id}>
            <span>{o.title}</span>
            <small>{o.how}</small>
          </li>
        ))}
        {open.length === 0 ? <li className="is-done">Everything here is done</li> : null}
      </ul>
    </header>
  );
}

export function HudButtons() {
  const { open, go } = shellStore.getState();
  return (
    <nav className="hud-buttons" aria-label="Game">
      <button type="button" className="ghost" data-testid="hud-codex" onClick={() => open('codex')}>
        Codex <kbd>J</kbd>
      </button>
      <button type="button" className="ghost" data-testid="hud-chart" onClick={() => go('map')}>
        Chart <kbd>M</kbd>
      </button>
      <button type="button" className="ghost" data-testid="open-menu" onClick={() => open('pause')}>
        Menu <kbd>Esc</kbd>
      </button>
    </nav>
  );
}
