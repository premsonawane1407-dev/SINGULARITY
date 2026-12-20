import { describe, expect, it } from 'vitest';
import { eventHorizonRadiusMeters } from '../physics/calculations/EventHorizon';
import { formatDuration, formatLength, formatMassSolar, formatSci, formatSig, logToValue, valueToLog } from './format';

describe('formatSci', () => {
  it('formats with superscript exponents', () => {
    expect(formatSci(4.3e6)).toBe('4.30 × 10⁶');
    expect(formatSci(6.5e9)).toBe('6.50 × 10⁹');
    expect(formatSci(1.5e-3)).toBe('1.50 × 10⁻³');
  });
  it('handles mantissa rounding up to 10', () => {
    expect(formatSci(9.9996e5)).toBe('1.00 × 10⁶');
  });
  it('is defensive about non-finite input', () => {
    expect(formatSci(Number.NaN)).toBe('—');
  });
});

describe('formatSig / formatMassSolar', () => {
  it('keeps three significant digits and groups thousands', () => {
    expect(formatSig(2953.25, 4)).toBe('2,953');
    expect(formatSig(29.5325, 3)).toBe('29.5');
    expect(formatSig(1476625, 3)).toBe('1,476,625');
    expect(formatSig(0.08491, 3)).toBe('0.0849');
  });
  it('shows small masses plainly and large ones in scientific notation', () => {
    expect(formatMassSolar(21.2)).toBe('21.2 M☉');
    expect(formatMassSolar(4.3e6)).toBe('4.30 × 10⁶ M☉');
  });
});

describe('formatLength', () => {
  it('uses km for stellar-mass horizons', () => {
    expect(formatLength(eventHorizonRadiusMeters(10))).toBe('29.5 km');
  });
  it('uses million km for Sgr A*', () => {
    expect(formatLength(eventHorizonRadiusMeters(4.3e6))).toMatch(/million km$/);
  });
  it('uses AU for M87*', () => {
    expect(formatLength(eventHorizonRadiusMeters(6.5e9))).toBe('128 AU');
  });
  it('uses metres below 1 km', () => {
    expect(formatLength(250)).toBe('250 m');
  });
});

describe('formatDuration', () => {
  it('picks a readable unit', () => {
    expect(formatDuration(0.0045)).toBe('4.5 ms');
    expect(formatDuration(45)).toBe('45 s');
    expect(formatDuration(1956)).toBe('32.6 min');
    expect(formatDuration(3 * 3600)).toBe('3 h');
    expect(formatDuration(5 * 86_400)).toBe('5 days');
  });

  it('refuses nonsense instead of printing it', () => {
    expect(formatDuration(Number.NaN)).toBe('—');
    expect(formatDuration(-1)).toBe('—');
    expect(formatDuration(Number.POSITIVE_INFINITY)).toBe('—');
  });
});

describe('log slider mapping', () => {
  it('round-trips', () => {
    for (const t of [0, 0.25, 0.5, 0.9, 1]) {
      expect(valueToLog(logToValue(t, 3, 6.6e10), 3, 6.6e10)).toBeCloseTo(t, 10);
    }
  });
});
