/** GLSL of the Sol System chart: procedural surfaces (no image files), the Sun, Saturn's rings and the asteroid belt. */

/** Edge length of the texture of random numbers the noise is read from (`noiseTexture` in SolarScene). */
export const NOISE_SIZE = 64;

// Value noise read from a 3-D texture. Computed with a hash in the shader it was inlined at every call, and Direct3D
// spent nine seconds compiling the planets on a first visit.
const NOISE = /* glsl */ `
uniform highp sampler3D uNoise;
float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return textureLod(uNoise, (i + f + 0.5) / ${NOISE_SIZE}.0, 0.0).r;
}
float fbm(vec3 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 5; i++) {
    s += a * noise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 4.1);
    a *= 0.5;
  }
  return s;
}
`;

export const BODY_VERTEX = /* glsl */ `
varying vec3 vLocal;
varying vec3 vNormalW;
varying vec3 vViewDir;
void main() {
  vLocal = position;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - world.xyz);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

/** uType: 0 cratered rock, 1 cloud deck, 2 Earth, 3 Mars, 4 banded giant, 5 ice giant. */
export const PLANET_FRAGMENT = /* glsl */ `
uniform int uType;
uniform vec3 uA;
uniform vec3 uB;
uniform vec3 uSun;
uniform vec3 uRim;
uniform float uRimStrength;
uniform float uSpot;
uniform float uTime;
varying vec3 vLocal;
varying vec3 vNormalW;
varying vec3 vViewDir;
${NOISE}
void main() {
  vec3 p = normalize(vLocal);
  vec3 col;
  if (uType == 0) {
    float craters = smoothstep(0.56, 0.76, noise(p * 9.0)) * 0.5 + smoothstep(0.6, 0.8, noise(p * 23.0)) * 0.3;
    col = mix(uA, uB, fbm(p * 3.2)) * (1.0 - craters * 0.55);
  } else if (uType == 1) {
    float n = fbm(vec3(p.x * 1.5, p.y * 5.0, p.z * 1.5) + fbm(p * 2.0 + uTime * 0.012) * 1.6);
    col = mix(uA, uB, smoothstep(0.25, 0.75, n));
  } else if (uType == 2) {
    float land = smoothstep(0.49, 0.52, fbm(p * 2.1 + 3.0));
    vec3 ocean = uA * (0.75 + 0.5 * fbm(p * 4.0));
    vec3 ground = mix(uB, vec3(0.34, 0.22, 0.1), smoothstep(0.45, 0.65, fbm(p * 5.0)));
    col = mix(ocean, ground, land);
    col = mix(col, vec3(0.8), smoothstep(0.82, 0.9, abs(p.y) + 0.06 * fbm(p * 8.0)));
    float cloud = smoothstep(0.52, 0.8, fbm(p * vec3(2.5, 4.5, 2.5) + fbm(p * 3.0) * 1.4 + uTime * 0.008));
    col = mix(col, vec3(0.88), cloud * 0.85);
  } else if (uType == 3) {
    col = mix(uA, uB, smoothstep(0.3, 0.7, fbm(p * 2.6)));
    col *= 1.0 - 0.45 * smoothstep(0.52, 0.66, fbm(p * 1.6 + 5.0));
    col = mix(col, vec3(0.82, 0.79, 0.75), smoothstep(0.9, 0.95, abs(p.y) + 0.04 * noise(p * 10.0)));
  } else if (uType == 4) {
    float warp = fbm(p * 3.0) * 0.09 + fbm(p * 9.0) * 0.02;
    float fine = sin((p.y + warp) * 27.0) * 0.5 + 0.5;
    float broad = sin((p.y + warp * 1.7) * 11.0 + 1.3) * 0.5 + 0.5;
    col = mix(uA, uB, smoothstep(0.12, 0.88, fine * 0.55 + broad * 0.45));
    vec3 d = p - normalize(vec3(0.85, -0.38, 0.36));
    d.y *= 2.1;
    float spot = smoothstep(0.25, 0.12, length(d) + 0.03 * fbm(p * 14.0));
    col = mix(col, vec3(0.42, 0.11, 0.05), spot * 0.85 * uSpot);
  } else {
    float warp = fbm(p * 2.0) * 0.06;
    col = mix(uA, uB, 0.45 + 0.32 * sin((p.y + warp) * 9.0) + 0.2 * fbm(p * 4.0));
  }
  vec3 n = normalize(vNormalW);
  float mu = dot(n, uSun);
  float day = smoothstep(-0.08, 0.3, mu) * (0.35 + 0.65 * max(mu, 0.0));
  vec3 lit = col * (0.03 + 1.2 * day);
  float rim = pow(1.0 - max(dot(n, normalize(vViewDir)), 0.0), 3.0);
  lit += uRim * rim * uRimStrength * smoothstep(-0.25, 0.35, mu);
  gl_FragColor = vec4(lit, 1.0);
  #include <colorspace_fragment>
}
`;

export const SUN_FRAGMENT = /* glsl */ `
uniform vec3 uA;
uniform vec3 uB;
uniform float uTime;
varying vec3 vLocal;
varying vec3 vNormalW;
varying vec3 vViewDir;
${NOISE}
void main() {
  vec3 p = normalize(vLocal);
  float heat = fbm(p * 5.0 + vec3(0.0, uTime * 0.05, 0.0)) * 0.75 + fbm(p * 19.0 - uTime * 0.11) * 0.5;
  vec3 col = mix(uA, uB, smoothstep(0.38, 0.86, heat));
  float mu = max(dot(normalize(vNormalW), normalize(vViewDir)), 0.0);
  col *= 0.5 + 0.75 * pow(mu, 0.45);
  gl_FragColor = vec4(col * 1.3, 1.0);
  #include <colorspace_fragment>
}
`;

export const RING_VERTEX = /* glsl */ `
varying vec2 vPlane;
varying vec3 vNormalW;
void main() {
  vPlane = position.xy;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const RING_FRAGMENT = /* glsl */ `
uniform vec3 uSun;
varying vec2 vPlane;
varying vec3 vNormalW;
${NOISE}
void main() {
  float r = length(vPlane);
  float grain = noise(vec3(r * 34.0, 0.0, 0.0)) * 0.6 + noise(vec3(r * 120.0, 3.0, 0.0)) * 0.4;
  float cassini = 1.0 - smoothstep(1.93, 1.96, r) * (1.0 - smoothstep(2.01, 2.04, r)) * 0.92;
  float inner = mix(0.35, 1.0, smoothstep(1.48, 1.56, r));
  float alpha = (0.45 + 0.55 * grain) * cassini * inner * smoothstep(1.24, 1.3, r) * (1.0 - smoothstep(2.22, 2.27, r));
  vec3 col = mix(vec3(0.35, 0.27, 0.16), vec3(0.83, 0.72, 0.5), grain);
  col *= 0.35 + 0.75 * abs(dot(normalize(vNormalW), uSun));
  gl_FragColor = vec4(col, alpha * 0.9);
  #include <colorspace_fragment>
}
`;

export const BELT_VERTEX = /* glsl */ `
attribute float aAu;
attribute float aPhase;
attribute float aHeight;
uniform float uYears;
uniform float uTrue;
uniform float uPixel;
varying float vShade;
void main() {
  float angle = aPhase + 6.28318530718 * uYears / pow(aAu, 1.5);
  float r = uTrue > 0.5 ? aAu * 10.0 : 10.0 * pow(aAu, 0.6);
  vec3 p = vec3(r * cos(angle), aHeight * r, -r * sin(angle));
  vShade = fract(aPhase * 7.31);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = (0.8 + vShade * 0.8) * uPixel;
}
`;

export const BELT_FRAGMENT = /* glsl */ `
varying float vShade;
void main() {
  gl_FragColor = vec4(vec3(0.24, 0.2, 0.16) * (0.6 + vShade), 0.5);
  #include <colorspace_fragment>
}
`;
