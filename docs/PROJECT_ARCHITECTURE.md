# Project Architecture

_Status: the principles and data flow date from Milestone 01; the module map and §9 are kept up to date to Milestone 09. "Planned" is never presented as "built"; see `TASKS.md` for status._

## 1. Principles

1. **Three independent layers** (decision D-06): physics (pure maths, no DOM, no GPU) ⟂ rendering (GPU, no React) ⟂ interface (React, no GL calls). Dependencies point one way only.
2. **The renderer does not know React exists** (D-04). It is driven by a `SimulationController` that owns a canvas, a render loop and a Zustand *vanilla* store. React reads the store; React never calls Three.js.
3. **One source of truth per number.** The CPU functions in `src/physics/calculations/` feed both the readouts and the shader uniforms (e.g. the analytic shadow angle). The browser test then checks the GPU image against an *independently coded* formula (see `TESTING.md`).
4. **Never fake functionality.** Controls that need a later milestone are listed as such (`LockedRow`) instead of drawn as dead sliders; every physics mode is labelled (D-08); nothing is "validated" until a test says so.
5. **Works offline, no backend, no paid services** (D-12). No runtime network requests.

## 2. Layers and data flow

```
┌────────────────────────────── React interface (src/app, src/components, src/hooks) ───────────────────────────┐
│ TopBar · InfoPanel · ControlsPanel · BottomBar · PhysicsPanel · SettingsPopover · StatusOverlay                 │
│   reads  ── useSimulationStore / useUiStore (zustand)           writes ── store actions, controller.flyToPreset │
└──────────────────────────────────────┬──────────────────────────────────────────────────────────────────────────┘
                                       │ vanilla zustand stores (src/stores) — the only shared state
┌──────────────────────────────────────▼──────────────────────────────────────────────────────────────────────────┐
│ SimulationController (src/simulation)                                                                           │
│   owns <canvas>, rAF loop, simulation clock (pause / time scale), dirty-flag render-on-demand, telemetry @ 4 Hz  │
│   CameraController (src/camera): pointer/touch/wheel/keys → smoothed orbit state + lens shift                   │
└───────────────┬───────────────────────────────────────────────┬─────────────────────────────────────────────────┘
                │ FrameInputs {camera, fov, shadowAngle, …}      │ calls pure functions
┌───────────────▼───────────────────────────────┐   ┌───────────▼────────────────────────────────────────────────┐
│ Rendering (src/rendering, src/simulation/*)   │   │ Physics (src/physics) — float64 CPU                         │
│ BlackHoleRenderer → BlackHoleScene →          │   │ calculations/: constants, EventHorizon, PhotonSphere, ISCO │
│ BlackHoleMaterial (ShaderMaterial, GLSL3)     │   │ (later: geodesics, disk model, Kerr, test particles)       │
│ PostPipeline: Render → [bloom] → OutputPass   │   │ Unit-tested against independent derivations               │
│ shaders: blackhole.vert/frag + chunks         │   └────────────────────────────────────────────────────────────┘
└───────────────────────┬───────────────────────┘
                        ▼ WebGL2 (Three.js WebGLRenderer, HalfFloat HDR targets, ACES tone-mapping)
```

### 2.1 Frame loop
`requestAnimationFrame` → `dt` (clamped) → simulation clock advances unless paused → `camera.update(dt)` → render **only if** the scene is dirty, the camera moved, or something is animated (so a paused, still scene costs nothing: telemetry reports `idle`) → telemetry is published to the store every 250 ms, never per frame (no React churn).

### 2.2 Camera model
Orbit about the black hole (spin axis +Y, polar angle from +Y). Right-handed basis `forward = −e_r, up = −e_θ, right = −e_φ`. **Pan is an image-plane lens shift** (P-02), not a translation, so the camera always sits at a well-defined radius. Distance is clamped to ≥ 3 M (P-03). Presets are eased flights; the first view is chosen so the shadow silhouettes against the procedural sky.

### 2.3 Render-resolution policy
Quality presets only change the render resolution scale and DPR cap in Milestone 01 (P-08); later they also set the integration step cap and the number of higher-order images.

### 2.4 The game around the simulation (D-22, P-32)

```
App → SimulationProvider → Shell
  Shell: screen (title · menu · map · blackhole · solar · gravity) + overlay (pause · codex · missions · settings · credits) + journey (warp)
    ├─ ObservatoryCanvas   the black hole: created once, kept alive; a backdrop behind menus, suspended in other places
    ├─ ObservatoryLayout   the interface of Milestones 01–09, shown only in that place
    ├─ SolarZone (lazy)    SolarScene (Three.js) + ephemeris + its own store
    ├─ GravityZone (lazy)  GravityScene (2-D canvas) + nbody + watch (objective rules)
    └─ overlays, toasts, warp
  progress/  catalogue + progressStore (zustand) + save (IndexedDB, versioned, validated) + triggers (observes the simulation stores)
  audio/     engine (mixer) + kit + cues + scenes + director (observes clicks and stores; no component plays sounds for plain UI)
```

The simulation knows nothing about the game: progress and sound only *observe* its stores, so the observatory behaves the
same with or without them. Screens are not URLs; only the first one is read from the address (`?zone=`, share links).

## 3. Module map (as built)

```
src/
  main.tsx, app/            App, StrictMode, ErrorBoundary, SimulationProvider, ObservatoryLayout, styles.css
  components/               controls/ (Slider, Toggle, Segmented, Tabs, LockedRow, IconButton, icons)
                            interface/ (TopBar, PhysicsBadge)  flight/ (FlightLayer: menu, HUD, view chip, result)  panels/ (Info, Controls, ColourTab, ToolsTab, ExperimentsPanel, BottomBar)
                            overlays/ (PhysicsPanel, SettingsPopover, StatusOverlay)  ObservatoryCanvas
  hooks/useHotkeys.ts       keyboard shortcuts (Space, H, R, A, L, O, P, E, F, Esc, 1–6; in Fly mode only Esc, H, F — the pilot's keys belong to FlightController)
  stores/                   simulationStore.ts (params, telemetry, status), uiStore.ts (panels, mode),
                            experimentStore.ts (launcher draft, star radius, readouts of the bodies),
                            flightStore.ts (phase, mission, readouts, captions, HUD markers)
  simulation/               SimulationController, adaptiveResolution (frame-time governor; + tests), SimulationState (quality budgets, mass presets, spin presets,
                            PHYSICS_MODES registry), BlackHoleRenderer, BlackHoleScene,
                            kerrFrameData (per-spin disk table / gain / hot spots and per-view shadow table, cached),
                            experimentFrame (bodies → markers and trails for the volume; colours, brightness, box-size rule),
                            FlightController (the ship, attitude and controls, mission, landmarks, tour, audio; produces the pilot's frame each frame; no drawing)
  camera/                   CameraController, CameraPresets, orbitMath, viewRay (CPU twin of the shader's pixel→ray code, including the pilot's aberration) (+ tests)
  rendering/                experimentVolume.ts (96³ RGBA8 emission volume: Gaussian markers, continuous trails, box sizes; + tests), capabilities.ts, colorSchemes.ts (disk colour schemes → 16-stop ramps + legend; + tests), materials/BlackHoleMaterial.ts,
                            postprocessing/PostPipeline.ts, shaders/{blackhole.vert,blackhole.frag, chunks/{noise,starfield}.glsl, index.ts},
                            ship/ (ShipOverlay: second scene drawn over the picture with a cleared depth buffer; shuttleModel and cockpitModel: procedural geometry, dashboard screens from the real readings — P-30)
  physics/calculations/     constants, EventHorizon, PhotonSphere, ISCO, Kerr (horizons, ISCO, circular orbits, ZAMO frame, Carter potentials),
                            KerrShadow (Bardeen curve → picture-plane table) (+ tests)
  physics/geodesics/        kerrRay (float64 twin of the shader's Carter / Mino-time tracer + KERR_RAY_SETTINGS shared with the shader),
                            kerrHamiltonianReference (test-only, independent integrator), schwarzschildRay (Binet tracer, now a
                            cross-check for spin 0), deflection (independent quadrature, weak/strong-field laws) (+ tests)
  physics/disk/             thinDisk (T(r) profile, Ω(r; a), orbital period, rotation sense, frequency shift g), hotSpots (orbiting patches that follow the ISCO, CPU twin of the shader), novikovThorne (Schwarzschild flux), kerrDisk (Page–Thorne flux for any spin, 128-entry table, g with the ZAMO observer, equal-luminosity gain), blackbody (Planck → CIE 1931 → sRGB) (+ tests)
  physics/particles/        kerrParticle (Kerr geodesic engine for matter and light: launch map, u-form RK4, Hermite sampling), kerrParticleReference
                            (test-only independent Hamiltonian integrator), tidal (closed-form Kerr tidal tensor, units), tidalReference (test-only
                            numerical Riemann tensor), pseudoNewtonian (Paczyński–Wiita model), experiment (launch spec, presets, both engines behind
                            one interface, trails, the Experiment manager with disruption into fragments) (+ tests)
  physics/flight/           observer (aberration, Doppler, velocity addition), ship (Kerr geodesic with burns, fuel, clocks, tide), attitude (look / roll / projection), start (mission start state) (+ tests)
  game/                     missions (five missions and their rules), landmarks (ergosphere, ISCO, photon region, horizon; the tour) (+ tests)
  audio/                    engine (one context, mixer, ducking, muffling; silent under automation but records what was asked), kit (tones, noise, bells, hall reverb),
                            cues (every one-shot sound), scenes (the score and room tone of each place), director (listens to the interface and the stores),
                            flightAudio (the ship's drone, wind and engine)
  shell/                    Shell, shellStore, TitleScreen, MainMenu, StarChart, Overlays (pause, missions, settings, credits), CodexScreen,
                            Hud (zone header and buttons), Toasts, Warp, Logo, menuNav (arrows / WASD / gamepad)
  zones/solar/              ephemeris (JPL approximate elements; + tests), bodies, shaders, SolarScene, SolarZone, solarStore
  zones/gravity/            nbody (velocity Verlet, merging, prediction; + tests), presets, watch (objective rules), GravityScene, GravityZone
  progress/                 catalogue (places, objectives, codex entries, ranks), codexText, save (IndexedDB), progressStore, triggers (+ tests)
  app/game.css, assets/     the game's styles; the Singularity Display typeface (built by scripts/make-font.mjs)
  utils/                    format.ts (+ tests), debug.ts (window.__SINGULARITY__ in DEV or ?debug),
                            shareState.ts (share-link encode / validated decode; + tests), clipboard.ts, download.ts
tests/e2e/                  Playwright (installed Edge): foundation, blackhole, kerr, experiments, flight, rotation, advanced, observatory, colour, interface, robustness, capture (opt-in)
tests/release/            tests of the production build, served by a small static server below a sub-path
public/                   sw.js (offline cache; the build fills in the file list), manifest.webmanifest, icon.svg
scripts/                  check-bundle.mjs (size budget), make-font.mjs (draws the typeface and writes the two TTF files)
.github/workflows/        pages.yml (check, build, publish to GitHub Pages, release zip on tags)
docs/                       this folder
ref/                        user's reference images (never bundled)
```
The cinematic mode of Milestone 08 lives in `physics/flight/`, `game/`, `audio/`, `rendering/ship/`, `simulation/FlightController` and `components/flight/` (the picture comes from the same shader, `uPilot`, P-27; the shuttle or cockpit is drawn over it by `ShipOverlay`, P-30). Planned folders that do **not** exist yet: none. (The experiments live in `physics/particles/` and the panel; the markers reach the picture through `simulation/experimentFrame` → `BlackHoleScene` → the volume texture the fragment shader samples, P-25.) (Kerr lives in `calculations/`, `geodesics/` and `disk/` next to the Schwarzschild code, and in the one fragment shader: a single integrator serves every spin, P-22.)

## 4. Dependency evaluation (decision D-05 + "do not install blindly")

| Package | Installed | Why / why not |
|---|---|---|
| `three` 0.187 | **yes** | Renderer, render targets, EffectComposer/OutputPass. Used directly, no wrapper (D-04). MIT. |
| `react`, `react-dom` 19 | **yes** | Interface only. |
| `zustand` 5 | **yes** | Tiny; the vanilla store lets the non-React controller share state with React. |
| `vite` 8, `@vitejs/plugin-react`, `typescript` | **yes** (dev) | Build, HMR, strict types. `.glsl?raw` imports need no plugin. |
| `vitest` 5 | **yes** (dev) | Pure-maths tests, fast. |
| `@playwright/test` | **yes** (dev) | Browser tests against the **installed Edge** (`channel: 'msedge'`) — no browser download (P-04). |
| `@types/*` | **yes** (dev) | three, react, react-dom, node. |
| `@react-three/fiber`, `drei`, `postprocessing` | **no** | The renderer is one full-screen pass; R3F adds a reconciler and no value (C-02). Reconsider only for secondary 3-D gizmos (M07). |
| `leva` | **no** | The real panels are required anyway (C-03). |
| `framer-motion`, `lucide-react`, UI kits | **no** | Small inline SVG icons and CSS transitions suffice; fewer bytes, no licence review. |
| `three-stdlib`, `gl-matrix`, `mathjs` | **no** | No need yet; physics is hand-written and tested. |
| Fonts | own typeface + system stack | Singularity Display is drawn and built in this repository (P-33); body text uses the system font. Nothing is downloaded. |

Licences (read from the `license` field of `package-lock.json`, 105 packages, 2026-12-20): runtime packages shipped to users — `three`, `react`, `react-dom`, `zustand` — are all **MIT**. Dev-only tooling is MIT, Apache-2.0 (TypeScript, Playwright), ISC, BSD-3-Clause, and **MPL-2.0** for `lightningcss` (a Vite build dependency; MPL-2.0 is file-level copyleft and applies only if its own files are modified or redistributed — it is not bundled into the app). No package has a missing licence. Re-scan in Milestone 09. Bundle at the first Milestone 01 build: 805 kB JS (218 kB gzip), dominated by three.js; tree-shaking and code-splitting are Milestone 09 work.

## 5. State

| Store | Holds | Written by | Read by |
|---|---|---|---|
| `simulationStore` | `params` (mass, quality, exposure, starfield, pause, time scale, auto-orbit, reduced motion), `telemetry` (fps, frame ms, camera, sim time, GPU, buffer size, idle, software), `status` | UI actions; controller (telemetry/status) | UI; controller subscribes to `params` to mark the scene dirty |
| `uiStore` | mode (observatory / physics), panel visibility, interface hidden, settings open | UI | UI |

Camera state is *not* in the store (it changes every frame); the controller owns it and publishes a sampled copy in telemetry.

## 6. Interface design rules (decisions D-13, D-19, D-20, D-22, D-23)

- **Liquid glass, warm:** translucent fill, backdrop blur + saturation, bevelled highlight edges (inset shadows, so they do not scroll), soft drop shadow, on warm black with ivory text. Accents are amber and ember; **no green, cyan or blue** anywhere in the interface (D-23; a browser test measures it on every screen). The black hole and the planets keep their own colours.
- **Game conventions:** one highlighted item per menu with a line saying what it does, the keys shown on screen, Esc always steps back one level, every menu usable by keyboard and gamepad; a place's screen shows where you are and what there is to do.
- **No scroll bars anywhere** (D-20): global `scrollbar-width: none` and `::-webkit-scrollbar { display: none }`. Content is sized to fit: unavailable controls collapse to one line each, the Physics panel is tabbed, explanatory notes are hidden on short screens (`max-height: 800px`). A browser test measures scroll-bar gutters and clipped content at 1440×900 and 1280×720 across all panels, and another measures every screen of the game at 1280×720, 390×844 and 844×390. On very small screens a panel may still scroll by wheel/touch, but never draws a bar.
- **Accessibility:** real buttons/radios/switches/tabs with names, visible focus ring, `prefers-reduced-motion` honoured, forced-colours fallback to opaque surfaces, `aria-live`-friendly status messages, keyboard shortcuts documented in Settings.
- **The 3-D view is never blocked:** the layer ignores pointer events except on panels; H hides everything.

## 7. Decisions needing your review (see `DECISIONS_AND_REQUIREMENTS.md`)

P-01 … P-08 are implemented as proposals and are easy to change now; open questions Q-01 … Q-07 are listed there. Architectural proposals specific to the next step: **approach C (per-pixel geodesic integration) with table-based options later** (`RENDERING_RESEARCH.md` §2).

## 8. Risk register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| float32 error limits the photon-ring detail | high | medium | quantify with a float32 emulation test (V-06/V-07); label; table (option E) fallback |
| ANGLE/D3D shader compile time or unroll failures on integration loops | medium | high | single bounded loop, async warm-up, error card (all in place); test on NVIDIA + AMD (both machines available) |
| Integrated GPUs too slow for a per-pixel integrator | high | medium | adaptive resolution, step caps, option E; software-rendering warning exists |
| Visual target vs. physics (e.g. emerald palette, "lower arc") | medium | medium | the arc is the real secondary image; palette is an artistic transfer, labelled |
| Kerr geodesics in WebGL2 float32 | high | high | CPU float64 reference first, separate spike in M06; never label heuristics "Kerr" |
| Naming overlap with another public project (Q-03) | low | medium | no code is shared; ask the owner |
| Missing reference links (Q-01) | known | low | studied 4 of 7 in depth; user asked to supply the rest |
| A tone mapper that desaturates emerald | medium | low | decide in M02 by eye (RENDERING_RESEARCH §7) |

## 9. Release (Milestone 09, P-31)

- **Build:** Vite with relative paths, so the site works below any sub-path. Three.js and React are separate files (they change rarely, so a browser keeps them). No source map.
- **Offline:** `public/sw.js` is copied into `dist/`, where a build step writes the version, a digest and the file list into it. The page itself is fetched from the network first (a new release is picked up), everything else from the cache first; old caches are deleted when a new worker activates. It touches only its own origin.
- **Adaptive resolution:** `SimulationController` feeds the frame interval of each telemetry window to `AdaptiveResolution`, which multiplies the pixel ratio by 0.45 – 1.0. It changes nothing else.
- **Failure paths:** WebGL 2 missing → a message; shader or context failure → a message, and the renderer rebuilds when the context returns; an exception in the interface → `ErrorBoundary`.
- **Debug handle:** `window.__SINGULARITY__` exists in development, or when the address contains `?debug`; a normal visit to the published site does not have it.
