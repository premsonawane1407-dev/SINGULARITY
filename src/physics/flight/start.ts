import type { Vec3 } from '../../camera/orbitMath';
import type { MissionStart } from '../../game/missions';
import { circularSpeed, directionFromHeading } from '../particles/kerrParticle';

/** Position (scene axes) and velocity relative to the local ZAMO of a mission start. */
export function startState(start: MissionStart, spin: number): { position: Vec3; beta: Vec3; speed: number } {
  const polar = (start.polarDeg * Math.PI) / 180;
  const azimuth = (start.azimuthDeg * Math.PI) / 180;
  const position = {
    x: start.r * Math.sin(polar) * Math.cos(azimuth),
    y: start.r * Math.cos(polar),
    z: start.r * Math.sin(polar) * Math.sin(azimuth),
  };
  const direction = directionFromHeading(position, (start.headingDeg * Math.PI) / 180, (start.tiltDeg * Math.PI) / 180);
  // the circular-orbit speed at the start's radius (in the disk plane); the start is within a few degrees of it
  const speed = circularSpeed(start.r, spin, Math.abs(start.headingDeg) > 90) * start.speedFactor;
  return { position, beta: { x: direction.x * speed, y: direction.y * speed, z: direction.z * speed }, speed };
}
