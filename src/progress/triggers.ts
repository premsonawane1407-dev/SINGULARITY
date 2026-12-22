/**
 * Watches what the player actually does in the observatory and records it: objectives are completed by doing the thing,
 * not by pressing a "done" button. (The other two places report their own events.)
 */
import { shellStore } from '../shell/shellStore';
import { experimentStore } from '../stores/experimentStore';
import { flightStore } from '../stores/flightStore';
import { simulationStore } from '../stores/simulationStore';
import { progressStore } from './progressStore';

export function installProgressTriggers(): () => void {
  const progress = () => progressStore.getState();
  const inObservatory = () => shellStore.getState().screen === 'blackhole';
  let unbent = false;

  const arrive = (screen: string) => {
    if (screen === 'blackhole') {
      progress().setLastZone('blackhole');
      progress().complete('bh-arrive');
    } else if (screen === 'solar') {
      progress().setLastZone('solar');
      progress().discover('sun');
      progress().discover('kepler');
    } else if (screen === 'gravity') {
      progress().setLastZone('gravity');
      progress().discover('gravity');
    }
  };
  arrive(shellStore.getState().screen);

  const off = [
    shellStore.subscribe((s, prev) => {
      if (s.screen !== prev.screen) arrive(s.screen);
    }),
    simulationStore.subscribe((s, prev) => {
      if (!inObservatory()) return;
      if (s.telemetry !== prev.telemetry && s.telemetry && s.telemetry.camera.distance <= 18) progress().discover('photon-ring');
      if (s.params === prev.params) return;
      const p = s.params;
      if (!p.lensing) unbent = true;
      else if (unbent) progress().complete('bh-lensing');
      if (Math.abs(p.spin) >= 0.9) progress().complete('bh-spin');
      if (p.doppler >= 0.9 && p.doppler !== prev.params.doppler) progress().discover('doppler');
      if ((p.overlayRings && !prev.params.overlayRings) || (p.imageOrder === 'ring' && prev.params.imageOrder !== 'ring')) progress().discover('photon-ring');
    }),
    experimentStore.subscribe((s, prev) => {
      if (inObservatory() && s.readouts.length > prev.readouts.length) progress().complete('bh-launch');
    }),
    flightStore.subscribe((s, prev) => {
      if (s.phase === 'flying' && prev.phase !== 'flying') progress().complete('bh-fly');
      if (s.mission?.status === 'complete' && prev.mission?.status !== 'complete' && s.missionId !== 'free' && s.missionId !== 'tour') progress().complete('bh-mission');
    }),
  ];
  return () => {
    for (const fn of off) fn();
  };
}
