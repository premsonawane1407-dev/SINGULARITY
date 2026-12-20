import { describe, expect, it } from 'vitest';
import { DEFAULT_LIMITS, DEFAULT_ORBIT } from '../camera/CameraPresets';
import { createDefaultParams, PARAM_LIMITS, type SimulationParams } from '../simulation/SimulationState';
import {
  MAX_SHARE_LENGTH,
  SHARE_VERSION,
  buildShareUrl,
  decodeShareState,
  encodeShareState,
  type SharedParams,
  type SharedState,
} from './shareState';

function sharedFrom(p: SimulationParams): SharedParams {
  return {
    massSolar: p.massSolar,
    quality: p.quality,
    starfield: p.starfield,
    exposure: p.exposure,
    lensing: p.lensing,
    disk: p.disk,
    diskBrightness: p.diskBrightness,
    diskTemperature: p.diskTemperature,
    diskOuterRadius: p.diskOuterRadius,
    doppler: p.doppler,
    glow: p.glow,
    overlayRings: p.overlayRings,
    overlayCritical: p.overlayCritical,
    hotSpots: p.hotSpots,
    rotationSpeed: p.rotationSpeed,
    diskProfile: p.diskProfile,
    turbulence: p.turbulence,
    spin: p.spin,
    imageOrder: p.imageOrder,
    colorScheme: p.colorScheme,
  };
}

const sample = (): SharedState => ({
  camera: { distance: 14.5, polar: 1.2, azimuth: -2.1, shiftX: 0.25, shiftY: -0.125 },
  params: {
    ...sharedFrom(createDefaultParams()),
    massSolar: 6.5e9,
    quality: 'high',
    lensing: false,
    disk: true,
    diskBrightness: 1.75,
    diskTemperature: 1.2,
    diskOuterRadius: 24,
    doppler: 1,
    glow: 0,
    exposure: 0.8,
    starfield: false,
    overlayRings: true,
    overlayCritical: true,
    hotSpots: false,
    rotationSpeed: 2.5,
    diskProfile: 'newtonian',
    turbulence: 0.4,
    imageOrder: 'secondary',
    colorScheme: 'blackbody',
  },
});

describe('share links — round trip', () => {
  it('decodes exactly what was encoded (within the printed precision)', () => {
    const s = sample();
    const d = decodeShareState('#' + encodeShareState(s));
    expect(d.recognised).toBe(true);
    expect(d.rejected).toEqual([]);
    expect(d.camera.distance).toBeCloseTo(s.camera.distance, 4);
    expect(d.camera.polar).toBeCloseTo(s.camera.polar, 4);
    expect(d.camera.azimuth).toBeCloseTo(s.camera.azimuth, 4);
    expect(d.camera.shiftX).toBeCloseTo(s.camera.shiftX, 3);
    expect(d.camera.shiftY).toBeCloseTo(s.camera.shiftY, 3);
    expect(d.params.massSolar).toBeCloseTo(6.5e9, -5);
    expect(d.params).toMatchObject({
      quality: 'high',
      lensing: false,
      disk: true,
      diskBrightness: 1.75,
      diskTemperature: 1.2,
      diskOuterRadius: 24,
      doppler: 1,
      glow: 0,
      exposure: 0.8,
      starfield: false,
      overlayRings: true,
      overlayCritical: true,
      hotSpots: false,
      rotationSpeed: 2.5,
      diskProfile: 'newtonian',
      turbulence: 0.4,
      imageOrder: 'secondary',
      colorScheme: 'blackbody',
    });
  });

  it('every disk profile and image order survives a round trip; unknown codes are rejected, not guessed', () => {
    for (const diskProfile of ['novikov-thorne', 'newtonian'] as const) {
      const s = sample();
      s.params.diskProfile = diskProfile;
      expect(decodeShareState(encodeShareState(s)).params.diskProfile).toBe(diskProfile);
    }
    for (const imageOrder of ['all', 'direct', 'secondary', 'ring'] as const) {
      const s = sample();
      s.params.imageOrder = imageOrder;
      expect(decodeShareState(encodeShareState(s)).params.imageOrder).toBe(imageOrder);
    }
    const bad = decodeShareState('#v=1&dm=quantum&io=9&tb=lots');
    expect(bad.rejected.sort()).toEqual(['dm', 'io', 'tb']);
    expect(bad.params.diskProfile).toBeUndefined();
    expect(bad.params.imageOrder).toBeUndefined();
    expect(decodeShareState('#v=1&tb=99').params.turbulence).toBe(1.5);
    expect(decodeShareState('#v=1&dm=__proto__').rejected).toEqual(['dm']);
  });

  it('a link made before Milestone 05 (no dm / tb / io keys) leaves those settings alone', () => {
    const d = decodeShareState('#v=1&d=20&hs=1&rs=1');
    expect(d.params.diskProfile).toBeUndefined();
    expect(d.params.turbulence).toBeUndefined();
    expect(d.params.imageOrder).toBeUndefined();
    expect(d.rejected).toEqual([]);
  });

  it('a link made before hot spots existed (no hs / rs keys) leaves them alone', () => {
    const d = decodeShareState('#v=1&d=20&l=1&k=1&cs=thermal');
    expect(d.params.hotSpots).toBeUndefined();
    expect(d.params.rotationSpeed).toBeUndefined();
    expect(d.rejected).toEqual([]);
  });

  it('rotation speed is clamped to 0–4 and a bad hot-spot flag is rejected', () => {
    expect(decodeShareState('#v=1&rs=99').params.rotationSpeed).toBe(4);
    expect(decodeShareState('#v=1&rs=-3').params.rotationSpeed).toBe(0);
    const bad = decodeShareState('#v=1&rs=fast&hs=yes');
    expect(bad.rejected.sort()).toEqual(['hs', 'rs']);
    expect(bad.params.rotationSpeed).toBeUndefined();
    expect(bad.params.hotSpots).toBeUndefined();
  });

  it('every colour scheme survives a round trip', () => {
    for (const colorScheme of ['emerald', 'blackbody', 'thermal', 'radio', 'redshift'] as const) {
      const s = sample();
      s.params.colorScheme = colorScheme;
      expect(decodeShareState(encodeShareState(s)).params.colorScheme).toBe(colorScheme);
    }
  });

  it('a link made before colour schemes existed (no cs key) still opens and leaves the scheme alone', () => {
    const d = decodeShareState('#v=1&d=20&l=1&k=1');
    expect(d.recognised).toBe(true);
    expect(d.params.colorScheme).toBeUndefined();
    expect(d.rejected).toEqual([]);
  });

  it('the default view survives a round trip', () => {
    const state: SharedState = { camera: DEFAULT_ORBIT, params: sharedFrom(createDefaultParams()) };
    const d = decodeShareState(encodeShareState(state));
    expect(d.camera.distance).toBeCloseTo(60, 6);
    expect((d.camera.polar! * 180) / Math.PI).toBeCloseTo(85, 4);
    expect(d.params.doppler).toBeCloseTo(0.3, 6);
  });

  it('is short enough for a chat message', () => {
    expect(encodeShareState(sample()).length).toBeLessThan(200); // was 160 before Milestone 05 added three more settings
  });

  it('builds an absolute link: base, one # and the version first', () => {
    const url = buildShareUrl('https://example.org/singularity/', sample());
    expect(url.startsWith('https://example.org/singularity/#v=1&')).toBe(true);
    expect(url.split('#').length).toBe(2);
  });
});

describe('share links — hostile or broken input is contained', () => {
  it('ignores strings that are not share links', () => {
    for (const text of ['', '#', 'hello', '#foo=bar', '#v=2&d=10', '#v=0&d=10', '#d=10', '#v=abc&d=10']) {
      const d = decodeShareState(text);
      expect(d.recognised, text).toBe(false);
      expect(d.camera).toEqual({});
      expect(d.params).toEqual({});
    }
  });

  it('refuses over-long input without parsing it', () => {
    const long = `#v=${SHARE_VERSION}&d=10&` + 'x'.repeat(MAX_SHARE_LENGTH);
    expect(decodeShareState(long).recognised).toBe(false);
  });

  it('clamps numbers to the same ranges the sliders use', () => {
    const d = decodeShareState('#v=1&d=0.0001&p=500&sx=99&sy=-99&m=1e30&b=100&t=-5&o=1000&dp=7&g=50&e=0');
    expect(d.camera.distance).toBe(DEFAULT_LIMITS.minDistance);
    expect(d.camera.polar).toBe(DEFAULT_LIMITS.maxPolar);
    expect(d.camera.shiftX).toBe(DEFAULT_LIMITS.maxShift);
    expect(d.camera.shiftY).toBe(-DEFAULT_LIMITS.maxShift);
    expect(d.params.massSolar).toBe(PARAM_LIMITS.massSolar[1]);
    expect(d.params.diskBrightness).toBe(PARAM_LIMITS.diskBrightness[1]);
    expect(d.params.diskTemperature).toBe(PARAM_LIMITS.diskTemperature[0]);
    expect(d.params.diskOuterRadius).toBe(PARAM_LIMITS.diskOuterRadius[1]);
    expect(d.params.doppler).toBe(PARAM_LIMITS.doppler[1]);
    expect(d.params.glow).toBe(PARAM_LIMITS.glow[1]);
    expect(d.params.exposure).toBe(PARAM_LIMITS.exposure[0]);
  });

  it('rejects non-numeric forms: hex, Infinity, NaN, overflow, injected markup, empty values', () => {
    const d = decodeShareState('#v=1&d=0x10&p=Infinity&a=NaN&sx=1e999&sy=<script>&m=&b=1;2&t=--3');
    expect(d.recognised).toBe(true);
    expect(d.camera).toEqual({});
    expect(d.params).toEqual({});
    expect(d.rejected.sort()).toEqual(['a', 'b', 'd', 'm', 'p', 'sx', 'sy', 't'].sort());
  });

  it('accepts only 0/1 for flags and known names for the quality preset and the colour scheme', () => {
    const d = decodeShareState('#v=1&l=true&k=2&s=1&q=extreme&rr=0&cc=yes&cs=rainbow');
    expect(d.params).toEqual({ starfield: true, overlayRings: false });
    expect(d.rejected.sort()).toEqual(['cc', 'cs', 'k', 'l', 'q']);
    for (const bad of ['constructor', '__proto__', 'Emerald', 'toString', '']) {
      const e = decodeShareState(`#v=1&cs=${bad}`);
      expect(e.params.colorScheme, bad).toBeUndefined();
      expect(e.rejected, bad).toEqual(['cs']);
    }
  });

  it('keeps the good fields when others are bad, ignores unknown and duplicate keys', () => {
    const d = decodeShareState('#v=1&d=20&d=30&zz=9&__proto__=x&constructor=y&g=0.5&b=bad');
    expect(d.camera.distance).toBe(20); // first occurrence wins
    expect(d.params.glow).toBe(0.5);
    expect(d.rejected).toEqual(['b']);
    expect(Object.keys(d.params)).toEqual(['glow']);
    expect(({} as Record<string, unknown>)['x']).toBeUndefined(); // prototype untouched
  });

  it('wraps the azimuth into (−π, π]', () => {
    const d = decodeShareState('#v=1&a=725');
    expect(d.camera.azimuth).toBeCloseTo((5 * Math.PI) / 180, 9);
  });
});
