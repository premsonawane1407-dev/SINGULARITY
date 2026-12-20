import { blackbodyLinearRgb } from '../physics/disk/blackbody';

/**
 * Accretion-disk colour schemes. Each one answers a different question, and the interface says which:
 *
 *   emerald    the project's original look — artistic, not a physical spectrum.
 *   blackbody  physical colour: the Planck spectrum at the temperature the observer measures (T ∝ g · T_local).
 *   thermal    false colour: the Inferno map (perceptually uniform) applied to the observed temperature.
 *   radio      false colour: a black → red → gold → white map, in the style of published Event Horizon
 *              Telescope radio images (those are brightness maps, not what eyes would see).
 *   redshift   a map of the frequency-shift factor g itself: blue = blueshifted (gas moving toward us),
 *              red = redshifted (receding gas and gravitational redshift). Not damped by the Doppler slider.
 *
 * A scheme is a 16-stop colour ramp in linear-light sRGB plus the rule that turns a disk patch into the
 * ramp coordinate. The ramps are built here (float64, unit-tested) and uploaded to the shader as a
 * uniform array; the shader only interpolates. Nothing here touches three.js or the DOM.
 */

export const COLOR_SCHEME_IDS = ['emerald', 'blackbody', 'thermal', 'radio', 'redshift'] as const;
export type ColorSchemeId = (typeof COLOR_SCHEME_IDS)[number];
export const DEFAULT_COLOR_SCHEME: ColorSchemeId = 'emerald';

export function isColorSchemeId(value: unknown): value is ColorSchemeId {
  return typeof value === 'string' && (COLOR_SCHEME_IDS as readonly string[]).includes(value);
}

/** How honest the colours are, shown next to the selector. */
export type SchemeKind = 'artistic' | 'physical colour' | 'false colour' | 'data map';

export type Rgb = [number, number, number];

export const RAMP_STOPS = 16;

/** Observed temperature at relative temperature t = 1, in the Blackbody scheme (the slider scales around it). */
export const BLACKBODY_PEAK_KELVIN = 6000;
/** The Blackbody ramp covers these temperatures (log-spaced). Cooler is clamped to the first stop, hotter to the last. */
export const BLACKBODY_RANGE_KELVIN: readonly [number, number] = [1000, 40000];

export interface ColorScheme {
  id: ColorSchemeId;
  /** Short name for the selector chip. */
  label: string;
  kind: SchemeKind;
  /** One or two sentences: what the colours mean. Shown in the Colour tab. */
  about: string;
  /** Integer the shader switches on (0 = built-in emerald ramp). */
  mode: 0 | 1 | 2 | 3 | 4;
  /** Value of the ramp coordinate at the first and last stop (the shader maps its own quantity into this). */
  range: readonly [number, number];
  /** Legend captions under the gradient. */
  legend: readonly [string, string];
  /** The 16 ramp colours, linear-light sRGB. */
  stops: () => Rgb[];
}

// ── colour helpers ───────────────────────────────────────────────────────────────────────────────

export function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function linearToSrgb(c: number): number {
  const v = Math.min(Math.max(c, 0), 1);
  return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
}

/** '#rrggbb' → sRGB components in [0, 1]. */
export function hexToSrgb(hex: string): Rgb {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** Piecewise-linear interpolation (in sRGB, i.e. perceptually) through evenly spaced anchors; u in [0, 1]. */
function interpolate(anchors: readonly Rgb[], u: number): Rgb {
  const x = Math.min(Math.max(u, 0), 1) * (anchors.length - 1);
  const i = Math.min(Math.floor(x), anchors.length - 2);
  const f = x - i;
  const a = anchors[i]!;
  const b = anchors[i + 1]!;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

/** Sample a colour map given in sRGB at the 16 ramp positions and convert to linear light. */
function rampFrom(map: (u: number) => Rgb): Rgb[] {
  return Array.from({ length: RAMP_STOPS }, (_, i) => {
    const [r, g, b] = map(i / (RAMP_STOPS - 1));
    return [srgbToLinear(r), srgbToLinear(g), srgbToLinear(b)] as Rgb;
  });
}

// ── the maps ─────────────────────────────────────────────────────────────────────────────────────

/** Inferno (van der Walt & Smith's perceptually uniform map), 11 anchor colours at 0, 0.1, … 1. */
const INFERNO: readonly Rgb[] = [
  '#000004', '#160b39', '#420a68', '#6a176e', '#932667', '#bc3754', '#dd513a', '#f37819', '#fca50a', '#f6d746', '#fcffa4',
].map(hexToSrgb);

/** Black → red → orange → yellow → white, linear in sRGB (the classic "hot metal" ramp). */
function hotMetal(u: number): Rgb {
  return [Math.min(2 * u, 1), Math.min(Math.max(2 * u - 0.5, 0), 1), Math.min(Math.max(2 * u - 1, 0), 1)];
}

/** Blue → grey → red diverging map after Moreland's cool–warm map; grey (neutral) in the middle. */
const COOL_WARM: readonly Rgb[] = ['#3b4cc0', '#dddddd', '#b40426'].map(hexToSrgb);

/** The built-in emerald ramp lives in the shader; these stops only feed the legend. Same five colours. */
const EMERALD_LEGEND: readonly Rgb[] = [
  [0.01, 0.14, 0.085],
  [0.035, 0.44, 0.3],
  [0.17, 0.78, 0.57],
  [0.64, 1.0, 0.86],
  [1.0, 1.0, 0.98],
].map(([r, g, b]) => [linearToSrgb(r!), linearToSrgb(g!), linearToSrgb(b!)] as Rgb);

export const COLOR_SCHEMES: Readonly<Record<ColorSchemeId, ColorScheme>> = {
  emerald: {
    id: 'emerald',
    label: 'Emerald',
    kind: 'artistic',
    about: 'The original look: dark emerald through mint to white as the gas gets hotter. A designed transfer function, not a spectrum.',
    mode: 0,
    range: [0, 1.4],
    legend: ['cooler', 'hotter'],
    stops: () => rampFrom((u) => interpolate(EMERALD_LEGEND, u)),
  },
  blackbody: {
    id: 'blackbody',
    label: 'Blackbody',
    kind: 'physical colour',
    about:
      'The colour of a thermal spectrum at the temperature the observer measures: local temperature × frequency shift g. Hot gas is blue-white, cool gas orange-red. Real disks are far hotter (10⁵–10⁷ K) and would look blue-white; the scale here is a visualisation choice.',
    mode: 1,
    range: [Math.log(BLACKBODY_RANGE_KELVIN[0]), Math.log(BLACKBODY_RANGE_KELVIN[1])],
    legend: [`${BLACKBODY_RANGE_KELVIN[0].toLocaleString('en-US').replace(',', ' ')} K`, `${BLACKBODY_RANGE_KELVIN[1].toLocaleString('en-US').replace(',', ' ')} K`],
    stops: () =>
      Array.from({ length: RAMP_STOPS }, (_, i) => {
        const [lo, hi] = [Math.log(BLACKBODY_RANGE_KELVIN[0]), Math.log(BLACKBODY_RANGE_KELVIN[1])];
        return blackbodyLinearRgb(Math.exp(lo + ((hi - lo) * i) / (RAMP_STOPS - 1)));
      }),
  },
  thermal: {
    id: 'thermal',
    label: 'Thermal',
    kind: 'false colour',
    about: 'False colour: the Inferno map (perceptually uniform, colour-blind friendly) applied to the observed temperature. Black is cold, pale yellow is hottest.',
    mode: 2,
    range: [0, 1.25],
    legend: ['cooler', 'hotter'],
    stops: () => rampFrom((u) => interpolate(INFERNO, u)),
  },
  radio: {
    id: 'radio',
    label: 'Radio',
    kind: 'false colour',
    about: 'False colour in the style of published Event Horizon Telescope radio images: brightness drawn as red-gold glow. Those images are maps of radio intensity, not what eyes would see.',
    mode: 3,
    range: [0, 1.25],
    legend: ['dim', 'bright'],
    stops: () => rampFrom(hotMetal),
  },
  redshift: {
    id: 'redshift',
    label: 'Redshift',
    kind: 'data map',
    about:
      'A map of the frequency-shift factor g itself, not of temperature: blue where light is blueshifted (gas moving toward you), red where it is redshifted (receding gas and gravitational redshift), grey where g = 1. Not damped by the Doppler slider.',
    mode: 4,
    // ramp coordinate = log₂ g, reversed so blueshift (g > 1) is on the blue end
    range: [1, -1],
    legend: ['g = 2 (blueshift)', 'g = ½ (redshift)'],
    stops: () => rampFrom((u) => interpolate(COOL_WARM, u)),
  },
};

export function colorSchemeList(): ColorScheme[] {
  return COLOR_SCHEME_IDS.map((id) => COLOR_SCHEMES[id]);
}

/** CSS gradient of a scheme's ramp, for the legend bar. */
export function legendGradient(id: ColorSchemeId): string {
  const stops = COLOR_SCHEMES[id].stops();
  const css = stops.map(([r, g, b], i) => {
    const [R, G, B] = [r, g, b].map((c) => Math.round(255 * linearToSrgb(c)));
    return `rgb(${R}, ${G}, ${B}) ${((100 * i) / (stops.length - 1)).toFixed(1)}%`;
  });
  return `linear-gradient(90deg, ${css.join(', ')})`;
}
