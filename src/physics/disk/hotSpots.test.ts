import { describe, expect, it } from 'vitest';
import { HOT_SPOTS, HOT_SPOT_COUNT, HOT_SPOT_TEMPERATURE_BOOST, hotSpotAzimuth, hotSpotField } from './hotSpots';
import { AZIMUTH_SENSE, orbitalAngularVelocity } from './thinDisk';

const TAU = 2 * Math.PI;
const wrap = (a: number) => a - TAU * Math.floor((a + Math.PI) / TAU);

describe('hot spots', () => {
  it('there are six, all inside the default disk (6 M < r < 30 M), outside the ISCO edge fade, and sorted by radius', () => {
    expect(HOT_SPOT_COUNT).toBe(6);
    let previous = 6;
    for (const s of HOT_SPOTS) {
      expect(s.radius).toBeGreaterThan(previous);
      expect(s.radius).toBeLessThan(30);
      previous = s.radius;
    }
  });

  it('start azimuths are spread around the disk (golden angle): no two within 30° of each other', () => {
    for (let i = 0; i < HOT_SPOTS.length; i++) {
      for (let j = i + 1; j < HOT_SPOTS.length; j++) {
        expect(Math.abs(wrap(HOT_SPOTS[i]!.azimuth0 - HOT_SPOTS[j]!.azimuth0))).toBeGreaterThan((30 * Math.PI) / 180);
      }
    }
  });

  it('every spot orbits in the sense of the disk: azimuth decreases with time', () => {
    for (const s of HOT_SPOTS) {
      const dt = 0.5;
      const step = wrap(hotSpotAzimuth(s, dt, 1) - hotSpotAzimuth(s, 0, 1));
      expect(Math.sign(step)).toBe(AZIMUTH_SENSE);
    }
  });

  it('the angular rate is the Keplerian rate of the spot\'s own radius times the visual spin: inner spots lap outer ones', () => {
    const spin = 4.6;
    const rates = HOT_SPOTS.map((s) => Math.abs(wrap(hotSpotAzimuth(s, 0.1, spin) - hotSpotAzimuth(s, 0, spin))) / 0.1);
    HOT_SPOTS.forEach((s, i) => expect(rates[i]).toBeCloseTo(orbitalAngularVelocity(s.radius) * spin, 10));
    for (let i = 1; i < rates.length; i++) expect(rates[i]!).toBeLessThan(rates[i - 1]!);
  });

  it('after one full period the spot is back where it started; with spin 0 it never moves', () => {
    const s = HOT_SPOTS[2]!;
    const spin = 3;
    const period = TAU / (orbitalAngularVelocity(s.radius) * spin);
    expect(Math.abs(wrap(hotSpotAzimuth(s, period, spin) - hotSpotAzimuth(s, 0, spin)))).toBeLessThan(1e-9);
    expect(hotSpotAzimuth(s, 123.4, 0)).toBe(hotSpotAzimuth(s, 0, 0));
  });

  it('the field peaks at a spot\'s centre (≈ 1), is symmetric, and vanishes far away', () => {
    const s = HOT_SPOTS[1]!;
    const centre = hotSpotField(s.radius, hotSpotAzimuth(s, 2, 1), 2, 1);
    expect(centre).toBeGreaterThan(0.99);
    expect(centre).toBeLessThan(1.05);
    const a0 = hotSpotAzimuth(s, 2, 1);
    expect(hotSpotField(s.radius, a0 + 0.1, 2, 1)).toBeCloseTo(hotSpotField(s.radius, a0 - 0.1, 2, 1), 12);
    expect(hotSpotField(s.radius + 6, a0, 2, 1)).toBeLessThan(0.01);
    expect(hotSpotField(s.radius, a0 + Math.PI, 2, 1)).toBeLessThan(0.05);
  });

  it('the field moves with the spot: the maximum along a ring sits at the spot\'s azimuth at every time', () => {
    const s = HOT_SPOTS[3]!;
    for (const t of [0, 3, 11, 40]) {
      let best = -1;
      let at = 0;
      for (let k = 0; k < 3600; k++) {
        const az = -Math.PI + (k / 3600) * TAU;
        const f = hotSpotField(s.radius, az, t, 1);
        if (f > best) {
          best = f;
          at = az;
        }
      }
      expect(Math.abs(wrap(at - hotSpotAzimuth(s, t, 1)))).toBeLessThan(0.003);
    }
  });

  it('the temperature boost is moderate (30 %), so brightness rises ≈ 2.9× at a spot centre', () => {
    expect(HOT_SPOT_TEMPERATURE_BOOST).toBeCloseTo(0.3, 12);
    expect((1 + HOT_SPOT_TEMPERATURE_BOOST) ** 4).toBeGreaterThan(2.8);
    expect((1 + HOT_SPOT_TEMPERATURE_BOOST) ** 4).toBeLessThan(3);
  });
});
