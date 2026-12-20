import { gravitationalRadiusMeters } from '../../physics/calculations/constants';
import { EVENT_HORIZON_RADIUS } from '../../physics/calculations/EventHorizon';
import { ISCO_RADIUS } from '../../physics/calculations/ISCO';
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
  const camera = useSimulationStore((s) => s.telemetry.camera);

  const rg = gravitationalRadiusMeters(massSolar); // metres per M unit
  const rs = EVENT_HORIZON_RADIUS; // in M
  const inM = (m: number) => `${formatSig(m, 3)} M`;
  const km = (m: number) => formatLength(m * rg);

  const shadowNow = shadowAngularRadius(camera.distance);

  return (
    <aside className="panel panel-left" aria-label="Black hole information">
      <PanelSection title="Black hole">
        <dl className="readouts">
          <Readout label="Type" value="Schwarzschild" sub="non-rotating" />
          <Readout label="Mass" value={formatMassSolar(massSolar)} />
          <Readout label="Spin a/M" value="0" sub="fixed until Milestone 06" />
        </dl>
      </PanelSection>

      <PanelSection title="Geometry" aside={<span className="unit-note">M = GM/c²</span>}>
        <dl className="readouts">
          <Readout
            label="Event horizon"
            value={km(EVENT_HORIZON_RADIUS)}
            sub={`${inM(EVENT_HORIZON_RADIUS)} · r_s`}
            hint="Radius of no return, r = 2GM/c². A property of spacetime, not something you can see."
          />
          <Readout
            label="Photon sphere"
            value={km(PHOTON_SPHERE_RADIUS)}
            sub={`${inM(PHOTON_SPHERE_RADIUS)} · ${formatSig(PHOTON_SPHERE_RADIUS / rs, 3)} r_s`}
            hint="Unstable circular light orbit, r = 3GM/c²."
          />
          <Readout
            label="ISCO"
            value={km(ISCO_RADIUS)}
            sub={`${inM(ISCO_RADIUS)} · ${formatSig(ISCO_RADIUS / rs, 3)} r_s`}
            hint="Innermost stable circular orbit of matter: the inner edge of a thin disk."
          />
          <Readout
            label="Shadow radius"
            value={km(CRITICAL_IMPACT_PARAMETER)}
            sub={`${formatSig(CRITICAL_IMPACT_PARAMETER, 4)} M · ${formatSig(SHADOW_TO_HORIZON_RATIO, 4)} r_s`}
            hint="What a distant observer sees as 'the black disc': 3√3 GM/c². It is larger than the horizon because gravity bends light."
          />
        </dl>
        <p className="panel-note">
          The dark disc you see is the <strong>shadow</strong>, ≈ {formatSig(SHADOW_TO_HORIZON_RATIO, 3)}× wider than the event horizon.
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
