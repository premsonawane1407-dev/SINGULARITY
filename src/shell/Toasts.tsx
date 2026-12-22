import { useEffect } from 'react';
import { progressStore, useProgress, type Toast } from '../progress/progressStore';
import { useShell } from './shellStore';

const LIFETIME_MS = 4200;
/** More would cover the view on a phone; the rest wait their turn, and their time starts when they appear. */
const AT_ONCE = 2;
const KIND: Record<Toast['kind'], string> = { discovery: 'Discovery', objective: 'Objective', rank: 'Promotion' };

function Item({ toast }: { toast: Toast }) {
  useEffect(() => {
    const timer = setTimeout(() => progressStore.getState().dismissToast(toast.id), LIFETIME_MS);
    return () => clearTimeout(timer);
  }, [toast.id]);
  return (
    <li className={`toast toast-${toast.kind}`}>
      <span className="toast-kind">{KIND[toast.kind]}</span>
      <span className="toast-title">{toast.title}</span>
      <span className="toast-detail">{toast.detail}</span>
    </li>
  );
}

/** Announcements of what has just been earned. They never take clicks, and wait while a menu is open. */
export function Toasts() {
  const toasts = useProgress((s) => s.toasts);
  const covered = useShell((s) => s.overlay !== null);
  return (
    <ul className="toasts" aria-live="polite" data-testid="toasts">
      {toasts.slice(0, covered ? 0 : AT_ONCE).map((t) => (
        <Item key={t.id} toast={t} />
      ))}
    </ul>
  );
}
