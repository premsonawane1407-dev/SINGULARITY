import { useState } from 'react';
import { destinationOfZone, rankFor, ENTRIES, OBJECTIVES } from '../progress/catalogue';
import { totalXp, useProgress } from '../progress/progressStore';
import { useSimulationStore } from '../stores/simulationStore';
import { Logo } from './Logo';
import { useMenuNav } from './menuNav';
import { shellStore } from './shellStore';
import { Calibrating } from './TitleScreen';

export interface MenuEntry {
  id: string;
  label: string;
  note: string;
  run: () => void;
  sound?: string;
}

/** A game menu: one column, one highlight, a line saying what the highlighted item does. */
export function MenuList({ label, entries }: { label: string; entries: readonly MenuEntry[] }) {
  const nav = useMenuNav<HTMLElement>();
  const [active, setActive] = useState(entries[0]?.id);
  return (
    <nav className="menu-list" aria-label={label} ref={nav.ref} onKeyDown={nav.onKeyDown} onPointerOver={nav.onPointerOver}>
      {entries.map((entry) => (
        <button key={entry.id} type="button" data-nav data-testid={`menu-${entry.id}`} data-sound={entry.sound} className={`menu-item${active === entry.id ? ' is-active' : ''}`} onFocus={() => setActive(entry.id)} onClick={entry.run}>
          <span className="menu-label">{entry.label}</span>
          <span className="menu-note">{entry.note}</span>
        </button>
      ))}
    </nav>
  );
}

export function PilotCard() {
  const xp = useProgress((s) => totalXp(s));
  const found = useProgress((s) => s.discovered.length);
  const done = useProgress((s) => s.completed.length);
  const rank = rankFor(xp);
  return (
    <aside className="pilot" aria-label="Your progress" data-testid="pilot-card">
      <p className="pilot-rank">
        <span className="pilot-level">{rank.level}</span>
        {rank.name}
      </p>
      <span className="xp-bar" role="img" aria-label={`${xp} experience points`}>
        <i style={{ width: `${rank.span ? Math.round((rank.into / rank.span) * 100) : 100}%` }} />
      </span>
      <p className="pilot-facts">
        {xp} XP · {done}/{OBJECTIVES.length} objectives · {found}/{ENTRIES.length} codex
      </p>
    </aside>
  );
}

export function KeyHints({ items }: { items: ReadonlyArray<readonly [string, string]> }) {
  return (
    <ul className="key-hints" aria-label="Keys">
      {items.map(([key, what]) => (
        <li key={what}>
          <kbd>{key}</kbd>
          {what}
        </li>
      ))}
    </ul>
  );
}

export function MainMenu() {
  const lastZone = useProgress((s) => s.lastZone);
  const status = useSimulationStore((s) => s.status);
  const zone = lastZone ?? 'blackhole';
  const { go, travel, open } = shellStore.getState();

  const entries: MenuEntry[] = [
    { id: 'continue', label: lastZone ? 'Continue' : 'Begin', note: `Set course for ${destinationOfZone(zone).name}`, run: () => travel(zone), sound: 'confirm' },
    { id: 'chart', label: 'Star chart', note: 'Choose a destination', run: () => go('map') },
    { id: 'missions', label: 'Missions', note: 'Objectives and rank', run: () => open('missions') },
    { id: 'codex', label: 'Codex', note: 'What you have discovered', run: () => open('codex') },
    { id: 'settings', label: 'Settings', note: 'Sound, motion, saved progress', run: () => open('settings') },
    { id: 'credits', label: 'Credits', note: 'About this observatory', run: () => open('credits') },
  ];

  return (
    <section className="screen menu-screen" aria-label="Main menu" data-testid="main-menu">
      <header className="menu-head">
        <Logo size="md" />
      </header>
      <MenuList label="Main menu" entries={entries} />
      <PilotCard />
      <KeyHints items={[['↑ ↓', 'Select'], ['Enter', 'Confirm']]} />
      {status === 'initializing' ? <Calibrating /> : <p className="menu-version">Version {__APP_VERSION__}</p>}
    </section>
  );
}
