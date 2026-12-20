import { describe, expect, it } from 'vitest';
import { circularOrbitSpecificEnergy, ISCO_RADIUS } from '../calculations/ISCO';
import {
  buildFluxTable,
  FLUX_ASYMPTOTIC_COEFFICIENT,
  FLUX_PEAK,
  FLUX_TABLE_R_MAX,
  FLUX_TABLE_SIZE,
  fluxQuotient,
  pageThorneFlux,
  pageThorneFluxQuadrature,
  relativeFlux,
  relativeFluxFromTable,
  relativeTemperature,
} from './novikovThorne';
import { diskTemperatureNormalized } from './thinDisk';

describe('Page–Thorne flux, Schwarzschild', () => {
  it('closed form agrees with the general formula integrated numerically from E, L and Ω (independent route)', () => {
    for (const r of [6.05, 6.5, 7, 8, 9.5, 12, 20, 40, 100, 1000]) {
      const closed = pageThorneFlux(r);
      const numeric = pageThorneFluxQuadrature(r);
      expect(Math.abs(closed / numeric - 1), `r = ${r}`).toBeLessThan(2e-6);
    }
  });

  it('vanishes at the ISCO and inside, is positive outside, and vanishes like (r − 6)², not linearly', () => {
    expect(pageThorneFlux(6)).toBe(0);
    expect(pageThorneFlux(4)).toBe(0);
    expect(pageThorneFlux(6.001)).toBeGreaterThan(0);
    const ratio = pageThorneFlux(6.02) / pageThorneFlux(6.01);
    expect(ratio).toBeGreaterThan(3.9); // (0.02/0.01)² = 4 ; a linear edge would give 2
    expect(ratio).toBeLessThan(4.1);
  });

  it('far away it is the Newtonian r⁻³ law with a larger inner-edge deficit: F·8π r³/3 → 1 − C/√r, C ≈ 3.976 (Newtonian: √6 ≈ 2.449)', () => {
    expect(FLUX_ASYMPTOTIC_COEFFICIENT).toBeGreaterThan(3.97);
    expect(FLUX_ASYMPTOTIC_COEFFICIENT).toBeLessThan(3.98);
    for (const r of [1e3, 1e4, 1e5, 1e6]) {
      const scaled = (pageThorneFlux(r) * 8 * Math.PI * r ** 3) / 3;
      expect(Math.abs(scaled - (1 - FLUX_ASYMPTOTIC_COEFFICIENT / Math.sqrt(r))), `r = ${r}`).toBeLessThan(8 / r);
    }
  });

  it('has a single maximum near 9.5 M (the Newtonian-limit profile peaks at 8.17 M)', () => {
    const { radius } = FLUX_PEAK;
    expect(radius).toBeGreaterThan(9.3);
    expect(radius).toBeLessThan(9.8);
    for (const dr of [0.05, 0.2, 1, 5]) {
      expect(pageThorneFlux(radius - dr)).toBeLessThan(FLUX_PEAK.flux);
      expect(pageThorneFlux(radius + dr)).toBeLessThan(FLUX_PEAK.flux);
    }
  });

  it('ENERGY CONSERVATION: the luminosity at infinity, 4π ∫ r E F dr, equals the binding-energy efficiency 1 − √(8/9) = 5.72 %', () => {
    // substitution y = 1/r removes the infinite range: ∫ 4π E F y⁻³ dy over (0, 1/6]
    const n = 4000;
    const yMax = 1 / ISCO_RADIUS;
    const g = (y: number) => {
      if (y <= 0) return 4 * Math.PI * (3 / (8 * Math.PI)); // E → 1, F y⁻³ → 3/(8π)
      const r = 1 / y;
      return 4 * Math.PI * circularOrbitSpecificEnergy(r) * pageThorneFlux(r) * r ** 3;
    };
    const h = yMax / n;
    let sum = g(0) + g(yMax);
    for (let i = 1; i < n; i++) sum += g(i * h) * (i % 2 === 0 ? 2 : 4);
    const luminosity = (sum * h) / 3;
    const efficiency = 1 - Math.sqrt(8 / 9);
    expect(Math.abs(luminosity / efficiency - 1)).toBeLessThan(1e-4);
  });

  it('relative temperature: 0 at the ISCO, exactly 1 at the peak, never above 1', () => {
    expect(relativeTemperature(6)).toBe(0);
    expect(relativeTemperature(FLUX_PEAK.radius)).toBeCloseTo(1, 12);
    for (let r = 6; r <= 60; r += 0.25) expect(relativeTemperature(r)).toBeLessThanOrEqual(1 + 1e-12);
  });

  it('the inner edge is cooler than in the Newtonian-limit profile (T ∝ √(r−6) vs (r−6)^¼) and the peak lies further out', () => {
    for (const r of [6.1, 6.5, 7, 7.5]) expect(relativeTemperature(r)).toBeLessThan(diskTemperatureNormalized(r));
    expect(FLUX_PEAK.radius).toBeGreaterThan(49 / 6); // 8.17 M
  });
});

describe('flux table for the shader', () => {
  const table = buildFluxTable();

  it('has 128 finite entries (ln q) and the quotient is smooth through the ISCO limit', () => {
    expect(table.length).toBe(FLUX_TABLE_SIZE);
    for (const lnq of table) expect(Number.isFinite(lnq)).toBe(true);
    const edge = fluxQuotient(6);
    expect(Math.abs(fluxQuotient(6.001) / edge - 1)).toBeLessThan(2e-3);
    expect(Math.abs(fluxQuotient(6.00002) / edge - 1)).toBeLessThan(1e-4);
  });

  it('interpolating the table reproduces F/F_max to 0.3 % (relative) everywhere in 6…46 M, and the temperature to 0.1 %', () => {
    let worstFlux = 0;
    let worstTemp = 0;
    for (let r = 6.0005; r <= FLUX_TABLE_R_MAX; r += 0.0137) {
      const exact = relativeFlux(r);
      const tab = relativeFluxFromTable(table, r);
      worstFlux = Math.max(worstFlux, Math.abs(tab / exact - 1));
      worstTemp = Math.max(worstTemp, Math.abs(Math.pow(tab, 0.25) / Math.pow(exact, 0.25) - 1));
    }
    expect(worstFlux).toBeLessThan(3e-3);
    expect(worstTemp).toBeLessThan(1e-3);
  });

  it('is zero at and inside the ISCO and clamps beyond the table', () => {
    expect(relativeFluxFromTable(table, 6)).toBe(0);
    expect(relativeFluxFromTable(table, 3)).toBe(0);
    expect(Number.isFinite(relativeFluxFromTable(table, 500))).toBe(true);
  });
});

describe('brightness matching between the two profiles', () => {
  it('the relativistic profile is broader, so its gain is below 1 and the two disks then have equal integrated brightness', async () => {
    const { RELATIVISTIC_BRIGHTNESS_GAIN, equalLuminosityGain } = await import('./novikovThorne');
    expect(RELATIVISTIC_BRIGHTNESS_GAIN).toBeGreaterThan(0.4);
    expect(RELATIVISTIC_BRIGHTNESS_GAIN).toBeLessThan(0.95);
    expect(equalLuminosityGain(30, 4000)).toBeCloseTo(RELATIVISTIC_BRIGHTNESS_GAIN, 6);
    // the Newtonian reference used for the match is the profile the app has always drawn
    for (const r of [6.5, 8.17, 12, 25]) {
      const x = r / 6;
      const expected = diskTemperatureNormalized(r);
      const profile = Math.pow(x, -0.75) * Math.pow(1 - 1 / Math.sqrt(x), 0.25);
      const peakX = 49 / 36;
      expect(profile / (Math.pow(peakX, -0.75) * Math.pow(1 - 1 / Math.sqrt(peakX), 0.25))).toBeCloseTo(expected, 10);
    }
    expect(FLUX_PEAK.radius).toBeCloseTo(9.551, 2);
  });
});
