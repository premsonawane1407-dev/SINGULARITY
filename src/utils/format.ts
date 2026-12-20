import { ASTRONOMICAL_UNIT_M } from '../physics/calculations/constants';

const SUPERSCRIPT: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻',
};

function superscript(n: number): string {
  return String(n)
    .split('')
    .map((c) => SUPERSCRIPT[c] ?? c)
    .join('');
}

/** 4.30 × 10⁶ — scientific notation with Unicode superscripts. */
export function formatSci(value: number, sig = 3): string {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  const exp = Math.floor(Math.log10(Math.abs(value)));
  const mantissa = value / Math.pow(10, exp);
  const text = mantissa.toFixed(sig - 1);
  // toFixed can round 9.996 up to "10.00"
  if (Number(text) >= 10) return `${(Number(text) / 10).toFixed(sig - 1)} × 10${superscript(exp + 1)}`;
  return `${text} × 10${superscript(exp)}`;
}

/** Trim to `sig` significant digits, grouping thousands (no exponent). */
export function formatSig(value: number, sig = 3): string {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  const exponent = Math.floor(Math.log10(Math.abs(value)));
  const decimals = Math.min(20, Math.max(0, sig - 1 - exponent));
  return value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: decimals });
}

export function formatMassSolar(massSolar: number): string {
  if (massSolar < 1e4) return `${formatSig(massSolar, 3)} M☉`;
  return `${formatSci(massSolar, 3)} M☉`;
}

/** Human-scale length: m → km → million km → AU → ×10ⁿ AU. */
export function formatLength(meters: number): string {
  if (!Number.isFinite(meters)) return '—';
  const abs = Math.abs(meters);
  if (abs < 1e3) return `${formatSig(meters, 3)} m`;
  if (abs < 1e9) return `${formatSig(meters / 1e3, 3)} km`;
  const au = meters / ASTRONOMICAL_UNIT_M;
  if (Math.abs(au) < 0.1) return `${formatSig(meters / 1e9, 3)} million km`;
  if (Math.abs(au) < 1000) return `${formatSig(au, 3)} AU`;
  return `${formatSci(au, 3)} AU`;
}

/** Human-scale duration: ms → s → minutes → hours → days. */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '—';
  if (seconds < 1) return `${formatSig(seconds * 1000, 3)} ms`;
  if (seconds < 120) return `${formatSig(seconds, 3)} s`;
  if (seconds < 7200) return `${formatSig(seconds / 60, 3)} min`;
  if (seconds < 172_800) return `${formatSig(seconds / 3600, 3)} h`;
  return `${formatSig(seconds / 86_400, 3)} days`;
}

export function formatDegrees(radians: number, decimals = 1): string {
  return `${((radians * 180) / Math.PI).toFixed(decimals)}°`;
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${String(m).padStart(2, '0')}:${rest.toFixed(1).padStart(4, '0')}`;
}

/** Slider position [0,1] ↔ logarithmic value helpers. */
export function logToValue(t: number, min: number, max: number): number {
  return min * Math.pow(max / min, Math.min(1, Math.max(0, t)));
}
export function valueToLog(v: number, min: number, max: number): number {
  return Math.log(v / min) / Math.log(max / min);
}
