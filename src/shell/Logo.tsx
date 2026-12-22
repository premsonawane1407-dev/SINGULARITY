/** The game's wordmark: a small "THE", a wide "SINGULARITY" and a horizon line with its dot. */
export function Logo({ size }: { size: 'xl' | 'md' }) {
  return (
    <h1 className={`logo logo-${size}`} aria-label="THE SINGULARITY">
      <span className="logo-the" aria-hidden="true">
        THE
      </span>
      <span className="logo-name" aria-hidden="true">
        SINGULARITY
      </span>
      <span className="logo-horizon" aria-hidden="true">
        <i />
      </span>
    </h1>
  );
}
