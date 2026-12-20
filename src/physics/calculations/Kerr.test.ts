import { describe, expect, it } from 'vitest';
import {
  azimuthRate,
  circularOrbitAngularMomentum,
  circularOrbitEnergy,
  circularOrbitOmega,
  circularOrbitUt,
  clampSpin,
  counterRotatingPhotonOrbitRadius,
  delta,
  ergosphereRadius,
  inverseRadialAcceleration,
  inverseRadialPotential,
  innerHorizonRadius,
  iscoRadius,
  outerHorizonRadius,
  photonOrbitRadius,
  polarAcceleration,
  polarPotential,
  radialAcceleration,
  radialPotential,
  radiativeEfficiency,
  sigma,
  SPIN_LIMIT,
  sphericalPhotonOrbitConstants,
  zamoFrame,
} from './Kerr';
import { circularOrbitSpecificAngularMomentum, circularOrbitSpecificEnergy } from './ISCO';

const SPINS = [-0.998, -0.9, -0.5, -0.1, 0, 0.1, 0.5, 0.9, 0.998];

describe('horizons and ergosphere', () => {
  it('limits: 2 at a = 0, 1 at a = 1; r₊ + r₋ = 2 and r₊ r₋ = a²', () => {
    expect(outerHorizonRadius(0)).toBe(2);
    expect(outerHorizonRadius(1)).toBe(1);
    expect(outerHorizonRadius(0.6)).toBeCloseTo(1.8, 12);
    for (const a of SPINS) {
      expect(outerHorizonRadius(a) + innerHorizonRadius(a)).toBeCloseTo(2, 12);
      expect(outerHorizonRadius(a) * innerHorizonRadius(a)).toBeCloseTo(a * a, 12);
      expect(delta(outerHorizonRadius(a), a)).toBeCloseTo(0, 12); // Δ(r₊) = 0
    }
  });

  it('the ergosphere touches the horizon at the poles and lies at r = 2 on the equator for every spin', () => {
    for (const a of SPINS) {
      expect(ergosphereRadius(a, Math.PI / 2)).toBeCloseTo(2, 12);
      expect(ergosphereRadius(a, 0)).toBeCloseTo(outerHorizonRadius(a), 12);
      expect(ergosphereRadius(a, 1.0)).toBeGreaterThanOrEqual(outerHorizonRadius(a));
    }
  });
});

describe('ISCO and photon orbits', () => {
  it('ISCO values from the specification (Bardeen–Press–Teukolsky)', () => {
    const table: Array<[number, number]> = [
      [0, 6],
      [0.5, 4.233],
      [0.9, 2.3209],
      [0.998, 1.2369],
      [1, 1],
      [-0.5, 7.5546],
      [-1, 9],
    ];
    for (const [a, r] of table) expect(iscoRadius(a), `a = ${a}`).toBeCloseTo(r, 3);
  });

  it('the ISCO is where E(r) is smallest — found by scanning the circular-orbit energy, which does not use the ISCO formula', () => {
    for (const a of SPINS) {
      const rph = photonOrbitRadius(a);
      let best = Infinity;
      let rBest = 0;
      for (let r = rph + 1e-3; r < 14; r += 1e-4) {
        const e = circularOrbitEnergy(r, a);
        if (e < best) {
          best = e;
          rBest = r;
        }
      }
      expect(rBest, `a = ${a}`).toBeCloseTo(iscoRadius(a), 2);
    }
  });

  it('photon orbit radii: 3, 1, 4 and the pair is symmetric in the sign of a', () => {
    expect(photonOrbitRadius(0)).toBeCloseTo(3, 12);
    expect(photonOrbitRadius(1)).toBeCloseTo(1, 12);
    expect(photonOrbitRadius(-1)).toBeCloseTo(4, 12);
    for (const a of SPINS) {
      expect(photonOrbitRadius(a)).toBeCloseTo(counterRotatingPhotonOrbitRadius(-a), 12);
      // the orbit that co-rotates with the hole is the smaller one; for a < 0 that is the one against the disk
      const [small, large] = a >= 0 ? [photonOrbitRadius(a), counterRotatingPhotonOrbitRadius(a)] : [counterRotatingPhotonOrbitRadius(a), photonOrbitRadius(a)];
      expect(small).toBeLessThanOrEqual(large + 1e-12);
    }
  });

  it('the photon orbit is where circular timelike orbits stop existing: the denominator r^(3/2) − 3r^(1/2) + 2a vanishes there', () => {
    for (const a of SPINS) {
      const r = photonOrbitRadius(a);
      expect(Math.pow(r, 1.5) - 3 * Math.sqrt(r) + 2 * a, `a = ${a}`).toBeCloseTo(0, 10);
    }
  });

  it('ordering: horizon < photon orbit < ISCO for every spin', () => {
    for (const a of SPINS) {
      expect(outerHorizonRadius(a)).toBeLessThan(photonOrbitRadius(a) + 1e-9);
      expect(photonOrbitRadius(a)).toBeLessThan(iscoRadius(a));
    }
  });
});

describe('circular equatorial orbits', () => {
  /** Equatorial metric components in Boyer–Lindquist coordinates. */
  const g = (r: number, a: number) => ({
    tt: -(1 - 2 / r),
    tphi: -(2 * a) / r,
    phiphi: r * r + a * a + (2 * a * a) / r,
  });

  it('reduce to the Schwarzschild formulas at a = 0', () => {
    for (const r of [3.5, 6, 10, 40]) {
      expect(circularOrbitEnergy(r, 0)).toBeCloseTo(circularOrbitSpecificEnergy(r), 12);
      expect(circularOrbitAngularMomentum(r, 0)).toBeCloseTo(circularOrbitSpecificAngularMomentum(r), 12);
      expect(circularOrbitOmega(r, 0)).toBeCloseTo(Math.pow(r, -1.5), 14);
      expect(circularOrbitUt(r, 0)).toBeCloseTo(1 / Math.sqrt(1 - 3 / r), 12);
    }
  });

  it('are timelike unit-normalised: g_μν u^μ u^ν = −1 with u = u^t (1, 0, 0, Ω)  — an independent check of u^t and Ω', () => {
    for (const a of SPINS) {
      const rIsco = iscoRadius(a);
      for (const r of [rIsco, rIsco + 0.5, rIsco * 1.7, 30]) {
        const m = g(r, a);
        const om = circularOrbitOmega(r, a);
        const ut = circularOrbitUt(r, a);
        expect(ut * ut * (m.tt + 2 * m.tphi * om + m.phiphi * om * om), `a = ${a}, r = ${r}`).toBeCloseTo(-1, 10);
      }
    }
  });

  it('E = −u_t and L = u_φ follow from the same four-velocity (independent check of E and L)', () => {
    for (const a of SPINS) {
      const rIsco = iscoRadius(a);
      for (const r of [rIsco, rIsco + 0.5, rIsco * 1.7, 30]) {
        const m = g(r, a);
        const om = circularOrbitOmega(r, a);
        const ut = circularOrbitUt(r, a);
        expect(-(m.tt + m.tphi * om) * ut, `E, a = ${a}, r = ${r}`).toBeCloseTo(circularOrbitEnergy(r, a), 10);
        expect((m.tphi + m.phiphi * om) * ut, `L, a = ${a}, r = ${r}`).toBeCloseTo(circularOrbitAngularMomentum(r, a), 10);
      }
    }
  });

  it('dE = Ω dL along the family of circular orbits (the first law that makes the Page–Thorne integral work)', () => {
    for (const a of SPINS) {
      for (const f of [1.05, 1.5, 3]) {
        const r = iscoRadius(a) * f;
        const h = 1e-5 * r;
        const dE = (circularOrbitEnergy(r + h, a) - circularOrbitEnergy(r - h, a)) / (2 * h);
        const dL = (circularOrbitAngularMomentum(r + h, a) - circularOrbitAngularMomentum(r - h, a)) / (2 * h);
        expect(dE, `a = ${a}, r = ${r}`).toBeCloseTo(circularOrbitOmega(r, a) * dL, 7);
      }
    }
  });

  it('radiative efficiency 1 − E_isco: 5.72 % (a = 0), 15.6 % (0.9), 32.1 % (0.998), → 42.3 % (a → 1)', () => {
    expect(radiativeEfficiency(0)).toBeCloseTo(1 - Math.sqrt(8 / 9), 12);
    expect(radiativeEfficiency(0.9)).toBeCloseTo(0.1558, 3);
    expect(radiativeEfficiency(0.998)).toBeCloseTo(0.3208, 3);
    // a = 1 exactly is 0/0 in E(r_isco); the limit 1 − 1/√3 is approached slowly, as (1 − a)^(1/3)
    expect(radiativeEfficiency(1 - 1e-12)).toBeCloseTo(1 - 1 / Math.sqrt(3), 2);
    // a retrograde disk is less efficient than a non-rotating one
    expect(radiativeEfficiency(-0.998)).toBeLessThan(radiativeEfficiency(0));
  });
});

describe('locally non-rotating observer', () => {
  /** Boyer–Lindquist metric components at (r, θ). */
  const metric = (r: number, mu: number, a: number) => {
    const sg = sigma(r, mu, a);
    const dl = delta(r, a);
    const s2 = 1 - mu * mu;
    const aa = (r * r + a * a) ** 2 - a * a * dl * s2;
    return { tt: -(1 - (2 * r) / sg), tphi: (-2 * a * r * s2) / sg, phiphi: (aa * s2) / sg };
  };

  it('α, ω and ϖ reproduce the metric: g_tφ = −ω g_φφ and g_tt = −α² + ω² g_φφ', () => {
    for (const a of SPINS) {
      for (const [r, mu] of [[3, 0], [3, 0.5], [10, 0.9], [40, 0.2], [600, 0.99]] as const) {
        const m = metric(r, mu, a);
        const z = zamoFrame(r, mu, a);
        expect(m.tphi, `g_tφ, a = ${a}, r = ${r}`).toBeCloseTo(-z.omega * m.phiphi, 10);
        expect(m.tt).toBeCloseTo(-z.alpha * z.alpha + z.omega * z.omega * m.phiphi, 10);
        expect(z.varpi * z.varpi).toBeCloseTo(m.phiphi, 10);
      }
    }
  });

  it('is the static observer when a = 0 (ω = 0, α = √(1 − 2/r), ϖ = r sin θ)', () => {
    const z = zamoFrame(12, 0.3, 0);
    expect(z.omega).toBe(0);
    expect(z.alpha).toBeCloseTo(Math.sqrt(1 - 2 / 12), 14);
    expect(z.varpi).toBeCloseTo(12 * Math.sqrt(1 - 0.09), 12);
  });

  it('frame dragging falls off as 2a/r³ far away', () => {
    expect(zamoFrame(500, 0, 0.9).omega * 500 ** 3).toBeCloseTo(2 * 0.9, 2);
  });
});

describe('the separated null-geodesic equations', () => {
  /** Inverse Boyer–Lindquist metric. */
  const inverse = (r: number, mu: number, a: number) => {
    const sg = sigma(r, mu, a);
    const dl = delta(r, a);
    const s2 = 1 - mu * mu;
    const aa = (r * r + a * a) ** 2 - a * a * dl * s2;
    return {
      rr: dl / sg,
      thth: 1 / sg,
      tt: -aa / (sg * dl),
      tphi: (-2 * a * r) / (sg * dl),
      phiphi: (dl - a * a * s2) / (sg * dl * s2),
    };
  };

  it('R(r) and Θ(μ) make the four-momentum null: g^μν p_μ p_ν = 0 with p_t = −1, p_φ = λ (checked against the full inverse metric)', () => {
    for (const a of [0, 0.5, 0.9, -0.7, 0.998]) {
      for (const [r, mu, lambda, eta] of [
        [30, 0.4, 2.5, 20],
        [12, -0.7, -3, 40],
        [8, 0.1, 5.5, 3],
        [60, 0.95, 0.4, 70],
      ] as const) {
        const R = radialPotential(r, a, lambda, eta);
        const Th = polarPotential(mu, a, lambda, eta);
        // dr/dσ = √R, so p_r = Σ (dr/dλ)/Δ·… in Mino time: p_r = √R / Δ and p_θ² = Θ(θ) = Θμ / sin²θ
        const inv = inverse(r, mu, a);
        const pr2 = R / delta(r, a) ** 2;
        const pth2 = Th / (1 - mu * mu);
        const h = inv.tt + 2 * inv.tphi * -lambda + inv.phiphi * lambda * lambda + inv.rr * pr2 + inv.thth * pth2;
        // (p_t = −1, so g^tφ p_t p_φ ×2 = −2 λ g^tφ and g^tt p_t² = g^tt)
        expect(h, `a = ${a}, r = ${r}`).toBeCloseTo(0, 6);
      }
    }
  });

  it('accelerations are the derivatives of the potentials (central differences)', () => {
    const a = 0.7;
    const lambda = 1.9;
    const eta = 14;
    for (const r of [1.5, 3, 7, 25]) {
      const h = 1e-5 * r;
      const num = (radialPotential(r + h, a, lambda, eta) - radialPotential(r - h, a, lambda, eta)) / (2 * h);
      expect(radialAcceleration(r, a, lambda, eta)).toBeCloseTo(num / 2, 4);
    }
    for (const mu of [-0.8, 0.1, 0.6]) {
      const h = 1e-6;
      const num = (polarPotential(mu + h, a, lambda, eta) - polarPotential(mu - h, a, lambda, eta)) / (2 * h);
      expect(polarAcceleration(mu, a, lambda, eta)).toBeCloseTo(num / 2, 6);
    }
  });

  it('the u = 1/r form is the same motion: P(u) = R(r)/r⁴ and its acceleration is the derivative of P; at a = 0 it is the Binet equation', () => {
    for (const a of [0, 0.6, -0.9, 0.998]) {
      for (const [lambda, eta] of [[2.2, 31], [-4, 12], [0.3, 55]] as const) {
        for (const r of [1.4, 2.5, 6, 40, 500]) {
          const u = 1 / r;
          expect(inverseRadialPotential(u, a, lambda, eta)).toBeCloseTo(radialPotential(r, a, lambda, eta) / r ** 4, 9);
          const h = 1e-6 * u;
          const num = (inverseRadialPotential(u + h, a, lambda, eta) - inverseRadialPotential(u - h, a, lambda, eta)) / (2 * h);
          expect(inverseRadialAcceleration(u, a, lambda, eta)).toBeCloseTo(num / 2, 5);
        }
      }
    }
    // Binet: u'' = b²(−u + 3u²), with b² = η + λ²
    const b2 = 2.2 * 2.2 + 31;
    expect(inverseRadialAcceleration(0.2, 0, 2.2, 31)).toBeCloseTo(b2 * (-0.2 + 3 * 0.04), 12);
  });

  it('reduce to the Schwarzschild equations at a = 0: R = r⁴ − b² r (r − 2), Θμ = (1 − μ²) b² − λ²', () => {
    const lambda = 2.2;
    const eta = 31;
    const b2 = lambda * lambda + eta;
    for (const r of [2.5, 4, 9]) expect(radialPotential(r, 0, lambda, eta)).toBeCloseTo(r ** 4 - b2 * r * (r - 2), 10);
    for (const mu of [-0.5, 0, 0.7]) expect(polarPotential(mu, 0, lambda, eta)).toBeCloseTo(eta - (eta + lambda * lambda) * mu * mu, 12);
    expect(azimuthRate(5, 0.3, 0, lambda)).toBeCloseTo(lambda / (1 - 0.09), 12);
  });

  it('Bardeen\u2019s spherical photon orbits are double roots of R (R = R′ = 0) and the equatorial ones have η = 0', () => {
    for (const a of [0.3, 0.7, 0.9, -0.6, 0.998]) {
      const lo = photonOrbitRadius(a);
      const hi = counterRotatingPhotonOrbitRadius(a);
      for (let i = 0; i <= 8; i++) {
        const rp = lo + ((hi - lo) * i) / 8;
        const c = sphericalPhotonOrbitConstants(rp, a);
        expect(c).not.toBeNull();
        const { lambda, eta } = c!;
        // scale-free test: R and R′ are small compared with the size of their largest term
        const scale = rp ** 4;
        expect(Math.abs(radialPotential(rp, a, lambda, eta)) / scale, `R, a = ${a}, rp = ${rp}`).toBeLessThan(1e-9);
        expect(Math.abs(radialAcceleration(rp, a, lambda, eta)) / (rp ** 3), `R′, a = ${a}, rp = ${rp}`).toBeLessThan(1e-9);
        if (i === 0 || i === 8) expect(Math.abs(eta)).toBeLessThan(1e-6);
      }
    }
  });

  it('Schwarzschild limit of the shadow edge: λ² + η → 27 (b_c² = 27)', () => {
    const c = sphericalPhotonOrbitConstants(3, 1e-4)!;
    // a → 0 limit evaluated from the general formula at tiny spin: λ² + η = 27 up to O(a)
    expect(c.lambda * c.lambda + c.eta).toBeCloseTo(27, 1);
    expect(sphericalPhotonOrbitConstants(3, 0)).toEqual({ lambda: 0, eta: 27 });
  });
});

describe('spin range', () => {
  it('clampSpin keeps |a| ≤ 0.998 and rejects non-finite input', () => {
    expect(SPIN_LIMIT).toBe(0.998);
    expect(clampSpin(2)).toBe(0.998);
    expect(clampSpin(-5)).toBe(-0.998);
    expect(clampSpin(0.3)).toBe(0.3);
    expect(clampSpin(Number.NaN)).toBe(0);
  });
});
