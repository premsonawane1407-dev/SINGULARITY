/**
 * Listens to the game and gives every moment its sound. Interface elements are handled in one place (any button, switch,
 * tab or slider makes its sound without being wired up), and the rest follows the stores, so keyboard shortcuts sound
 * exactly like clicks.
 */
import { progressStore } from '../progress/progressStore';
import { shellStore, isZone, type ShellState } from '../shell/shellStore';
import { experimentStore } from '../stores/experimentStore';
import { flightStore } from '../stores/flightStore';
import { simulationStore } from '../stores/simulationStore';
import { uiStore } from '../stores/uiStore';
import { debugEnabled } from '../utils/debug';
import type { Cue } from './cues';
import { sound } from './engine';
import type { Place } from './scenes';

declare global {
  interface Window {
    /** Test handle: what the game has asked to be heard. */
    __SINGULARITY_SOUND__?: typeof sound;
  }
}

const PRESSABLE = 'button, a[href], [role="tab"], [role="radio"], [role="switch"], [role="option"], select, summary';

/** `data-sound` names a specific cue (or `none`); otherwise the kind of control decides. */
function cueFor(el: Element): Cue | null {
  const named = el.getAttribute('data-sound');
  if (named) return named === 'none' ? null : (named as Cue);
  if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return 'denied';
  const role = el.getAttribute('role');
  // at the time of the capture-phase click the switch still shows its old state
  if (role === 'switch') return el.getAttribute('aria-checked') === 'true' ? 'toggleOff' : 'toggleOn';
  if (el.hasAttribute('aria-pressed')) return el.getAttribute('aria-pressed') === 'true' ? 'toggleOff' : 'toggleOn';
  if (role === 'tab' || role === 'radio') return 'tab';
  return 'select';
}

function placeFor(s: Pick<ShellState, 'screen'>): Place {
  if (!isZone(s.screen)) return 'home';
  if (s.screen === 'blackhole' && uiStore.getState().mode === 'flight' && flightStore.getState().phase !== 'menu') return 'flight';
  return s.screen;
}

export function installSoundDirector(): () => void {
  if (debugEnabled()) window.__SINGULARITY_SOUND__ = sound;
  const off: Array<() => void> = [];
  const listen = <K extends keyof DocumentEventMap>(type: K, handler: (e: DocumentEventMap[K]) => void) => {
    document.addEventListener(type, handler, true);
    off.push(() => document.removeEventListener(type, handler, true));
  };

  // ── the interface, all of it ─────────────────────────────────────────────────────────────
  let hovered: Element | null = null;
  let byKeyboard = false;
  listen('pointerdown', () => {
    byKeyboard = false;
    sound.unlock();
  });
  listen('keydown', () => {
    byKeyboard = true;
    sound.unlock();
  });
  listen('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const el = e.target instanceof Element ? e.target.closest(PRESSABLE) : null;
    if (el && el !== hovered && !(el as HTMLButtonElement).disabled) sound.play('hover');
    hovered = el;
  });
  listen('focusin', (e) => {
    if (byKeyboard && e.target instanceof Element && e.target.matches(PRESSABLE)) sound.play('move');
  });
  listen('click', (e) => {
    const el = e.target instanceof Element ? e.target.closest(PRESSABLE) : null;
    if (!el || el.tagName === 'SELECT') return;
    const cue = cueFor(el);
    if (cue) sound.play(cue);
  });
  listen('input', (e) => {
    const input = e.target;
    if (!(input instanceof HTMLInputElement) || input.type !== 'range') return;
    const min = Number(input.min || 0);
    const max = Number(input.max || 100);
    sound.play('slider', { pitch: max > min ? (Number(input.value) - min) / (max - min) : 0 });
  });
  listen('change', (e) => {
    if (e.target instanceof HTMLSelectElement) sound.play('select');
  });

  // ── places, overlays and journeys ────────────────────────────────────────────────────────
  sound.setPlace(placeFor(shellStore.getState()));
  off.push(
    shellStore.subscribe((s, prev) => {
      if (s.journey && s.journey !== prev.journey) sound.play('warp');
      if (!s.journey && prev.journey) sound.play('arrive');
      if (prev.screen === 'title' && s.screen === 'menu') sound.play('begin');
      if (s.overlay !== prev.overlay) {
        if (s.overlay === 'pause' && !prev.overlay) sound.play('pause');
        else if (!s.overlay && prev.overlay === 'pause' && !s.journey) sound.play('resume');
        else sound.play(s.overlay ? 'open' : 'close');
        sound.setMuffled(s.overlay !== null && isZone(s.screen));
      }
      sound.setPlace(placeFor(s));
    }),
  );

  // ── discoveries, objectives, rank ────────────────────────────────────────────────────────
  off.push(
    progressStore.subscribe((s, prev) => {
      if (s.toasts === prev.toasts) return;
      const fresh = s.toasts.filter((t) => !prev.toasts.some((p) => p.id === t.id));
      // one sound for the most important of them: rank over objective over discovery
      const best = (['rank', 'objective', 'discovery'] as const).find((kind) => fresh.some((t) => t.kind === kind));
      if (best) sound.play(best);
    }),
  );

  // ── the black hole ───────────────────────────────────────────────────────────────────────
  const inObservatory = () => shellStore.getState().screen === 'blackhole';
  off.push(
    simulationStore.subscribe((s, prev) => {
      if (s.telemetry !== prev.telemetry && s.telemetry) {
        // 3 M … 120 M on a logarithmic scale
        const d = s.telemetry.camera.distance;
        sound.react({ proximity: Math.max(0, Math.min(1, 1 - Math.log(d / 3) / Math.log(40))) });
      }
      if (s.params === prev.params) return;
      if (s.params.spin !== prev.params.spin) sound.react({ spin: Math.abs(s.params.spin) });
      if (!inObservatory()) return;
      if (s.params.lensing !== prev.params.lensing) sound.play(s.params.lensing ? 'lensingOn' : 'lensingOff');
      else if (s.params.paused !== prev.params.paused) sound.play(s.params.paused ? 'toggleOff' : 'toggleOn');
    }),
  );
  sound.react({ spin: Math.abs(simulationStore.getState().params.spin) });
  off.push(
    experimentStore.subscribe((s, prev) => {
      if (s.readouts === prev.readouts || !inObservatory()) return;
      for (const body of s.readouts) {
        const before = prev.readouts.find((r) => r.id === body.id);
        if (!before) sound.play(body.kind === 'photon' ? 'launchPhoton' : body.kind === 'star' ? 'launchStar' : 'launchProbe');
        else if (before.status !== body.status && body.status === 'captured') sound.play('captured');
      }
      if (s.problem && s.problem !== prev.problem) sound.play('denied');
    }),
  );
  off.push(
    uiStore.subscribe((s, prev) => {
      if (!inObservatory()) return;
      if (s.mode !== prev.mode) {
        sound.play('tab');
        sound.setPlace(placeFor(shellStore.getState()));
      }
      if (s.interfaceHidden !== prev.interfaceHidden) sound.play(s.interfaceHidden ? 'close' : 'open');
      if (s.leftOpen !== prev.leftOpen) sound.play(s.leftOpen ? 'open' : 'close');
      if (s.rightOpen !== prev.rightOpen) sound.play(s.rightOpen ? 'open' : 'close');
      if (s.settingsOpen !== prev.settingsOpen) sound.play(s.settingsOpen ? 'open' : 'close');
      if (s.notice && s.notice !== prev.notice && /copied|saved|image/i.test(s.notice.text)) sound.play('shutter');
    }),
  );

  // ── the ship ─────────────────────────────────────────────────────────────────────────────
  off.push(
    flightStore.subscribe((s, prev) => {
      if (s.phase !== prev.phase) {
        if (s.phase === 'flying' && prev.phase === 'menu') sound.play('engineStart');
        if (s.phase === 'ended' && s.mission && s.mission.status !== 'active') sound.play(s.mission.status === 'complete' ? 'objective' : 'failed');
        sound.setPlace(placeFor(shellStore.getState()));
      }
      if (s.phase !== 'flying') return;
      if (s.view !== prev.view) sound.play('cockpit');
      if (s.tracking !== prev.tracking) sound.play(s.tracking === 'none' ? 'toggleOff' : 'toggleOn');
      if (s.soundOn !== prev.soundOn && s.soundOn) sound.play('toggleOn');
      if (s.paused !== prev.paused) sound.play(s.paused ? 'pause' : 'resume');
      if (s.caption && s.caption.id !== prev.caption?.id) sound.play('comms');
      if (s.fade > 0 && prev.fade === 0) sound.play('horizon');
      const now = s.readouts;
      const before = prev.readouts;
      if (now && before && ((now.fuel < 0.15 && before.fuel >= 0.15) || (now.tideG > 40 && before.tideG <= 40))) sound.play('warning');
    }),
  );

  off.push(() => sound.setPlace('none'));
  return () => {
    for (const fn of off.reverse()) fn();
  };
}
