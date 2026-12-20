// THE SINGULARITY — black-hole fragment shader.
//
// PHYSICS MODE: SCHWARZSCHILD · GEODESIC  (uLensing = 1)   or   FLAT (uLensing = 0)
//
// Every pixel builds a view ray for a *static observer* at the camera position and follows it
// backwards through Schwarzschild spacetime (M = 1, black hole at the origin, spin axis +Y).
//
//   * The ray stays in one plane, so it is integrated with the Binet equation
//         u'' = −u + 3u²   (u = 1/r, ' = d/dφ)
//     using RK4 in the swept angle φ. This is the same algorithm, with the same constants, as the
//     float64 reference in src/physics/geodesics/schwarzschildRay.ts; the browser tests compare the two.
//   * The ray crosses the equatorial plane exactly at φ = φc + kπ, so steps are cut to land there.
//     Each crossing inside the annulus [r_in, r_out] samples the thin accretion disk.
//   * Rays that fall to r = 2 are captured (black). Rays that leave are extrapolated to infinity and
//     look up the background sky in their *exit* direction — this is the gravitational lensing.
//   * Rays that wind so many times that the step budget runs out are left black. They belong to the
//     higher-order photon-ring images, which are far thinner than a pixel (≈ e^-π per half turn).
//
// uLensing = 0 draws the same scene with straight rays through flat space (the Milestone 01 picture
// plus a flat disk): it exists so the effect of curved spacetime can be switched on and off.
//
// What is physics and what is not: ray paths, capture, the shadow, the frequency shift g and the
// T(r) profile (Newtonian-limit thin disk) follow the equations in docs/PHYSICS_SPECIFICATION.md.
// The turbulent streaks and the emerald colour ramp are artistic. Doppler beaming can be damped
// (uDoppler < 1) for legibility and is then NOT physical; the UI says so.
//
// Injected #defines (src/rendering/materials/BlackHoleMaterial.ts, from RAY_SETTINGS):
//   DPHI_MAX, STEP_FRACTION, U_EXIT, U_HORIZON, DISK_PEAK, MAX_STEPS

uniform vec2  uResolution;   // drawing-buffer size, pixels
uniform vec3  uCamPos;       // camera position (M units)
uniform vec3  uRight;
uniform vec3  uUp;
uniform vec3  uForward;      // unit vector camera → black hole
uniform float uTanHalfFov;   // tan(fovY / 2)
uniform vec2  uShift;        // NDC position of the black hole centre (pan)
uniform float uShadowAngle;  // analytic shadow angular radius, radians (anti-aliasing of the edge only)
uniform float uStarfield;    // 1 = draw background sky
uniform float uDebugMode;    // 0 normal · 1 flat grey sky · 2 encode deflection · 3 encode first disk radius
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
uniform vec4 uFluxTab[(FLUX_N + 3) / 4];   // ln q table, q = F / (F_max (r - 6)^2), 128 entries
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

// Relativistic thin-disk flux F(r)/F_max from the table built on the CPU (physics/disk/novikovThorne.ts).
// The table holds ln q with q = F / (F_max (r - 6)^2); F vanishes quadratically at the ISCO.
float fluxRel(float r) {
  float x = clamp(r - 6.0, 0.0, FLUX_RMAX - 6.0);
  float s = clamp(x * (float(FLUX_N) - 1.0) / (FLUX_RMAX - 6.0), 0.0, float(FLUX_N) - 1.0001);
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
  float omega = pow(r, -1.5);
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
    float centre = s.y - pow(s.x, -1.5) * uTime * uDiskSpin;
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
  float edge = smoothstep(uDiskRadii.x, uDiskRadii.x + 0.45, r) * (1.0 - smoothstep(uDiskRadii.y - fade, uDiskRadii.y, r));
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

// ── Tracing one view ray ─────────────────────────────────────────────────────────────────────────

struct Trace {
  vec3 radiance;
  float status;       // 0 captured · 1 escaped · 2 unresolved (step budget) · 3 stopped at an opaque disk
  float deflection;   // angle between view direction and exit direction (escaped rays), radians
  float firstDiskR;   // radius of the first crossing inside the disk annulus, −1 if none
};

Trace traceView(vec3 rayDir, float pixelAngle) {
  // Angle between this ray and the direction to the black hole's centre (stable at small angles).
  float cosT = clamp(dot(rayDir, uForward), -1.0, 1.0);
  float theta = atan(length(cross(rayDir, uForward)), cosT);
  float tan2 = (1.0 - cosT * cosT) / max(cosT * cosT, 1e-4);
  float aa = 0.75 * pixelAngle / (1.0 + tan2);
  float shadowMask = smoothstep(uShadowAngle - aa, uShadowAngle + aa, theta);

  float rin = uDiskRadii.x;
  float rout = uDiskRadii.y;
  float d = length(uCamPos);

  Trace tr;
  tr.radiance = vec3(0.0);
  tr.status = 2.0;
  tr.deflection = 0.0;
  tr.firstDiskR = -1.0;
  float transmit = 1.0;
  vec3 exitDir = rayDir;

  if (uLensing > 0.5) {
    // ── curved spacetime: planar Binet integration ──────────────────────────────────────────────
    vec3 e1 = uCamPos / d;
    float vr = dot(rayDir, e1);
    vec3 vperp = rayDir - vr * e1;
    float vt = length(vperp);
    vec3 helper = abs(e1.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 e2 = vt > 1e-6 ? vperp / vt : normalize(cross(e1, helper));
    float vtS = max(vt, 1e-6);

    float u0 = 1.0 / d;
    float f0 = 1.0 - 2.0 * u0;
    float b = d * vtS / sqrt(f0);
    float lambda = -b * cross(e1, e2).y;       // photon L_y / E at emission (traced ray is reversed)
    float u = u0;
    float w = -u0 * sqrt(f0) * vr / vtS;
    float phi = 0.0;

    float nextCross = 1.0e9;
    if (abs(e1.y) + abs(e2.y) > 1e-9) {
      nextCross = atan(-e1.y, e2.y);
      nextCross -= PI * floor(nextCross / PI);
      if (nextCross < 1e-7) nextCross += PI;
    }

    int planeN = 0;
    int budget = int(uMaxSteps);
    for (int i = 0; i < MAX_STEPS; i++) {
      if (i >= budget) break;
      if (w < 0.0 && u < U_EXIT) { tr.status = 1.0; break; }
      if (u >= U_HORIZON) { tr.status = 0.0; break; }
      if (u <= 0.0) { tr.status = 1.0; break; }

      float h = min(DPHI_MAX, STEP_FRACTION * u / max(abs(w), 1e-12));
      float toCross = nextCross - phi;
      bool landed = false;
      if (h >= toCross) { h = toCross; landed = true; }

      // classical RK4 for u' = w, w' = −u + 3u²  (identical to binetRk4 in schwarzschildRay.ts)
      float k1u = w;
      float k1w = -u + 3.0 * u * u;
      float ua = u + 0.5 * h * k1u;
      float k2u = w + 0.5 * h * k1w;
      float k2w = -ua + 3.0 * ua * ua;
      float ub = u + 0.5 * h * k2u;
      float k3u = w + 0.5 * h * k2w;
      float k3w = -ub + 3.0 * ub * ub;
      float uc = u + h * k3u;
      float k4u = w + h * k3w;
      float k4w = -uc + 3.0 * uc * uc;
      u += (h / 6.0) * (k1u + 2.0 * k2u + 2.0 * k3u + k4u);
      w += (h / 6.0) * (k1w + 2.0 * k2w + 2.0 * k3w + k4w);
      phi += h;

      if (landed) {
        phi = nextCross;
        nextCross += PI;
        if (u > 0.0 && u < U_HORIZON) {
          float r = 1.0 / u;
          // image order of this crossing: n = number of disk-plane crossings met so far along the ray
          bool shown = uImageSel < 0.5 || (uImageSel < 1.5 ? planeN == 0 : (uImageSel < 2.5 ? planeN == 1 : planeN >= 2));
          planeN += 1;
          if (r >= rin && r <= rout) {
            if (tr.firstDiskR < 0.0) tr.firstDiskR = r;
            if (shown && (uDisk > 0.5 || uOverlayRings > 0.5) && uDebugMode < 1.5) {
              vec3 pos = r * (cos(phi) * e1 + sin(phi) * e2);
              float az = atan(pos.z, pos.x);
              float g = sqrt(max(1.0 - 3.0 / r, 0.0)) / ((1.0 - pow(r, -1.5) * lambda) * sqrt(f0));
              // pixel footprint across the disk: path length × pixel angle ÷ sine of the grazing angle
              vec3 tangent = -sin(phi) * e1 + cos(phi) * e2;
              float sinGraze = max(abs(tangent.y) * b * u * sqrt(max(1.0 - 2.0 * u, 0.0)), 0.03);
              float footprint = pixelAngle * d / sinGraze;
              vec4 s = uDisk > 0.5 ? diskShade(r, az, g, footprint) : vec4(0.0);
              tr.radiance += transmit * (s.a * s.rgb + ringOverlay(r, footprint));
              transmit *= 1.0 - s.a;
              if (transmit < 0.02) { tr.status = 3.0; break; }
            }
            if (uDebugMode > 2.5) { tr.status = 3.0; break; }
          }
        }
      }
    }

    if (tr.status == 1.0) {
      float phiInf = phi + atan(max(u, 1e-12), -w);
      exitDir = cos(phiInf) * e1 + sin(phiInf) * e2;
      tr.deflection = acos(clamp(dot(exitDir, rayDir), -1.0, 1.0));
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
    if (abs(rayDir.y) > 1e-6) {
      float t = -uCamPos.y / rayDir.y;
      if (t > 0.0 && t < tSphere) {
        vec3 pos = uCamPos + t * rayDir;
        float r = length(pos.xz);
        if (r >= rin && r <= rout) {
          tr.firstDiskR = r;
          if ((uImageSel < 0.5 || uImageSel < 1.5) && (uDisk > 0.5 || uOverlayRings > 0.5) && uDebugMode < 1.5) {   // flat rays: only the direct image exists
            float footprint = pixelAngle * t / max(abs(rayDir.y), 0.03);
            vec4 s = uDisk > 0.5 ? diskShade(r, atan(pos.z, pos.x), 1.0, footprint) : vec4(0.0);
            tr.radiance += transmit * (s.a * s.rgb + ringOverlay(r, footprint));
            transmit *= 1.0 - s.a;
          }
        }
      }
    }
  }

  // ── background sky for rays that escaped ─────────────────────────────────────────────────────────
  if (tr.status == 1.0 && transmit > 0.0 && uDebugMode < 1.5) {
    vec3 sky = vec3(0.0);
    if (uStarfield > 0.5) sky = backgroundSky(exitDir, pixelAngle);
    if (uDebugMode > 0.5) sky = vec3(0.5);
    tr.radiance += transmit * sky * shadowMask;
  }

  // Overlay: the analytic critical curve. With lensing on, the integrated photon ring should lie on it.
  if (uOverlayCritical > 0.5 && uDebugMode < 1.5) {
    float line = 1.0 - smoothstep(0.0, 2.0 * aa, abs(theta - uShadowAngle));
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
  vec2 p = ndc - uShift;
  return normalize(uForward + p.x * aspect * uTanHalfFov * uRight + p.y * uTanHalfFov * uUp);
}

// Sub-pixel sample offsets (in pixels) of the rotated grid used near the photon sphere; entry 0 is the pixel centre.
const vec2 SUB[5] = vec2[5](vec2(0.0), vec2(-0.375, -0.125), vec2(0.125, -0.375), vec2(0.375, 0.125), vec2(-0.125, 0.375));

void main() {
  float pixelAngle = 2.0 * uTanHalfFov / uResolution.y;
  vec3 centreDir = viewRay(vNdc);

  // Rays that graze the photon sphere (|b / b_c − 1| < 5 %) sample images that are thinner than a pixel
  // (the photon ring, the shadow edge); a single ray per pixel would make them dotted. Five rotated-grid
  // samples are averaged there only, so the cost stays a few percent of the frame. (One call site of
  // traceView inside a loop: the GPU compiler would otherwise duplicate the whole integrator.)
  int samples = 1;
  if (uLensing > 0.5 && uDebugMode < 1.5) {
    float d = length(uCamPos);
    vec3 e1 = uCamPos / d;
    float vt = length(centreDir - dot(centreDir, e1) * e1);
    float b = d * vt / sqrt(1.0 - 2.0 / d);
    if (abs(b / 5.196152 - 1.0) < 0.05) samples = 5;
  }

  vec3 radiance = vec3(0.0);
  Trace centre;
  vec2 pxNdc = vec2(2.0 / uResolution.x, 2.0 / uResolution.y);
  for (int i = 0; i < 5; i++) {
    if (i >= samples) break;
    Trace tr = traceView(viewRay(vNdc + pxNdc * SUB[i]), pixelAngle);
    radiance += tr.radiance;
    if (i == 0) centre = tr;
  }
  radiance /= float(samples);

  // ── debug read-back modes: raw values, no tone mapping (see BlackHoleRenderer.renderDebug) ──────
  if (uDebugMode > 1.5) {
    if (uDebugMode < 2.5) {
      outColor = vec4(encode16(centre.deflection / PI).xy, centre.status == 1.0 ? 1.0 : (centre.status == 0.0 ? 0.0 : 0.5), 1.0);
    } else {
      outColor = vec4(encode16(max(centre.firstDiskR, 0.0) / 128.0).xy, centre.firstDiskR >= 0.0 ? 1.0 : 0.0, 1.0);
    }
    return;
  }

  outColor = vec4(radiance, 1.0);
}
