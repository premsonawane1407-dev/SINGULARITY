import type { ReactNode } from 'react';
import { LockIcon } from './Icons';

/** Small tag shown on controls that are not available yet, e.g. "M03". */
export function MilestoneChip({ milestone }: { milestone: number }) {
  return (
    <span className="chip chip-locked" title={`Available in Milestone ${String(milestone).padStart(2, '0')}`}>
      <LockIcon />M{String(milestone).padStart(2, '0')}
    </span>
  );
}

interface SliderProps {
  id: string;
  label: string;
  /** Slider position in [0, 1]. Callers map it to physical values (linear or logarithmic). */
  position: number;
  onPosition: (position: number) => void;
  valueText: string;
  hint?: string;
  disabled?: boolean;
  milestone?: number;
}

export function Slider({ id, label, position, onPosition, valueText, hint, disabled, milestone }: SliderProps) {
  const clamped = Math.min(1, Math.max(0, position));
  return (
    <div className={`control${disabled ? ' is-disabled' : ''}`}>
      <div className="control-head">
        <label htmlFor={id}>{label}</label>
        <span className="control-value">{milestone ? <MilestoneChip milestone={milestone} /> : valueText}</span>
      </div>
      <input
        id={id}
        className="slider"
        type="range"
        min={0}
        max={1}
        step={0.001}
        value={clamped}
        disabled={disabled}
        aria-valuetext={valueText}
        onChange={(e) => onPosition(Number(e.currentTarget.value))}
        style={{ ['--fill' as string]: `${clamped * 100}%` }}
      />
      {hint ? <p className="control-hint">{hint}</p> : null}
    </div>
  );
}

interface ToggleProps {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: string;
  disabled?: boolean;
  milestone?: number;
}

export function Toggle({ id, label, checked, onChange, hint, disabled, milestone }: ToggleProps) {
  return (
    <div className={`control control-toggle${disabled ? ' is-disabled' : ''}`}>
      <div className="control-head">
        <label id={`${id}-label`} htmlFor={id}>
          {label}
        </label>
        {milestone ? (
          <MilestoneChip milestone={milestone} />
        ) : (
          <button
            id={id}
            type="button"
            role="switch"
            aria-checked={checked}
            aria-labelledby={`${id}-label`}
            disabled={disabled}
            className={`switch${checked ? ' is-on' : ''}`}
            onClick={() => onChange(!checked)}
          >
            <span className="switch-knob" />
          </button>
        )}
      </div>
      {hint ? <p className="control-hint">{hint}</p> : null}
    </div>
  );
}

interface SegmentedProps<T extends string | number> {
  label: string;
  options: ReadonlyArray<{ value: T; label: string; title?: string }>;
  value: T;
  onChange: (value: T) => void;
  compact?: boolean;
}

export function Segmented<T extends string | number>({ label, options, value, onChange, compact }: SegmentedProps<T>) {
  return (
    <div className={`segmented${compact ? ' segmented-compact' : ''}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          title={o.title}
          className={o.value === value ? 'is-active' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** One quiet row for a control that does not exist yet — never a dead slider that looks usable. */
export function LockedRow({ label, milestone, hint }: { label: string; milestone: number; hint?: string }) {
  return (
    <li className="locked-row" title={hint ?? `${label} arrives in Milestone ${String(milestone).padStart(2, '0')}`}>
      <span>{label}</span>
      <MilestoneChip milestone={milestone} />
    </li>
  );
}

interface TabsProps<T extends string> {
  label: string;
  idPrefix: string;
  tabs: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}

/** Accessible tab strip (WAI-ARIA tabs pattern, arrow keys move between tabs). */
export function Tabs<T extends string>({ label, idPrefix, tabs, value, onChange }: TabsProps<T>) {
  const move = (index: number, delta: number) => {
    const next = tabs[(index + delta + tabs.length) % tabs.length];
    if (!next) return;
    onChange(next.value);
    document.getElementById(`${idPrefix}-tab-${next.value}`)?.focus();
  };
  return (
    <div className="segmented tabs" role="tablist" aria-label={label}>
      {tabs.map((t, i) => (
        <button
          key={t.value}
          id={`${idPrefix}-tab-${t.value}`}
          type="button"
          role="tab"
          aria-selected={t.value === value}
          aria-controls={`${idPrefix}-panel`}
          tabIndex={t.value === value ? 0 : -1}
          className={t.value === value ? 'is-active' : ''}
          onClick={() => onChange(t.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              move(i, 1);
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              move(i, -1);
            }
          }}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function IconButton({
  label,
  onClick,
  active,
  children,
  testId,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <button
      type="button"
      className={`icon-btn${active ? ' is-active' : ''}`}
      aria-label={label}
      title={label}
      aria-pressed={active}
      data-testid={testId}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function PanelSection({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="panel-section">
      <header>
        <h3>{title}</h3>
        {aside}
      </header>
      {children}
    </section>
  );
}

export function Readout({ label, value, sub, hint }: { label: string; value: ReactNode; sub?: ReactNode; hint?: string }) {
  return (
    <div className="readout" title={hint}>
      <dt>{label}</dt>
      <dd>
        <span className="readout-value">{value}</span>
        {sub ? <span className="readout-sub">{sub}</span> : null}
      </dd>
    </div>
  );
}
