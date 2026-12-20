// THE SINGULARITY — black-hole fragment shader.
//
// PHYSICS MODE: SCHWARZSCHILD · GEODESIC (spin 0) or KERR · GEODESIC (spin ≠ 0)  (uLensing = 1)   or   FLAT (uLensing = 0)
//
// Every pixel builds a view ray for a locally non-rotating observer (ZAMO; a static observer when the hole does not
// spin) at the camera position and follows it backwards through Kerr spacetime (M = 1, black hole at the origin,
// spin axis +Y, uSpin = a/M; a = 0 is Schwarzschild).
//
//   * Kerr geodesics are not planar. Carter's constants of motion (λ = L_z/E and η) separate the equations, and the
//     ray is integrated with RK4 in "Mino time" in the variables u = 1/r and μ = cos θ (no singularity at infinity
//     or on the spin axis). For a = 0 this is exactly the Binet equation of Milestone 03. The same algorithm, with
//     the same constants, is the float64 reference in src/physics/geodesics/kerrRay.ts; the browser tests compare the
//     two ray by ray, and the CPU tracer is in turn checked against an independent Hamiltonian integrator and
//     Bardeen's analytic shadow curve.
//   * The ray crosses the equatorial plane where μ changes sign; the crossing (radius, azimuth, local direction) is
//     found by cubic Hermite interpolation inside the step. Each crossing inside the annulus [r_in, r_out] samples
//     the thin accretion disk.
//   * Rays that fall to r₊ + 0.02 are captured (black). Rays that leave r = 200 look up the background sky in
//     their *exit* direction — this is the gravitational lensing.
//   * Rays that wind so many times that the step budget runs out are left black. They belong to the
//     higher-order photon-ring images, which are far thinner than a pixel.
//
// uLensing = 0 draws the same scene with straight rays through flat space (the Milestone 01 picture
// plus a flat disk): it exists so the effect of curved spacetime can be switched on and off.
//
// What is physics and what is not: ray paths, capture, the shadow, the frequency shift g and the
// T(r) profile (Page–Thorne thin disk for the chosen spin) follow the equations in docs/PHYSICS_SPECIFICATION.md.
// The turbulent streaks and the emerald colour ramp are artistic. Doppler beaming can be damped
// (uDoppler < 1) for legibility and is then NOT physical; the UI says so.
//
// Injected #defines (src/rendering/materials/BlackHoleMaterial.ts, from KERR_RAY_SETTINGS):
//   ANGLE_STEP, RADIAL_FRACTION, POLE_APPROACH, AZIMUTH_STEP, U_EXIT, HORIZON_MARGIN, RADIAL_FLOOR, FLOOR_MU, FLOOR_LAMBDA, FLOOR_SPEED,
//   WINDING_SUPERSAMPLE, DISK_PEAK, MAX_STEPS, HOT_SPOT_COUNT, FLUX_N, SHADOW_N

uniform vec2  uResolution;   // drawing-buffer size, pixels
uniform vec3  uCamPos;       // camera position (M units)
uniform vec3  uRight;
uniform vec3  uUp;
uniform vec3  uForward;      // unit vector camera → black hole
uniform float uTanHalfFov;   // tan(fovY / 2)
uniform vec2  uShift;        // NDC position of the black hole centre (pan)
uniform float uShadowAngle;  // flat mode: angular radius of the black sphere; lensed mode: mean shadow radius (unused)
uniform float uSpin;         // black-hole spin a/M, −0.998 … 0.998 (positive = the disk turns with the hole)
uniform vec4 uShadowTab[SHADOW_N / 4];   // shadow edge: angular radius at SHADOW_N picture-plane angles ψ = −π … π (Bardeen)
uniform float uStarfield;    // 1 = draw background sky
uniform float uDebugMode;    // 0 normal · 1 flat grey sky · 2 encode deflection · 3 encode first disk radius · 4 encode disk flux at the first hit · 5 encode its azimuth
uniform float uLensing;      // 1 = integrate geodesics · 0 = straight rays
uniform float uDisk;         // 1 = draw the accretion disk
uniform float uMaxSteps;     // integration step budget (quality preset)
uniform vec2  uDiskRadii;    // inner, outer radius (M)
uniform float uDiskTemp;     // colour-temperature scale
uniform float uDiskBright;   // intensity scale
uniform float uDoppler;      // exponent applied to g (1 = physical)
uniform float uDiskSpin;     // visual rotation speed (not physical time)
uniform float uProfile;      // 0 = relativistic (Novikov–Thorne) flux table, 1 = Newtonian-limit formula
uniform float uProfileGain;   // keeps both profiles at equal integrated brightness
uniform float uTurbulence;   // strength of the plasma turbulence, 1 = default
uniform float uImageSel;     // 0 all images, 1 direct (n = 0), 2 secondary (n = 1), 3 ring (n >= 2)
uniform vec4 uFluxTab[(FLUX_N + 3) / 4];   // ln q table, q = F / (F_max (r - r_isco)^2) at r = r_isco + (r_max - r_isco) (i/(N-1))^2
uniform float uSpotsOn;      // 1 = draw the orbiting hot spots
uniform float uSpotBoost;    // fractional temperature increase at a spot's centre
uniform vec4 uSpots[HOT_SPOT_COUNT];   // radius, azimuth at t = 0, arc sigma, radial sigma (M, radians)
uniform float uTime;         // simulation seconds
uniform float uOverlayRings;    // 1 = amber radius rings on the disk plane
uniform float uOverlayCritical; // 1 = analytic critical curve (shadow edge)
uniform float uColorMode;       // 0 emerald (artistic) · 1 blackbody · 2 thermal · 3 radio · 4 redshift map
uniform vec3  uRamp[16];        // 16 linear-sRGB stops of the selected scheme (modes 1–4)
uniform vec2  uRampRange;       // ramp coordinate at the first and last stop
uniform float uPeakKelvin;      // blackbody: observed temperature at relative temperature 1
uniform highp sampler3D uVolume; // experiment volume: premultiplied emission colour (rgb) and extinction density (a), see src/rendering/experimentVolume.ts
uniform float uVolOn;           // 1 = sample the volume along the rays (an experiment is running), 0 = skip it entirely
uniform float uVolHalf;         // half-edge of the volume box (M)
uniform float uVolVoxel;        // edge of one voxel (M)
uniform float uVolGain;         // emission brightness of the markers
uniform float uPilot;           // 1 = first-person pilot (Milestone 08): the picture is the one a ship moving with uBeta sees, 0 = the ZAMO at the camera
uniform vec3  uBeta;            // pilot's velocity relative to the ZAMO at the camera (scene axes, |β| < 1)
uniform vec3  uLookRight;       // pilot's view basis (scene axes); the pilot's axes are the ZAMO's boosted along β
uniform vec3  uLookUp;
uniform vec3  uLookForward;

in vec2 vNdc;
layout(location = 0) out highp vec4 outColor;

const float PI = 3.14159265359;

#include <sg_noise>
#include <sg_starfield>

// ── Accretion disk ───────────────────────────────────────────────────────────────────────────────

// Colour of the disk as a function of the observed colour temperature relative to the disk's peak
// (1 = peak). Emerald → teal → pale mint → white. Artistic transfer function, not a blackbody.
vec3 diskRamp(float t) {
  t = max(t, 0.0);
  vec3 c1 = vec3(0.010, 0.140, 0.085);
  vec3 c2 = vec3(0.035, 0.440, 0.300);
  vec3 c3 = vec3(0.170, 0.780, 0.570);
  vec3 c4 = vec3(0.640, 1.000, 0.860);
  vec3 c5 = vec3(1.000, 1.000, 0.980);
  vec3 c = mix(vec3(0.0), c1, smoothstep(0.0, 0.25, t));
  c = mix(c, c2, smoothstep(0.25, 0.50, t));
  c = mix(c, c3, smoothstep(0.50, 0.75, t));
  c = mix(c, c4, smoothstep(0.75, 1.00, t));
  c = mix(c, c5, smoothstep(1.00, 1.40, t));
  return c;
}

// Relativistic thin-disk flux F(r)/F_max from the table built on the CPU (physics/disk/kerrDisk.ts) for the current spin.
// The table holds ln q with q = F / (F_max (r - r_isco)^2) at nodes uniform in sqrt(r - r_isco); F vanishes
// quadratically at the ISCO, and the nodes crowd in next to it where q changes fastest.
float fluxRel(float r) {
  float span = FLUX_RMAX - uDiskRadii.x;
  float x = clamp(r - uDiskRadii.x, 0.0, span);
  float s = clamp(sqrt(x / span) * (float(FLUX_N) - 1.0), 0.0, float(FLUX_N) - 1.0001);
  int i = int(s);
  float f = s - float(i);
  int j = i + 1;
  float a = uFluxTab[i >> 2][i & 3];
  float b = uFluxTab[j >> 2][j & 3];
  return exp(mix(a, b, f)) * x * x;
}

// Plasma turbulence: streaks that are long along the orbit and thin across it, sheared by the Keplerian
// rotation (inner gas laps the outer gas). Shear alone winds any pattern into ever tighter rings, which is
// why the disk used to turn into smooth rings after a minute. Real turbulence is short-lived, so each
// realisation lives for TURB_LIFE spin-seconds and is cross-faded with the next one: two layers half a life
// apart, with triangle weights that always sum to 1 (a new layer enters at weight 0). Seam-free because the
// azimuth enters through cos/sin. `footprint` is the radial size (M) of one pixel on the disk; each noise
// octave fades to its mean once a pixel covers it (a cheap texture LOD).
//
// The disk turns about +Y, which carries +X toward -Z: the azimuth atan(z, x) of a gas parcel DEcreases with
// time, so features are advected with "az + omega t" (the sense under which g makes the approaching side blue).
const float TURB_LIFE = 120.0;
const float TURB_MEAN = 0.80;   // mean of the texture below, so brightness is unchanged on average

float turbulenceLayer(float r, float az, float footprint, float age, float seed) {
  float omega = 1.0 / (pow(r, 1.5) + uSpin);   // Kerr circular orbit: Ω = 1/(r^(3/2) + a)
  float adv = az + omega * age;
  vec3 coarse = vec3(cos(adv) * 2.4, sin(adv) * 2.4, r * 0.95 + seed);
  vec3 fine = vec3(cos(adv + 1.7) * 1.1, sin(adv + 1.7) * 1.1, r * 3.4 + 3.1 + seed * 1.7);
  float n1 = mix(0.5, fbm3(coarse), 1.0 - smoothstep(0.35, 1.1, footprint));
  float n2 = mix(0.5, valueNoise3(fine), 1.0 - smoothstep(0.10, 0.40, footprint));
  return mix(0.30, 1.35, n1) * mix(0.72, 1.22, n2);
}

float diskTexture(float r, float az, float footprint) {
  float tau = uTime * uDiskSpin / TURB_LIFE;
  float sum = 0.0;
  float norm = 0.0;
  // Two layers half a life apart. ONE call site inside a loop: the GPU compiler would otherwise duplicate the
  // noise code, and shader start-up time grows with it (see docs/TESTING.md lesson 0b).
  for (int L = 0; L < 2; L++) {
    float t = tau + 0.5 * float(L);
    float k = floor(t);
    float f = t - k;
    float w = 1.0 - abs(2.0 * f - 1.0);          // 0 when the layer is born, 1 in mid-life, 0 when it dies
    float v = turbulenceLayer(r, az, footprint, f * TURB_LIFE, 13.7 * mod(2.0 * k + float(L), 997.0));
    sum += w * (v - TURB_MEAN);
    norm += w * w;
  }
  float mixed = TURB_MEAN + sum * inversesqrt(norm);   // variance-preserving blend (the weights sum to 1)
  return max(TURB_MEAN + uTurbulence * (mixed - TURB_MEAN), 0.04);
}

// Orbiting hot spots: Gaussian patches, each on a circular orbit at its own Keplerian rate (inner ones lap
// outer ones), moving in the disk's sense of rotation. CPU twin: physics/disk/hotSpots.ts.
float hotSpotField(float r, float az) {
  float sum = 0.0;
  for (int i = 0; i < HOT_SPOT_COUNT; i++) {
    vec4 s = uSpots[i];
    float centre = s.y - uTime * uDiskSpin / (pow(s.x, 1.5) + uSpin);
    float d = az - centre;
    d -= 6.283185307 * floor((d + 3.141592654) / 6.283185307);   // wrap to [-pi, pi)
    float arc = d * s.x / s.z;
    float rad = (r - s.x) / s.w;
    sum += exp(-0.5 * (arc * arc + rad * rad));
  }
  return sum;
}

// Piecewise-linear lookup in the selected scheme's 16-stop ramp; s is the scheme's own coordinate
// (ln T for blackbody, relative temperature for thermal/radio, log2 g for the redshift map).
vec3 rampLookup(float s) {
  float u = clamp((s - uRampRange.x) / (uRampRange.y - uRampRange.x), 0.0, 1.0) * 15.0;
  int i = int(min(floor(u), 14.0));
  return mix(uRamp[i], uRamp[i + 1], u - float(i));
}

// Radiance and opacity of the disk at radius r, disk azimuth az, with frequency-shift factor g.
vec4 diskShade(float r, float az, float g, float footprint) {
  float tHat;                                       // temperature relative to its peak, in [0, 1]
  if (uProfile < 0.5) {
    tHat = pow(max(fluxRel(r), 0.0), 0.25);         // relativistic: T = (F / F_max)^(1/4)
  } else {
    float x = r / uDiskRadii.x;
    tHat = pow(x, -0.75) * pow(max(1.0 - inversesqrt(x), 0.0), 0.25) / DISK_PEAK;   // Newtonian limit
  }
  float geff = pow(max(g, 1e-3), uDoppler);         // damped or physical frequency shift
  if (uSpotsOn > 0.5) tHat *= 1.0 + uSpotBoost * min(hotSpotField(r, az), 1.2);   // hot patches are warmer than the gas around them
  float tObs = tHat * uDiskTemp * geff;             // observed colour temperature (relative)
  float t2 = tObs * tObs;
  float intensity = t2 * t2 * uProfileGain;         // bolometric surface brightness ∝ (g T)⁴
  // Hue from the selected scheme; brightness stays the bolometric (g T)^4 for the physical schemes, while the
  // false-colour maps carry their value in the colour and only need enough level to read.
  vec3 hue;
  float level = intensity * 1.6;
  if (uColorMode < 0.5) {
    hue = diskRamp(tObs);                                           // emerald (artistic)
  } else if (uColorMode < 1.5) {
    hue = rampLookup(log(max(tObs * uPeakKelvin, 1.0)));            // blackbody at the observed temperature
  } else if (uColorMode < 3.5) {
    hue = rampLookup(tObs);                                         // thermal / radio: map of observed temperature
    float tc = clamp(tObs, 0.0, 1.4);
    level = 0.30 + 1.30 * tc * tc;
  } else {
    hue = rampLookup(log2(max(g, 1e-3)));                           // redshift map: g itself, undamped
  }
  vec3 colour = hue * level * uDiskBright * diskTexture(r, az, footprint);
  float fade = min(6.0, 0.35 * (uDiskRadii.y - uDiskRadii.x));
  float edge = smoothstep(uDiskRadii.x, uDiskRadii.x * 1.075, r) * (1.0 - smoothstep(uDiskRadii.y - fade, uDiskRadii.y, r));   // inner fade: 0.45 M at the ISCO of a = 0
  return vec4(colour, edge * 0.97);
}

// Overlay: thin amber contour lines of constant radius in the disk plane (every 5 M, and the ISCO edge).
// They are drawn where the ray meets the plane, so lensing bends them exactly like the disk; the line
// width follows the pixel footprint so it stays about one pixel wide.
vec3 ringOverlay(float r, float footprint) {
  if (uOverlayRings < 0.5) return vec3(0.0);
  float w = clamp(0.8 * footprint, 0.04, 0.25);
  float dGrid = abs(r - 5.0 * floor(r / 5.0 + 0.5));
  float lineGrid = (r >= 9.0) ? 1.0 - smoothstep(0.35 * w, w, dGrid) : 0.0;
  float lineIsco = 1.0 - smoothstep(0.35 * w, 1.6 * w, abs(r - uDiskRadii.x));
  return vec3(1.0, 0.70, 0.22) * (0.85 * lineGrid + 1.25 * lineIsco);
}

// ── Kerr geodesics ───────────────────────────────────────────────────────────────────────────────
//
// The ray state is (u, u', μ, μ', φ) with u = 1/r, μ = cos θ, ' = d/dσ (Mino time, dσ = dτ/Σ). Carter's separation gives
//     u'² = P(u) = 1 + (2c − K) u² + 2K u³ + (c² − a²K) u⁴            c = a² − aλ,  K = η + (λ − a)²
//     μ'² = η − (η + λ² − a²) μ² − a² μ⁴
//     φ'  = λ/(1 − μ²) − a + a (r² + a² − aλ)/Δ                       (the photon that really arrives; the traced ray goes backwards)
// and the second-order forms u'' = P'(u)/2, μ'' = Θμ'(μ)/2 are integrated (no square roots, no turning-point logic).
// CPU twin with the derivation and the tests: src/physics/geodesics/kerrRay.ts. Keep the two in sync.

float gA;        // spin a
float gLambda;   // L_z / E of the photon
float gC;        // a² − aλ
float gA1;       // u'' = u (gA1 + u (gA2 + u gA3))
float gA2;
float gA3;
float gE;        // η + λ² − a²   (μ'' = −μ (gE + 2a²μ²))

// sin²θ from (μ, μ'), without cancellation: the polar equation's first integral is μ'² = q (η + a²μ²) − λ²μ², so
//   q = (μ'² + λ²μ²) / (η + a²μ²).
// Next to the spin axis 1 − μ² is useless (μ rounds to 1, spacing 6e-8) and λ/q is a narrow spike there; with this q the
// spike is a Lorentzian whose integral across the axis is exactly π sign(λ). (The floor is only for stray RK stages.)
float gEta;      // Carter's η
float sin2Theta(float mu, float mud) {
  return (mud * mud + gLambda * gLambda * mu * mu) / max(gEta + gA * gA * mu * mu, 1e-30);
}

// (u'', μ'', φ' of the traced ray) at the state (u, μ, μ').
vec3 kerrRates(float u, float mu, float mud) {
  float q = sin2Theta(mu, mud);
  float u2 = u * u;
  float accU = u * (gA1 + u * (gA2 + u * gA3));
  float accMu = -mu * (gE + 2.0 * gA * gA * mu * mu);
  float rate = gLambda / max(q, FLOOR_MU) - gA + gA * (1.0 + gC * u2) / (1.0 - 2.0 * u + gA * gA * u2);
  return vec3(accU, accMu, -rate);
}

// Cubic Hermite interpolation on [0, 1] (end values y0, y1, slopes m0, m1 per unit s) and its slope.
float hermite(float y0, float m0, float y1, float m1, float s) {
  float s2 = s * s;
  float s3 = s2 * s;
  return (2.0 * s3 - 3.0 * s2 + 1.0) * y0 + (s3 - 2.0 * s2 + s) * m0 + (-2.0 * s3 + 3.0 * s2) * y1 + (s3 - s2) * m1;
}
float hermiteSlope(float y0, float m0, float y1, float m1, float s) {
  float s2 = s * s;
  return (6.0 * s2 - 6.0 * s) * y0 + (3.0 * s2 - 4.0 * s + 1.0) * m0 + (-6.0 * s2 + 6.0 * s) * y1 + (3.0 * s2 - 2.0 * s) * m1;
}

// Angular radius of the shadow in the picture-plane direction of `rayDir` (table from the CPU, KerrShadow.ts).
float shadowAngleAt(vec3 rayDir) {
  float psi = atan(dot(rayDir, uUp), dot(rayDir, uRight));
  float f = (psi + PI) * (float(SHADOW_N) / (2.0 * PI));
  float fl = floor(f);
  int i = int(fl) % SHADOW_N;
  int j = (i + 1) % SHADOW_N;
  return mix(uShadowTab[i >> 2][i & 3], uShadowTab[j >> 2][j & 3], f - fl);
}

// ── Experiment markers ───────────────────────────────────────────────────────────────────────────

// Scene position of Boyer–Lindquist (r, μ = cos θ, φ): the scene azimuth is −φ, the spin axis +Y.
vec3 scenePos(float r, float mu, float phi) {
  float sn = sqrt(max(1.0 - mu * mu, 0.0));
  float az = -phi;
  return r * vec3(sn * cos(az), mu, sn * sin(az));
}

// Emission–absorption through the experiment volume along the straight chord p0 → p1 (a short piece of a curved ray; the
// integrator's steps are small compared with the curvature wherever the box is). The markers are self-luminous and fairly
// opaque: radiance += transmit · colour · gain · α, transmit *= 1 − α with α = 1 − exp(−density · K · dl), K = 2 / voxel.
// Markers are a snapshot at one instant: no light-travel delay and no redshift (stated in the interface).
void volumeChord(vec3 p0, vec3 p1, inout vec3 rad, inout float transmit) {
  vec3 lo = min(p0, p1);
  vec3 hi = max(p0, p1);
  if (any(greaterThan(lo, vec3(uVolHalf))) || any(lessThan(hi, vec3(-uVolHalf)))) return;
  float len = distance(p0, p1);
  int n = int(clamp(ceil(len / (0.6 * uVolVoxel)), 1.0, 6.0));
  float dl = len / float(n);
  for (int k = 0; k < 6; k++) {
    if (k >= n) break;
    vec3 q = mix(p0, p1, (float(k) + 0.5) / float(n)) / (2.0 * uVolHalf) + 0.5;
    if (any(lessThan(q, vec3(0.0))) || any(greaterThan(q, vec3(1.0)))) continue;
    vec4 v = textureLod(uVolume, q, 0.0);
    if (v.a < 0.004) continue;
    float alpha = 1.0 - exp(-v.a * (2.0 / uVolVoxel) * dl);
    rad += transmit * (v.rgb / v.a) * uVolGain * alpha;
    transmit *= 1.0 - alpha;
  }
}

// Straight-ray version for the flat-space picture (lensing off): march the box from t0 to t1.
void volumeMarch(vec3 o, vec3 d, float t0, float t1, inout vec3 rad, inout float transmit) {
  vec3 inv = 1.0 / (abs(d) + 1e-9) * sign(d + 1e-12);
  vec3 ta = (-vec3(uVolHalf) - o) * inv;
  vec3 tb = (vec3(uVolHalf) - o) * inv;
  vec3 tmin = min(ta, tb);
  vec3 tmax = max(ta, tb);
  float tEnter = max(max(max(tmin.x, tmin.y), tmin.z), t0);
  float tExit = min(min(min(tmax.x, tmax.y), tmax.z), t1);
  if (tExit <= tEnter) return;
  float dt = max((tExit - tEnter) / 64.0, 0.5 * uVolVoxel);
  for (int k = 0; k < 96; k++) {
    float t = tEnter + (float(k) + 0.5) * dt;
    if (t >= tExit) break;
    volumeChord(o + d * (t - 0.5 * dt), o + d * (t + 0.5 * dt), rad, transmit);
  }
}

// ── Tracing one view ray ─────────────────────────────────────────────────────────────────────────

struct Trace {
  vec3 radiance;
  float status;       // 0 captured · 1 escaped · 2 unresolved (step budget) · 3 stopped at an opaque disk
  float deflection;   // angle between view direction and exit direction (escaped rays), radians
  float firstDiskR;   // radius of the first crossing inside the disk annulus, −1 if none
  float firstDiskAz;  // scene azimuth atan(z, x) of that crossing
  float firstDiskG;   // frequency-shift factor g there (debug mode 6 only), −1 if none
  float winding;      // angle swept on the sky sphere, Σ h √(η + λ²): large near the photon region
};

// The pilot's picture. rayShip is the direction in which the pilot looks (in the pilot's frame); the ZAMO at the same place sees the
// same photon coming from the direction aberrated by the boost, with the frequency ratio D = 1 / (γ (1 − β·n′)) between the two.
// (CPU twin and tests: src/physics/flight/observer.ts.) Pixels are smaller or larger in the ZAMO's sky by the same factor D.
float pilotD = 1.0;

Trace traceView(vec3 rayShip, float pixelAngleShip) {
  vec3 rayDir = rayShip;
  float pixelAngle = pixelAngleShip;
  pilotD = 1.0;
  if (uPilot > 0.5) {
    float b = length(uBeta);
    float gam = inversesqrt(max(1.0 - b * b, 1e-12));
    vec3 bh = uBeta / max(b, 1e-9);
    float np = dot(rayShip, bh);
    vec3 perp = rayShip - np * bh;
    float den = max(1.0 - b * np, 1e-9);
    rayDir = normalize(bh * ((np - b) / den) + perp / (gam * den));
    pilotD = 1.0 / (gam * den);
    pixelAngle = pixelAngleShip * pilotD;
  }
  // Angle between this ray and the direction to the black hole's centre (stable at small angles).
  float cosT = clamp(dot(rayDir, uForward), -1.0, 1.0);
  float theta = atan(length(cross(rayDir, uForward)), cosT);
  float tan2 = (1.0 - cosT * cosT) / max(cosT * cosT, 1e-4);
  float aa = 0.75 * pixelAngle / (1.0 + tan2);
  float shadowAngle = uLensing > 0.5 ? shadowAngleAt(rayDir) : uShadowAngle;
  float shadowMask = smoothstep(shadowAngle - aa, shadowAngle + aa, theta);

  float rin = uDiskRadii.x;
  float rout = uDiskRadii.y;
  float d = length(uCamPos);

  Trace tr;
  tr.radiance = vec3(0.0);
  tr.status = 2.0;
  tr.deflection = 0.0;
  tr.firstDiskR = -1.0;
  tr.firstDiskAz = 0.0;
  tr.firstDiskG = -1.0;
  tr.winding = 0.0;
  float transmit = 1.0;
  vec3 exitDir = rayDir;

  if (uLensing > 0.5) {
    // ── curved spacetime: Kerr geodesic from a locally non-rotating observer at the camera ───────
    float a = uSpin;
    float rPlus = 1.0 + sqrt(max(1.0 - a * a, 0.0));
    float uCapture = 1.0 / (rPlus + HORIZON_MARGIN);

    float mu0 = uCamPos.y / d;
    float rho = length(uCamPos.xz);
    float sinT = max(rho / d, 1e-6);
    float s2 = sinT * sinT;
    float sigma = d * d + a * a * mu0 * mu0;
    float delta = d * d - 2.0 * d + a * a;
    float bigA = (d * d + a * a) * (d * d + a * a) - a * a * delta * s2;
    float alpha = sqrt(sigma * delta / bigA);
    float omega = 2.0 * a * d / bigA;
    float varpi = sqrt(bigA * s2 / sigma);
    vec3 rHat = uCamPos / d;
    vec3 phiHat = rho > 1e-6 ? vec3(uCamPos.z, 0.0, -uCamPos.x) / rho : vec3(0.0, 0.0, -1.0);
    vec3 thHat = cross(phiHat, rHat);
    float dr = dot(rayDir, rHat);
    float dth = dot(rayDir, thHat);
    float dph = dot(rayDir, phiHat);
    float eLoc = 1.0 / (alpha - omega * varpi * dph);
    float lambda = -varpi * dph * eLoc;
    // never exactly 0: a ray in the plane of the spin axis and the camera must still swing round by π as it passes the axis
    lambda = abs(lambda) < FLOOR_LAMBDA ? (lambda < 0.0 ? -FLOOR_LAMBDA : FLOOR_LAMBDA) : lambda;
    float pTheta = -sqrt(sigma) * eLoc * dth;
    float eta = pTheta * pTheta + mu0 * mu0 * (lambda * lambda / s2 - a * a);
    float obsFactor = pilotD * (1.0 - omega * lambda) / alpha; // frequency factor of the observer (ZAMO × the pilot's Doppler factor), see the g of the disk below

    gA = a;
    gLambda = lambda;
    gC = a * a - a * lambda;
    float kk = eta + (lambda - a) * (lambda - a);
    gA1 = 2.0 * gC - kk;
    gA2 = 3.0 * kk;
    gA3 = 2.0 * (gC * gC - a * a * kk);
    gE = eta + lambda * lambda - a * a;
    gEta = eta;

    float bEff = sqrt(max(eta, 0.0) + lambda * lambda);
    float hAngle = ANGLE_STEP / max(bEff, 1e-3);

    float u = 1.0 / d;
    float ud = -sqrt(delta * sigma) * eLoc * dr * u * u;      // du/dσ = −ṙ/r²
    float mu = mu0;
    float mud = -sinT * sqrt(sigma) * eLoc * dth;
    float phi = -atan(uCamPos.z, uCamPos.x);

    // previous state, kept for the plane-crossing interpolation (done at the top of the next iteration, when the
    // derivatives at the new state are available: this keeps ONE derivative call site per RK stage)
    bool pend = false;
    float pu = 0.0, pud = 0.0, pmu = 0.0, pmud = 0.0, pphi = 0.0, pphid = 0.0, ph = 0.0;
    vec3 volPrev = uVolOn > 0.5 ? scenePos(d, mu0, -atan(uCamPos.z, uCamPos.x)) : vec3(0.0);
    float winding = 0.0;
    int planeN = 0;
    int budget = int(uMaxSteps);

    for (int i = 0; i <= MAX_STEPS; i++) {
      vec3 k1 = kerrRates(u, mu, mud);

      if (pend) {
        pend = false;
        float s = pmu / (pmu - mu);
        for (int it = 0; it < 4; it++) {
          float f = hermite(pmu, ph * pmud, mu, ph * mud, s);
          float df = hermiteSlope(pmu, ph * pmud, mu, ph * mud, s);
          s = clamp(s - f / (abs(df) > 1e-12 ? df : 1e-12), 0.0, 1.0);
        }
        float uc = hermite(pu, ph * pud, u, ph * ud, s);
        if (uc > 0.0) {
          float r = 1.0 / uc;
          // image order of this crossing: n = number of disk-plane crossings met so far along the ray
          bool shown = uImageSel < 0.5 || (uImageSel < 1.5 ? planeN == 0 : (uImageSel < 2.5 ? planeN == 1 : planeN >= 2));
          planeN += 1;
          if (r >= rin && r <= rout) {
            float az = -hermite(pphi, ph * pphid, phi, ph * k1.z, s);   // scene azimuth atan(z, x) of the crossing
            if (tr.firstDiskR < 0.0) { tr.firstDiskR = r; tr.firstDiskAz = az; }
            if (shown && (uDisk > 0.5 || uOverlayRings > 0.5) && (uDebugMode < 1.5 || uDebugMode > 5.5)) {
              // frequency shift of gas on a circular equatorial orbit, seen by the camera's local observer
              float rs15 = r * sqrt(r);
              float omegaG = 1.0 / (rs15 + a);
              float ut = (rs15 + a) / (sqrt(sqrt(r * r * r)) * sqrt(max(rs15 - 3.0 * sqrt(r) + 2.0 * a, 1e-6)));
              float g = obsFactor / (ut * (1.0 - omegaG * lambda));
              if (uDebugMode > 5.5) { tr.firstDiskG = g; tr.status = 3.0; break; }
              // pixel footprint across the disk: path length × pixel angle ÷ sine of the grazing angle, from the
              // local direction at the crossing (the vertical part of the direction is μ'/r)
              float udC = hermiteSlope(pu, ph * pud, u, ph * ud, s) / ph;
              float mudC = hermiteSlope(pmu, ph * pmud, mu, ph * mud, s) / ph;
              float dC = r * r - 2.0 * r + a * a;
              float aC = (r * r + a * a) * (r * r + a * a) - a * a * dC;
              float varpiC = sqrt(aC) / r;
              float vertical = abs(mudC) / r;
              float radialC = udC * r * r / (sqrt(max(dC, 1e-6)) * r);
              float sinGraze = max(vertical / sqrt(radialC * radialC + vertical * vertical + lambda * lambda / (varpiC * varpiC)), 0.03);
              float footprint = pixelAngle * d / sinGraze;
              vec4 sh = uDisk > 0.5 ? diskShade(r, az, g, footprint) : vec4(0.0);
              tr.radiance += transmit * (sh.a * sh.rgb + ringOverlay(r, footprint));
              transmit *= 1.0 - sh.a;
              if (transmit < 0.02) { tr.status = 3.0; break; }
            }
            if (uDebugMode > 2.5) { tr.status = 3.0; break; }
          }
        }
      }

      if (i >= budget) break;
      if (u <= U_EXIT * (1.0 + 1e-5) && ud < 0.0) { tr.status = 1.0; break; }
      if (u > uCapture) { tr.status = 0.0; break; }

      float rsd = max(1.0 / u - rPlus, RADIAL_FLOOR);
      float hRadial = RADIAL_FRACTION * rsd * u * u / max(abs(ud), FLOOR_SPEED);
      float q = max(sin2Theta(mu, mud), FLOOR_MU);
      float hPhi = AZIMUTH_STEP * q / max(abs(lambda), FLOOR_LAMBDA);
      float h = min(min(hRadial, hAngle), hPhi);
      float qDot = -2.0 * mu * mud;
      if (qDot < 0.0) h = min(h, POLE_APPROACH * q / max(-qDot, FLOOR_SPEED));   // heading for the spin axis: see the azimuth spike coming
      if (ud < 0.0) h = min(h, (u - U_EXIT) / -ud);              // land the last step on r = 200: every ray stops at the same radius

      // classical RK4 for (u, u', μ, μ', φ); k1 holds (u'', μ'', φ') at the start
      float hh = 0.5 * h;
      float u2 = u + hh * ud;
      float ud2 = ud + hh * k1.x;
      float mu2 = mu + hh * mud;
      float mud2 = mud + hh * k1.y;
      vec3 k2 = kerrRates(u2, mu2, mud2);
      float u3 = u + hh * ud2;
      float ud3 = ud + hh * k2.x;
      float mu3 = mu + hh * mud2;
      float mud3 = mud + hh * k2.y;
      vec3 k3 = kerrRates(u3, mu3, mud3);
      float u4 = u + h * ud3;
      float ud4 = ud + h * k3.x;
      float mu4 = mu + h * mud3;
      float mud4 = mud + h * k3.y;
      vec3 k4 = kerrRates(u4, mu4, mud4);

      float w = h / 6.0;
      float uNew = u + w * (ud + 2.0 * ud2 + 2.0 * ud3 + ud4);
      float udNew = ud + w * (k1.x + 2.0 * k2.x + 2.0 * k3.x + k4.x);
      float muNew = mu + w * (mud + 2.0 * mud2 + 2.0 * mud3 + mud4);
      float mudNew = mud + w * (k1.y + 2.0 * k2.y + 2.0 * k3.y + k4.y);
      float phiNew = phi + w * (k1.z + 2.0 * k2.z + 2.0 * k3.z + k4.z);
      winding += h * bEff;

      if (uVolOn > 0.5) {
        // experiment markers: the volume along this step's chord (skipped far outside the box: a step there is tiny next to r)
        float rNew = 1.0 / uNew;
        vec3 volNew = scenePos(rNew, muNew, phiNew);
        if (min(rNew, 1.0 / u) < 2.0 * uVolHalf) volumeChord(volPrev, volNew, tr.radiance, transmit);
        volPrev = volNew;
        if (transmit < 0.02) { tr.status = 3.0; break; }
      }

      if (mu * muNew < 0.0) {
        pend = true;
        pu = u; pud = ud; pmu = mu; pmud = mud; pphi = phi; pphid = k1.z; ph = h;
      }
      u = uNew; ud = udNew; mu = muNew; mud = mudNew; phi = phiNew;
    }
    tr.winding = winding;

    if (tr.status == 1.0 || tr.status == 2.0) {
      // direction at infinity: the coordinate velocity (ṙ, r θ', r sin θ φ') in the (r̂, θ̂, φ̂) triad at the stop point.
      // A ray that ran out of steps (status 2) is still winding around the photon region: it lies within about a pixel
      // of the shadow edge, its true exit direction is unknowable without many more steps, and the current direction
      // is used as a stand-in. The shadow mask below then draws the edge exactly where Bardeen's curve puts it, instead
      // of leaving a black band whose width depends on the step budget.
      float rr = 1.0 / u;
      float sinE = sqrt(sin2Theta(mu, mud));
      if (sinE > 1e-4) {
        float az = -phi;
        vec3 rE = vec3(sinE * cos(az), mu, sinE * sin(az));
        vec3 pE = vec3(sin(az), 0.0, -cos(az));
        vec3 tE = cross(pE, rE);
        float cr = -ud / (u * u);
        float cth = -rr * mud / sinE;
        float cph = rr * sinE * kerrRates(u, mu, mud).z;
        exitDir = normalize(cr * rE + cth * tE + cph * pE);
      } else {
        exitDir = vec3(0.0, sign(mu), 0.0);
      }
      if (tr.status == 1.0) tr.deflection = atan(length(cross(exitDir, rayDir)), dot(exitDir, rayDir));
    }
  } else {
    // ── flat space: straight ray, black sphere subtending the analytic shadow angle ─────────────
    // The sphere has the radius that makes it appear exactly as large as the true shadow, so the
    // picture matches Milestone 01; a disk in front of it is visible, a disk behind it is hidden.
    float bq = dot(uCamPos, rayDir);
    float sphereR = d * sin(uShadowAngle);
    float disc = bq * bq - (d * d - sphereR * sphereR);
    float tSphere = disc > 0.0 ? -bq - sqrt(disc) : 1.0e9;
    tr.status = disc > 0.0 ? 0.0 : 1.0;
    float tFar = disc > 0.0 ? tSphere : 400.0;
    if (uVolOn > 0.5) {
      // markers in front of the disk plane (or all of them when the ray misses the plane)
      float tPlane = abs(rayDir.y) > 1e-6 && -uCamPos.y / rayDir.y > 0.0 ? -uCamPos.y / rayDir.y : 1.0e9;
      volumeMarch(uCamPos, rayDir, 0.0, min(tFar, tPlane), tr.radiance, transmit);
    }
    if (abs(rayDir.y) > 1e-6) {
      float t = -uCamPos.y / rayDir.y;
      if (t > 0.0 && t < tSphere) {
        vec3 pos = uCamPos + t * rayDir;
        float r = length(pos.xz);
        if (r >= rin && r <= rout) {
          tr.firstDiskR = r;
          tr.firstDiskAz = atan(pos.z, pos.x);
          if ((uImageSel < 0.5 || uImageSel < 1.5) && (uDisk > 0.5 || uOverlayRings > 0.5) && uDebugMode < 1.5) {   // flat rays: only the direct image exists
            float footprint = pixelAngle * t / max(abs(rayDir.y), 0.03);
            vec4 s = uDisk > 0.5 ? diskShade(r, atan(pos.z, pos.x), 1.0, footprint) : vec4(0.0);
            tr.radiance += transmit * (s.a * s.rgb + ringOverlay(r, footprint));
            transmit *= 1.0 - s.a;
          }
        }
      }
    }
    if (uVolOn > 0.5 && abs(rayDir.y) > 1e-6 && -uCamPos.y / rayDir.y > 0.0 && -uCamPos.y / rayDir.y < tFar) {
      // markers behind the disk plane
      volumeMarch(uCamPos, rayDir, -uCamPos.y / rayDir.y, tFar, tr.radiance, transmit);
    }
  }

  // ── background sky for rays that escaped ─────────────────────────────────────────────────────────
  if ((tr.status == 1.0 || (tr.status == 2.0 && uLensing > 0.5)) && transmit > 0.0 && uDebugMode < 1.5) {
    vec3 sky = vec3(0.0);
    if (uStarfield > 0.5) sky = backgroundSky(exitDir, pixelAngle);
    // Stars seen by a fast pilot: brighter ahead, dimmer behind (≈ D^1.6, capped) and tinted towards blue / red. An approximation, not a
    // spectral calculation (the sky is procedural); the interface says so.
    if (uPilot > 0.5) sky *= clamp(pow(pilotD, 1.6), 0.04, 12.0) * pow(vec3(pilotD), vec3(-0.5, 0.0, 0.5));
    if (uDebugMode > 0.5) sky = vec3(0.5);
    tr.radiance += transmit * sky * shadowMask;
  }

  // Overlay: the critical curve (Bardeen's analytic shadow edge for the camera's position and the hole's spin).
  // With lensing on, the integrated photon ring should lie on it.
  if (uOverlayCritical > 0.5 && uDebugMode < 1.5) {
    float line = 1.0 - smoothstep(0.0, 2.0 * aa, abs(theta - shadowAngle));
    tr.radiance += vec3(0.80, 0.90, 1.0) * 0.85 * line;
  }
  return tr;
}

// ── Main ─────────────────────────────────────────────────────────────────────────────────────────

vec3 encode16(float q) {
  q = clamp(q, 0.0, 0.99999);
  float scaled = q * 255.0;
  float hi = floor(scaled);
  return vec3(hi / 255.0, fract(scaled), 0.0);
}

vec3 viewRay(vec2 ndc) {
  float aspect = uResolution.x / uResolution.y;
  if (uPilot > 0.5) return normalize(uLookForward + ndc.x * aspect * uTanHalfFov * uLookRight + ndc.y * uTanHalfFov * uLookUp);
  vec2 p = ndc - uShift;
  return normalize(uForward + p.x * aspect * uTanHalfFov * uRight + p.y * uTanHalfFov * uUp);
}

// Sub-pixel sample offsets (in pixels) of the rotated grid used near the photon sphere; entry 0 is the pixel centre.
const vec2 SUB[5] = vec2[5](vec2(0.0), vec2(-0.375, -0.125), vec2(0.125, -0.375), vec2(0.375, 0.125), vec2(-0.125, 0.375));

void main() {
  float pixelAngle = 2.0 * uTanHalfFov / uResolution.y;
  vec3 centreDir = viewRay(vNdc);

  // Rays that wind around the photon region (swept angle > WINDING_SUPERSAMPLE) sample images that are thinner than a
  // pixel (the photon ring, the shadow edge); a single ray per pixel would make them dotted. Five rotated-grid samples
  // are averaged there only, so the cost stays a few percent of the frame. The first sample is the pixel centre and
  // decides. (ONE call site of traceView inside a loop: the GPU compiler would otherwise duplicate the whole integrator.)
  vec3 radiance = vec3(0.0);
  float count = 0.0;
  Trace centre;
  vec2 pxNdc = vec2(2.0 / uResolution.x, 2.0 / uResolution.y);
  for (int i = 0; i < 5; i++) {
    Trace tr = traceView(viewRay(vNdc + pxNdc * SUB[i]), pixelAngle);
    radiance += tr.radiance;
    count += 1.0;
    if (i == 0) {
      centre = tr;
      if (!(tr.winding > WINDING_SUPERSAMPLE) || uDebugMode > 1.5) break;
    }
  }
  radiance /= count;

  // ── debug read-back modes: raw values, no tone mapping (see BlackHoleRenderer.renderDebug) ──────
  if (uDebugMode > 1.5) {
    if (uDebugMode < 2.5) {
      outColor = vec4(encode16(centre.deflection / PI).xy, centre.status == 1.0 ? 1.0 : (centre.status == 0.0 ? 0.0 : 0.5), 1.0);
    } else if (uDebugMode > 5.5) {
      // mode 6: the frequency-shift factor g of the first disk hit (÷ 8)
      outColor = vec4(encode16(centre.firstDiskG >= 0.0 ? centre.firstDiskG / 8.0 : 0.0).xy, centre.firstDiskG >= 0.0 ? 1.0 : 0.0, 1.0);
    } else if (uDebugMode > 4.5) {
      // mode 5: the azimuth of the first disk hit, as a fraction of a turn
      outColor = vec4(encode16(fract(centre.firstDiskAz / (2.0 * PI))).xy, centre.firstDiskR >= 0.0 ? 1.0 : 0.0, 1.0);
    } else if (uDebugMode > 3.5) {
      // mode 4: the disk flux F/F_max (table lookup) at the first disk hit
      outColor = vec4(encode16(centre.firstDiskR >= 0.0 ? fluxRel(centre.firstDiskR) : 0.0).xy, centre.firstDiskR >= 0.0 ? 1.0 : 0.0, 1.0);
    } else {
      outColor = vec4(encode16(max(centre.firstDiskR, 0.0) / 128.0).xy, centre.firstDiskR >= 0.0 ? 1.0 : 0.0, 1.0);
    }
    return;
  }

  outColor = vec4(radiance, 1.0);
}
