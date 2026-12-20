import { describe, expect, it } from 'vitest';
import type { MissionStart } from '../../game/missions';
import { circularSpeed } from '../particles/kerrParticle';
import { startState } from './start';

const base: MissionStart = { r: 20, polarDeg: 90, azimuthDeg: 0, headingDeg: 0, tiltDeg: 0, speedFactor: 1 };

describe('where and how fast a mission starts', () => {
  it('puts the ship at the stated distance, polar angle and azimuth (scene axes: spin along +Y)', () => {
    const s = startState({ ...base, r: 12, polarDeg: 60, azimuthDeg: 90 }, 0.5);
    expect(Math.hypot(s.position.x, s.position.y, s.position.z)).toBeCloseTo(12, 12);
    expect(s.position.y).toBeCloseTo(12 * Math.cos(Math.PI / 3), 12);
    expect(s.position.x).toBeCloseTo(0, 10);
    expect(s.position.z).toBeCloseTo(12 * Math.sin(Math.PI / 3), 12);
  });

  it('the speed is the stated fraction of the circular-orbit speed, along a horizontal heading for a prograde start', () => {
    for (const spin of [0, 0.9, -0.5]) {
      const s = startState({ ...base, speedFactor: 0.6 }, spin);
      expect(s.speed).toBeCloseTo(0.6 * circularSpeed(20, spin, false), 12);
      expect(Math.hypot(s.beta.x, s.beta.y, s.beta.z)).toBeCloseTo(s.speed, 12);
      expect(Math.abs(s.beta.y)).toBeLessThan(1e-12); // in the disk plane, heading along the orbit
      expect(s.beta.x * s.position.x + s.beta.z * s.position.z).toBeCloseTo(0, 10); // perpendicular to the radius
    }
  });

  it('a retrograde heading uses the retrograde circular speed, and heading −90° points inwards', () => {
    const retro = startState({ ...base, headingDeg: 180 }, 0.9);
    expect(retro.speed).toBeCloseTo(circularSpeed(20, 0.9, true), 12);
    const inward = startState({ ...base, headingDeg: -90 }, 0);
    expect(inward.beta.x).toBeLessThan(0); // the ship is at +x, so "in" is −x
  });
});
