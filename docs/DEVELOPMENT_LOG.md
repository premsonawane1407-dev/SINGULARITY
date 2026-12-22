# Development Log

Newest entries last. Each entry says what was done, what went wrong, and what was decided.

## 2026-12-20 — Milestone 01 (Foundation)

**Inspection (Phase 1).** Read `START.txt`, `part 1.txt`, `part 2.txt`, `part 4.txt`; `part 3.txt` is **empty (0 bytes)**. Found, outside the workspace, a saved chat export in `Downloads` listing four reference projects with links; the original brief's links for the other references were stripped. The user later added six reference images in `ref/`. Originals were left untouched. Outputs: `RESEARCH_INVENTORY.md`, `PROJECT_UNDERSTANDING.md`, `DECISIONS_AND_REQUIREMENTS.md` (18 confirmed decisions, 10 contradictions resolved, 8 proposals, 7 open questions).

**Reference study (Phase 3).** Studied the obtainable reference code and papers and wrote `REFERENCE_STUDY.md`, `PHYSICS_SPECIFICATION.md`, `RENDERING_RESEARCH.md`. Findings that changed the plan: several popular demos fake the photon ring or "spin"; the Doppler boost in *Interstellar* was deliberately damped; step-count-limited integrators over-bend rays; one similarly named public project has no licence (nothing reused). No "Algometrix" or "Tal Porat" project could be found by search — reported, not guessed.

**Toolchain.** Node 26.5, npm 11, git 2.55, Edge and Chrome installed, NVIDIA RTX 4050 + AMD Radeon, no Python. Installed only what the plan needs (three, react, zustand, vite, vitest, playwright, typescript); R3F, Drei, Leva, postprocessing library, motion and icon libraries were **not** installed on purpose.

**Build.** Physics (closed forms with independent tests) → camera (orbit maths with tests) → renderer (full-screen triangle, analytic shadow, procedural sky) → stores/controller → React interface → tests.

**Bugs found and fixed**
- *Camera handedness.* A unit test (`right × up = −forward`) failed: with +Y as the polar axis the spherical triad is left-handed, so `right = −e_φ`. Fixed before it ever reached the screen.
- *Length formatting.* Sgr A* showed "0.08 AU"; the significant-figure routine mishandled values below 1 and the AU threshold was wrong. Fixed with a test.
- *Starfield.* First render was overcrowded and stars were clipped along lattice-cell boundaries. Cause: accepting stars from any radius. Fix: a thin-shell rule that bounds the neighbourhood search, lower densities, halos only on the brightest stars.
- *TypeScript.* Indexing three's `ShaderChunk` needed a typed cast.
- *Narrow screens.* Title overlapped the mode tabs → compact rules; later hid the visible title on phones (kept for screen readers).

**Owner feedback received mid-session** (recorded as decisions D-19 and D-20): the interface must be a transparent, neutral **liquid-glass** style, **not green**, and have **no scroll bars of any kind**. The green accents had been taken from the brief's UI description; the black hole itself keeps its emerald palette (D-10).

**Interface rework.**
- New neutral glass theme (blurred translucent fills, bevelled inset-shadow edges, soft shadows; white slider/switch/active states; amber only for warnings; forced-colours fallback).
- Scroll bars removed globally. To make that honest rather than cosmetic, content was reduced to fit: unavailable controls collapsed to one line each (`Coming next`), the duplicate "Physics mode" block removed from the info panel, the Physics panel split into tabs, notes hidden on short screens, settings shortcuts in two columns.
- Fixed in review of screenshots: the bottom bar was wrapping to three rows (an absolutely positioned element with `left: 50%` can only be half the screen wide) → sized to content; the phone preset row could not scroll back to its first buttons (centred overflow) → start-aligned; the shadow was nearly invisible against an empty sky → the procedural galactic band now passes behind the default view.

**Testing.** First Playwright run: 6 passed, 4 failed — **all four were test-design faults, not app faults**: a 100 000-pixel one-by-one read-back (90 s hang), waiting for a camera to settle while auto-orbit drifts, a wrong accessible name for the speed control, and a wrong name for the Physics radio. A fifth fault appeared later: reading the camera from 4 Hz telemetry that lagged a flight. All fixed in the tests (single read-back, stop auto-orbit, live controller state). Added `interface.spec.ts` for the new requirements and an opt-in screenshot capture.

**Final verification (this entry).** `tsc` clean · Vitest 50/50 · build succeeds (808 kB JS, 219 kB gzip) · Playwright 15/15 (+1 opt-in skipped) · GPU shadow radius within 1 px of the analytic value at d = 12, 30, 60, 160 M.

**Not done / waiting for you.** `git init` (P-05) was proposed, not executed. Rendering approach C needs your approval before Milestone 02/03 (`RENDERING_RESEARCH.md` §9). Questions Q-01…Q-07 are open.

## 2026-12-20 — Milestones 02–03 (ray-traced black hole: lensing, disk, photon ring, glow)

**Why now.** Asked "where is the glow and ring around the black hole?" — they did not exist because Milestone 01 stopped at the review gate with an analytic shadow only. Rather than draw an approximation first (the original Milestone 02), the real per-pixel geodesic integrator was built (rendering approach C, proposal P-09). Same message: a pasted "COSMOS" umbrella vision, and the instruction to keep the name **THE SINGULARITY** (D-21). The vision is reviewed in `PROJECT_VISION.md`; **nothing was restructured because of it.**

**Physics code first (CPU, float64).** `schwarzschildRay.ts` (planar Binet RK4, exact landing on disk-plane crossings φ_c + kπ, capture at u = ½, exit extrapolation at r = 200 M), `deflection.ts` (an independent method: closed-form turning points + a smoothed Simpson integral, weak-field and strong-field laws), `thinDisk.ts` (T profile, Ω, frequency shift g). 31 new unit tests. Four of them failed on first run — all four were **wrong test expectations, not wrong physics**: a hard-coded peak constant typed from memory (0.487849 vs the true 0.487871), an invariant-drift tolerance of 1e-9 (RK4 gives 3e-9 at b = 1.04 b_c), a "loops around" assertion that forgot the tracer returns the angle between two directions (so a 6.5 rad deflection reads 0.23 rad — the test now compares modulo 2π), and a radial-ray tolerance tighter than the deliberate 1e-6 clamp.

**Shader.** One loop, one integrator call site; planar Binet RK4; disk shading at each crossing (front-to-back compositing, stops when opaque); background sky looked up in the *exit* direction; constants injected as `#define`s from the TypeScript source of truth; two debug modes that write raw deflection / first-hit radius for the GPU↔CPU test; five-sample supersampling only for rays within 5 % of b_c.

**Things that went wrong and were fixed**
- First render: **everything white** — disk intensity and bloom far too strong, the shadow washed out by glow. Rebalanced the brightness scale (default 1.0× now equals the tuned 0.5 of the first pass), raised the bloom threshold to 1.0 and cut its radius; the shadow is exactly black with glow off (tested).
- **Dotted photon ring** (sub-pixel image sampled once per pixel). Fixed by supersampling only near the critical curve.
- **Aliased outer disk** (rings thinner than a pixel at 85° inclination). Fixed with a texture level-of-detail from the pixel footprint on the disk.
- **Start-up hang:** the first supersampling version called the integrator five times; ANGLE/D3D compiled five copies of the loop and the page did not draw for > 30 s. One call site in a loop fixed it (lesson recorded in `TESTING.md` §6).
- **Flat-space mode** hid the near half of the disk behind the black disc; replaced by a sphere test so a disk in front of the disc is visible.
- **Panels overflowed** once the controls were added (Doppler row cut off) → the controls panel got two tabs (*Scene*, *Light & disk*) instead of a scroll bar (D-20).
- **Glass unreadable over the bright disk** in the close-up view → neutral grey tint + darker backdrop. This broke two interface tests that had hard-coded a *white* fill and a blue-ish first tint (hue 210°) that the colour-neutrality test caught; the tint is now pure grey and the test checks the real requirement (neutral, translucent) — recorded in `TESTING.md`.
- Galactic band was too bright once lensed (grey haze, not a black sky) → halved.

**Decisions that need your confirmation** (also in `TASKS.md` §3): approach C (P-09); Doppler default 30 % "artistic" instead of the 100 % physical value (C-08 revised); scope order for the COSMOS umbrella.

**Verification (final).** `tsc` clean · Vitest 86/86 · build succeeds · Playwright results are in `TESTING.md` §2 · GPU vs float64 per pixel: deflection ≤ 7.5e-5 rad, disk-hit radius ≤ 1.4e-3 M, no capture/escape mismatches · shadow edge ≤ 1 px from the closed form at four distances with lensing on · frame time 8–15 ms on the AMD integrated GPU.

**Not done.** Kerr, test particles, annotations/overlays (Milestones 04–09); star magnification under lensing; a calibrated disk spectrum; git (P-05); testing on the NVIDIA GPU, Firefox, Safari, phones; `GAME_DESIGN`/`EDUCATION` documents (depend on the scope decision).

## 2026-12-20 — Milestone 04 (interactive observatory)

**Why this is small.** You chose order A (finish the standalone observatory first, decide on COSMOS later). The roadmap's Milestone 04 is *orbit/zoom/pan, presets, parameter controls, time controls*. Almost all of that already existed from Milestones 01–03 (and has tests), so this milestone only adds what was missing, and says so (decision P-13). My earlier tracker wording "annotations, overlays, shareable state" was my own label; annotations stay in Milestone 08.

**Added**
- **Overlays**, drawn by the ray tracer itself: amber radius rings in the disk plane (every 5 M and the ISCO edge) that bend with the lensing, and the analytic critical curve b = 3√3 M. Measured: the overlay sits within 1 px of the integrated photon ring and within 2 px of the formula at four camera distances.
- **Disk size slider** (outer radius 10–40 M). The disk edge fade now scales with the size.
- **Shareable links.** Camera + visual settings in the URL hash, decoded as untrusted input (P-14): numbers clamp to the slider ranges, junk is dropped field by field, the app boots regardless. Opening a link turns auto-orbit off and clears the hash.
- **Tools tab** (third tab of the controls panel): overlays, Copy link, Save image (PNG of the canvas, no interface, made locally), Reset settings; transient notices; hotkeys **L** (lensing) and **O** (overlays).

**Things that went wrong and were fixed**
- Three link tests timed out waiting for the camera to settle: auto-orbit keeps the camera moving, which also meant a shared link would drift away from the shared view. Fix in the app (links switch auto-orbit off), not just in the test.
- A notice test failed because the 3.2 s toast had already faded; assertions on toasts now come first.
- A float comparison (`3.0000000000000004` vs `3`) → `toBeCloseTo`.
- **Found in visual review, not by a test:** on a phone the sixth camera preset ("Cinematic") was clipped off-screen in a sideways-scrolling strip (and a strip that scrolls is against D-20), and the Light & disk drawer needed scrolling. Presets are now a 3×2 grid and hint lines are hidden at ≤ 720 px. A new phone-width test fails with the old CSS (the sixth preset ended at 406 px on a 390 px screen) and passes now.

**Verification (final).** `tsc` clean · Vitest 97/97 · build succeeds (845 kB JS, 230 kB gzip) · Playwright: see `TESTING.md` §2.

**Not done.** Annotations and measurements (M08/M07); a higher-resolution or transparent-background image export; touch gestures on a physical phone; phone *landscape* (the drawers are tight there — Milestone 09 covers mobile); Firefox/Safari clipboard behaviour; git (P-05); everything from Milestones 05–09.

### Milestone 04 addendum — disk colour schemes (your request, same day)

**Request.** "Add an option to choose from different types of colours for the black hole, scientifically."

**What was built.** Five schemes, each labelled by how honest it is (P-16): *Emerald* (artistic; unchanged and still the default), *Blackbody* (physical colour: Planck spectrum at the observed temperature T = g·T_local, via CIE 1931 → sRGB), *Thermal* (Inferno false colour), *Radio* (red-gold, EHT-style false colour), *Redshift* (a map of the frequency shift g: blue approaching, red receding/gravitational). A **Colour** tab (fourth tab) holds the chooser, a legend bar drawn from the real ramp, the label and a plain explanation. The schemes are 16-stop ramps built in float64 on the CPU and uploaded as one uniform array; the shader only interpolates. The scheme is part of share links (key `cs`; links made earlier still open) and of Reset.

**Judgement calls.** (1) The Blackbody temperature scale had to be chosen: at a 10 000 K peak the whole disk is above 5 000 K and every blackbody that hot looks near-white (correct, but it shows nothing), so the nominal peak is **6 000 K** and the existing *Disk temperature* slider shows kelvin in that scheme. This is stated in the interface, and the text says real disks are hotter and would look blue-white. (2) The false-colour maps carry their value in colour, so their brightness is only a mild function of temperature; the physical schemes keep the bolometric (g·T)⁴ brightness. (3) "EHT-style" means the orange-gold look of the published images, not a claim about their exact colour map.

**Things that went wrong and were fixed.** Two first-run unit-test failures were my tolerances, not physics (see `TESTING.md` lesson 4d). The first Blackbody render looked uniformly white — the temperature scale above was the cause, found by looking at the screenshot, not by a test.

**Verification.** `tsc` clean · Vitest 130/130 · build succeeds (854 kB JS, 234 kB gzip) · Playwright **53 passed, 1 opt-in skipped**. Blackbody chromaticity within 0.012 of the CIE Planckian locus at six temperatures (V-16).

**Not done.** A spectral (band-limited) disk model, colour-vision-deficiency preview, a user-defined palette, recolouring the sky or the amber overlays.

## 2026-12-20 — Visible rotation, and publishing to GitHub

**Request.** "Why don't the light rings spin?" → you approved making the rotation visible (hot spots + a speed slider), then asked for a commit and push without any tool names.

**Answer to the question.** The rings are circles and look identical at any rotation. The disk texture did turn, but slowly and mostly as rings.

**Bug found while checking.** I compared the *direction* the texture drifts with the direction the Doppler shift implies. They disagreed: the texture was advected toward increasing azimuth while the frequency-shift formula assumes gas moving toward *decreasing* azimuth (right-handed rotation about +Y). Fixed, and the sense is now a single named constant (`AZIMUTH_SENSE`) shared by the texture, the hot spots and the tests. My first attempts to measure the drift in the browser found nothing (the texture is too ring-like), which is itself the answer to your question; the measurement that finally worked uses the isolated spot signal and a face-on ring.

**Built.** Six orbiting hot spots (Keplerian, each at its own rate); a *Disk motion* section in the Scene tab (switch + speed 0–4×; the GPU idles at 0); the real orbital period in Physics → Scales; share links and Reset cover both. Light & disk had no room for the controls without scroll bars (D-20), so they live in Scene.

**Verified.** `tsc` clean · Vitest 146/146 · build 858 kB (235 kB gzip) · Playwright 62 passed, 1 opt-in skipped. The direction tests were checked to fail with the shader sign reversed.

**Publishing.** Repository created and pushed (`main`) to your GitHub repo in two commits (milestones 01–04 with colour schemes, then this change). Local identity is your GitHub handle with its no-reply address; no tool names appear in commits or published files (six lines in the docs that named the development tool were reworded; your original brief files are untouched on disk but not published). `ref/`, the brief files and a local tooling folder are excluded (P-18).

**Next.** Milestone 05 (advanced rendering) is waiting for your go-ahead.

## 2026-12-20 — Milestone 05 (advanced rendering)

**Scope (P-19).** The roadmap line is "disk physics, redshift/Doppler, higher-order rings, filtering". Reading the code showed that the frequency shift, the redshift map and the higher-order images already existed (every plane crossing is shaded), so the milestone is what was *missing*: a relativistic disk profile, a way to inspect and check the image orders, and better turbulence. Kerr has not been started.

**Relativistic disk (P-20).** The Page–Thorne flux for a Schwarzschild hole has a closed form once E − ΩL = √(1−3/r) and L′ = (r−6)/(2(r−3)^{3/2}) are written out. It is validated two ways that share no code: against a numerical integral of the general formula built from E, L and Ω, and against **energy conservation** — the luminosity at infinity comes out as the 5.72 % binding energy to one part in 10⁴. The flux peaks at 9.551 M (the old profile: 8.17 M) and vanishes like (r−6)² at the ISCO. The shader reads a 128-entry table built in float64; tabulating ln q = ln[F/(F_max(r−6)²)] instead of F was needed to get 0.3 % accuracy. Two of my first tests were wrong, not the physics: I had assumed the relativistic flux tends to the Newtonian *inner-edge* law far away (it tends to the same r⁻³ with a larger deficit coefficient, 3.976 instead of √6).

**Look.** The relativistic disk is broader, so it came out brighter and washed to white (the hot spots vanished into it). Both profiles are now scaled to the same disk-integrated brightness (gain 0.736). The default look therefore changes in shape only: a dimmer inner edge and a brighter ring further out. The old profile is one click away.

**Image orders (P-21).** "Show images" draws All / Direct / Secondary / Ring. Checked against the CPU tracer's crossing index, and the tracer itself checked against theory: band widths of successive images shrink by e^−π (0.04315, 0.04324, 0.04305). The scan that found this also showed that my first "n = 0" band was truncated by the scan range, so the ratio test starts at n = 2.

**Turbulence.** Suspicion confirmed by measurement: with shear alone the pattern's radial structure becomes 3× finer within 400 s, which is the "disk turns into rings" look. Fix: two realisations half a life apart, cross-faded with weights that sum to one (variance-preserving), plus a strength slider. The first version duplicated the noise code and start-up rose from 18 s to 30 s; putting the layers in one loop with a single call site brought it back to 18 s.

**Test-quality findings.** My first versions of the winding test and the image-order test both passed with the bug deliberately re-introduced. They measured the wrong thing (variation around a ring; overall pixel agreement dominated by empty sky). Rewritten and re-checked.

**Verified.** `tsc` clean · Vitest 162 / 162 passed (12 files) · build 80 modules, JS 865.7 kB (238.0 kB gzip), CSS 15.4 kB · Playwright 73 passed, 1 opt-in capture spec skipped (≈ 11 min).

**Not done.** Temporal anti-aliasing (only the existing 5× ray supersampling near the photon sphere), a magnetohydrodynamic turbulence model, start-up time (≈ 18 s here; Milestone 09), the Doppler default (C-08, still yours to decide).

**Next.** Milestone 06 (Kerr) waits for your go-ahead; the Schwarzschild results are now validated against independent checks.

## 2026-12-20 — Milestone 06 (Kerr)

**Scope and the one big decision (P-22).** The roadmap line is "Kerr". The Schwarzschild tracer integrates the orbit equation in a fixed plane; a spinning hole has no such plane, so the integrator was *replaced*, not extended: the shader now integrates the separable Carter-constant system in Mino time (state 1/r, ṙ, cos θ, polar rate, φ) for every spin, spin 0 included, and reproduces the old tracer at a = 0 (≤ 7·10⁻⁶ rad over 1 074 rays). The observer is a ZAMO (frame dragging is part of the camera). This is a major architectural change; it is recorded in `DECISIONS_AND_REQUIREMENTS.md` for your review. Spin is a/M ∈ [−0.998, 0.998], default 0 (the original look and the Schwarzschild badge); **positive = the disk turns with the hole**.

**Method.** Physics first, in float64 and tested before any GPU code: horizons / ergosphere / ISCO / photon orbits (V-12), the Carter potentials and the observer map, a float64 tracer, an *independent* Hamiltonian integrator (Dormand–Prince in Boyer–Lindquist coordinates, written only for the tests; V-14), Bardeen's shadow curve (V-13), and the Page–Thorne flux for any spin with its energy-conservation check (V-20). Then the shader as the same algorithm in float32, compared pixel by pixel with the float64 tracer (deflection ≤ 5·10⁻⁵ rad, hit radius ≤ 1.2·10⁻³ M, hit azimuth ≤ 6·10⁻⁵ rad).

**What you can do.** Scene tab → Spin slider (−0.998 … 0.998) and presets (−0.9, 0, 0.5, 0.9, 0.998); the Info and Physics panels show the spinning hole's horizon, photon orbit, ISCO, ergosphere, efficiency and orbital period; spin is part of share links (`sp`). To make room for the spin controls without a scroll bar (D-20), *Rendering* (quality, exposure, starfield) moved to the Tools tab.

**Disk.** True ISCO as the inner edge (1.24 M at 0.998 up to 9 M retrograde), flux table for the spin, redshift with the ZAMO observer, Ω = 1/(r^(3/2) + a) for the turbulence and the hot spots (which now keep their distance from the ISCO, so a retrograde hole never hides them), equal-luminosity gain so spin changes the shape and not the exposure. Compact bright inner disk at 0.998 is physical (flux peaks at 1.6 M there).

**What went wrong, honestly.**
1. *Shadow edge 2.2 px off.* Half my error was my own edge sampler ignoring the half-pixel centre offset. The rest was real: rays near the edge need 255–276 steps against a budget of 224 and were painted black as "unresolved". (Medium is now 256; the planar Schwarzschild tracer needed ≈ 10 % fewer steps for the same rays, which is what had made the old budget enough.) They are now drawn with the sky they point to and the analytic Bardeen curve sets the edge (0.23 px).
2. *Two of the first nine deliberate shader bugs were not caught by my browser tests* (frame dragging at a distant camera is 0.1 %; the azimuth was never read back). Close-camera cases and an azimuth read-back were added; all eleven are now caught.
3. **A seam through the disk, found by you.** The picture you sent showed a thin vertical line through the disk and a gap in the photon ring. It is where the spin axis projects through the camera: rays that pass within ~10⁻³ of the axis, where dφ/dσ = λ/sin²θ is a narrow spike. It was a real defect in *both* the GPU and the float64 twin (a random azimuth), so their agreement could not show it, and the independent reference refuses rays that close to the axis. It was found by comparing the tracer with itself at ten times finer steps. Fix: sin²θ from the exact first integral (μ̇² + λ²μ²)/(η + a²μ²) (no cancellation in single precision), a limit on how fast a ray may approach the axis, a floor on |λ| (a ray exactly in the plane would bounce instead of passing over the axis), and a coarser-but-sufficient azimuth step (0.1 rad) to stay inside the step budget. Guarded by a browser test (3 views, 570 rays, azimuth ≤ 0.003°) and unit tests that fail without the fix. Side effect: the worst deflection error of the per-pixel test fell from 3.4·10⁻⁴ to 5·10⁻⁵ rad — the near-axis rays were the worst of it.

**Cost.** Medium quality, test GPU: 11.1 / 13.9 / 16.7 ms (default / face-on / close-up) at spin 0, 11.9 / 20.0 ms (default / close-up) at 0.9 and 12.4 / 18.6 ms at 0.998 (Schwarzschild baseline 8–15 ms). Shader start-up ≈ 20 s (unchanged).

**Verified.** See `TESTING.md` §2. **Not done (stated in `TASKS.md` §2f and `PHYSICS_SPECIFICATION.md` §10):** spin beyond ±0.998, thick or tilted disks, returning radiation, a band ≲ 1.5 px outside the shadow edge is approximate for rays that wind many times, one GPU/driver only.

**Next.** Milestone 07 (experiments: test particles, orbits, tidal forces) waits for your go-ahead.

## 2026-12-21 — Milestone 07 (Experiments)

**Scope.** "Experiments (test particles, tidal forces, orbits)": launch light, probes and stars next to the hole and watch them bent, captured, escaping or torn apart. Decisions P-23 – P-26.

**Two models, side by side (P-23).** *Full geodesic*: forward-in-time Kerr geodesics for matter and light with the constants E, L, Q, in Mino time. *Simplified*: Newtonian motion in the Paczyński–Wiita potential, with its errors written next to it (no spin, no time dilation, light bent by half). The panel says which one a body uses.

**Physics first, then the picture.** The engine, the tidal tensor, the simplified model and the experiment manager were written and tested before any shader change (71 unit tests). The engine is checked against an independent Hamiltonian integrator, against MTW's drop-from-rest closed forms, an exact periapsis-advance quadrature, the E = 1 capture threshold and the photon critical impact parameter. The tidal tensor is the closed form for a type-D spacetime; it is checked against Marck's formula and against a numerical Riemann tensor of the metric.

**What the tests found (real bugs, not test mistakes).** (1) A photon launched at r = 300 on a near-critical orbit was wrongly scattered once I let the step grow with r: stepping r itself loses the small centrifugal term next to the huge E²r⁴; the engine now steps u = 1/r. (2) A particle passing over the spin axis was off by 5·10⁻³: a limit on the curvature of sin²θ near the axis brought it to 5·10⁻⁶, and |L| is floored at 10⁻⁶. (3) A star could skip the tidal radius when time jumped in one call: advancing is chunked to 2 M. (4) The reference for the tidal tensor was itself inaccurate within 0.3 M of the horizon, so its comparison starts there.

**Bodies inside the ray tracer (P-25) — a major architectural addition.** Sprites over the picture cannot be lensed; so the markers and trails are painted into a 96³ emission volume that the shader samples along every step of every curved ray. A body therefore gets its second image and its arc around the shadow from the same integration as the sky. The GPU image of a marker is compared with the float64 ray paths for 14 400 pixels (one threshold separates lit from dark: 0.55 M against 0.70 M at spin 0, 0.57 M against 0.72 M at spin 0.9); three deliberate shader bugs are caught. **The first version cost 52 ms per frame even with no experiment running** (15 ms before): a `texture()` fetch inside the ray loop makes the D3D compiler restructure the loop. `textureLod` fixed it (17 ms). Start-up went from ≈ 16 s to ≈ 19.5 s.

**Looks.** My first screenshots showed markers as fat white blobs and the trails as thick ribbons. Causes: markers saturated at gain 2.2, trails drawn as beads further apart than a voxel, photons enlarging the volume box (coarser voxels for everything), and the glow (bloom) spreading the bright ones. Fixed: continuous thin faint trails, colours with a brightest channel of 1, lower gain, photons beyond 20 M ignored for the box size. The comb-like teeth in a trail seen through the disk are the disk's own turbulence streaks occluding it, not an artefact.

**Interface (P-26).** A third mode, Experiments (hotkey E), with a Launch / Bodies / About panel; it fits without scroll bars at 1440×900, 1280×720 and the 390×844 phone drawers (the first version was 33 px and 9 px too tall and was tightened), the top bar still fits at phone width, and no UI colour is green (the photon's legend dot is pale blue).

**Verified.** `tsc` clean · Vitest 292 / 292 (21 files) · build JS 925.9 kB (259.3 kB gzip) · Playwright: **99 passed, 1 skipped (the opt-in capture spec), 0 failed** in 14.1 min (full run before the last change); after the last change (a new star size removes only stars) the 15 tests of `experiments.spec.ts` and `interface.spec.ts` were run again: 15 passed.

**Not done.** See `TASKS.md` §2g: light-travel delay and redshift of the markers, hydrodynamics of a disruption (48 non-interacting fragments), markers smaller than about one voxel, anything beyond 80 M, bodies surviving a change of the hole, a many-body performance measurement, other GPUs.

**Next.** Milestone 08 (cinematic mode) waits for your go-ahead.

## 2026-12-21 — Milestone 08 (Cinematic: flying a shuttle)

**Scope.** You asked for a cinematic, gamified first-person experience, then that it should feel like sitting in a control room looking out through the glass, then (with five reference pictures) "an actual space shuttle … that the user can control … or switch from third to first person". Decisions P-27 – P-30.

**A moving observer inside the ray tracer (P-27) — a major architectural addition.** The pilot is the ZAMO at the ship's position, boosted by the ship's velocity. The shader maps each pixel's direction to the ZAMO's by the Lorentz boost, scales the pixel footprint and the disk's frequency shift by the Doppler factor, and leaves the integrator alone (still one `traceView` call site). The CPU twin is `zamoRayDirection`. The GPU picture agrees with the float64 tracer plus the boost to 1.1·10⁻³ M in radius and 0.003° in azimuth over 176 rays; reversing β in the shader on purpose is caught. The sky's beaming is a visible approximation (P-29), the disk's shift is exact.

**The ship, the missions, the tour (P-28).** The ship is a Kerr geodesic with burns (velocity addition; fuel is a rapidity budget, a burn costs atanh of its Δv in any direction; the speed is capped at 0.99999 c). Clocks run in the ship's proper time; the distant clock, disk and experiments follow coordinate time. The run ends at r₊ + 0.01 M (nothing is drawn inside the horizon). Five missions (free flight, the dive, the ISCO, the time debt, the edge) and a scripted descent with captions that hands over the controls on request.

**What the tests found.** (1) The first GPU test mixed three `sampleDebug` reads while the ship kept coasting at 0.6 c; the test now pauses and reads everything in one call. (2) Free flight never ended at the horizon (it only faded to black); free flight now ends at the horizon or when lost, and ignores the tide only. (3) The tour's first start plunged or started too far away; swept the speed: r = 34 M, 0.445 of circular speed gives a periapsis of 2.26 M (0.44 gives 2.13, 0.43 or less plunges), and a unit test now asserts a periapsis of 2.0–2.32 M and no plunge.

**Your reference pictures, and a change of direction.** My first cockpit was CSS: a dark frame over the picture. It did not look like a shuttle. I replaced it with real 3D geometry: a second Three.js scene (`rendering/ship/`) drawn over the finished picture after the depth buffer is cleared (the renderer now has `depth: true`; P-30). The cockpit has canopy struts, roof panels, a dashboard with three screens that show the real readings, consoles and two seats; the shuttle has a lofted fuselage, swept wings, canted fins, a canopy, light strips and two engines whose plumes grow with thrust. **V switches between the first-person cockpit and the chase view**, where the camera follows the ship's attitude with a 0.22 s lag so that turns are visible; G now faces the velocity. I tuned the dimensions by looking at them in the browser (the first views had the screens half under the dash, the plumes pointing the wrong way, and the hull too dark to read). The shapes are my own simple interpretation of your pictures, not copies of them, and no reference image is in the repository.

**Sound (Q-05).** Procedural Web Audio (a drone, wind, an engine), no assets. Nobody has listened to it.

**Verified.** `tsc` clean · Vitest 330 / 330 (27 files) · build JS 1 015.8 kB (287.8 kB gzip) · Playwright: **104 passed, 1 skipped (the opt-in capture spec), 0 failed in 14.1 min**. See `TESTING.md` §2 for the measurements.

**Not done.** See `TASKS.md` §2h: nothing is drawn from inside the horizon; the sky's beaming is approximate; a thin band at the shadow's edge is approximate for a pilot in the photon region at non-zero spin; the ship is not lensed and is simple procedural art; the missions' fuel budgets are not proved by a full play-through; touch controls, gamepad, saved scores; the sound has not been heard; one GPU / driver only.

**Next.** Milestone 09 (optimisation and release) waits for your go-ahead.

## 2026-12-22 — Milestone 09 (Optimisation and release, version 1.0.0)

**Scope.** "Do the 9th and ship the product": make it hold up on other machines and publish it. Decision P-31.

**Built.** Adaptive resolution (frame-time governor on the pixel ratio only); touch flight buttons, drag to look and the Low preset on touch screens; a service worker for offline start and an install manifest; three.js and React split into their own files, source map removed, a size budget; an error screen for interface crashes; a compile timer on the loading message; a workflow that checks, builds and publishes; README and third-party notices.

**Start-up time: investigated, not reduced.** Measured on the test GPU, cold: 27.1 s as it is; 13.2 s with the sky replaced by a constant; 11.8 s with the disk shading replaced; 29.5 s with the step loop cut from 512 to 64 (so the loop bound is not it). Single call sites for the star layers (27.3 s), dynamic loop bounds (31.0 s) and `#pragma optimize(off)` (27.7 s) did not help and were reverted. A second visit with the same browser profile takes ≈ 14 s. The honest fix is a two-stage start, which is a bigger change than this milestone; the loading message now counts the seconds.

**What the tests found (real bugs).** (1) On a phone held sideways the sixth mission was cut off and could not be reached (nothing may scroll), so the menu has a short-screen layout. (2) On an upright phone the top buttons lay over the mission card. (3) A touch button that could not capture its pointer never fired. (4) A mission hint named the wrong key (V for "face your velocity"; it is G). (5) The first governor divided wall time by frames drawn: the app draws only when something changes, so nudging a paused scene looked like a slow GPU and dropped a fast machine to 61 % resolution (and it ignored machines below 8 frames a second). It now judges only back-to-back frames. (6) The new switch made the Settings box 19 px too tall at 1280×720, caught by the old no-scroll audit. Found by reading, before they could bite: the GitHub Pages environment refuses deployments from tags (the workflow now publishes from `main` only), and a host that sends `Vary: Origin` could make the offline cache miss (matching now ignores it).

**Not done.** See `TASKS.md` §2i: Firefox, Safari, real phones, other GPUs, a screen-reader pass, a licence; GitHub Pages has to be switched on by the owner.


## 2026-12-22 — The game around the observatory (first COSMOS release)

**Scope.** "Do COSMOS without green, cyan, blue accents. Follow a simple premium typography, follow videogame style interface and make the overall UI/UX feel like a AAA game", then "see this as your test, use your creativity and bring life to this idea" and "do work on sounds at every aspect" (with four pictures of game menus and a type specimen). Decisions D-22, D-23, P-32 – P-37. The name stays THE SINGULARITY.

**Built.** A title screen, main menu and star chart over the live black hole, with a warp between places; a pause menu, missions, codex (21 entries at three levels), settings and credits; 14 objectives, XP and ranks, saved on the device with export and reset; a **Sol System** (JPL approximate elements, light-time signals, Mars opposition) and a **Gravity Lab** (Newtonian N-body, drag to launch, five arrangements); a typeface of my own (`scripts/make-font.mjs`); synthesised sound for every control and event and a score for each place. The black hole itself is unchanged; its interface moved to warm accents.

**Choices worth knowing.** The black hole behind the menus is drawn in blackbody colours under a warm sky, because an emerald title screen would have broken the no-green request at once; inside the observatory the default is still Emerald, your first direction (Q-08). Planets keep their real colours, so Earth, Uranus and Neptune are blue: the rule is applied to the interface, not to nature.

**What looking at it found.** (1) The chart's course line ran through an uncharted signal; the curve now bends away from other places. (2) The inner planets sat on top of one another under a bright asteroid belt: closer framing, a dimmer belt, and labels that give way instead of overlapping. (3) Clicking the lab's canvas drew a focus ring around the whole screen. (4) Escape that closed a menu could also open the pause menu. (5) The codex overstated two things (blackbody colour as if it were the default; the integrator as symplectic with its variable step); reworded.

**What the tests then found, and the fixes.** (6) A first visit to the Sol System froze the page for 8.7 s while Direct3D compiled the planet shader: its hash noise was inlined at dozens of places. The noise now comes from a 64³ texture and the shaders compile in the background; a cold first visit went from 10.6 s to 2.0 s. (7) On upright phones the mode tabs lay over the menu button, so a touch player could not leave the observatory; narrow screens now give the tabs their own row, and the screen audit checks that nothing covers a button. (8) The star-chart card on upright phones and the planet card on sideways phones were too tall. (9) Four notices stacked over the view on arrival; now two show at a time, they wait while a menu is open, and they sit clear of the cards on phones. (10) Flying to an outer planet showed its night side; the camera now arrives on the day side.

**Size.** JavaScript grew from 281 to 327 kB gzip (26 kB of it loads only when a place is visited), over the 310 kB guard set in Milestone 09; the guard is now 350 kB.

**Not done.** The other places of the proposal (shown as unresolved); a walkable hub; story missions; review of the codex text by anyone else; real phones; and **nobody has heard the sound** — it is measured (audible, not clipping), not judged.
