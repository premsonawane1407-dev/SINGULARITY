import { describe, expect, it } from 'vitest';
import {
  BLACKBODY_PEAK_KELVIN,
  BLACKBODY_RANGE_KELVIN,
  COLOR_SCHEMES,
  COLOR_SCHEME_IDS,
  DEFAULT_COLOR_SCHEME,
  RAMP_STOPS,
  colorSchemeList,
  hexToSrgb,
  isColorSchemeId,
  legendGradient,
  linearToSrgb,
  srgbToLinear,
} from './colorSchemes';

const luminance = ([r, g, b]: [number, number, number]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

describe('colour schemes — structure', () => {
  it('the original emerald look stays the default', () => {
    expect(DEFAULT_COLOR_SCHEME).toBe('emerald');
    expect(COLOR_SCHEMES.emerald.kind).toBe('artistic');
  });

  it('every scheme has a unique shader mode, 16 finite stops in [0, 1], and a non-degenerate range', () => {
    const modes = new Set<number>();
    for (const scheme of colorSchemeList()) {
      modes.add(scheme.mode);
      const stops = scheme.stops();
      expect(stops, scheme.id).toHaveLength(RAMP_STOPS);
      for (const stop of stops) {
        expect(stop).toHaveLength(3);
        for (const c of stop) {
          expect(Number.isFinite(c)).toBe(true);
          expect(c).toBeGreaterThanOrEqual(0);
          expect(c).toBeLessThanOrEqual(1 + 1e-12);
        }
      }
      expect(Math.abs(scheme.range[1] - scheme.range[0])).toBeGreaterThan(0.5);
    }
    expect(modes.size).toBe(COLOR_SCHEME_IDS.length);
  });

  it('every scheme says how honest it is (kind) and what the colours mean (about)', () => {
    for (const s of colorSchemeList()) {
      expect(s.about.length, s.id).toBeGreaterThan(40);
      expect(['artistic', 'physical colour', 'false colour', 'data map']).toContain(s.kind);
    }
    expect(COLOR_SCHEMES.blackbody.kind).toBe('physical colour');
    expect(COLOR_SCHEMES.thermal.kind).toBe('false colour');
    expect(COLOR_SCHEMES.radio.kind).toBe('false colour');
    expect(COLOR_SCHEMES.redshift.kind).toBe('data map');
  });

  it('recognises scheme ids and nothing else', () => {
    for (const id of COLOR_SCHEME_IDS) expect(isColorSchemeId(id)).toBe(true);
    for (const bad of ['', 'Emerald', 'rainbow', 'constructor', '__proto__', 3, null, undefined]) expect(isColorSchemeId(bad)).toBe(false);
  });

  it('sRGB transfer functions are inverses', () => {
    for (const c of [0, 0.002, 0.04, 0.2, 0.5, 0.8, 1]) expect(linearToSrgb(srgbToLinear(c))).toBeCloseTo(c, 10);
    expect(srgbToLinear(0.5)).toBeCloseTo(0.214, 3);
  });
});

describe('Blackbody scheme', () => {
  const stops = COLOR_SCHEMES.blackbody.stops();

  it('runs from deep red to blue-white across 1 000 – 40 000 K', () => {
    const first = stops[0]!;
    const last = stops[stops.length - 1]!;
    expect(first[0]).toBe(1);
    expect(first[2]).toBeLessThan(0.01);
    expect(last[2]).toBe(1);
    expect(last[0]).toBeLessThan(0.65);
    expect(COLOR_SCHEMES.blackbody.legend[0]).toBe('1 000 K');
    expect(COLOR_SCHEMES.blackbody.legend[1]).toBe('40 000 K');
  });

  it('has its whitest stop near 6 500 K', () => {
    const [lo, hi] = [Math.log(BLACKBODY_RANGE_KELVIN[0]), Math.log(BLACKBODY_RANGE_KELVIN[1])];
    let best = -1;
    let bestSpread = Infinity;
    stops.forEach((s, i) => {
      const spread = Math.max(...s) - Math.min(...s);
      if (spread < bestSpread) {
        bestSpread = spread;
        best = i;
      }
    });
    const kelvin = Math.exp(lo + ((hi - lo) * best) / (RAMP_STOPS - 1));
    expect(kelvin).toBeGreaterThan(5000);
    expect(kelvin).toBeLessThan(8500);
  });

  it('the nominal disk peak (6 000 K) is near-white, the outer disk is orange, the Doppler-boosted side is bluer', () => {
    expect(BLACKBODY_PEAK_KELVIN).toBe(6000);
    const [lo, hi] = [Math.log(BLACKBODY_RANGE_KELVIN[0]), Math.log(BLACKBODY_RANGE_KELVIN[1])];
    const at = (kelvin: number) => stops[Math.round(((Math.log(kelvin) - lo) / (hi - lo)) * (RAMP_STOPS - 1))]!;
    const peak = at(BLACKBODY_PEAK_KELVIN);
    const outer = at(0.45 * BLACKBODY_PEAK_KELVIN);
    const boosted = at(1.6 * BLACKBODY_PEAK_KELVIN);
    for (const c of peak) expect(c).toBeGreaterThan(0.7);
    expect(outer[0]).toBeGreaterThan(2 * outer[2]);
    expect(boosted[2]).toBeGreaterThanOrEqual(boosted[0]);
  });
});

describe('false-colour maps', () => {
  it('Inferno starts black and ends pale yellow, with luminance rising monotonically', () => {
    const stops = COLOR_SCHEMES.thermal.stops();
    expect(luminance(stops[0]!)).toBeLessThan(0.001);
    const end = stops[stops.length - 1]!;
    expect(end[0]).toBeGreaterThan(0.95);
    expect(end[1]).toBeGreaterThan(0.95);
    let previous = -1;
    for (const s of stops) {
      const l = luminance(s);
      expect(l).toBeGreaterThan(previous);
      previous = l;
    }
  });

  it('the hot-metal radio map goes black → red → yellow → white and never shows green-dominant or blue-dominant colours', () => {
    const stops = COLOR_SCHEMES.radio.stops();
    expect(stops[0]).toEqual([0, 0, 0]);
    expect(stops[stops.length - 1]).toEqual([1, 1, 1]);
    for (const [r, g, b] of stops) {
      expect(r).toBeGreaterThanOrEqual(g);
      expect(g).toBeGreaterThanOrEqual(b);
    }
    let previous = -1;
    for (const s of stops) {
      expect(luminance(s)).toBeGreaterThanOrEqual(previous);
      previous = luminance(s);
    }
  });
});

describe('Redshift map', () => {
  const scheme = COLOR_SCHEMES.redshift;
  const stops = scheme.stops();

  it('is blue at the blueshift end, red at the redshift end and neutral grey in the middle', () => {
    expect(stops[0]![2]).toBeGreaterThan(stops[0]![0]);
    const last = stops[stops.length - 1]!;
    expect(last[0]).toBeGreaterThan(last[2]);
    const mid = [stops[7]!, stops[8]!];
    for (const [r, g, b] of mid) {
      expect(Math.abs(r - g)).toBeLessThan(0.1);
      expect(Math.abs(g - b)).toBeLessThan(0.1);
    }
  });

  it('is indexed by log2 g, reversed: g = 2 is the first stop, g = 1/2 the last, g = 1 the middle', () => {
    const [a, b] = scheme.range;
    const position = (g: number) => (Math.log2(g) - a) / (b - a);
    expect(position(2)).toBeCloseTo(0, 12);
    expect(position(0.5)).toBeCloseTo(1, 12);
    expect(position(1)).toBeCloseTo(0.5, 12);
  });
});

describe('legend', () => {
  it('builds a CSS gradient with one stop per ramp colour for every scheme', () => {
    for (const id of COLOR_SCHEME_IDS) {
      const css = legendGradient(id);
      expect(css.startsWith('linear-gradient(90deg, rgb(')).toBe(true);
      expect(css.match(/rgb\(/g)).toHaveLength(RAMP_STOPS);
      expect(css).toContain('100.0%');
    }
  });

  it('hexToSrgb parses #rrggbb', () => {
    expect(hexToSrgb('#ff8000')).toEqual([1, 128 / 255, 0]);
  });
});
