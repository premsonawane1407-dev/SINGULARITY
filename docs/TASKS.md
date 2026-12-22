# Task Tracker

**Statuses:** `Not started` · `In progress` · `Blocked` · `Completed` (implemented and seen working) · `Verified` (an automated test passes and is named). Nothing is `Verified` without a named passing test. _Updated 2026-12-22._

## 1. Milestones

| # | Milestone | Status | Notes |
|---|---|---|---|
| 01 | Foundation | **Completed — awaiting your review (gate D-17)** | Items below. Not marked "closed" until you review. |
| 02 | Initial black hole (disk, glow) | **Completed — awaiting your review** | Built on your request for the ring and glow; skipped the "approximation" step and used real geodesics (P-09). Items in §2b |
| 03 | Schwarzschild physics (null geodesics, lensing, validation V-05…V-09) | **Completed — awaiting your review** | Approach C is in use; physics mode is `partly validated` (the disk look is a model). Items in §2b |
| 04 | Interactive observatory (orbit/zoom/pan, presets, parameter controls, time controls — **master roadmap wording**) | **Completed — awaiting your review** | Most of it already existed from 01–03; what was missing is added (overlays, disk size, shareable links, image export, reset, hotkeys). Items in §2c. _Earlier wording "annotations, overlays, shareable state" was my own label; annotations belong to Milestone 08 (see P-13)._ |
| 05 | Advanced rendering (disk physics, redshift/Doppler, higher-order rings, filtering) | **Completed — awaiting your review** | Relativistic disk profile, inspectable higher-order images with a numerical check, turbulence that no longer winds into rings. Redshift/Doppler were already exact (M03–M04). Items in §2e; what was *not* done is listed there |
| 06 | Kerr | **Completed — awaiting your review** | Spinning hole: Carter-constant ray tracer (GPU and an independent float64 twin), ZAMO observer, Bardeen shadow, Page–Thorne disk with the true ISCO and redshift, spin slider and presets. Items in §2f; what was *not* done is listed there. Replaces the integrator of Milestone 03 (P-22) |
| 07 | Experiments (test particles, tidal forces, orbits) | **Completed — awaiting your review** | Light, probes and stars launched next to the hole on two labelled physics models, drawn *through* the ray tracer so they are lensed like everything else; tidal forces and star disruption. Items in §2g; what was *not* done is listed there. Adds an emission volume to the shader (P-25) |
| 08 | Cinematic mode (first-person, gamified) | **Completed — awaiting your review** | Fly mode: a pilot moving at relativistic speed inside the Kerr ray tracer (aberration, Doppler, the ship as a geodesic with burns), five missions, a scripted descent, a cockpit with HUD and procedural sound. Items in §2h; what was *not* done is listed there. Adds a moving-observer path to the shader (P-27) |
| 09 | Optimisation and release | **Completed — awaiting your review** | Version 1.0.0: adaptive resolution, phone controls, offline start, code split, no source map, publish workflow (GitHub Pages + release zip). Items in §2i; what was *not* done is listed there. P-31 |
| 10 | The game around the observatory (first COSMOS release) | **Completed — awaiting your review** | Title, menus, star chart, Sol System, Gravity Lab, objectives, codex, saved progress, sound, warm interface and own typeface. Items in §2j; what was *not* done is listed there. D-22, D-23, P-32 – P-37 |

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

## 2f. Milestone 06 — items

Scope note (P-22): the roadmap line is "Kerr". The Schwarzschild tracer (a planar Binet integrator) cannot describe a spinning hole, so it was replaced, not extended: one integrator now serves every spin, and at spin 0 it reproduces the old one (≤ 7·10⁻⁶ rad over 1 074 rays). Spin is in units of M (a/M), range ±0.998 (Thorne limit); **positive = the disk turns the same way as the hole (prograde)**.

| ID | Item | Status | Evidence |
|---|---|---|---|
| 6.01 | **Kerr geodesics**: Carter constant / Mino time, state (1/r, ṙ, cos θ, polar rate, φ), RK4 with step limits for the radial, polar and azimuthal motion; plane crossings by cubic Hermite interpolation; the same algorithm on the GPU (float32) and in float64 on the CPU | **Verified** | `kerrRay.test.ts` (9): vs an independent Hamiltonian integrator (Dormand–Prince, 630 rays) exit direction ≤ 3.3·10⁻⁵ rad, radius ≤ 1.4·10⁻⁶, azimuth ≤ 8·10⁻⁵; step halving 5·10⁻⁶; Carter constants conserved; spin 0 equals the Binet tracer |
| 6.02 | **Kerr metric functions**: horizons, ergosphere, ISCO, photon orbits, circular-orbit Ω/E/L/uᵗ, efficiency, ZAMO frame, spherical photon orbits | **Verified** | `Kerr.test.ts` (22): known values (a = 0.9: r₊ = 1.436, ISCO = 2.321; a = 0.998: ISCO = 1.237; efficiency 5.7 % → 32 %) and identities |
| 6.03 | **Observer = ZAMO at the camera** (frame dragging included): local direction → (λ, η, ṙ, polar rate) | **Verified** | `kerrRay.test.ts`; a flipped sign of ω in the observer map fails 4 unit tests and the close-camera browser tests (TESTING.md §4, Mutation checks) |
| 6.04 | **Shadow edge on Bardeen's curve** (V-13): the GPU's dark edge lies on the analytic curve; the table of the curve also masks the rays that wind too often to finish inside the step budget | **Verified** | `KerrShadow.test.ts` (5); traced capture boundary vs the curve: worst relative deviation 9.4·10⁻⁹ (36 directions); browser: GPU edge vs curve ≤ 0.23 px at spin 0.9 / −0.6 / 0.998; integrator alone: captured beyond the curve ≤ 0.43 px, escaped inside ≤ 0.23 px |
| 6.05 | **Page–Thorne disk for any spin**: true ISCO as the inner edge, flux table (128 entries, fast cumulative integral), redshift g with the ZAMO observer, equal-luminosity gain, edge fade scaled with the ISCO | **Verified** | `kerrDisk.test.ts` (13): flux vs the published closed form 5·10⁻⁶; luminosity at infinity = 1 − E_isco for a = −0.998 … 0.998; table error 2.3·10⁻⁴ in ln q; browser: flux read back from the GPU = Page–Thorne within 0.95 % (4 spins), innermost lit radius = ISCO for six spins, brighter approaching side for 0 / 0.9 / −0.9 |
| 6.06 | **Orbital angular velocity Ω = 1/(r^(3/2) + a)** for the noise and the hot spots; hot spots keep their distance from the ISCO (so they are never hidden inside a retrograde hole's inner edge) | **Verified** | `thinDisk.test.ts`, `hotSpots.test.ts`; browser: the innermost visible spot is where the model puts it after 200 s of simulation time, spins 0 / 0.9 / −0.9 |
| 6.07 | **Spin controls** in the Scene tab: slider (−0.998 … 0.998, step 0.001), presets (−0.9, 0, 0.5, 0.9, 0.998) with notes, hint with the ISCO. Physics-mode badge: *Schwarzschild* at spin 0, *Kerr* otherwise (summary / computed / not-computed texts). Spin is part of share links (`sp`; older links open at spin 0) and of Reset | **Verified** | `shareState.test.ts`, `kerr.spec.ts` (slider, presets, badge, link, clamp `sp=7` → 0.998, reset) |
| 6.08 | **Info and Physics panels** read the spin: type, r₊, photon orbit, ISCO, ergosphere (or shadow radius), efficiency, orbital period | **Verified** | browser (existing panel tests), `Kerr.test.ts` for the numbers |
| 6.09 | **Layout change**: *Rendering* (quality, exposure, starfield) moved from the Scene tab to the Tools tab to make room for the spin controls | **Verified** | interface audit: no scroll bars and nothing clipped at 1440×900, 1280×720 and 390×844 |
| 6.10 | Mirror symmetry: the picture at spin −a is the mirror image of spin +a | **Verified** | `kerr.spec.ts`: 0 px difference at ±0.9, and the picture is not symmetric by itself |
| 6.11 | **No seam along the spin axis** (found from your screenshot): rays that pass within ~10⁻³ of the axis got a random azimuth in both tracers; fixed (exact sin²θ, pole-approach limit, |λ| floor). The photon ring no longer has a gap at the top | **Verified** | `kerr.spec.ts` (3 views, 570 rays: azimuth ≤ 0.003°), `kerrRay.test.ts` (fails without the fix); TESTING.md lesson 4l |

**Not done (stated honestly):** spin beyond ±0.998; a thick or tilted disk (the disk is flat and always turns in +φ, a negative spin is a retrograde disk); the hole's own light-travel delay and returning radiation; the sky is lensed in position only (as before); the flat (lensing off) picture uses the mean shadow radius and ignores frame dragging; rays that wind more than ≈ 4 times near the shadow edge are redrawn at 5× sampling but the last ≈ 1 px band outside the edge is approximate (rays that run out of steps are drawn with the sky and masked by the analytic shadow curve, so the *edge* is exact); the Kerr step costs more than the old one (frame times in TESTING.md); still tested on one GPU/driver only.

## 2g. Milestone 07 — items

Scope note (P-23 – P-26): the roadmap line is "Experiments (test particles, tidal forces, orbits)". Two models, side by side and labelled — *full geodesic* (Kerr) and *simplified* (Paczyński–Wiita) — and one new rendering path, the emission volume.

| ID | Item | Status | Evidence |
|---|---|---|---|
| 7.01 | **Full-geodesic engine**: massive particles and photons in Kerr, Mino time, constants E, L, Q, integrated in u = 1/r with step limits for the radial, polar, azimuthal, time, pole-approach and pole-curvature motion; capture, escape, "far away"; rewind by replay | **Verified** | `kerrParticle.test.ts` (24): against an independent Hamiltonian integrator, conservation, MTW 25.31 closed forms, periapsis advance 2·10⁻⁶, E = 1 capture threshold, b_c = 3√3 |
| 7.02 | **Simplified model** (Paczyński–Wiita), labelled, with its errors stated (no spin, no time dilation, light bent by half, Ω 25 % high at 10 M) | **Verified** | `pseudoNewtonian.test.ts` (8) |
| 7.03 | **Tidal tensor** (closed form for Kerr, any observer) and the human readout (g across 2 m) | **Verified** | `tidal.test.ts` (10): Marck's closed form, a numerical Riemann tensor (300 states, median 8·10⁻⁷) |
| 7.04 | **Stars and disruption**: a star is one geodesic until it crosses the tidal radius, then 48 pressureless fragments; swallowed whole above ≈ 10⁹ M☉; star radius control | **Verified** | `experiment.test.ts` (stretch > 3 R★, swallowed whole) |
| 7.05 | **Launcher and presets**: light / probe / star, start distance, speed (× circular orbit), direction, tilt, nine examples (circular, eccentric, plunge, drop, flyby, photon sphere, light bending, light capture, tidal); refusals explained | **Verified** | `experiment.test.ts`, `experiments.spec.ts` (every example in both models; refusal) |
| 7.06 | **Bodies drawn inside the ray tracer** (P-25): 96³ emission volume sampled along every ray step (curved) and marched (flat); trails; fading of captured bodies | **Verified** | `experimentVolume.test.ts` (9); `experiments.spec.ts`: the GPU image of a marker equals the float64 ray paths' prediction (spins 0 and 0.9), flat-space projection ≤ 0.3 px, empty volume leaves the picture untouched; three deliberate shader bugs caught |
| 7.07 | **Experiments mode** in the top bar (hotkey E) with Launch / Bodies / About tabs; live readouts (distance, speed, clock rate, orbits, tide, fragments); the model note; world changes clear the bodies with a notice | **Verified** | `experiments.spec.ts`; interface audits at 1440×900, 1280×720, 390×844: no scroll bar, nothing clipped, top bar fits, no green |
| 7.08 | Controller and clock: bodies advance on the disk's clock (1 s at 1× = 4.6 M), the GPU idles when nothing moves | **Completed** | `experiments.spec.ts` (capture / escape on the running app) |
| 7.09 | Docs: P-23 – P-26, physics specification §8, validation V-15 / V-21 – V-25, this list, TESTING | **Completed** | this commit |

**Not done (stated honestly):** light-travel delay and redshift of the markers (they are a snapshot of "now"); gravitational radiation and back-reaction; hydrodynamics of a disruption (the star is 48 non-interacting fragments); markers smaller than about one voxel (0.2 – 1.7 M); anything beyond 80 M from the hole; bodies surviving a change of the black hole (they are cleared); experiments in share links; frame time with many bodies is not measured (four bodies: 30 ms against 17 ms at medium quality); the shader is ≈ 3.5 s slower to start and ≈ 10 % slower per frame even with no body, still on one GPU/driver only.

## 2h. Milestone 08 — items

Scope note (P-27 – P-30): the roadmap line is "Cinematic mode"; you asked for a **cinematic, gamified first-person experience**, felt as sitting in a control room looking out through the glass. It is built as a fourth mode, *Fly*, around a moving observer in the existing ray tracer, with a procedural 3D shuttle and cockpit drawn over the picture and a switch between first and third person (your later message: "an actual space shuttle … or switch from third to first person").

| ID | Item | Status | Evidence |
|---|---|---|---|
| 8.01 | **Moving-observer physics**: aberration, Doppler, velocity addition, rapidity (CPU, float64) | **Verified** | `observer.test.ts` (8) against an explicit 4 × 4 boost |
| 8.02 | **The ship**: a Kerr geodesic with burns, fuel as rapidity, clocks, tide, horizon / lost status; attitude (look, roll, tracking) | **Verified** | `ship.test.ts` (9), `attitude.test.ts` (7), `start.test.ts` (3) |
| 8.03 | **Pilot's picture in the shader** (`uPilot`, `uBeta`, look basis; aberrated ray, Doppler on the disk, sky beaming, pixel footprint) and the CPU twin `zamoRayDirection` | **Verified** | `flight.spec.ts`: GPU vs float64 tracer + boost (176 rays, radius 1.1·10⁻³ M, azimuth 0.003°, g 10⁻⁴); the aberration sign reversed on purpose is caught; debug mode 6 (g read-back) added for it |
| 8.04 | **Missions** (free, dive, ISCO, time debt, edge) with objectives, scores, hints and failure rules; **landmarks** announced as they are crossed | **Completed** | `missions.test.ts` (6), `landmarks.test.ts` (5), `flight.spec.ts` (start, thrust, horizon, retry, exit). Not exhaustively played: the fuel budgets of ISCO, time debt and edge were estimated by hand |
| 8.05 | **The descent**: a scripted cinematic fall with timed captions, from 34 M to a pass at 2.26 M, hand-over of the controls on request | **Verified** | `landmarks.test.ts` (periapsis and no plunge), `flight.spec.ts` (captions, falling, take control) |
| 8.06 | **Fly mode, menu and HUD** (mission card, instruments, markers, captions, result card, view chip); hotkey F | **Verified** | `flight.spec.ts`: menu → mission → HUD → chase view → result at 1440×900, 1280×720 and 390×844: nothing scrolls, nothing leaves the screen, no green; top bar still fits at phone width (`interface.spec.ts`) |
| 8.09 | **The shuttle and the cockpit in 3D**, drawn over the picture: procedural shuttle (fuselage, wings, fins, canopy, light strips, two engines with plumes that grow with thrust) and cockpit (canopy struts, roof, dashboard with three screens showing the real readings, consoles, seats); **V** switches first / third person; chase camera follows the ship's attitude with a lag; lit from the direction of the hole | **Verified by eye and by pixel counts** | `flight.spec.ts`: dashboard lights > 2500 px in the cockpit view and falls by half in the chase view, the shuttle > 400 px in the middle, and nothing of the ship remains after leaving Fly mode; the interface audit now also covers the chase view; I looked at both views in the browser at 1211×908. Art is simple (procedural), dimensions were tuned by eye on one screen |
| 8.07 | **Procedural sound** (Q-05) | **Completed, not verified by ear** | starts without a console error in the browser tests; levels not judged |
| 8.08 | Docs: P-27 – P-30, physics specification §7.1, V-26 – V-29, rendering research §3.7, this list, TESTING | **Completed** | this commit |

**Not done (stated honestly):** the shuttle and cockpit are simple procedural models, not authored art, and the ship is not lensed by the hole (it is drawn over the picture, lit from the hole's direction, P-30); in the cockpit view the dashboard hides the lower part of the picture; nothing is drawn from *inside* the horizon (the run ends and fades at r₊ + 0.01 M); the sky's beaming is a visual approximation (the disk's frequency shift is exact); for a pilot in the photon region at non-zero spin a thin band at the shadow's edge is approximate; the missions' fuel budgets are not shown sufficient by an exhaustive play-through; touch controls for flying (added in Milestone 09: buttons and drag to look; there is still no analogue stick); the sound has not been heard by anyone; gamepad; saving scores; frame time in flight is a few ms above the observatory's (HUD, shadow table per frame); one GPU / driver only.

## 2i. Milestone 09 — items

Scope note (P-31): "Desktop optimization, mobile fallback, browser testing, performance profiling, production build, deployment".

| ID | Item | Status | Evidence |
|---|---|---|---|
| 9.01 | **Adaptive resolution** for slow GPUs, with a switch and a readout | **Verified** | `adaptiveResolution.test.ts` (8); `robustness.spec.ts`: with a 45 ms-per-frame main thread the buffer shrinks and returns; a paused scene redrawn now and then stays at full size |
| 9.02 | **Robustness**: lost graphics context restored; error screen instead of a blank page; compile timer on the loading message | **Verified** (context loss); **Completed** (error screen and timer are not exercised by a test) | `robustness.spec.ts` |
| 9.03 | **Accessibility**: every control named in every mode, no duplicate ids, visible keyboard focus | **Verified** | `robustness.spec.ts`; not tried with a screen reader |
| 9.04 | **Phones**: Low preset on touch screens, on-screen flight buttons, drag to look, every mission reachable at 844×390, 667×375, 390×844 and 360×640, no overlapping controls | **Verified in emulation** | `robustness.spec.ts`; no real phone was used |
| 9.05 | **Production build**: three.js and React in their own files, source map removed, size budget | **Verified** | `scripts/check-bundle.mjs` |
| 9.06 | **Offline start** and install manifest | **Verified** | `release.spec.ts`: the server is shut down and the page starts again |
| 9.07 | **Published build** works below a sub-path, loads nothing from elsewhere, has no debug handle | **Verified** | `release.spec.ts` |
| 9.08 | **Publish workflow**, third-party notices, README, version 1.0.0 | **Completed** | the workflow's own run on GitHub is its test |
| 9.09 | **Start-up time** investigated | **Completed (no improvement)** | §4 item 12 |

**Not done (stated honestly):** the shader still takes long to compile; Firefox and Safari were not tried; no real phone, one Windows machine and one GPU; no screen-reader pass; no licence chosen; GitHub Pages must be switched on by the owner; the sound has still not been heard by anyone.

## 2j. Milestone 10 — items

Scope (D-22, D-23, P-32 – P-37): "do COSMOS without green, cyan, blue accents … videogame style interface … AAA … work on sounds at every aspect".

| ID | Item | Status | Evidence |
|---|---|---|---|
| 10.01 | **Title screen, main menu, star chart, warp** between places; mouse and keyboard | **Verified** | `hub.spec.ts` (keyboard play-through, uncharted places). A gamepad is supported but no test or person has used one |
| 10.02 | **Warm interface and own typeface**; no green, cyan or blue | **Verified** | `hub.spec.ts` (colour audit on every screen), `interface.spec.ts` |
| 10.03 | **Every screen fits** 1280×720, 390×844 and 844×390: nothing to scroll, no control covered or off screen | **Verified in emulation** | `hub.spec.ts`; no real phone |
| 10.04 | **Sol System**: planets on any date 1800–2050, fly to them, light-time signals, Mars opposition | **Verified** (positions, objectives), **Completed** (look) | `ephemeris.test.ts`, `hub.spec.ts` |
| 10.05 | **Gravity Lab**: drag to launch, five arrangements, five objectives | **Verified** | `nbody.test.ts`, `hub.spec.ts` |
| 10.06 | **Objectives, codex, XP and ranks, save / export / reset** | **Verified** | `progress.test.ts`, `hub.spec.ts` |
| 10.07 | **Sound**: a cue for every control and event, a score for every place, mixer | **Verified** as audible, not clipping and asked for at each moment; **not heard by anyone** | `hub.spec.ts` |
| 10.08 | **Published build** includes the new places and starts offline with them | **Verified** | `release.spec.ts`, `check-bundle.mjs` |
| 10.09 | **No freeze on a first visit to the Sol System** (planet noise from a texture, shaders compiled in the background) | **Verified** by timing on this machine | `TESTING.md` §2; no test asserts the time |
| 10.10 | Docs: D-22, D-23, P-32 – P-37, architecture, credits, README, testing, log | **Completed** | this commit |

**Not done (stated honestly):** Stellar Nursery, Galactic Frontiers, Cosmic Origin and Worlds Unknown (shown as unresolved signals); a walkable hub; story missions; review of the codex text by anyone else; real phones, a real gamepad, Firefox and Safari; and **the sound has not been heard by anyone**.

## 3. Open items and risks that are **not** tasks yet (need your input)

| Ref | Item |
|---|---|
| Q-01 | Missing links: Kerr Black Hole Ray Tracer, Algometrix, Tal Porat, NASA lensing page; `part 3.txt` is empty |
| Q-02 | Licence/provenance of `ref/` images (kept as reference only; never shipped) |
| Q-03 | Naming overlap with a public project called "Singularity — An Interactive Black Hole Observatory" |
| Q-05…Q-07 | Sound design (provisionally: synthesised, P-30), browser matrix, MCP servers. Q-04 (deployment) is answered by P-31 |
| Licence | **No licence has been chosen.** The repository is public; without a licence file others may look but not reuse. Tell me which one (for example MIT) if you want it open |
| P-05 | **Done at your request (2026-12-20):** git repository created and pushed to your GitHub repository (`main`). See P-17 for what is and is not published |
| Review gate | Approach C is now **in use**; please confirm it (`RENDERING_RESEARCH.md` §3.4) |
| C-08 | Doppler default: 30 % (artistic, current) or 100 % (physical)? |
| Q-08 | The observatory still opens in the **Emerald** disk colours while the menus are warm. Make warm (blackbody) the observatory default too? |

## 4. Known limitations (honest list)

1. Lensing is real but **stars are lensed in position only** — no magnification or stretching of their images (they are point sources).
2. The disk is a **model**: relativistic (Novikov–Thorne) thin-disk temperature profile for Schwarzschild, exact frequency shift g, but colours and streaks are artistic; brightness ∝ (g·T)⁴ is not a calibrated spectrum; no thickness, corona, self-irradiation or light-travel delay. Default Doppler beaming is damped (C-08).
3. Spin is limited to |a| ≤ 0.998 and the disk is a thin flat model that always turns in +φ (a negative spin is a retrograde disk). Spin 0 is the default and keeps the Schwarzschild badge.
3a. Rays that exhaust the step budget (160–448 by quality) belong to ever-thinner higher-order ring images, sub-pixel at the default views. They are drawn with the sky in their current direction and the analytic Bardeen shadow table decides the edge, so the edge is exact and only a band ≲ 1.5 px outside it is approximate. Rays within ≈ 1.5 % of the critical curve can flip between captured and escaped under float32 rounding — the tests exclude them.
3b. Observer must stay outside r = 3 M (camera clamp); the GPU solver is float32 and has only been tested on one GPU/driver.
4. The sky is procedural, not a measured star map.
5. The production build ships no source map; build with `npx vite build --sourcemap` to debug it.
6. About 281 kB of gzipped JavaScript, more than half of it three.js.
7. Tested on desktop Edge and Chrome on Windows, one GPU. Firefox and Safari have not been tried; phones only in emulation.
8. **Save image** exports the drawing buffer as it is on screen (its size follows the quality preset and the window); there is no higher-resolution or transparent-background export yet. Share links carry the camera, the visual settings and the spin (`sp`) — not time or pause.
9. The overlays are drawn only in the disk plane and at the critical curve; there are no labels or measurements yet (annotations are Milestone 08).
15. **The game layer (Milestone 10):** the Sol System draws worlds large and distances compressed by default (a switch shows true distances; surfaces are illustrations); the planet positions are approximate elements, good from 1800 to 2050; the Gravity Lab is Newtonian and two-dimensional with arbitrary units; progress lives only in this browser; see §2j "Not done".
14. **Fly mode (Milestone 08):** see §2h "Not done": nothing is drawn from inside the horizon, the sky's beaming is approximate, the missions are not exhaustively play-tested, touch flying is checked only in emulation, and the sound has not been heard.
13. **Experiments (Milestone 07):** see §2g "Not done". The markers are a snapshot, drawn at least one voxel of the 96³ volume wide, and nothing beyond 80 M is drawn; the simplified model is an approximation by design.
12. **Start-up time:** on the test GPU (AMD integrated, ANGLE/D3D11) the first visit takes ≈ 27 s before the picture appears, later visits ≈ 14 s (measured with a 1440×900 window in Edge); other GPUs were not measured. The loading message counts the seconds. Measured in Milestone 09: replacing the sky by a constant gives ≈ 13 s, replacing the disk shading ≈ 12 s, while a shorter step loop, fewer call sites in the sky noise, tighter loop bounds and disabling optimisation changed nothing useful. The cost is in the size of the shader itself; reducing it means a simpler picture or a two-stage start (a plain shader first, the full one swapped in), neither of which was done.
11. **Hot spots are a visual model**: fixed size, no shear or decay, no light-travel delay, six fixed orbits; a spot whose orbit lies outside a shrunken disk is simply not visible. The rotation speed is a visual multiplier (1× ≈ 20 s per innermost orbit), not real time — the real period is shown in Physics → Scales.
10. Colour schemes recolour the disk only; the sky, the glow and the amber overlays keep their colours. The Blackbody colour uses a visualisation temperature scale (6 000 K nominal peak), not a model of a real disk spectrum; no spectral lines, band-limited detector response or colour-blind simulation.
