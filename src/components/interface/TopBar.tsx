import { shellStore } from '../../shell/shellStore';
import { useUiStore, type AppMode } from '../../stores/uiStore';
import { IconButton, Segmented } from '../controls/Controls';
import { EyeOffIcon, LogoMark, PanelLeftIcon, PanelRightIcon, SettingsIcon } from '../controls/Icons';

export function TopBar() {
  const mode = useUiStore((s) => s.mode);
  const setMode = useUiStore((s) => s.setMode);
  const leftOpen = useUiStore((s) => s.leftOpen);
  const rightOpen = useUiStore((s) => s.rightOpen);
  const settingsOpen = useUiStore((s) => s.settingsOpen);
  const toggleLeft = useUiStore((s) => s.toggleLeft);
  const toggleRight = useUiStore((s) => s.toggleRight);
  const toggleHidden = useUiStore((s) => s.toggleInterfaceHidden);
  const setSettingsOpen = useUiStore((s) => s.setSettingsOpen);

  return (
    <header className="topbar">
      <div className="brand">
        <button type="button" className="brand-menu" aria-label="Menu (Esc)" title="Menu (Esc)" data-testid="open-menu" onClick={() => shellStore.getState().open('pause')}>
          <LogoMark />
        </button>
        <div className="brand-text">
          <h1>THE SINGULARITY</h1>
          <p>Sagittarius A* · Observatory</p>
        </div>
      </div>

      <nav className="mode-tabs" aria-label="Application mode">
        <Segmented<AppMode>
          label="Mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'observatory', label: 'Observatory', title: 'Explore the black hole' },
            { value: 'experiments', label: 'Experiments', title: 'Launch light, probes and stars and watch what the black hole does to them (E)' },
            { value: 'flight', label: 'Fly', title: 'Pilot a ship in first person: missions, a cinematic descent, relativistic sky (F)' },
            { value: 'physics', label: 'Physics', title: 'What is being computed, and how accurately (P)' },
          ]}
        />
      </nav>

      <div className="topbar-actions">
        <IconButton label="Toggle information panel" onClick={toggleLeft} active={leftOpen} testId="toggle-left">
          <PanelLeftIcon />
        </IconButton>
        <IconButton label="Toggle controls panel" onClick={toggleRight} active={rightOpen} testId="toggle-right">
          <PanelRightIcon />
        </IconButton>
        <IconButton label="Hide interface (H)" onClick={toggleHidden} testId="hide-ui">
          <EyeOffIcon />
        </IconButton>
        <IconButton label="Settings" onClick={() => setSettingsOpen(!settingsOpen)} active={settingsOpen} testId="settings">
          <SettingsIcon />
        </IconButton>
      </div>
    </header>
  );
}
