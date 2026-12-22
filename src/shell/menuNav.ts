/**
 * Menus work like a game's: arrows or W/S move, Enter confirms, the pointer and the keyboard share one highlight
 * (focus), and a gamepad's d-pad and buttons are translated into those same keys.
 */
import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';

const ITEM = '[data-nav]';

export function useMenuNav<T extends HTMLElement>() {
  const ref = useRef<T>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const first = root.querySelector<HTMLElement>(`${ITEM}[data-autofocus]`) ?? root.querySelector<HTMLElement>(ITEM);
    first?.focus({ preventScroll: true });
  }, []);

  const onKeyDown = (e: ReactKeyboardEvent<T>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const target = e.target as HTMLElement;
    if (target instanceof HTMLInputElement) return; // sliders keep their arrows
    const forward = e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 's' || e.key === 'S';
    const backward = e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'w' || e.key === 'W';
    if (!forward && !backward && e.key !== 'Home' && e.key !== 'End') return;
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>(ITEM) ?? []);
    if (items.length === 0) return;
    e.preventDefault();
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (at + (forward ? 1 : -1) + items.length) % items.length;
    items[next]!.focus({ preventScroll: true });
  };

  /** Pointing at an item selects it, so only one item is ever lit. */
  const onPointerOver = (e: ReactPointerEvent<T>) => {
    const item = (e.target as HTMLElement).closest<HTMLElement>(ITEM);
    if (item && item !== document.activeElement) item.focus({ preventScroll: true });
  };

  return { ref, onKeyDown, onPointerOver };
}

// ── gamepad ───────────────────────────────────────────────────────────────────────────────────
const BUTTONS: ReadonlyArray<readonly [index: number, key: string]> = [
  [0, 'Enter'],
  [1, 'Escape'],
  [9, 'Escape'],
  [12, 'ArrowUp'],
  [13, 'ArrowDown'],
  [14, 'ArrowLeft'],
  [15, 'ArrowRight'],
];

/** Polls connected gamepads and presses the matching key on whatever has focus. */
export function installGamepad(): () => void {
  let raf = 0;
  const held = new Set<string>();
  const press = (key: string) => {
    const target = (document.activeElement as HTMLElement | null) ?? document.body;
    if (key === 'Enter' && target instanceof HTMLButtonElement) target.click();
    else target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  };
  const poll = () => {
    let any = false;
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (!pad) continue;
      any = true;
      const stick = pad.axes[1] ?? 0;
      for (const [index, key] of BUTTONS) {
        const down = pad.buttons[index]?.pressed === true || (key === 'ArrowUp' && stick < -0.6) || (key === 'ArrowDown' && stick > 0.6);
        const id = `${pad.index}:${index}`;
        if (down && !held.has(id)) press(key);
        if (down) held.add(id);
        else held.delete(id);
      }
    }
    raf = any ? requestAnimationFrame(poll) : 0;
  };
  const start = () => {
    if (!raf) raf = requestAnimationFrame(poll);
  };
  window.addEventListener('gamepadconnected', start);
  return () => {
    window.removeEventListener('gamepadconnected', start);
    cancelAnimationFrame(raf);
  };
}
