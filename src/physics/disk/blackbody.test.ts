import { describe, expect, it } from 'vitest';
import {
  WIEN_CONSTANT,
  blackbodyChromaticity,
  blackbodyLinearRgb,
  cieMatchingFunctions,
  planckRelative,
  wienPeakWavelength,
  xyzToLinearSrgb,
} from './blackbody';

describe('Planck spectrum', () => {
  it("peaks at Wien's wavelength (found by scanning, not by using the formula)", () => {
    for (const kelvin of [3000, 5778, 10000, 30000]) {
      let best = 0;
      let bestNm = 0;
      for (let nm = 50; nm <= 3000; nm += 0.5) {
        const p = planckRelative(nm * 1e-9, kelvin);
        if (p > best) {
          best = p;
          bestNm = nm;
        }
      }
      // The scan steps 0.5 nm, so the peak is known to ±0.25 nm; that resolution is the tolerance.
      expect(Math.abs(bestNm * 1e-9 - wienPeakWavelength(kelvin))).toBeLessThanOrEqual(0.25e-9 + 1e-15);
      expect(Math.abs(bestNm * 1e-9 * kelvin - WIEN_CONSTANT)).toBeLessThanOrEqual(0.25e-9 * kelvin + 1e-12);
    }
  });

  it('is monotonic in temperature at every wavelength (hotter is brighter everywhere)', () => {
    for (const nm of [300, 450, 550, 700, 1500]) {
      let previous = 0;
      for (const kelvin of [1000, 2000, 4000, 8000, 16000, 32000]) {
        const p = planckRelative(nm * 1e-9, kelvin);
        expect(p).toBeGreaterThan(previous);
        previous = p;
      }
    }
  });

  it('follows the Rayleigh–Jeans tail ∝ T at long wavelength and the Wien tail at short wavelength', () => {
    const rj = planckRelative(1e-3, 20000) / planckRelative(1e-3, 10000);
    expect(rj).toBeCloseTo(2, 2);
    // Wien approximation drops the "−1" in the denominator, so the exact ratio is 1 / (1 − e^−x).
    const x = 1.438776877e-2 / (200e-9 * 5000);
    const approx = 1 / (200e-9 ** 5 * Math.exp(x));
    expect(planckRelative(200e-9, 5000) / approx).toBeCloseTo(1 / (1 - Math.exp(-x)), 12);
    expect(Math.exp(-x)).toBeLessThan(1e-6); // …which is why the approximation is good here
  });
});

describe('CIE 1931 colour-matching fit', () => {
  it('has ȳ peaking near 555 nm at about 1 (the photopic luminosity function)', () => {
    let best = 0;
    let bestNm = 0;
    for (let nm = 400; nm <= 700; nm++) {
      const y = cieMatchingFunctions(nm).y;
      if (y > best) {
        best = y;
        bestNm = nm;
      }
    }
    expect(bestNm).toBeGreaterThan(550);
    expect(bestNm).toBeLessThan(565);
    expect(best).toBeGreaterThan(0.98);
    expect(best).toBeLessThan(1.03);
  });

  it('has the right shape: x̄ peaks in the orange, z̄ in the blue and is ~0 beyond 650 nm', () => {
    expect(cieMatchingFunctions(600).x).toBeGreaterThan(0.95);
    expect(cieMatchingFunctions(445).z).toBeGreaterThan(1.5);
    expect(cieMatchingFunctions(680).z).toBeLessThan(0.01);
    expect(cieMatchingFunctions(400).y).toBeLessThan(0.05);
  });

  it('equal-energy white (E) lands at x = y = 1/3 within the accuracy of the fit', () => {
    let X = 0;
    let Y = 0;
    let Z = 0;
    for (let nm = 360; nm <= 830; nm++) {
      const c = cieMatchingFunctions(nm);
      X += c.x;
      Y += c.y;
      Z += c.z;
    }
    expect(X / (X + Y + Z)).toBeCloseTo(1 / 3, 2);
    expect(Y / (X + Y + Z)).toBeCloseTo(1 / 3, 2);
  });
});

describe('blackbody chromaticity — the Planckian locus', () => {
  // Reference values from the CIE 1931 Planckian-locus tables (2 000 … 10 000 K).
  const locus: Array<[number, number, number]> = [
    [2000, 0.5267, 0.4133],
    [3000, 0.4369, 0.4041],
    [4000, 0.3805, 0.3768],
    [5000, 0.3451, 0.3516],
    [6500, 0.3135, 0.3237],
    [10000, 0.2807, 0.2884],
  ];
  for (const [kelvin, x, y] of locus) {
    it(`${kelvin} K is at (${x}, ${y}) within 0.012`, () => {
      const c = blackbodyChromaticity(kelvin);
      expect(Math.abs(c.x - x)).toBeLessThan(0.012);
      expect(Math.abs(c.y - y)).toBeLessThan(0.012);
    });
  }

  it('moves from red toward blue as the temperature rises (x falls monotonically)', () => {
    let previous = 1;
    for (const kelvin of [1500, 2000, 3000, 4500, 6500, 10000, 20000, 40000]) {
      const x = blackbodyChromaticity(kelvin).x;
      expect(x).toBeLessThan(previous);
      previous = x;
    }
  });
});

describe('blackbody → display colour', () => {
  it('XYZ→sRGB maps the D65 white point to (1, 1, 1)', () => {
    const Y = 1;
    const X = (0.3127 / 0.329) * Y;
    const Z = ((1 - 0.3127 - 0.329) / 0.329) * Y;
    for (const c of xyzToLinearSrgb(X, Y, Z)) expect(c).toBeCloseTo(1, 2);
  });

  it('has its largest channel equal to 1 and every channel in [0, 1]', () => {
    for (const kelvin of [800, 1500, 3000, 6500, 12000, 50000]) {
      const rgb = blackbodyLinearRgb(kelvin);
      expect(Math.max(...rgb)).toBeCloseTo(1, 12);
      for (const c of rgb) {
        expect(c).toBeGreaterThanOrEqual(0);
        expect(c).toBeLessThanOrEqual(1);
      }
    }
  });

  it('is warm when cool, nearly white around 6 500 K and blue-white when hot', () => {
    const [r2, g2, b2] = blackbodyLinearRgb(2000);
    expect(r2).toBe(1);
    expect(b2).toBeLessThan(0.1);
    expect(g2).toBeLessThan(0.5);

    const [r65, g65, b65] = blackbodyLinearRgb(6500);
    for (const c of [r65, g65, b65]) expect(c).toBeGreaterThan(0.85);

    const [r30, g30, b30] = blackbodyLinearRgb(30000);
    expect(b30).toBe(1);
    expect(r30).toBeLessThan(0.7);
    expect(g30).toBeLessThan(0.85);
  });

  it('red-to-blue ratio falls monotonically with temperature', () => {
    let previous = Infinity;
    for (const kelvin of [1500, 2500, 4000, 6000, 9000, 15000, 30000]) {
      const [r, , b] = blackbodyLinearRgb(kelvin);
      const ratio = r / Math.max(b, 1e-6);
      expect(ratio).toBeLessThan(previous);
      previous = ratio;
    }
  });
});
