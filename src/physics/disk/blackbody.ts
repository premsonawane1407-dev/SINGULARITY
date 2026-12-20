/**
 * Colour of a thermal (blackbody) spectrum — the physics behind the "Blackbody" disk colour scheme.
 *
 * A thin, optically thick accretion disk radiates locally as a blackbody, so the colour of each patch
 * is the colour of a Planck spectrum at the temperature the observer measures there (T ∝ g · T_local).
 * Pipeline, all in float64 on the CPU:
 *
 *   Planck spectrum  →  CIE 1931 colour-matching functions  →  XYZ  →  linear sRGB (D65)  →  max channel = 1
 *
 * Normalising to the largest channel keeps only the *chromaticity*; brightness is handled separately
 * by the renderer (bolometric surface brightness ∝ T⁴). Colours outside the sRGB gamut (very cool
 * blackbodies are redder than sRGB can show) are clipped to the gamut edge.
 *
 * Colour-matching functions: the multi-lobe piecewise-Gaussian fit of Wyman, Sloan & Shirley (2013),
 * "Simple Analytic Approximations to the CIE XYZ Color Matching Functions" — accurate to about 1 %,
 * which is far below what a screen can show.
 */

/** Second radiation constant c₂ = h c / k_B, metre-kelvin. */
export const SECOND_RADIATION_CONSTANT = 1.438776877e-2;
/** Wien displacement constant b, metre-kelvin: λ_max · T = b. */
export const WIEN_CONSTANT = 2.897771955e-3;

/** Planck's law up to a constant factor: spectral radiance ∝ λ⁻⁵ / (e^{c₂/λT} − 1). λ in metres, T in kelvin. */
export function planckRelative(lambdaMeters: number, kelvin: number): number {
  return 1 / (lambdaMeters ** 5 * Math.expm1(SECOND_RADIATION_CONSTANT / (lambdaMeters * kelvin)));
}

/** Peak wavelength of the Planck spectrum (Wien's law), metres. */
export function wienPeakWavelength(kelvin: number): number {
  return WIEN_CONSTANT / kelvin;
}

function lobe(lambda: number, mu: number, sigmaLow: number, sigmaHigh: number): number {
  const t = (lambda - mu) / (lambda < mu ? sigmaLow : sigmaHigh);
  return Math.exp(-0.5 * t * t);
}

/** CIE 1931 2° colour-matching functions x̄, ȳ, z̄ at a wavelength in nanometres (analytic fit). */
export function cieMatchingFunctions(nm: number): { x: number; y: number; z: number } {
  return {
    x: 1.056 * lobe(nm, 599.8, 37.9, 31.0) + 0.362 * lobe(nm, 442.0, 16.0, 26.7) - 0.065 * lobe(nm, 501.1, 20.4, 26.2),
    y: 0.821 * lobe(nm, 568.8, 46.9, 40.5) + 0.286 * lobe(nm, 530.9, 16.3, 31.1),
    z: 1.217 * lobe(nm, 437.0, 11.8, 36.0) + 0.681 * lobe(nm, 459.0, 26.0, 13.8),
  };
}

const VISIBLE_MIN_NM = 360;
const VISIBLE_MAX_NM = 830;

/** CIE XYZ tristimulus values of a blackbody at `kelvin` (arbitrary overall scale). 1 nm integration step. */
export function blackbodyXYZ(kelvin: number): { X: number; Y: number; Z: number } {
  let X = 0;
  let Y = 0;
  let Z = 0;
  for (let nm = VISIBLE_MIN_NM; nm <= VISIBLE_MAX_NM; nm++) {
    const power = planckRelative(nm * 1e-9, kelvin);
    const cmf = cieMatchingFunctions(nm);
    X += power * cmf.x;
    Y += power * cmf.y;
    Z += power * cmf.z;
  }
  return { X, Y, Z };
}

/** CIE 1931 (x, y) chromaticity of a blackbody — the Planckian locus. */
export function blackbodyChromaticity(kelvin: number): { x: number; y: number } {
  const { X, Y, Z } = blackbodyXYZ(kelvin);
  const sum = X + Y + Z;
  return { x: X / sum, y: Y / sum };
}

/** XYZ → linear-light sRGB (Rec. 709 primaries, D65 white). */
export function xyzToLinearSrgb(X: number, Y: number, Z: number): [number, number, number] {
  return [
    3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z,
    -0.969266 * X + 1.8760108 * Y + 0.041556 * Z,
    0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z,
  ];
}

/**
 * Linear-light sRGB colour of a blackbody at `kelvin`, scaled so its largest channel is 1.
 * Negative (out-of-gamut) channels are clipped to 0 before scaling.
 */
export function blackbodyLinearRgb(kelvin: number): [number, number, number] {
  const { X, Y, Z } = blackbodyXYZ(kelvin);
  const [r, g, b] = xyzToLinearSrgb(X, Y, Z).map((c) => Math.max(c, 0)) as [number, number, number];
  const peak = Math.max(r, g, b, 1e-30);
  return [r / peak, g / peak, b / peak];
}
