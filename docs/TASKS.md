# Task Tracker

**Statuses:** `Not started` · `In progress` · `Blocked` · `Completed` (implemented and seen working) · `Verified` (an automated test passes and is named). Nothing is `Verified` without a named passing test. _Updated 2026-12-20._

## 1. Milestones

| # | Milestone | Status | Notes |
|---|---|---|---|
| 01 | Foundation | **Completed — awaiting your review (gate D-17)** | Items below. Not marked "closed" until you review. |
| 02 | Initial black hole (disk, glow) | **Completed — awaiting your review** | Built on your request for the ring and glow; skipped the "approximation" step and used real geodesics (P-09). Items in §2b |
| 03 | Schwarzschild physics (null geodesics, lensing, validation V-05…V-09) | **Completed — awaiting your review** | Approach C is in use; physics mode is `partly validated` (the disk look is a model). Items in §2b |
| 04 | Interactive observatory (orbit/zoom/pan, presets, parameter controls, time controls — **master roadmap wording**) | **Completed — awaiting your review** | Most of it already existed from 01–03; what was missing is added (overlays, disk size, shareable links, image export, reset, hotkeys). Items in §2c. _Earlier wording "annotations, overlays, shareable state" was my own label; annotations belong to Milestone 08 (see P-13)._ |
| 05 | Advanced rendering (disk physics, redshift/Doppler, higher-order rings, filtering) | **Completed — awaiting your review** | Relativistic disk profile, inspectable higher-order images with a numerical check, turbulence that no longer winds into rings. Redshift/Doppler were already exact (M03–M04). Items in §2e; what was *not* done is listed there |
| 06 | Kerr | Not started | Only after a validated Schwarzschild |
| 07 | Experiments (test particles, tidal forces, orbits) | Not started | |
| 08 | Cinematic mode | Not started | |
| 09 | Optimisation and release | Not started | |

## 2. Milestone 01 — items

| ID | Item | Status | Evidence |
|---|---|---|---|
| 1.01 | Vite + React + strict TypeScript project, scripts, offline build | **Verified** | `tsc --noEmit` clean; `npm run build` succeeds (67 modules) |
| 1.02 | Schwarzschild closed forms: horizon, photon sphere, ISCO, b_c, E/L/Ω, efficiency | **Verified** | 24 unit tests with independent extremum searches |
| 1.03 | Unit system (M = GM/c²) and conversions to metres/AU/seconds | **Verified** | unit tests (M☉, Sgr A*, M87*) |
| 1.04 | Analytic shadow angle for a static observer | **Verified** | unit identities + browser test GPU vs CPU ≤ 1 px at 4 distances |
| 1.05 | WebGL2 renderer: full-screen triangle, per-pixel view rays, HDR targets, ACES output | **Verified** | boot test (WebGL2, no console errors); shadow test |
| 1.06 | Procedural starfield + galactic band sky | **Completed** | stars present/removable (tested); look judged from screenshots |
| 1.07 | Orbit camera: drag, wheel, pinch, pan as lens shift, keyboard, damping, clamp ≥ 3 M | **Verified** (mouse/keyboard) · touch **not verified** | 16 unit tests + 3 browser tests; pinch/two-finger code exists but untested on a device |
| 1.08 | Camera presets (6) with eased flights, reset | **Verified** | preset/reset browser test |
| 1.09 | Simulation clock: pause, time multiplier, auto-orbit | **Verified** | pause/time test |
| 1.10 | Render-on-demand (idle when still) | **Verified** | idle test |
| 1.11 | Quality presets (resolution scale only, by design P-08) | **Verified** | quality test |
| 1.12 | UI: top bar, info panel with live readouts, controls panel, bottom bar | **Verified** | interaction tests; screenshots reviewed |
| 1.13 | Physics mode + permanent physics badge, honest "not computed" list | **Verified** | physics-mode test |
| 1.14 | **Neutral transparent "liquid glass" interface — not green** (D-19) | **Verified** | colour-neutrality + translucency tests; screenshots reviewed |
| 1.15 | **No scroll bars of any kind** (D-20), panels sized/tabbed to fit | **Verified** | no-gutter and no-clipping tests at 1440×900 and 1280×720 over every panel and tab |
| 1.16 | Controls for later milestones listed, not faked | **Completed** | `Coming next` list with milestone chips |
| 1.17 | Graceful failure: WebGL2 missing | **Verified** | unsupported test |
| 1.18 | Graceful failure: context lost/restored, shader compile error | **Completed — untested** | handlers and error card exist; no test yet (listed in `TESTING.md` §5) |
| 1.19 | Software-rendering detection and warning | **Completed — untested** | not run with SwiftShader |
| 1.20 | Debug handle (`window.__SINGULARITY__`, DEV or `?debug`) | **Verified** | used by the browser tests |
| 1.21 | Responsive layout (drawer panels, phone width) | **Completed** | screenshots at 1280×720 and 390×844; no device test |
| 1.22 | Accessibility basics (roles, names, focus ring, reduced motion, forced colours) | **Completed** | no automated audit yet |
| 1.23 | Phase 1 documents (inventory, understanding, decisions) | **Completed** | `docs/` |
| 1.24 | Phase 3 documents (reference study, physics specification, rendering research) | **Completed** | `docs/` — 3 of 7 reference projects were not obtainable (Q-01) |
| 1.25 | Architecture, testing, tracker, log, asset credits | **Completed** | `docs/` |
| 1.26 | Original visual-direction check against `ref/1.webp` | **Completed in M02–03** | deep black sky, emerald→mint→white streaked disk, bright arch over the shadow, secondary arc below, thin photon ring, soft glow — compared by eye (`artifacts/screens/`); it is brighter/paler than the reference and the sides are less symmetric when Doppler is raised |

## 2b. Milestones 02–03 — items

| ID | Item | Status | Evidence |
|---|---|---|---|
| 2.01 | CPU float64 reference tracer (planar Binet RK4, exact disk-plane landing, capture, exit extrapolation) | **Verified** | `geodesics.test.ts` (22 tests) |
| 2.02 | Independent deflection quadrature (Darwin-type integral, closed-form turning points) | **Verified** | weak-field series, strong-field logarithm, monotonicity, convergence tests |
| 2.03 | GLSL integrator with the same algorithm and constants (injected as `#define`s) | **Verified** | browser test: 1083 pixels, worst deflection difference **7.5e-5 rad**, 713 disk-hit radii worst **1.4e-3 M**, 0 capture/escape mismatches |
| 2.04 | Capture boundary = shadow edge from the integrator | **Verified** | CPU: 1e-5 rad at 7 distances; GPU: ≤ 1 px at d = 12, 30, 60, 160 M with lensing on |
| 2.05 | Gravitational lensing of the sky (stars, galactic band at exit direction) | **Verified** | near-hole sky differs from flat by 24 % of pixels vs 4 % in the far corner |
| 2.06 | Lensing switch (flat vs geodesic) with matching physics badge | **Verified** | browser test: lower arc exists only with lensing on |
| 2.07 | Thin accretion disk: T(r) profile, exact g-factor, rotation, emerald ramp, streaks with texture LOD | **Completed** (physics **Verified**, look judged by eye) | `thinDisk.test.ts` (9); Doppler test: approaching side ≈ 6× brighter at 100 %; screenshots vs `ref/1.webp` |
| 2.08 | Secondary image (lower arc) and photon ring from the integrator; 5× supersampling near b_c | **Verified** (position) · look judged by eye | ring at 125 px vs critical curve 125.4 px (face-on, d = 30 M) |
| 2.09 | Bloom glow (camera effect, 0–2) | **Verified** | glow adds light; at 0 the shadow and sky are pure black |
| 2.10 | Controls: lensing, disk, brightness, temperature, Doppler (artistic ↔ physical), glow; quality sets ray steps | **Verified** | browser tests + interface audit incl. new tab |
| 2.11 | Physics panel and badge updated (`partly validated`, honest "not computed") | **Verified** | foundation spec |
| 2.12 | Performance | **Measured** | AMD iGPU through ANGLE: 9 ms default, 8 ms face-on, 13–15 ms close-up (1088×612, medium). Not measured on the NVIDIA GPU, Firefox, Safari or phones |
| 2.13 | `docs/PROJECT_VISION.md` — review of the COSMOS proposal (name kept: D-21) | **Completed** | needs your scope decision |

## 2c. Milestone 04 — items

Scope note (P-13): the roadmap's Milestone 04 is *orbit/zoom/pan/presets, parameter controls, time controls*. Orbit, zoom, pan (mouse, touch, keyboard), six eased presets, pause and 0.25×–4× time, mass/exposure/disk/Doppler/glow/quality controls and the lensing/disk/starfield toggles were already delivered with Milestones 01–03 and keep their tests. The items below are what was still missing.

| ID | Item | Status | Evidence |
|---|---|---|---|
| 4.01 | **Radius-ring overlay** — amber contour lines every 5 M in the disk plane plus the ISCO edge, drawn where each ray meets the plane, so lensing bends them like the disk | **Verified** | `observatory.spec.ts`: 0 amber pixels when off; ≈ 6 900 on; present under the shadow only with lensing on |
| 4.02 | **Critical-curve overlay** — the analytic shadow edge b = 3√3 M as a thin line | **Verified** | overlay at 124 px vs integrated photon ring at 125 px vs formula 125.4 px (d = 30 M); stays on the formula at d = 12, 60, 160 M (≤ 2 px) |
| 4.03 | **Disk size slider** (outer radius 10–40 M; the inner edge stays at the ISCO) | **Verified** | browser test: disk present at r ≈ 17 M with outer 40 M, absent with outer 12 M; slider label, range and disabled-when-disk-off |
| 4.04 | **Shareable links** — camera + visual settings in the URL hash, decoded as untrusted input (clamped, whitelisted, length-capped) | **Verified** | `shareState.test.ts` (round trip, hostile input, clamping, 0/1 flags, prototype keys); browser tests: link restores state, damaged link is contained, unrelated hash ignored, **Copy link → new page → same state** |
| 4.05 | **Save image** — PNG of the current view (no interface), made on the device, nothing uploaded | **Verified** | browser test: downloaded file has the PNG signature, the drawing-buffer size, > 450 000 lit pixels |
| 4.06 | **Reset settings** — back to the default look; camera, time scale, pause, auto-orbit, reduced motion are kept | **Verified** | browser test |
| 4.07 | Hotkeys **L** (lensing) and **O** (overlays); ignored while a form control has focus | **Verified** | browser test |
| 4.08 | Third controls tab **Tools** (overlays, copy link, save image, reset); transient notices ("Link copied") | **Verified** | interface audit now visits all three tabs: no scroll bars, no clipped content at 1440×900 and 1280×720 |
| 4.09 | **Phone layout fixes** found in the review: the sixth camera preset was clipped off-screen (a sideways-scrolling strip) and the Light & disk drawer needed scrolling. Presets are now a 3×2 grid; explanatory hint lines are hidden at ≤ 720 px width so every drawer fits | **Verified** | `interface.spec.ts` phone test at 390×844 (fails with the old CSS: "Cinematic" ended at 406 px on a 390 px screen) |
| 4.10 | **Disk colour schemes** (your request): Emerald (artistic, default), Blackbody (physical colour), Thermal (Inferno), Radio (EHT-style red-gold), Redshift (map of g); new **Colour** tab with chooser, legend bar built from the real ramp, an honesty label per scheme (artistic / physical colour / false colour / data map) and a plain explanation | **Verified** | `colour.spec.ts` (14 browser tests: each scheme's colour character, geometry untouched, kelvin scale, keyboard, share link, reset) |
| 4.11 | Blackbody colour physics: Planck → CIE 1931 → sRGB, validated against the Planckian locus (V-16) | **Verified** | `blackbody.test.ts` (17), `colorSchemes.test.ts` (14) |
| 4.12 | Scheme is part of share links (`cs`, old links still open) and of Reset | **Verified** | `shareState.test.ts` (+3), `colour.spec.ts` |

## 2d. Visible rotation (your request after Milestone 04: "why do the light rings not spin?")

The rings are circles, so they look the same however fast they turn; the disk texture did turn, but slowly and mostly as rings. You approved "make the rotation visible (orbiting hot spots plus a rotation-speed slider)".

| ID | Item | Status | Evidence |
|---|---|---|---|
| 4.13 | **Orbit-direction audit — a real bug found and fixed.** The disk turns about +Y, so the azimuth atan2(z, x) of a gas parcel *decreases*; the Doppler factor assumes exactly that (approaching side blue/bright). The noise texture was advected the *other* way (`az − Ωt`), i.e. against its own Doppler shift. Now one constant, `AZIMUTH_SENSE = −1`, defines the sense for everything that moves with the disk | **Verified** | `thinDisk.test.ts` (far-field Doppler sign at 24 azimuths); `rotation.spec.ts`: ring pattern drifts by −17 samples, model predicts −17.3; **fails when the shader sign is reversed** (mutation check) |
| 4.14 | **Orbiting hot spots** — six warm Gaussian patches at 7–25 M, each on its own Keplerian orbit (inner ones lap outer ones), +30 % local temperature (≈ 2.9× brightness at the centre); on by default; a *visual model* (no shear, no light-travel delay) | **Verified** | `hotSpots.test.ts` (8); browser: spots add light only, move with time, frozen when paused or at speed 0, position matches the CPU twin within 14 px, front-half motion goes from the bright side to the dim side |
| 4.15 | **Disk motion** section in the Scene tab: *Orbiting hot spots* switch and *Rotation speed* slider 0–4× (frozen at 0; the GPU idles when nothing moves). Placed in Scene because Light & disk had no room left at 1440×900 | **Verified** | `rotation.spec.ts` controls tests; interface audit (no scroll bars, nothing clipped at 1440×900, 1280×720 and 390×844) |
| 4.16 | Real orbital period shown in **Physics → Scales** (T = 2π r^(3/2) GM/c³: ≈ 32.6 min at the ISCO of a 4.3 × 10⁶ M☉ hole) with a plain note that the on-screen speed is visual | **Verified** | `thinDisk.test.ts`, `format.test.ts`, browser test |
| 4.17 | Hot spots and speed are part of share links (`hs`, `rs`; older links still open) and of Reset | **Verified** | `shareState.test.ts` (+2), `rotation.spec.ts` |

Not in this milestone (and why): annotations/labels (M08 cinematic/educational layer), measurement tool (needs a picking model; M07), new camera types (no request).

## 2e. Milestone 05 — items

Scope note (P-19): the roadmap line is "disk physics, redshift/Doppler, higher-order rings, filtering". The exact frequency shift, the redshift colour map and the higher-order images themselves (every plane crossing is shaded) already existed. What was missing, and is now added:

| ID | Item | Status | Evidence |
|---|---|---|---|
| 5.01 | **Relativistic disk profile** (Novikov–Thorne / Page–Thorne flux for a Schwarzschild hole, zero torque at the ISCO): closed form, tabulated in float64 on the CPU (128 entries of ln q), interpolated in the shader. Default; the old Newtonian-limit profile stays selectable (Colour tab → Disk model) | **Verified** | `novikovThorne.test.ts` (11): closed form = independent numerical quadrature of the general formula (< 2·10⁻⁶); **luminosity at infinity = 5.72 % binding energy (1 : 10⁴)**; peak at 9.551 M; F ∝ (r−6)²; table within 0.3 % ; browser: peak ring at 9.55 ± 0.6 M (Newtonian 8.17 ± 0.6), dimmer inner edge |
| 5.02 | **Equal-brightness gain** so switching profile changes the shape, not the exposure (relativistic gain 0.736, from ∫ T⁴ r dr over 6…30 M) | **Verified** | unit test; browser: total brightness within ±15 % |
| 5.03 | **Image orders**: Tools → Show images = All / Direct (n = 0) / Secondary (n = 1) / Ring (n ≥ 2). Hidden crossings are skipped, not blocked | **Verified** | browser: GPU pixels vs CPU crossing index, recall and precision > 90 % for Direct and Secondary; Ring hugs the critical curve; only Direct exists with lensing off |
| 5.04 | **Numerical validation of the higher-order images**: band widths of successive orders shrink by e^−π = 0.0432 (measured 0.04315, 0.04324, 0.04305 for n = 3→6) | **Verified** | `imageOrders.test.ts` (V-17) |
| 5.05 | **Turbulence that does not wind into rings**: two cross-faded realisations half a life (120 spin-seconds ≈ 26 s) apart, so shear never winds a pattern for long; plus a **Plasma turbulence** strength slider 0–1.5 (0 = smooth physical profile) | **Verified** | browser: strength 0 → CV < 2 %, default > 8 %; radial structure at t = 3000 s equals t = 3 s (fails, 3× finer, with the old behaviour); frame-to-frame continuity across the swap |
| 5.06 | Disk profile, turbulence and image order are part of share links (`dm`, `tb`, `io`; older links open) and of Reset | **Verified** | `shareState.test.ts`, browser |
| 5.07 | Physics-mode text states the relativistic profile and the procedural nature of turbulence and spots | **Verified** | browser (existing Physics tests) |

**Not done (stated honestly):** *Filtering* beyond the existing 5× supersampling of rays near the photon sphere — there is no temporal anti-aliasing, and images of order n ≥ 4 are far below one pixel and only show as a faint ring. A physical turbulence model (MHD) is out of scope; the texture is procedural. The relativistic profile ignores returning radiation and the disk's own light bending. Doppler default (C-08) is still your decision.

## 3. Open items and risks that are **not** tasks yet (need your input)

| Ref | Item |
|---|---|
| Q-01 | Missing links: Kerr Black Hole Ray Tracer, Algometrix, Tal Porat, NASA lensing page; `part 3.txt` is empty |
| Q-02 | Licence/provenance of `ref/` images (kept as reference only; never shipped) |
| Q-03 | Naming overlap with a public project called "Singularity — An Interactive Black Hole Observatory" |
| Q-04…Q-07 | Deployment target, sound design, browser matrix, MCP servers |
| P-05 | **Done at your request (2026-12-20):** git repository created and pushed to your GitHub repository (`main`). See P-17 for what is and is not published |
| Review gate | Approach C is now **in use**; please confirm it (`RENDERING_RESEARCH.md` §3.4) |
| C-08 | Doppler default: 30 % (artistic, current) or 100 % (physical)? |
| Scope | COSMOS umbrella: which order (A / B / C in `PROJECT_VISION.md` §5)? UI colours for an umbrella (D-19 vs "green, cyan and blue")? |

## 4. Known limitations (honest list)

1. Lensing is real but **stars are lensed in position only** — no magnification or stretching of their images (they are point sources).
2. The disk is a **model**: relativistic (Novikov–Thorne) thin-disk temperature profile for Schwarzschild, exact frequency shift g, but colours and streaks are artistic; brightness ∝ (g·T)⁴ is not a calibrated spectrum; no thickness, corona, self-irradiation or light-travel delay. Default Doppler beaming is damped (C-08).
3. Spin is fixed at 0 (Schwarzschild only).
3a. Rays that exhaust the step budget are drawn black: they belong to ever-thinner higher-order ring images (sub-pixel at the default views; budget 160–448 by quality). Rays within ≈ 1.5 % of the critical curve can flip between captured and escaped under float32 rounding — the test excludes them.
3b. Observer must stay outside r = 3 M (camera clamp); the GPU solver is float32 and has only been tested on one GPU/driver.
4. The sky is procedural, not a measured star map.
5. The production build emits a source map (4 MB); disable or move it in Milestone 09.
6. The bundle (≈ 219 kB gzip) is dominated by three.js; no code-splitting yet.
7. Tested on Chromium (Edge) only.
8. **Save image** exports the drawing buffer as it is on screen (its size follows the quality preset and the window); there is no higher-resolution or transparent-background export yet. Share links carry the camera and visual settings only — not time, pause, or the physics of future milestones (Kerr spin will need a new field and a version bump).
9. The overlays are drawn only in the disk plane and at the critical curve; there are no labels or measurements yet (annotations are Milestone 08).
12. **Start-up time:** the ray-tracing shader takes ≈ 18 s to compile on the test GPU (AMD integrated, ANGLE/D3D11), longer on a cold start; the page shows its loading state meanwhile. Milestone 09 (optimisation) should use parallel shader compilation and a cheaper first frame.
11. **Hot spots are a visual model**: fixed size, no shear or decay, no light-travel delay, six fixed orbits; a spot whose orbit lies outside a shrunken disk is simply not visible. The rotation speed is a visual multiplier (1× ≈ 20 s per innermost orbit), not real time — the real period is shown in Physics → Scales.
10. Colour schemes recolour the disk only; the sky, the glow and the amber overlays keep their colours. The Blackbody colour uses a visualisation temperature scale (6 000 K nominal peak), not a model of a real disk spectrum; no spectral lines, band-limited detector response or colour-blind simulation.
