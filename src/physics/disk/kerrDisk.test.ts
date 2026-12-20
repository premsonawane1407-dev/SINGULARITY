import { describe, expect, it } from 'vitest';
import { circularOrbitEnergy, circularOrbitOmega, iscoRadius, radiativeEfficiency } from '../calculations/Kerr';
import { diskGFactor } from './thinDisk';
import { pageThorneFlux, RELATIVISTIC_BRIGHTNESS_GAIN } from './novikovThorne';
import {
  buildKerrFluxTable,
  buildKerrFluxTableReference,
  kerrDiskGFactor,
  kerrEqualLuminosityGain,
  kerrFlux,
  kerrFluxClosedForm,
  kerrFluxPeak,
  kerrRelativeFluxFromTable,
} from './kerrDisk';
import { circularOrbitSpecificEnergy } from '../calculations/ISCO';

const SPINS = [-0.998, -0.9, -0.5, 0, 0.3, 0.7, 0.9, 0.998];

describe('Kerr thin-disk flux (Page & Thorne 1974)', () => {
  it('reduces to the Schwarzschild closed form at a = 0 (the integral is done numerically here, in closed form there)', () => {
    for (const r of [6.01, 6.5, 8, 9.55, 12, 20, 40, 200]) {
      const k = kerrFlux(r, 0);
      const c = pageThorneFlux(r);
      expect(Math.abs(k - c) / c, `r = ${r}`).toBeLessThan(2e-6);
    }
  });

  it('agrees with the closed form of Page & Thorne (1974, eq. 15n) for prograde spins (an independent derivation)', () => {
    let worst = 0;
    for (const a of [0.1, 0.5, 0.9, 0.998]) {
      const risco = iscoRadius(a);
      for (const f of [1.02, 1.1, 1.5, 2.5, 5, 12, 40]) {
        const r = risco * f;
        const num = kerrFlux(r, a);
        const closed = kerrFluxClosedForm(r, a);
        worst = Math.max(worst, Math.abs(num - closed) / closed);
      }
    }
    console.log(`numerical Page–Thorne flux vs the published closed form: worst relative difference ${worst.toExponential(2)}`);
    expect(worst).toBeLessThan(1e-5);
  });

  it('vanishes at the ISCO like (r − r_isco)², with a finite limit of F/(r − r_isco)²', () => {
    for (const a of SPINS) {
      const risco = iscoRadius(a);
      expect(kerrFlux(risco, a)).toBe(0);
      const q = (x: number) => kerrFlux(risco + x, a) / (x * x);
      expect(q(1e-3) / q(1e-4), `a = ${a}`).toBeCloseTo(1, 1); // equal to within 5 %: the second-order term is O(x)
      expect(q(1e-3)).toBeGreaterThan(0);
    }
  });

  it('conserves energy: 4π ∫ r E F dr over the disk equals the energy released, 1 − E_isco (a = −0.998 … 0.998)', () => {
    for (const a of [-0.998, -0.5, 0, 0.5, 0.9, 0.998]) {
      const risco = iscoRadius(a);
      // substitute y = r^(−1/2): the integrand tends to 3y at infinity, so the integral reaches r = ∞
      const yMax = 1 / Math.sqrt(risco);
      const n = 800;
      const h = yMax / n;
      let sum = 0;
      for (let i = 0; i <= n; i++) {
        const y = i * h;
        let integrand = 0;
        if (y > 0 && i < n) {
          const r = 1 / (y * y);
          integrand = 4 * Math.PI * r * circularOrbitEnergy(r, a) * kerrFlux(r, a, 200) * 2 * r * Math.sqrt(r); // dr = 2 r^{3/2} dy
        }
        sum += (i === 0 || i === n ? 1 : i % 2 === 0 ? 2 : 4) * integrand;
      }
      const luminosity = (sum * h) / 3;
      expect(luminosity, `a = ${a}`).toBeCloseTo(radiativeEfficiency(a), 3);
    }
  }, 120_000);

  it('the efficiency is 5.72 % at a = 0 (the Schwarzschild test of novikovThorne.test.ts)', () => {
    expect(radiativeEfficiency(0)).toBeCloseTo(1 - circularOrbitSpecificEnergy(6), 12);
  });

  it('the hottest ring moves inward as the spin goes from retrograde to prograde: 9.551 M at a = 0', () => {
    const peaks = [-0.998, -0.5, 0, 0.5, 0.9, 0.998].map((a) => kerrFluxPeak(a).radius);
    expect(peaks[2]).toBeCloseTo(9.551, 2);
    for (let i = 1; i < peaks.length; i++) expect(peaks[i]!).toBeLessThan(peaks[i - 1]!);
    for (const [i, a] of [-0.998, -0.5, 0, 0.5, 0.9, 0.998].entries()) expect(peaks[i]!).toBeGreaterThan(iscoRadius(a));
  });
});

describe('flux table for the shader', () => {
  it('reproduces F/F_max to 1 % and T = (F/F_max)^(1/4) to 0.3 % wherever the flux exceeds 1 % of its peak, out to r = 45 M (the disk slider stops at 40 M)', () => {
    let worstF = 0;
    let worstT = 0;
    for (const a of SPINS) {
      const risco = iscoRadius(a);
      const table = buildKerrFluxTable(a);
      for (let i = 1; i <= 400; i++) {
        const r = risco + 1e-3 + (i / 400) ** 2 * (45 - risco); // dense next to the ISCO, where the flux changes fastest
        const exact = kerrFlux(r, a, 300) / table.fluxMax;
        if (exact < 0.01) continue;
        const approx = kerrRelativeFluxFromTable(table.lnQ, r, a);
        worstF = Math.max(worstF, Math.abs(approx - exact) / exact);
        worstT = Math.max(worstT, Math.abs(Math.pow(approx, 0.25) - Math.pow(exact, 0.25)) / Math.pow(exact, 0.25));
      }
    }
    console.log(`flux table: worst relative error F ${worstF.toExponential(2)}, T ${worstT.toExponential(2)}`);
    expect(worstF).toBeLessThan(1e-2); // measured 0.77 % (a = 0.998, right next to the ISCO where F ≈ 1 % of its peak)
    expect(worstT).toBeLessThan(3e-3);
  }, 120_000);

  it('the fast cumulative build agrees with the one-integral-per-node reference (ln q within 5e-4, 0.05 % in F) and takes a few ms', () => {
    let worst = 0;
    for (const a of SPINS) {
      const fast = buildKerrFluxTable(a);
      const ref = buildKerrFluxTableReference(a);
      for (let i = 0; i < fast.lnQ.length; i++) worst = Math.max(worst, Math.abs(fast.lnQ[i]! - ref.lnQ[i]!));
      expect(Math.abs(fast.fluxMax / ref.fluxMax - 1), `F_max, a = ${a}`).toBeLessThan(1e-3); // only scales the whole disk
    }
    console.log(`fast flux table vs reference: worst |Δ ln q| ${worst.toExponential(2)}`);
    expect(worst).toBeLessThan(5e-4);
    const t0 = performance.now();
    for (let i = 0; i < 20; i++) buildKerrFluxTable(0.9 + i * 1e-4);
    const perBuild = (performance.now() - t0) / 20;
    console.log(`fast flux table build: ${perBuild.toFixed(2)} ms`);
    expect(perBuild).toBeLessThan(25);
  }, 120_000);

  it('is zero at and inside the ISCO and peaks at 1', () => {
    for (const a of [0, 0.9]) {
      const table = buildKerrFluxTable(a);
      expect(kerrRelativeFluxFromTable(table.lnQ, iscoRadius(a), a)).toBe(0);
      const peak = kerrFluxPeak(a);
      expect(kerrRelativeFluxFromTable(table.lnQ, peak.radius, a)).toBeCloseTo(1, 2);
    }
  });
});

describe('frequency shift of the disk gas', () => {
  it('equals the Schwarzschild expression at a = 0 for any observer latitude', () => {
    for (const [r, lambda, d, mu] of [[7, 3.1, 30, 0.4], [12, -4, 100, 0.9], [20, 0, 15, 0]] as const) {
      expect(kerrDiskGFactor(r, lambda, 0, d, mu)).toBeCloseTo(diskGFactor(r, lambda, d), 12);
    }
  });

  it('tends to 1 for a distant emitter and a distant observer with no angular momentum, and blue-shifts the approaching side', () => {
    expect(kerrDiskGFactor(1e5, 0, 0.9, 1e5, 0.3)).toBeCloseTo(1, 3);
    const r = 8;
    for (const a of [0, 0.5, 0.998, -0.7]) {
      const approaching = kerrDiskGFactor(r, +4, a, 60, 0.2);
      const receding = kerrDiskGFactor(r, -4, a, 60, 0.2);
      expect(approaching).toBeGreaterThan(receding);
      expect(approaching / receding).toBeGreaterThan(1.3);
    }
  });

  it('a photon with λ = 1/Ω is infinitely blue-shifted in the limit (the emitter moves at it): g diverges as Ωλ → 1', () => {
    const a = 0.9;
    const r = 5;
    const lam = 1 / circularOrbitOmega(r, a);
    expect(kerrDiskGFactor(r, lam * 0.999, a, 50, 0.1)).toBeGreaterThan(100);
  });
});

describe('equal-brightness gain', () => {
  it('is the Schwarzschild value 0.736 at a = 0 and stays within a sensible range for every spin', () => {
    expect(kerrEqualLuminosityGain(0) / RELATIVISTIC_BRIGHTNESS_GAIN).toBeCloseTo(1, 1); // within 5 %
    for (const a of [-0.998, -0.5, 0.5, 0.9, 0.998]) {
      const g = kerrEqualLuminosityGain(a);
      expect(g).toBeGreaterThan(0.2);
      expect(g).toBeLessThan(3);
    }
  });
});
