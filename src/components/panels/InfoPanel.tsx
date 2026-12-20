import { useMemo } from 'react';
import { orbitBasis, orbitPosition } from '../../camera/orbitMath';
import { gravitationalRadiusMeters } from '../../physics/calculations/constants';
import { EVENT_HORIZON_RADIUS } from '../../physics/calculations/EventHorizon';
import { ergosphereRadius, iscoRadius, outerHorizonRadius, photonOrbitRadius } from '../../physics/calculations/Kerr';
import { kerrShadowTable, meanShadowRadius } from '../../physics/calculations/KerrShadow';
import {
  CRITICAL_IMPACT_PARAMETER,
  PHOTON_SPHERE_RADIUS,
  SHADOW_TO_HORIZON_RATIO,
  shadowAngularRadius,
} from '../../physics/calculations/PhotonSphere';
import { useSimulationStore } from '../../stores/simulationStore';
import { formatDegrees, formatLength, formatMassSolar, formatSig } from '../../utils/format';
import { PanelSection, Readout } from '../controls/Controls';

/** Left panel: live readouts computed by the physics module (never hard-coded numbers). */
export function InfoPanel() {
  const massSolar = useSimulationStore((s) => s.params.massSolar);
  const spin = useSimulationStore((s) => s.params.spin);
  const camera = useSimulationStore((s) => s.telemetry.camera);

  const rg = gravitationalRadiusMeters(massSolar); // metres per M unit
  const rs = EVENT_HORIZON_RADIUS; // in M
  const inM = (m: number) => `${formatSig(m, 3)} M`;
  const km = (m: number) => formatLength(m * rg);

  const rotating = Math.abs(spin) >= 5e-4;
  const horizon = outerHorizonRadius(spin);
  const isco = iscoRadius(spin);
  const photon = rotating ? photonOrbitRadius(spin) : PHOTON_SPHERE_RADIUS;
  const shadowNow = useMemo(() => {
    if (!rotating) return shadowAngularRadius(camera.distance);
    const view = { ...camera, azimuth: 0, shiftX: 0, shiftY: 0 };
    const b = orbitBasis(view);
    return meanShadowRadius(kerrShadowTable({ camPos: orbitPosition(view), right: b.right, up: b.up, forward: b.forward }, spin, 32));
  }, [rotating, spin, camera]);

  return (
    <aside className="panel panel-left" aria-label="Black hole information">
      <PanelSection title="Black hole">
        <dl className="readouts">
          <Readout label="Type" value={rotating ? 'Kerr' : 'Schwarzschild'} sub={rotating ? 'rotating' : 'non-rotating'} />
          <Readout label="Mass" value={formatMassSolar(massSolar)} />
          <Readout
            label="Spin a/M"
            value={rotating ? formatSig(spin, 3) : '0'}
            sub={rotating ? (spin > 0 ? 'disk turns with the hole' : 'disk turns against the hole') : 'no rotation'}
            hint="Dimensionless spin J c / (G M²). The disk always circulates the same way; a negative spin turns the hole the other way."
          />
        </dl>
      </PanelSection>

      <PanelSection title="Geometry" aside={<span className="unit-note">M = GM/c²</span>}>
        <dl className="readouts">
          <Readout
            label="Event horizon"
            value={km(horizon)}
            sub={`${inM(horizon)} · ${rotating ? 'r₊' : 'r_s'}`}
            hint={rotating ? 'Outer horizon, r₊ = GM/c² (1 + √(1 − a²)). It shrinks as the spin grows.' : 'Radius of no return, r = 2GM/c². A property of spacetime, not something you can see.'}
          />
          <Readout
            label={rotating ? 'Photon orbit' : 'Photon sphere'}
            value={km(photon)}
            sub={`${inM(photon)} · ${formatSig(photon / horizon, 3)} ${rotating ? 'r₊' : 'r_s'}`}
            hint={rotating ? 'Circular light orbit in the equatorial plane that turns with the disk. The one that turns against it is larger.' : 'Unstable circular light orbit, r = 3GM/c².'}
          />
          <Readout
            label="ISCO"
            value={km(isco)}
            sub={`${inM(isco)} · ${formatSig(isco / horizon, 3)} ${rotating ? 'r₊' : 'r_s'}`}
            hint="Innermost stable circular orbit of matter: the inner edge of a thin disk. Prograde spin lets it sit closer in."
          />
          {rotating ? (
            <Readout
              label="Ergosphere"
              value={km(ergosphereRadius(spin, Math.PI / 2))}
              sub={`${inM(ergosphereRadius(spin, Math.PI / 2))} at the equator`}
              hint="Inside it nothing can stay at rest: space itself is dragged around. It touches the horizon at the poles."
            />
          ) : (
            <Readout
              label="Shadow radius"
              value={km(CRITICAL_IMPACT_PARAMETER)}
              sub={`${formatSig(CRITICAL_IMPACT_PARAMETER, 4)} M · ${formatSig(SHADOW_TO_HORIZON_RATIO, 4)} r_s`}
              hint="What a distant observer sees as 'the black disc': 3√3 GM/c². It is larger than the horizon because gravity bends light."
            />
          )}
        </dl>
        <p className="panel-note">
          {rotating ? (
            <>The dark disc is the <strong>shadow</strong>; frame dragging flattens the side where the hole turns toward you.</>
          ) : (
            <>The dark disc you see is the <strong>shadow</strong>, ≈ {formatSig(SHADOW_TO_HORIZON_RATIO, 3)}× wider than the event horizon.</>
          )}
        </p>
      </PanelSection>

      <PanelSection title="View">
        <dl className="readouts">
          <Readout
            label="Camera distance"
            value={km(camera.distance)}
            sub={`${inM(camera.distance)} · ${formatSig(camera.distance / rs, 3)} r_s`}
          />
          <Readout label="Inclination" value={formatDegrees(camera.polar)} sub="from spin axis" />
          <Readout label="Azimuth" value={formatDegrees(camera.azimuth, 0)} />
          <Readout label="Shadow, apparent" value={formatDegrees(shadowNow)} sub="angular radius" />
        </dl>
      </PanelSection>
    </aside>
  );
}
