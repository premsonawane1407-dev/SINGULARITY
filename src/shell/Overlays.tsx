/** What opens on top of a screen: pause, missions, settings and credits. (The codex has its own file.) */
import { useState, type ReactNode } from 'react';
import { sound } from '../audio/engine';
import { OBJECTIVES, destinationOfZone, rankFor, type ZoneId } from '../progress/catalogue';
import { progressStore, totalXp, useProgress } from '../progress/progressStore';
import type { AudioLevels } from '../progress/save';
import { useSimulationStore } from '../stores/simulationStore';
import { downloadBlob, timestampedName } from '../utils/download';
import { MenuList, type MenuEntry } from './MainMenu';
import { useMenuNav } from './menuNav';
import { isZone, shellStore, useShell } from './shellStore';

export function OverlayFrame({ eyebrow, title, className, children, testId }: { eyebrow: string; title: string; className: string; children: ReactNode; testId: string }) {
  return (
    <div className={`overlay ${className}`} role="dialog" aria-modal="true" aria-label={title} data-testid={testId}>
      <header className="overlay-head">
        <p className="eyebrow-wide">{eyebrow}</p>
        <h2>{title}</h2>
        <button type="button" className="ghost overlay-close" data-sound="none" data-testid="overlay-close" onClick={() => shellStore.getState().close()}>
          Close <kbd>Esc</kbd>
        </button>
      </header>
      {children}
    </div>
  );
}

export function PauseMenu() {
  const screen = useShell((s) => s.screen);
  const { close, open, go } = shellStore.getState();
  const place = isZone(screen) ? destinationOfZone(screen).name : '';
  const entries: MenuEntry[] = [
    { id: 'resume', label: 'Resume', note: 'Back to it', run: close, sound: 'none' },
    { id: 'missions', label: 'Missions', note: 'Objectives and rank', run: () => open('missions') },
    { id: 'codex', label: 'Codex', note: 'What you have discovered', run: () => open('codex') },
    { id: 'settings', label: 'Settings', note: 'Sound, motion, saved progress', run: () => open('settings') },
    { id: 'chart', label: 'Star chart', note: 'Travel somewhere else', run: () => go('map') },
    { id: 'main', label: 'Main menu', note: 'Leave for the bridge', run: () => go('menu') },
  ];
  return (
    <OverlayFrame eyebrow="Paused" title={place} className="pause" testId="pause-menu">
      <MenuList label="Pause menu" entries={entries} />
    </OverlayFrame>
  );
}

const ZONE_TABS: ReadonlyArray<readonly [ZoneId, string]> = [
  ['blackhole', 'Sagittarius A*'],
  ['solar', 'Sol System'],
  ['gravity', 'Gravity Lab'],
];

export function MissionsScreen() {
  const completed = useProgress((s) => s.completed);
  const xp = useProgress((s) => totalXp(s));
  const screen = useShell((s) => s.screen);
  const [zone, setZone] = useState<ZoneId>(isZone(screen) ? screen : 'blackhole');
  const rank = rankFor(xp);
  const nav = useMenuNav<HTMLDivElement>();
  return (
    <OverlayFrame eyebrow="Objectives" title="Missions" className="missions" testId="missions-screen">
      <div className="overlay-body" ref={nav.ref} onKeyDown={nav.onKeyDown} onPointerOver={nav.onPointerOver}>
        <div className="rank-line">
          <p>
            Rank {rank.level} · <strong>{rank.name}</strong>
          </p>
          <span className="xp-bar" aria-hidden="true">
            <i style={{ width: `${rank.span ? Math.round((rank.into / rank.span) * 100) : 100}%` }} />
          </span>
          <p className="dim">{rank.span ? `${rank.span - rank.into} XP to the next rank` : 'Highest rank'}</p>
        </div>
        <div className="tabs-line" role="tablist" aria-label="Destination">
          {ZONE_TABS.map(([id, name]) => (
            <button key={id} type="button" role="tab" data-nav data-autofocus={id === zone ? true : undefined} aria-selected={zone === id} onClick={() => setZone(id)}>
              {name}
              <span className="count">
                {OBJECTIVES.filter((o) => o.zone === id && completed.includes(o.id)).length}/{OBJECTIVES.filter((o) => o.zone === id).length}
              </span>
            </button>
          ))}
        </div>
        <ul className="mission-list">
          {OBJECTIVES.filter((o) => o.zone === zone).map((o) => (
            <li key={o.id} className={completed.includes(o.id) ? 'is-done' : ''}>
              <span className="mission-mark" aria-label={completed.includes(o.id) ? 'Done' : 'Open'} />
              <span className="mission-title">{o.title}</span>
              <span className="mission-how">{o.how}</span>
              <span className="mission-xp">+{o.xp} XP</span>
            </li>
          ))}
        </ul>
      </div>
    </OverlayFrame>
  );
}

const SLIDERS: ReadonlyArray<readonly [keyof AudioLevels, string]> = [
  ['master', 'Master'],
  ['music', 'Music'],
  ['ambience', 'Ambience'],
  ['effects', 'Effects'],
];

export function SettingsScreen() {
  const audio = useProgress((s) => s.audio);
  const reducedMotion = useSimulationStore((s) => s.params.reducedMotion);
  const setReducedMotion = useSimulationStore((s) => s.setReducedMotion);
  const [confirming, setConfirming] = useState(false);
  const nav = useMenuNav<HTMLDivElement>();

  const exportSave = () => {
    const { version, discovered, completed, visitedPlanets, lastZone, audio: levels } = progressStore.getState();
    const json = JSON.stringify({ version, discovered, completed, visitedPlanets, lastZone, audio: levels }, null, 2);
    downloadBlob(new Blob([json], { type: 'application/json' }), timestampedName('singularity-save', 'json'));
  };

  return (
    <OverlayFrame eyebrow="System" title="Settings" className="settings" testId="settings-screen">
      <div className="overlay-body" ref={nav.ref} onKeyDown={nav.onKeyDown}>
        <section className="setting-block">
          <h3>Sound</h3>
          {SLIDERS.map(([key, label]) => (
            <label key={key} className="setting-row">
              <span>{label}</span>
              <input type="range" className="slider" data-nav min={0} max={100} value={Math.round(audio[key] * 100)} style={{ ['--fill' as string]: `${audio[key] * 100}%` }} onChange={(e) => progressStore.getState().setAudio({ [key]: Number(e.target.value) / 100 })} />
              <span className="setting-value">{Math.round(audio[key] * 100)}</span>
            </label>
          ))}
          <button type="button" className="ghost" data-nav data-sound="none" onClick={() => sound.play('objective')}>
            Test sound
          </button>
        </section>
        <section className="setting-block">
          <h3>Motion</h3>
          <div className="setting-row">
            <span>Reduce motion</span>
            <button type="button" role="switch" data-nav aria-checked={reducedMotion} aria-label="Reduce motion" className={`switch${reducedMotion ? ' is-on' : ''}`} onClick={() => setReducedMotion(!reducedMotion)}>
              <span className="switch-knob" />
            </button>
            <span className="setting-value dim">{reducedMotion ? 'On' : 'Off'}</span>
          </div>
          <h3>Saved progress</h3>
          <p className="dim">Kept only in this browser, on this device.</p>
          <div className="setting-actions">
            <button type="button" className="ghost" data-nav onClick={exportSave}>
              Export save
            </button>
            {confirming ? (
              <button
                type="button"
                className="ghost danger"
                data-nav
                data-testid="reset-confirm"
                onClick={() => {
                  progressStore.getState().reset();
                  setConfirming(false);
                }}
              >
                Erase everything?
              </button>
            ) : (
              <button type="button" className="ghost" data-nav data-testid="reset-progress" onClick={() => setConfirming(true)}>
                Reset progress
              </button>
            )}
          </div>
        </section>
      </div>
    </OverlayFrame>
  );
}

export function CreditsScreen() {
  return (
    <OverlayFrame eyebrow="About" title="Credits" className="credits" testId="credits-screen">
      <div className="overlay-body credits-body">
        <p>THE SINGULARITY {__APP_VERSION__} runs entirely in your browser and works offline. Nothing about you leaves this device.</p>
        <dl>
          <dt>Black hole</dt>
          <dd>Null geodesics of the Schwarzschild and Kerr metrics traced per pixel; Novikov–Thorne thin disk</dd>
          <dt>Sol System</dt>
          <dd>Approximate Keplerian elements of the planets, JPL Solar System Dynamics (1800–2050)</dd>
          <dt>Gravity Lab</dt>
          <dd>Newtonian N-body, velocity Verlet</dd>
          <dt>Sound and music</dt>
          <dd>Synthesised live in your browser; no recordings</dd>
          <dt>Typeface</dt>
          <dd>Singularity Display, drawn for this game</dd>
          <dt>Built with</dt>
          <dd>Three.js, React and Zustand (MIT licence)</dd>
        </dl>
      </div>
    </OverlayFrame>
  );
}
