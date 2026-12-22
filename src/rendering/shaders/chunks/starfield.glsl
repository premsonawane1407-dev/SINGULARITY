// Procedural background sky: sparse stars + a very faint galactic band and nebulosity.
// Everything is a pure function of the view direction, so it is seam-free and needs no texture.
// (Milestone 03 samples this at the *exit* direction of each lensed ray.)
//
// Requires: noise.glsl

// 1 = the warm sky behind the game's menus; 0 = the observatory's own sky.
uniform float uSkyWarm;

// One layer of stars. The sky direction is scaled onto a 3-D lattice; each lattice cell may hold
// one star at a jittered position which is projected back to the unit sphere. Stars are small
// Gaussians whose width tracks the pixel angle so they stay ~1.5 px across at any resolution.
//
// Only stars whose lattice position lies inside a thin shell |sp| ∈ [scale−1, scale+1] are kept.
// That bounds how far (in cells) a star can sit from the cell containing the shell point it
// projects onto, so the 3×3×3 neighbourhood below can never miss one. (Accepting stars from any
// radius clips them along lattice-cell boundaries — seen and fixed during Milestone 01.)
vec3 starLayer(vec3 dir, float scale, float density, float seed, float sigma, float gain) {
  vec3 p = dir * scale;
  vec3 cell = floor(p);
  vec3 acc = vec3(0.0);
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      for (int z = -1; z <= 1; z++) {
        vec3 id = cell + vec3(float(x), float(y), float(z));
        if (hash13(id + seed) > density) continue;
        vec3 r = hash33(id + seed * 1.7);
        vec3 sp = id + 0.1 + 0.8 * r;
        float radius = length(sp);
        if (abs(radius - scale) > 1.0) continue;
        vec3 sdir = sp / radius;
        vec3 dv = dir - sdir;
        float d2 = dot(dv, dv);
        float kind = hash13(id + seed * 3.1);
        float brightness = 0.025 + gain * pow(kind, 6.0);
        // Colour temperature: orange ↔ white ↔ blue-white.
        float tint = hash13(id + seed * 5.3);
        vec3 col = mix(vec3(1.0, 0.74, 0.55), mix(vec3(0.64, 0.80, 1.0), vec3(1.0, 0.94, 0.86), uSkyWarm), tint);
        col = mix(col, vec3(1.0), 0.35);
        float core = exp(-0.5 * d2 / (sigma * sigma));
        // Only the brightest few stars get a soft halo.
        float halo = 0.12 * exp(-0.5 * d2 / (sigma * sigma * 14.0)) * step(0.93, kind);
        acc += col * brightness * (core + halo);
      }
    }
  }
  return acc;
}

vec3 galacticBand(vec3 dir) {
  // The band's great circle passes through the default viewing direction (camera on +X at 85° from
  // the spin axis, tilted ≈ 25° in the image) so the first view has a glowing backdrop against which
  // the shadow reads as a silhouette. It is a procedural sky, not a measured one.
  vec3 n = normalize(vec3(0.079, -0.902, -0.423));
  float lat = dot(dir, n);
  float band = exp(-pow(lat / 0.24, 2.0));
  float structure = fbm3(dir * 3.2 + 4.0);
  float lanes = smoothstep(0.35, 0.75, fbm3(dir * 9.0 + 11.0));
  float v = band * (0.25 + 0.75 * structure) * (1.0 - 0.55 * lanes);
  return v * 0.042 * mix(vec3(0.50, 0.84, 0.92), vec3(0.96, 0.80, 0.62), uSkyWarm);
}

vec3 nebulae(vec3 dir) {
  float a = smoothstep(0.60, 0.88, fbm3(dir * 2.1 + 31.0));
  float b = smoothstep(0.62, 0.90, fbm3(dir * 2.6 + 77.0));
  return a * 0.018 * mix(vec3(0.10, 0.80, 0.55), vec3(0.90, 0.30, 0.18), uSkyWarm) + b * 0.012 * mix(vec3(0.35, 0.30, 0.85), vec3(0.75, 0.48, 0.24), uSkyWarm);
}

vec3 backgroundSky(vec3 dir, float pixelAngle) {
  float sigma = 0.8 * pixelAngle;
  vec3 c = vec3(0.0);
  // Shell-limited densities: ≈ 4 000 and ≈ 16 000 stars over the whole sphere (8πR²·density).
  c += starLayer(dir, 55.0, 0.052, 1.0, sigma, 2.2);   // sparse, a few bright
  c += starLayer(dir, 140.0, 0.032, 7.3, sigma, 0.45); // fainter, denser
  c += galacticBand(dir);
  c += nebulae(dir);
  return c;
}
