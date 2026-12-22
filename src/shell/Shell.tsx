/**
 * The game around the simulations: which screen is showing, what lies on top of it, and the black hole that stays alive
 * behind the menus. Places other than the observatory are loaded when first visited.
 */
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { ObservatoryLayout } from '../app/layout/ObservatoryLayout';
import { useSimulationController } from '../app/providers/SimulationProvider';
import { installSoundDirector } from '../audio/director';
import { sound } from '../audio/engine';
import { ObservatoryCanvas } from '../components/ObservatoryCanvas';
import { progressStore } from '../progress/progressStore';
import { installProgressTriggers } from '../progress/triggers';
import { uiStore, useUiStore } from '../stores/uiStore';
import { MainMenu } from './MainMenu';
import { installGamepad } from './menuNav';
import { CreditsScreen, MissionsScreen, PauseMenu, SettingsScreen } from './Overlays';
import { isZone, shellStore, useShell } from './shellStore';
import { StarChart } from './StarChart';
import { TitleScreen } from './TitleScreen';
import { Toasts } from './Toasts';
import { Warp } from './Warp';

const SolarZone = lazy(() => import('../zones/solar/SolarZone'));
const GravityZone = lazy(() => import('../zones/gravity/GravityZone'));
const CodexScreen = lazy(() => import('./CodexScreen'));

const Loading = () => (
  <p className="zone-loading" role="status">
    Loading…
  </p>
);

/** Keys that belong to the game itself; the observatory and the ship have their own. */
function useShellKeys(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const s = shellStore.getState();
      if (s.journey) {
        e.preventDefault();
        return;
      }
      if (s.screen === 'title') {
        if (e.key === 'Tab' || e.key === 'Shift') return;
        e.preventDefault();
        s.go('menu');
        return;
      }
      if (s.overlay) {
        if (e.key === 'Escape' || (s.overlay === 'codex' && (e.key === 'j' || e.key === 'J'))) {
          e.preventDefault();
          s.close();
        }
        return;
      }
      if (s.screen === 'map' && e.key === 'Escape') {
        e.preventDefault();
        sound.play('back');
        s.go('menu');
        return;
      }
      if (!isZone(s.screen) || (s.screen === 'blackhole' && uiStore.getState().mode === 'flight')) return;
      if (e.key === 'j' || e.key === 'J') {
        e.preventDefault();
        s.open('codex');
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        s.go('map');
      } else if (e.key === 'Escape' && s.screen !== 'blackhole') {
        e.preventDefault();
        s.open('pause');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

/** Give focus back to whatever had it when an overlay closes. */
function useReturnFocus(): void {
  const from = useRef<HTMLElement | null>(null);
  useEffect(
    () =>
      shellStore.subscribe((s, prev) => {
        if (s.overlay && !prev.overlay) from.current = document.activeElement as HTMLElement | null;
        else if (!s.overlay && prev.overlay) requestAnimationFrame(() => (from.current?.isConnected ? from.current.focus({ preventScroll: true }) : undefined));
      }),
    [],
  );
}

export function Shell() {
  const screen = useShell((s) => s.screen);
  const overlay = useShell((s) => s.overlay);
  const journey = useShell((s) => s.journey);
  const mode = useUiStore((s) => s.mode);
  const controller = useSimulationController();
  const elsewhere = screen === 'solar' || screen === 'gravity';
  // the black hole is created when first needed and then kept: compiling its shader again would take long
  const [needsHole, setNeedsHole] = useState(!elsewhere);
  if (!elsewhere && !needsHole) setNeedsHole(true);

  useShellKeys();
  useReturnFocus();
  useEffect(() => {
    void progressStore.getState().load();
  }, []);
  useEffect(() => installSoundDirector(), []);
  useEffect(() => installProgressTriggers(), []);
  useEffect(() => installGamepad(), []);

  useEffect(() => {
    if (screen !== 'blackhole') {
      // leaving the observatory ends a flight and closes its popover
      if (uiStore.getState().mode !== 'observatory') uiStore.getState().setMode('observatory');
      uiStore.getState().setSettingsOpen(false);
    }
  }, [screen]);

  useEffect(() => {
    if (!controller) return;
    controller.setSuspended(screen === 'solar' || screen === 'gravity');
    controller.setBackdrop(screen === 'title' || screen === 'menu' || screen === 'map' ? screen : null);
  }, [controller, screen]);

  return (
    <div className="app" data-mode={mode} data-screen={screen}>
      <div className="world" inert={overlay !== null}>
        {needsHole ? <ObservatoryCanvas /> : null}
        {screen === 'blackhole' ? <ObservatoryLayout /> : null}
        {screen === 'solar' ? (
          <Suspense fallback={<Loading />}>
            <SolarZone />
          </Suspense>
        ) : null}
        {screen === 'gravity' ? (
          <Suspense fallback={<Loading />}>
            <GravityZone />
          </Suspense>
        ) : null}
        {screen === 'title' ? <TitleScreen /> : null}
        {screen === 'menu' ? <MainMenu /> : null}
        {screen === 'map' ? <StarChart /> : null}
      </div>
      {overlay === 'pause' ? <PauseMenu /> : null}
      {overlay === 'missions' ? <MissionsScreen /> : null}
      {overlay === 'settings' ? <SettingsScreen /> : null}
      {overlay === 'credits' ? <CreditsScreen /> : null}
      {overlay === 'codex' ? (
        <Suspense fallback={null}>
          <CodexScreen />
        </Suspense>
      ) : null}
      <Toasts />
      {journey ? <Warp key={journey.id} journey={journey} /> : null}
    </div>
  );
}
