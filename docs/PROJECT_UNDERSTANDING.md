# Project Understanding

_Consolidated from `START.txt`, `part 1.txt`, `part 2.txt`, `part 4.txt`, the master execution prompt, the `ref/` images and the saved origin conversation. Where sources disagree, see `DECISIONS_AND_REQUIREMENTS.md` §B._

## 1. What THE SINGULARITY is

An **interactive, browser-based black hole observatory**: a visitor opens a web page and explores a black hole in real time — orbiting it, zooming toward it, changing its mass, spin and disk, launching photons and objects at it, and watching light, matter and spacetime respond.

Tagline: *Explore the boundary between space, time and gravity.*

It is built to feel like a small space-science application, not a typical website: a dark scientific instrument UI around a large, live, GPU-rendered black hole.

### What it is not
A static image · a looping animation or video · a textured sphere · a particle ring around a black disc · a fake "lens" post-effect on ordinary 3D geometry. The founding decision (`START.txt`) is **per-pixel, physically motivated light-ray integration**.

## 2. The three-way balance

1. **Scientific honesty.** Light is traced through curved spacetime. Anything that is an approximation is labelled as such in the UI and in the docs; nothing is called "accurate" until it has passed validation against independent CPU references and published values.
2. **Cinematic quality.** *Interstellar*-grade look: a deep-black field, a luminous lensed disk, a razor-thin photon ring, filigree plasma, bloom, subtle film grading.
3. **Browser reality.** WebGL2 only (no mandatory WebGPU), no backend, no paid services, no external runtime assets; degrade gracefully on weaker GPUs and phones.

## 3. Visual direction

- Deep black background; sparse, believable stars; a few distant galaxies and faint nebulosity — never crowded.
- **Default palette: emerald, turquoise, cyan, teal, with subtle white highlights**; colours user-adjustable.
- **Primary target: `ref/1.webp`** — horizontal, near edge-on, emerald disk, tall lensed arch over the shadow, thin bright mid-plane band, and a lower secondary arc (arising from lensing, not mirroring).
- **Must also support every other viewing angle**: face-on shows a near-circular ring system (`ref/3.jpg` mood); tilted views follow `ref/6.jpg`.
- Physical cues to preserve from `ref/4.jpg`: Einstein ring, photon-sphere edge, disk inner edge at the ISCO, and Doppler asymmetry (one side hotter/brighter).
- Event horizon vs shadow: the dark area is the **apparent shadow** (≈2.6× the horizon radius for a distant observer), not the horizon; the UI must make the distinction.

## 4. Experience, by capability

**Rendering:** event-horizon shadow · procedural turbulent accretion disk · photon ring (including higher-order images) · gravitational lensing of the background and of the disk's far side · gravitational redshift · relativistic Doppler shift and beaming · rotation and frame dragging · bloom and grading.

**Interaction:** orbit / zoom / pan / presets (face-on, edge-on, side, close-up, wide, cinematic approach) · pause, resume, time multiplier · mass, spin, disk temperature, brightness, rotation direction · toggles for lensing, Doppler, starfield, photon ring · reset.

**Experiments:** launch photons, asteroids, planets, probes · show orbit paths, capture, escape, tidal disruption, distance readouts · clearly separate *simplified* orbital demos from *full relativistic geodesics*.

**Observatory UI:** top bar (logo · Observatory/Physics modes · Settings) · left info panel (type, mass, spin, horizon radius, photon sphere, camera distance) · right control panel · bottom transport (pause, time, presets, reset, performance). Dark with subtle green/cyan accents; panels must not needlessly cover the black hole; every visible control must actually work.

## 5. Engineering stance (from all sources)

- React + TypeScript + Vite UI; **direct Three.js/WebGL2 renderer with custom GLSL**, independent of React.
- Physics engine ⟂ rendering engine ⟂ UI. TypeScript throughout; physics has a float64 CPU reference.
- Zustand for state; Vitest for numeric reference tests; Playwright for browser tests.
- Procedural assets wherever possible; every external asset's licence verified; no backend; works offline.
- Performance targets: 60 FPS on capable desktops, ≥30 FPS fallback, adaptive resolution, DPR cap, LOW/MEDIUM/HIGH/ULTRA presets; **never silently reduce physical accuracy to gain frames** — expose the approximation.
- Build in controlled milestones; Schwarzschild validated before Kerr; docs reviewed before the ray-tracing engine begins.

## 6. Milestone roadmap (master prompt, current)

| # | Milestone | Core outcome |
|---|---|---|
| 01 | Project Foundation | Vite/React/TS app, WebGL2 Three.js renderer, camera system, observatory shell, runs locally |
| 02 | Initial Black Hole | Shadow, procedural disk, photon-ring *approximation*, starfield, bloom, match `ref/1.webp` |
| 03 | Schwarzschild Physics | Geodesic integration, real lensing, disk intersections, validated numerics |
| 04 | Interactive Observatory | Orbit/zoom/pan/presets, parameter controls, time controls |
| 05 | Advanced Rendering | Doppler, redshift, higher-order images, photon-ring rendering, plasma turbulence |
| 06 | Kerr Physics | Spin, frame dragging, Kerr geodesics, validation |
| 07 | Experiments | Photon/asteroid launchers, trajectories, capture/escape, tidal disruption |
| 08 | Cinematic Experience | Camera transitions, guided tour, sound, annotations |
| 09 | Optimisation & Release | Profiling, adaptive resolution, presets, mobile, browser matrix, deployment |

## 7. Where the project stands today (2026-12-20)

Documentation phase complete; Milestone 01 foundation built — see `DEVELOPMENT_LOG.md` and `TASKS.md` for the exact status of every item and `PROJECT_ARCHITECTURE.md` for the design. **No gravitational lensing exists yet**; the Milestone-01 view is explicitly labelled as a flat-space foundation.
