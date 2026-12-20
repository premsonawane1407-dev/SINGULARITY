import { useSimulationController } from '../../app/providers/SimulationProvider';
import { useSimulationStore, simulationStore } from '../../stores/simulationStore';
import { uiStore } from '../../stores/uiStore';
import { copyText } from '../../utils/clipboard';
import { downloadBlob, timestampedName } from '../../utils/download';
import { buildShareUrl, type SharedState } from '../../utils/shareState';
import { PanelSection, Toggle } from '../controls/Controls';

function currentShareState(camera: SharedState['camera']): SharedState {
  const p = simulationStore.getState().params;
  return {
    camera,
    params: {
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
      colorScheme: p.colorScheme,
    },
  };
}

/** Third tab of the controls panel: overlays, sharing, image export, reset. */
export function ToolsTab() {
  const controller = useSimulationController();
  const params = useSimulationStore((s) => s.params);
  const setOverlayRings = useSimulationStore((s) => s.setOverlayRings);
  const setOverlayCritical = useSimulationStore((s) => s.setOverlayCritical);
  const resetVisuals = useSimulationStore((s) => s.resetVisuals);
  const notice = (text: string) => uiStore.getState().showNotice(text);

  const copyLink = async () => {
    if (!controller) return;
    const base = window.location.origin + window.location.pathname;
    const url = buildShareUrl(base, currentShareState({ ...controller.camera.state }));
    if (await copyText(url)) {
      notice('Link copied — it reopens this exact view');
    } else {
      // Some browsers block clipboard access; the address bar is then the way to copy it.
      window.history.replaceState(null, '', url);
      notice('Copying was blocked — the link is now in the address bar');
    }
  };

  const saveImage = async () => {
    if (!controller) return;
    try {
      const blob = await controller.captureImage();
      downloadBlob(blob, timestampedName('singularity', 'png'));
      notice('Image saved (no interface, current view)');
    } catch (error) {
      notice(error instanceof Error ? error.message : 'Could not save the image');
    }
  };

  return (
    <>
      <PanelSection title="Overlays">
        <Toggle
          id="ctl-overlay-rings"
          label="Radius rings"
          checked={params.overlayRings}
          onChange={setOverlayRings}
          hint="Amber lines every 5 M in the disk plane, and the inner edge (ISCO, 6 M). Lensing bends them like the disk, so the lower arc shows them too."
        />
        <Toggle
          id="ctl-overlay-critical"
          label="Shadow edge (critical curve)"
          checked={params.overlayCritical}
          onChange={setOverlayCritical}
          hint="The exact analytic edge, b = 3√3 M. The integrated photon ring should lie on it."
        />
      </PanelSection>

      <PanelSection title="Share and save">
        <div className="chips" role="group" aria-label="Share and save">
          <button type="button" className="chip chip-button" onClick={copyLink} title="Copy a link that reopens this exact view" data-testid="copy-link">
            Copy link
          </button>
          <button type="button" className="chip chip-button" onClick={saveImage} title="Save the current view as a PNG (no interface)" data-testid="save-image">
            Save image
          </button>
          <button type="button" className="chip chip-button" onClick={() => { resetVisuals(); notice('Settings reset to defaults'); }} title="Back to the default look; the camera and time settings are kept" data-testid="reset-settings">
            Reset settings
          </button>
        </div>
        <p className="control-hint">Links carry the camera and the visual settings, nothing personal. Images are made on this device.</p>
      </PanelSection>
    </>
  );
}
