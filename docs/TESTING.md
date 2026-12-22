# Testing

_Last run: 2026-12-22, end of Milestone 10. Everything below was executed; nothing is claimed that was not run._

## 1. How to run

```powershell
npm test                 # Vitest — pure maths, ~0.4 s
npm run typecheck        # tsc --noEmit (strict)
npm run build            # tsc + vite build
npm run test:e2e         # Playwright against the installed Edge; starts/reuses `npm run dev` on 127.0.0.1:5173
npm run test:release     # builds dist/, serves it below a sub-path and tests the published files
npm run check:bundle     # size budget of dist/ (after a build)
```
Review screenshots (not a regression test; writes `artifacts/screens/*.png`, which is git-ignored):
```powershell
$env:CAPTURE = '1'; npx playwright test capture
```
Use Chrome instead of Edge: `$env:PW_CHANNEL = 'chrome'`. No browser is downloaded (decision P-04).

## 2. Results at the end of Milestone 10 (2026-12-22)

| Suite | Result |
|---|---|
| `tsc --noEmit` | clean |
| Vitest | **367 / 367 passed (31 files)** |
| `npm run check:bundle` | within budget: JavaScript 326.5 kB gzip (350, raised from 310), largest file 582.0 kB (640), CSS 11.4 kB gzip (12), no source maps |
| Playwright, Edge: every spec from before Milestone 10 | **111 passed, 1 skipped (the opt-in capture spec)** in 21.6 min, run before the last fixes below |
| Playwright, Edge: `hub.spec.ts` (new) | **13 / 13**. Its first run failed 5: the Sol System’s 9-second compile, two phone cards too tall, one test pressing Escape faster than a person can |
| Playwright, Edge: `flight`, `interface`, `robustness` after the last layout change | **18 / 18** (these are the older specs that use phone sizes; the other older specs were not repeated) |
| Release tests, Edge and Chrome | **2 / 2** in each, now including the typeface, every place, and opening places offline that were never opened online |

Start of the Sol System on a cold profile, same machine: 10.6 s with an 8.7 s freeze before, 2.0 s without it after.

### Results at the end of Milestone 09 (kept for history)

| Suite | Result |
|---|---|
| `tsc --noEmit` | clean |
| Vitest | **338 / 338 passed (28 files)** |
| `npm run build` | succeeds — JS 1 021.3 kB in four files (290 kB gzip by Vite's count; three.js 581.6, React 218.3, the application 220.8), CSS 25.6 kB, no source map, no size warning |
| `npm run check:bundle` | within budget: JavaScript 280.9 kB gzip (310), largest file 568.0 kB (640), CSS 5.8 kB gzip (12), no source maps |
| Playwright, Edge (all of `tests/e2e`) | full run: **110 passed, 1 skipped (the opt-in capture spec), 1 failed** in 16.3 min — the Settings box was 19 px too tall at 1280×720. Fixed (spacing only, short screens), then `interface`, `foundation` and `robustness` re-run: **23 / 23**. The whole suite was not repeated after that change |
| Release tests, Edge | **2 / 2** (re-run after the fix) |
| Release tests, Chrome | **2 / 2** (before the spacing fix) |
| Chrome: robustness, foundation, blackhole, flight, interface | 43 passed, 1 failed (the same box); after the fix `interface` **6 / 6** |

New: `adaptiveResolution.test.ts` (8). `robustness.spec.ts` (7): adaptive resolution under a 45 ms main thread; a paused picture redrawn ten times a second keeps full resolution (checked to fail on the first version of the governor); context lost and restored; names of all controls in every mode; visible keyboard focus; a phone flying by touch (thrust, look by dragging, face hole / velocity); menu and controls at four phone sizes. `tests/release` (2): clean start below a sub-path with nothing fetched from elsewhere; start again after the server is shut down.

**Start-up time** (test GPU, AMD integrated, D3D11, Edge 1440×900): 27.1 s on a cold profile, ≈ 14 s on later visits. See `TASKS.md` §4 item 12 for what was tried.

### Results at the end of Milestone 08 (kept for history, 2026-12-21)

| Suite | Result |
|---|---|
| `tsc --noEmit` | clean |
| Vitest | **330 / 330 passed (27 files)** |
| `npm run build` | succeeds — JS 1 015.8 kB (287.8 kB gzip; was 925.9 kB: the flight code, the shuttle and cockpit models and the audio; Vite warns the chunk is over 900 kB, code-splitting is Milestone 09), CSS 24.2 kB |
| Playwright (Edge, real GPU) | **104 passed, 1 skipped (the opt-in capture spec), 0 failed in 14.1 min** |

New: `observer.test.ts` (8), `ship.test.ts` (9), `attitude.test.ts` (7), `start.test.ts` (3), `missions.test.ts` (6), `landmarks.test.ts` (5) = 38 tests. Browser: `flight.spec.ts` (new, 5 tests: the pilot's picture against the float64 tracer; missions, thrust, horizon, retry, exit; the cockpit and shuttle drawn over the picture and gone after leaving Fly mode; the descent; layout at three screen sizes in four stages), `interface.spec.ts` still passes with the fourth "Fly" mode in the top bar.

**Key measurements (Milestone 08).**

| What | Result |
|---|---|
| Moving observer vs an explicit 4 × 4 Lorentz boost of the photon 4-momentum (aberration, Doppler, inverse, composition) | agree to 10⁻¹² (V-26) |
| Ship with the engine off vs the particle engine; burn = velocity addition costing its rapidity; radial fall proper time vs the cycloid | pass (V-27) |
| **GPU pilot picture vs float64 ray tracer + boost** (β = 0.6 c, 176 disk rays) | worst radius 1.14·10⁻³ M, azimuth 0.003°, g 1.0·10⁻⁴ (relative), D from 0.54 to 1.50, 0 hit mismatches; a prediction without aberration is wrong for 199 of 364 pixels |
| **Deliberate bug (sign of β in the shader) must be caught** | **caught** — 61 hit mismatches, radius off by 22.9 M, azimuth by 147.7° (shader restored afterwards) |
| Shader start-up with the pilot path vs without (same machine state, one run each) | 32.6 s vs 31.8 s (both higher than the 19.5 s of Milestone 07: the machine was busier) |
| Observatory frame, 1440×900 | 14.8 ms vs 18.6 ms without the pilot path (single runs, noise ±3 ms): no measurable cost |
| Flight frame (ray tracer only, before the 3D overlay) | 19.1 ms vs 23.2 ms in the same A/B (noise); 6 ms in the browser pane at 777×809 |
| Ship overlay | frame time in the browser pane (1088×816, one run of 3 s each, machine busy): observatory 37.7 ms, cockpit view under thrust 33.2 ms, chase view 31.1 ms — the overlay is below the noise of the measurement (the ray tracer dominates); not measured in isolation |
| Cockpit and chase views | looked at in the browser pane (1211×908): dashboard with the three real instrument screens, struts, roof; shuttle with engines and plumes that grow with thrust; V switches; the layout audit at 1440×900, 1280×720 and 390×844 passes for the menu, the cockpit HUD, the chase HUD and the result card |
| Missions' fuel budgets (ISCO, time debt, edge) | **not** shown sufficient by an exhaustive play-through |
| Sound | not heard by anyone; only that it starts without an error |

### Results at the end of Milestone 07 (kept for history, 2026-12-21)

| Suite | Result |
|---|---|
| `tsc --noEmit` | clean |
| Vitest | **292 / 292 passed (21 files)** |
| `npm run build` | succeeds — JS 925.7 kB (259.2 kB gzip; Vite now warns the chunk is over 900 kB, code-splitting is Milestone 09), CSS 17.4 kB |
| Playwright (Edge, real GPU) | **99 passed, 1 skipped (the opt-in capture spec), 0 failed** in 14.1 min (full run before the last change); after the last change (a new star size removes only stars) the 15 tests of `experiments.spec.ts` and `interface.spec.ts` were run again: 15 passed |

New: `kerrParticle.test.ts` (24), `tidal.test.ts` (10), `pseudoNewtonian.test.ts` (8), `experiment.test.ts` (20), `experimentVolume.test.ts` (9) = 71 tests; browser: `experiments.spec.ts` (new, 9 tests), `interface.spec.ts` extended (Experiments mode at 1440×900, 1280×720 and 390×844, and in the "no green" test), the CPU ray tracer gained an `onStep` hook so the browser test can read its path.

**Key measurements (Milestone 07).**

| What | Result |
|---|---|
| Particle engine vs independent Hamiltonian integrator (5 cases incl. photon, retrograde, polar) | agree (V-21) |
| Conservation of E, L, Q and the mass shell | radial drift 7·10⁻¹⁰, polar ≈ 10⁻⁸ |
| Schwarzschild periapsis advance vs exact quadrature | 2·10⁻⁶ |
| Drop from rest: proper time and coordinate time vs the MTW 25.31 closed forms | pass |
| E = 1 capture threshold (L = 4 M) and photon critical impact parameter 3√3 M | pass |
| Pole passage (particle over the spin axis) vs a 10× finer run | ≤ 10⁻⁴ (before the curvature limit: 5·10⁻³) |
| Kerr tidal tensor vs a numerical Riemann tensor (300 random states) | median 8·10⁻⁷, worst 4·10⁻⁵ |
| GPU image of a marker behind the hole vs float64 ray paths (14 400 rays, spin 0 / 0.9) | lit rays pass within 0.55 / 0.57 M of the marker, dark rays no closer than 0.70 / 0.72 M — one threshold separates them (last run) |
| Flat space: marker vs projected position (3 markers) | ≤ 0.3 px (the first two; the third was out of frame and was moved in) |
| Removing the markers | picture identical to the start, 0 pixels differ |
| **Deliberate bugs put into the shader's volume code (3), each must be caught** | **all 3 caught** — azimuth sign of the marker position (farthest lit path 13.3 M instead of ≈ 0.6 M), box mapping off by 0.05 (marker 20 px away), chord start never advanced (8.1 M) |
| Shader start-up (compile) | 15.5–16.0 s before → 19.0–19.7 s now (interleaved A/B, three runs each) |
| Frame time, medium quality, no experiment running | 15.3–15.5 ms before → 16.7–17.4 ms now (+10 %, the cost of the extra guarded code) |
| Frame time, four bodies in flight | 30 ms (the volume is sampled along every step of every ray near the hole) |

### Results at the end of Milestone 06 (kept for history, 2026-12-20)

| Suite | Result |
|---|---|
| `tsc --noEmit` | clean |
| Vitest | **221 / 221 passed (16 files)** |
| `npm run build` | succeeds — JS 885.6 kB (245.5 kB gzip), CSS 15.4 kB |
| Playwright (Edge, real GPU) | **90 passed, 1 skipped, 0 failed (91 tests, 13.3 min)** — the skipped one is `capture.spec.ts`, which writes review screenshots only when `CAPTURE=1` is set |

New: `Kerr.test.ts` (22), `KerrShadow.test.ts` (5), `kerrDisk.test.ts` (13), `kerrRay.test.ts` (14), extra cases in `thinDisk.test.ts`, `hotSpots.test.ts`, `shareState.test.ts`; browser: `kerr.spec.ts` (new, 10 tests), the GPU↔CPU test in `blackhole.spec.ts` now has six cases (four spins at 45 M and two close cameras) and also compares the azimuth, `rotation.spec.ts` runs its spot-position test at three spins. Shader start-up is still ≈ 20 s on the test GPU.

**Key measurements (Milestone 06).**

| What | Result |
|---|---|
| Kerr tracer vs independent Hamiltonian integrator (630 rays) | exit direction ≤ 3.3·10⁻⁵ rad, radius ≤ 1.4·10⁻⁶, azimuth ≤ 8·10⁻⁵ (rays that pass within 0.035 of the axis are outside the reference's reach; see lesson 4n) |
| Kerr tracer at a = 0 vs the old Binet tracer (1 074 rays) | deflection ≤ 7·10⁻⁶ rad, azimuth ≤ 1.4·10⁻⁶ |
| Step halving | 5·10⁻⁶ |
| Traced capture boundary vs Bardeen's curve (V-13) | 9.4·10⁻⁹ relative |
| GPU dark edge vs Bardeen's curve | ≤ 0.23 px (spins 0.9, −0.6, 0.998: 0.21 / 0.23 / 0.20); integrator alone: captured beyond the curve ≤ 0.43 px, escaped inside ≤ 0.23 px, unresolved band ≤ 0.76 px wide |
| GPU vs float64 tracer, per pixel (6 cases) | deflection ≤ 4.9·10⁻⁵ rad, disk-hit radius ≤ 1.22·10⁻³ M, azimuth ≤ 5.9·10⁻⁵ rad, 0 capture/escape mismatches |
| GPU vs float64 tracer along the spin-axis plane (3 views, 570 rays) | azimuth ≤ 0.003°, radius ≤ 1.2·10⁻³ M |
| Disk flux read back from the GPU vs Page–Thorne (4 spins) | ≤ 0.95 % |
| Innermost lit radius vs ISCO | six spins: 6.006 / 4.291 / 2.331 / 1.299 / 7.557 / 9.023 M vs 6.000 / 4.233 / 2.321 / 1.237 / 7.555 / 8.994 |
| Mirror symmetry spin ±0.9 | 0 px difference |
| Frame time, medium quality (Radeon iGPU, ANGLE/D3D11) | spin 0: 11.1 / 13.9 / 16.7 ms (default / face-on / close-up; M05 baseline 8–15); spin 0.9: 11.9 default, 20.0 close-up; spin 0.998: 12.4 default, 18.6 close-up (±2 ms between runs; the machine is shared) |
| **Deliberate bugs put into the shader (11), each must be caught** | **all 11 caught** (list in §4, "Mutation checks") |

### Results at the end of Milestone 05 (kept for history, 2026-12-20)

| Suite | Result |
|---|---|
| `tsc --noEmit` | clean |
| Vitest | **162 / 162 passed (12 files)** |
| `npm run build` | succeeds — 80 modules, JS 865.7 kB (238.0 kB gzip), CSS 15.4 kB |
| Playwright (Edge, real GPU) | **73 passed, 1 opt-in capture spec skipped (≈ 11 min)** |

New: `advanced.spec.ts` (11 browser tests), `novikovThorne.test.ts` (11), `imageOrders.test.ts` (3), plus extra cases in `shareState.test.ts`. Shader start-up is ≈ 18 s on the test GPU (a first version with the turbulence written twice took 30 s; see lesson 0b and 4h).

### Results after the visible-rotation work (kept for history)

| Suite | Result |
|---|---|
| `tsc --noEmit` | clean |
| Vitest | **146 / 146** passed (10 files) |
| `npm run build` | succeeds — 79 modules, JS 857.9 kB (235.1 kB gzip), CSS 15.4 kB |
| Playwright (Edge, real GPU) | **62 passed**, 1 opt-in capture spec skipped (≈ 5.7 min) |

New: `rotation.spec.ts` (9 browser tests), `hotSpots.test.ts` (8), four rotation/period tests in `thinDisk.test.ts`, two in `shareState.test.ts`, two in `format.test.ts`. The interface audit is unchanged and still passes at 1440×900, 1280×720 and 390×844.

### Results at the end of Milestone 04 (kept for history)

| Suite | Result |
|---|---|
| `tsc --noEmit` | clean |
| Vitest | **130 / 130** passed (9 files) |
| `npm run build` | succeeds — 78 modules, JS 854.1 kB (233.8 kB gzip), CSS 15.4 kB |
| Playwright (Edge, real GPU) | **53 passed**, 1 opt-in capture spec skipped (≈ 2.5 min) |

New in this milestone: `observatory.spec.ts` (12 browser tests), `colour.spec.ts` (14), `shareState.test.ts` (14 unit tests), `blackbody.test.ts` (17), `colorSchemes.test.ts` (14), one phone-width test in `interface.spec.ts`; the interface audit now visits the Tools and Colour tabs as well.

### Results at the end of Milestones 02–03 (kept for history)

| Suite | Result |
|---|---|
| `tsc --noEmit` | clean |
| Vitest | **86 / 86** passed (6 files) |
| `npm run build` | succeeds — 71 modules, JS 835 kB (227 kB gzip), CSS 14.8 kB |
| Playwright (Edge, real GPU) | **26 passed**, 1 opt-in capture spec skipped (≈ 1.8 min) |

Machine: Windows 11, AMD Radeon integrated GPU through ANGLE/Direct3D 11 (the Playwright Edge instance), hardware accelerated. Frame time with the full integrator, bloom and glass UI at 1088×612 (`medium`): 9 ms default view, 8 ms face-on, 13–15 ms close-up.

**Final run:** Playwright **26 passed, 1 skipped** (the opt-in screenshot capture), 1.8 min; Vitest 86/86; `tsc` clean; production build succeeds.

### Results at the end of Milestone 01 (kept for history)

| Suite | Result |
|---|---|
| `tsc --noEmit` | clean |
| Vitest | **50 / 50** passed (3 files) |
| `npm run build` | succeeds — 67 modules, JS 808 kB (219 kB gzip), CSS 14.8 kB |
| Playwright (Edge, real GPU) | **15 / 15** passed, 1 opt-in capture spec skipped (≈ 42 s) |

Machine: Windows 11, AMD Radeon integrated GPU through ANGLE/Direct3D 11 (the Playwright Edge instance), hardware accelerated (`software: false`); an NVIDIA RTX 4050 Laptop GPU is also present but was not the one Edge chose. Frame time of the Milestone 01 shader ≈ 6 ms at 1224×765 (≈ 160 fps). That number says nothing about the future integrator.

## 3. Unit tests (Vitest, `src/**/*.test.ts`)

| File | Tests | What it proves |
|---|---|---|
| `physics/calculations/calculations.test.ts` | 24 | Horizon 2M, photon sphere 3M, ISCO 6M, b_c = 3√3 M, E/L/Ω of circular orbits, 5.72 % efficiency, unit conversions (M☉, Sgr A*, M87*, light-crossing time), shadow-angle identities (α(6M) = π/4, α(3M) = π/2, large-d limit, monotonicity, interior branch). **Independence:** the ISCO is *found* as the minimum of L(r) and E(r), and the photon sphere as the maximum of V(r) = (1 − 2/r)/r², by golden-section search — not by re-evaluating the closed form being tested. |
| `camera/orbitMath.test.ts` | 16 | Orbit position/basis, **right-handedness** (this test caught a real handedness bug), clamping, wrap-around, short-arc azimuth interpolation, log-distance interpolation, zoom law, smoothing independent of frame rate, poles. |
| `utils/format.test.ts` | 10 | Significant-figure and unit formatting thresholds (m / km / million km / AU), mass labels, log-slider mapping round-trip. |
| `camera/viewRay.test.ts` | 5 | Pixel → ray: unit length, image centre looks at the hole, field of view at the top edge, right/up orientation, pan (lens shift) puts the hole where the shift says. The browser tests rely on this being the CPU twin of the shader. |
| `physics/geodesics/geodesics.test.ts` | 22 | **Turning points** are roots of 2u³ − u² + 1/b² and merge at the photon sphere. **Deflection quadrature** vs the weak-field series (within the next term), the strong-field logarithm (b̄ = −0.4002), monotonicity, converged Simpson panels. **RK4**: first integral conserved to < 1e-8, 4th-order convergence (error ratio 12–20 when the step halves). **Tracer vs quadrature**: ≤ 1e-6 rad for b = 7…100 M, ≤ 3e-4 rad at the production exit radius, rays winding 1.4 turns to 1e-4, step-size independence. **Capture**: bisection on the tracer reproduces the closed-form shadow angle to 1e-5 rad at d = 4…600 M; radial rays; horizon guard. **Disk-plane crossings**: lie exactly in y = 0, step-size independent, secondary images exist for edge-on views, photon angular momentum has the sign of the disk rotation (left side approaches). |
| `physics/disk/novikovThorne.test.ts` | 11 | Page–Thorne flux: closed form vs numerical quadrature of the general formula from E, L, Ω (independent route); F(6) = 0 and F ∝ (r−6)²; far-field r⁻³ law with C = 3.976; single maximum at 9.551 M; **energy conservation 4π∫rEF dr = 5.72 %**; relative temperature in [0, 1]; the table reproduces F to 0.3 % and T to 0.1 %; brightness-matching gain |
| `physics/geodesics/imageOrders.test.ts` | 3 | Higher-order images: one band per order n = 1…5, nested toward b_c; band widths shrink by e^−π (1 % for n ≥ 4); band edges map into the annulus |
| `physics/disk/thinDisk.test.ts` | 13 | Temperature profile peak at 49/36 r_in found by golden-section search (V-11), normalisation, r^(−3/4) tail; Ω = r^(−3/2); frequency shift g: limits, sign of the Doppler term, special-relativistic cross-check at r = 400 M. |
| `physics/calculations/Kerr.test.ts` | 22 | Horizons, ergosphere, ISCO (6 / 4.233 / 2.321 / 1.237 / 1 M; 9 M retrograde), equatorial photon orbits, circular-orbit Ω/E/L/uᵗ, efficiency 5.7 % → 32 %, ZAMO frame, Carter potentials (r- and u-forms agree), spherical photon orbits (V-12) |
| `physics/calculations/KerrShadow.test.ts` | 5 | Bardeen curve: spin 0 gives the circle of radius 3√3, the curve is closed and symmetric, picture-plane table matches the points (V-13) |
| `physics/disk/kerrDisk.test.ts` | 13 | Page–Thorne flux for Kerr: numerical quadrature vs the published closed form (5·10⁻⁶), F(r_isco) = 0, **luminosity at infinity = 1 − E_isco** for a = −0.998 … 0.998, fast table vs per-node reference (2.3·10⁻⁴ in ln q), g-factor limits and asymmetry, equal-luminosity gain |
| `physics/geodesics/kerrRay.test.ts` | 14 | Observer map (tetrad, E_loc, λ, η: ṙ² = R, μ̇² = Θ); spin 0 vs Binet; **vs independent Hamiltonian integrator (V-14)**; conservation along the path; step halving; equatorial ray / axis handled; **rays near the spin axis (strip of 14 pixels × 3 rows × 2 spins vs a ten-times-finer integration; the same test must fail without the pole-approach limiter; a ray with λ = 0 exactly must not bounce off the axis)** |
| `physics/disk/hotSpots.test.ts` (+3) | 11 | Rate 1/(r^(3/2) + a), spots follow the ISCO (7 … 25 M at a = 0, never inside the inner edge, never beyond the default disk) |
| `physics/disk/thinDisk.test.ts` (+2) | 15 | Ω(r; a) equals the Kerr circular-orbit value; period 2π (r^(3/2) + a) |
| `physics/particles/kerrParticle.test.ts` | 24 | **Test-particle engine (V-15, V-21):** launch map on the mass shell (2000+ cases, 10⁻¹¹), circular orbits, the u-form equals the r-form, escape speed, conservation, step halving, Hermite interpolation, Schwarzschild periapsis advance vs exact quadrature, MTW 25.31 drop-from-rest closed forms, E = 1 capture at L = 4 M, photon b_c = 3√3, five cases against the independent Hamiltonian integrator, pole passage |
| `physics/particles/tidal.test.ts` | 10 | **Tidal tensor (V-23):** Schwarzschild static and Marck closed forms, trace-free, E² − B² = 6 Re Ψ₂², 300 random Kerr states vs a numerical Riemann tensor, p₀² = 1 + |p|², units (g across 2 m) |
| `physics/particles/pseudoNewtonian.test.ts` | 8 | **Simplified model (V-22):** E and L conserved, Keplerian limit, ISCO stability and plunge, free-fall time, light deflection ≈ ½ of the full model, launch refusal, 1/16 binding energy, the 25 % Ω error stated |
| `physics/particles/experiment.test.ts` | 20 | **Experiments (V-24):** impact parameters, presets in both models at several spins (and the expected refusals), spin affects the full model only, trails, rewind by replay, clear on world change, cap of 12 bodies, tidal disruption (48 fragments, stretch > 3 R★), swallowed whole at 10⁹ M☉, readable refusal messages, a new star radius removes only the stars |
| `rendering/experimentVolume.test.ts` | 9 | Emission volume: box sizes and hysteresis, Gaussian marker with the requested colour, minimum size, fading and continuous trails, clearing, voxel size |
| `physics/flight/observer.test.ts` | 8 | **Moving observer (V-26):** aberration and Doppler vs an explicit 4 × 4 Lorentz boost of the photon 4-momentum, β = 0 is the identity, a source straight ahead stays ahead, cos θ′ = β at 90°, the inverse map, D = ω′/ω, composition of boosts |
| `physics/flight/ship.test.ts` | 9 | **The ship (V-27):** engine off = the particle engine, a burn is velocity addition and costs its rapidity, the tank limits Δv, braking stops the ship, proper time of a radial fall vs the cycloid, tide readout |
| `physics/flight/attitude.test.ts` | 7 | Look and roll keep the basis orthonormal, tracking the hole or the velocity, projection of a direction onto the screen |
| `physics/flight/start.test.ts` | 3 | Mission start state: radius, speed, heading (no plunge) |
| `game/missions.test.ts` | 6 | Objectives and scores for free flight, dive, ISCO, time debt and edge; failure at the horizon or when lost; the tide ends only the missions that care |
| `game/landmarks.test.ts` | 5 | Landmarks announced once as they are crossed; the tour's start gives a periapsis of 2.0–2.32 M and never plunges |
| `progress/progress.test.ts` | 6 | Every codex entry has three levels and nothing extra; ids unique; the top rank is reachable; a saved game is read field by field (broken values dropped); discoveries and objectives pay once; the eighth planet completes the tour |
| `zones/solar/ephemeris.test.ts` | 10 | Julian dates; Kepler’s equation; Earth between perihelion and aphelion; every planet within its distances; Mars 2003; published opposition dates of Mars, Jupiter and Saturn |
| `zones/gravity/nbody.test.ts` | 13 | One Kepler period returns a planet to its start; the figure eight closes; merging keeps mass and momentum; presets balanced; the predicted path is the one taken; each objective’s rule, including that the slingshot can be won |

## 4. Browser tests (Playwright, `tests/e2e`)

**`advanced.spec.ts` — Milestone 05 (11)**

| Test | Asserts |
|---|---|
| profile peak | face-on, flat rays, low brightness (tone mapper stays linear): the brightest ring is at 9.55 ± 0.6 M for Novikov–Thorne and 8.17 ± 0.6 M for the Newtonian limit; the relativistic inner edge is < 70 % as bright (relative to its peak) |
| equal brightness | total frame brightness of the two profiles within ±15 % |
| image order vs CPU | at a 74° view, "Direct" and "Secondary" light exactly the pixels whose CPU ray (same `viewRay`, same tracer) crosses the annulus with that order: > 97 % overall **and recall and precision > 90 %** on the order's own pixels |
| orders overlap sanely | All ≥ Direct > 2 × Secondary; Ring is small and ≥ 95 % of its pixels lie within 6 % of the shadow radius |
| lensing off | only the direct image exists |
| turbulence strength | 0 → ring CV < 2 %, 1 → > 8 %, 1.5 → > 1.15 × more |
| **no winding into rings** | radial structure measure at t = 60, 400, 3000 s < 1.6 × its value at t = 3 s (the old single-realisation texture reaches 3× by t = 400 s) |
| continuity | frame-to-frame change across the realisation swap stays within 2.2 × typical |
| controls | Disk model radios and slider, Show images radios and explanatory text, share link and Reset |

**Mutation checks (by hand):** (a) one never-reseeded layer instead of the cross-fade makes the winding test fail (0.715 vs 0.225); (b) an off-by-one image order makes the secondary test fail (recall 0/112). The first versions of both tests *passed* under these mutations and were rewritten (lessons 4h, 4i).

**`rotation.spec.ts` — visible rotation (9)**

| Test | Asserts |
|---|---|
| spots drawn / toggle | on by default; switching them off changes the picture, and a spot only ever *adds* light |
| motion | same instant renders identically; later time changes the picture; speed 0 freezes it completely; 2× speed over half the time equals 1× (< 1 % difference) |
| paused | nothing on screen changes after 600 ms of real time |
| **direction vs Doppler** | measures the bright (approaching) side with lensing on; then isolates the spots (spots-on minus spots-off) and follows the front half with lensing off: the pattern must move from the bright side toward the dim side |
| **texture direction** | face-on, flat rays: the azimuthal drift of the noise texture on a ring at 11 M is measured against the model (−17 samples measured vs −17.3 predicted) |
| spot position | the added light is centred within 14 px of the CPU model's predicted position |
| controls | switch and slider, keyboard-reachable, 0 → "frozen", 4 → "4.00×", out-of-range values clamped |
| link and reset | `#hs=0&rs=2.5` applied; Reset restores spots on and 1× |
| Physics panel | states ≈ 32.x min at the ISCO and that the screen speed is visual |

**Mutation check (done once, by hand):** reversing the sign in the shader (`az − Ωt`, `s.y + Ωt`) makes the three direction/position tests fail — so they would catch the original bug.

**`foundation.spec.ts` — Milestone 01 behaviour**

| Test | Asserts |
|---|---|
| boots on WebGL2 … | WebGL2 context, GPU string reported, heading and physics badge visible, **no console errors / page errors** |
| shadow is exactly black, the sky is not | centre pixel is (0,0,0); a whole-frame analysis finds star/sky pixels; the Starfield switch removes **all** sky (0 lit pixels) |
| GPU shadow radius = CPU formula | with a flat debug sky, disk and glow off, the first lit pixel from the centre is within **< 2 px** of an independently coded `asin((3√3/d)√(1−2/d))` at d = 12, 30, 60, 160 M **with lensing on** (so the edge comes from the GLSL integrator) and at 60 M with lensing off. Measured: 318 vs 317.9, 125 vs 125.4, 63 vs 63.1, 24 vs 23.9 px. (V-04, V-09). |
| drag orbits, wheel zooms, clamped | azimuth/polar change in the right direction, zoom in/out, hard floor at 3 M, right-drag pans (lens shift) without changing the distance |
| presets & reset | face-on < 3°, edge-on 88°, close-up 14 M, reset 60 M / 85° |
| pause & time multiplier | simulation clock freezes when paused; 4× runs ≈ 4× faster |
| mass slider / presets / quality | horizon readouts for Stellar (29.5 km) and M87* (128 AU); quality changes the drawing-buffer size |
| Physics mode, settings, hide UI | Physics panel text (“partly validated”, “SCHWARZSCHILD · GEODESIC”, disk colours are artistic), Esc/P/H behaviour |
| WebGL2 unavailable | a clear message instead of a blank page |
| idle rendering | paused + still camera ⇒ telemetry reports `idle`; a preset wakes it |

**`blackhole.spec.ts` — Milestones 02–03**

| Test | Asserts |
|---|---|
| boots with the real geodesic shader | badge `SCHWARZSCHILD · GEODESIC · partly validated`, no console/page errors |
| lensing switch | the lower (secondary) arc region has ≈ 3 800 lit pixels with lensing on and **0** with it off; the badge changes to `FLAT · NO LENSING`; the Physics panel says stars and disk are not bent |
| the sky is really bent | pixels that differ between lensed and flat sky: 24 % near the hole vs 4 % in the far corner |
| accretion disk | > 3 % of pixels lit with the disk on; with disk, stars and glow off **no pixel at all** is lit |
| photon ring | face-on at 30 M: first lit pixel from the centre at 125 px vs 125.4 px predicted critical curve; dark inside; bright ring just outside |
| Doppler beaming | physical (100 %): approaching/receding mean brightness ratio ≈ 6.3; Doppler off: 1.00 |
| disk rotation | pixels change with simulation time and are frozen when paused |
| glow | adds light in a dark corner above the disk, exactly zero at 0 |
| frame time | < 40 ms at default, face-on and close-up views on a real GPU (measured 8–15 ms) |
| **GPU ↔ CPU per pixel (V-06, V-10)** | 1 125 pixels: the shader's debug modes write the deflection angle and the first disk-hit radius into raw 8-bit values (no tone mapping, no bloom); the float64 tracer, fed by the same pixel→ray function, agrees: **deflection worst 7.5e-5 rad** (1 083 rays), **disk radius worst 1.4e-3 M** (713 rays), **0 capture/escape mismatches**. Rays within 1.5 % of the critical curve are excluded (float32 flips them) |
| shared constants | the `#define`s in the compiled material equal the TypeScript `RAY_SETTINGS` |

**`observatory.spec.ts` — Milestone 04**

| Test | Asserts |
|---|---|
| radius rings | disk, sky and glow off: 0 lit pixels; overlay on: ≈ 6 900 amber pixels; amber appears under the shadow only with lensing on (the lower arc), 0 in flat space; switching off returns to 0 |
| critical curve = photon ring | face-on at 30 M: ray-traced photon ring at 125 px, overlay at 124 px, formula 125.4 px; the shadow interior stays black; overlay off → 0 lit pixels |
| critical curve at other distances | d = 12, 60, 160 M: 316 / 62 / 22 px vs formula 317.9 / 63.1 / 23.9 (≤ 2 px) |
| disk size | disk lit at r ≈ 17 M with outer 40 M, dark with outer 12 M; slider label and range; disabled when the disk is off |
| link restores state | camera + 12 settings applied before the first frame, auto-orbit off, notice shown, hash removed, no console errors |
| hostile link | out-of-range numbers clamp, `NaN` / `maybe` / unknown preset / `<script>` rejected (defaults kept), `__proto__` ignored, notice reports invalid values, no console errors, no script injected |
| unrelated hash | `#section-2` is left alone, nothing changes |
| Copy link round trip | the copied link (< 220 characters) opens in a **new page** with identical settings and camera |
| Save image | download name `singularity-YYYYMMDD-HHMMSS.png`, PNG signature, size equals the drawing buffer, > 450 000 lit pixels |
| Reset settings | every visual setting back to default; camera and time scale kept; badge back to `SCHWARZSCHILD · GEODESIC` |
| hotkeys L / O | toggle lensing / overlays from the canvas; ignored while a form control has focus |

**`colour.spec.ts` — disk colour schemes (14)**

| Test | Asserts |
|---|---|
| Emerald (default) | green-dominant disk (face-on mean g > 1.08 r, g > b) |
| Blackbody | outer disk orange (r > 1.25 b), inner disk bluer than outer by ≥ 0.1 in b/r, never green-dominant |
| Thermal | red-orange (r > 1.2 g, r > b) |
| Radio | r ≥ g ≥ b everywhere; outer disk strongly orange; inner disk closer to yellow-white |
| Redshift map | approaching side blue (b > r), receding side red (r > 1.15 b); with lensing off (g ≡ 1) both sides grey |
| geometry untouched | for all five schemes the shadow centre pixel is exactly (0,0,0) and the critical-curve overlay is at the same pixel (± 3 px) |
| frame time | every scheme < 40 ms (measured 6.1 ms = the 165 Hz display cap, so this shows "not slower than the display", not headroom) |
| Colour tab | five radios, honesty label per scheme, legend, arrow keys; kelvin readout only for Blackbody (6 000 K → 10 800 K at the slider end); "nothing to colour" with the disk off; Physics panel wording |
| links and reset | `cs=redshift` applied; `cs=__proto__` rejected and reported; Copy link contains `&cs=`; Reset returns to Emerald |

**`blackbody.test.ts` (unit, 17)** — Planck spectrum peaks at Wien's wavelength (found by scanning), monotonic in T, Rayleigh–Jeans and Wien tails (exact ratio 1/(1−e^−x)); CIE ȳ peaks at 555 nm ≈ 1, x̄/z̄ shapes, equal-energy white at ⅓,⅓; chromaticity at 2 000, 3 000, 4 000, 5 000, 6 500, 10 000 K within 0.012 of the Planckian-locus table, x falls monotonically; D65 → (1,1,1); channels in [0,1], largest = 1; warm / near-white / blue-white; R/B ratio monotonic.

**`colorSchemes.test.ts` (unit, 14)** — five unique shader modes, 16 finite stops in [0,1], honesty labels, id whitelist (`constructor`, `__proto__` rejected), sRGB round trip, Blackbody red→blue-white and whitest near 6 500 K, nominal peak near-white / outer orange / boosted bluer, Inferno black→pale yellow with monotonic luminance, hot-metal r ≥ g ≥ b, Redshift blue/grey/red and log₂ g indexing, legend gradients.

**`shareState.test.ts` (unit, 11 → 14; the scheme key adds a round trip, an old-link test and a hostile-value test)** — round trip, default view, link length < 160 chars, absolute URL form, non-links ignored, over-long input refused, clamping to slider ranges, hex/`Infinity`/`NaN`/overflow/markup/empty rejected, 0/1 flags and known enums only, good fields kept when others are bad, unknown/duplicate/prototype keys ignored, azimuth wrapped.

**`interface.spec.ts` — owner's interface requirements (D-19, D-20)**

| Test | Asserts |
|---|---|
| phone width 390×844 | all six presets inside the screen and the preset row does not scroll sideways; every controls-drawer tab (Scene, Light & disk, Tools) and the information drawer fit without scrolling; the page does not scroll |
| no scroll bar / nothing scrolls (1440×900 and 1280×720) | across Observatory (**all three control tabs: Scene, Light & disk, Tools**), **every Physics tab** and Settings: no element has a scroll-bar gutter; no panel's content exceeds its box; the page itself does not scroll |
| scroll bars suppressed by style | a probe `overflow: scroll` box reports a 0 px gutter |
| neutral colours | every computed `color`, `background-color`, border/outline colour, SVG `stop-color`/`fill`/`stroke` in the UI layer is grey/white or non-green (hue outside 75°–210°); amber warnings are allowed |
| translucent glass | `.panel` has `backdrop-filter: blur(...)` and a partly transparent **neutral grey** fill (alpha < 0.6). _Changed 2026-12-20 from "white fill": over the very bright disk in close-up views white glass made the text unreadable, so the glass is now a faint grey tint with a darker backdrop — still translucent and neutral (D-19)._ |

**`capture.spec.ts`** — opt-in screenshots for human review (default, edge-on, face-on, close-up, Physics ×2, Settings, 1280×720, phone width).

**`kerr.spec.ts` — Milestone 06 (10)**

| Test | Asserts |
|---|---|
| shadow edge on Bardeen's curve | spins 0.9, −0.6, 0.998: 24 directions each, GPU edge within 0.7 px (measured ≤ 0.23); integrator alone: captured beyond the curve < 0.6 px, escaped inside < 0.6 px, unresolved band < 3 px |
| mirror symmetry | spin −a is the mirror image of +a (0 px) and the picture is not symmetric by itself |
| inner edge = ISCO | spins 0, 0.5, 0.9, 0.998, −0.5, −0.998: innermost lit radius within tolerance of the ISCO |
| approaching side is brighter | spins 0 and ±0.9 |
| **no seam along the spin axis** (3 views) | GPU first-hit radius and azimuth along a 19-px strip around the axis plane vs the float64 tracer: azimuth < 0.5° (measured 0.003°), radius < 0.05 M, no hit/miss mismatch |
| flux table | GPU flux at the first hit vs Page–Thorne, 4 spins, < 2 % (measured 0.95 %); peak = 1 |
| controls | slider, presets, badge, share link `sp`, clamp `sp=7` → 0.998, Reset |
| frame time | spin 0.9 / 0.998, default and close-up < 40 ms |

**Mutation checks (shader).** Eleven deliberate bugs, each put into the shader alone and run against the named spec; every one must fail:
S1 sign of frame dragging in the observer map (`blackhole.spec`, close cameras) · S2 sign of λ in the disk redshift (`kerr.spec`, approaching side) · S3 hot-spot Ω ignoring the spin (`rotation.spec`) · S4 flux-table index mapping (`kerr.spec`, flux) · S5 horizon radius ignoring the spin (`kerr.spec`, inner edge) · S6 frame-dragging term of dφ/dσ removed · S7 shadow-table angle swapped · S8 sign of the azimuthal part of the exit direction · S9 azimuth of the disk crossing mirrored (`blackhole.spec`, azimuth read-back) · S10 sin²θ rebuilt as 1 − μ² (single precision) · S11 no pole-approach limiter (both `kerr.spec`, no seam). **Result: all caught.** Two of them escaped the first versions of the tests (S1 and S9) and led to the close-camera cases and the azimuth read-back (lesson 4k).

**`experiments.spec.ts` — Milestone 07 (9)**
| launch, follow, clear | the Experiments panel launches a body in each model, lists it, shows readouts, clears it; the model note reads "Exact" / "Approximate" |
| every example | each of the examples launches in both models, or states why it cannot |
| refusal | at spin 0.9 the photon-sphere example is refused by the simplified model with the reason on screen; it launches in the full model |
| hotkey and world change | E opens and closes the mode; bodies keep flying in the observatory view; changing the spin clears them with a notice |
| capture and escape | a plunging probe is captured, a photon on a flyby escapes, in the running app and on the disk's clock |
| flat space | a marker appears at its projected pixel (3 markers, ≤ 0.3 px) |
| empty volume | with no markers the picture is untouched; removing markers restores it exactly |
| **lensing** (spin 0 and 0.9) | **the GPU image of a marker behind the hole = the one the float64 ray paths predict** (14 400 rays; one threshold separates lit from dark pixels) |

**Mutation checks (experiment volume).** Three deliberate shader bugs, each alone: M1 azimuth sign of the marker position (`lensing`), M2 box mapping offset (`flat space`), M4 chord start never advanced (`lensing`, spin 0.9). **Result: all caught.** (A fourth run hung the browser for 9 minutes and was stopped by hand; its result was obtained on the repeat.)

**`flight.spec.ts` — Milestone 08 (5)**

| Test | Asserts |
|---|---|
| pilot's picture vs float64 | at 0.6 c, 176 disk rays: GPU radius, azimuth and g match the float64 tracer plus the boost (worst radius < 0.08 M, azimuth < 0.7°, relative g < 0.03; at most one hit mismatch; > 60 rays compared), the Doppler factor varies by more than 2.2 across the picture and a prediction without aberration is wrong for more than 10 % of the pixels (so the test can see the effect); the debug read-back excludes the ship overlay. Measured values are far inside these limits (see §2) |
| missions | menu lists the missions, a start puts the pilot at the right radius, thrust costs fuel, the horizon ends the run with the result card, retry, exit restores the hole; the view chip and key V switch between cockpit and chase |
| ship overlay | with a black sky, the dashboard lights > 2500 px in the lower picture in the cockpit view, falls by half in the chase view where > 400 px in the middle belong to the shuttle, and after leaving Fly mode < 60 px are lit |
| the descent | the tour opens in the chase view, shows its captions, falls, and hands over the controls on request |
| layout | menu, cockpit HUD, chase HUD and result card at 1440×900, 1280×720 and 390×844: no scroll bars, no overflowing panel (the visually hidden instrument cluster is skipped), nothing off screen, no green |

**`hub.spec.ts` — the game (Milestone 10)**

| Test | Asserts |
|---|---|
| screens (×3 sizes) | title, menu, chart, missions, codex, settings, credits, Sol (with a planet card), Gravity Lab, pause and observatory at 1280×720, 390×844 and 844×390: nothing scrolls or is cut off, every control on screen and nothing lying over it, main blocks do not overlap, **no green, cyan or blue** in any computed colour; screenshots in `test-results/hub/` |
| keyboard | title menu → chart → Gravity Lab → pause, codex, chart, menu by keys only; the menu remembers the place |
| uncharted | an unbuilt destination says so and offers no course |
| Escape | closes the settings popover without also opening the pause menu; then opens and closes it |
| progress | a signal to Mars completes an objective and two codex entries, survives a reload, exports as JSON, and is erased by reset |
| lasting orbit | a launched world completes the first Gravity Lab objective |
| sound asked for | the director asks for the right cue and score at each step (audio itself is off under automation) |
| **sound rendered** | every cue and every place’s score rendered offline: audible (peak > 0.015, scores rms > 0.004) and below clipping (peak < 0.98) |

## 5. What is **not** tested (be aware)

- **Sound by ear:** levels, balance and taste of the effects and scores have not been judged by anyone; the tests only measure that they play and do not clip.
- **Gamepad:** menu navigation by gamepad is implemented but has not been tried with a device or a test.
- **Codex text** has not been reviewed by anyone else.

- **Experiments:** the look of the markers (size, colour, brightness against the disk) is judged by eye from screenshots; torn stars are checked for their stretch (> 3 R★), not against a hydrodynamic simulation; no test of the Bodies list beyond its content; performance with twelve bodies and 48 fragments each is not measured.
- **Visual appearance** is reviewed by eye from the captured screenshots; there is no pixel-diff baseline.
- **Browsers:** Edge and Chrome, on one Windows machine and one GPU. Firefox and Safari are untested. The publish workflow runs the type check, unit tests, build and size budget, not the browser tests (its machines have no GPU).
- **Real touch devices:** pinch, two-finger pan and the phone layout are implemented and the layout is screenshotted at 390 px, and flying by touch is tested in the browser's phone emulation, but nothing has been tried on a real device.
- **Shader-compile failure** and the interface's error screen are implemented but not exercised by a test (context loss and restore are).
- **Software rendering (SwiftShader):** detection and warning exist; the suite has only been run with hardware acceleration.
- **Performance** is observed (frame time readout), not asserted; only the bundle size has a budget.
- **Accessibility:** names, duplicate ids and focus visibility are audited; nobody has used it with a screen reader, and contrast is not measured.

## 6. Lessons that shaped the tests (kept so they are not repeated)

0. **GPU/CPU comparison needs raw output.** Comparing the GPU against the CPU through the tone-mapped, bloomed image is meaningless; the shader has debug modes that write values straight to the canvas as 16-bit numbers, and a separate render path that skips post-processing. The CPU side uses the *same* pixel→ray function (`viewRay.ts`, unit-tested).
0b. **A shader can compile "forever".** The first version of the five-sample supersampling called the integrator from five places; ANGLE/D3D duplicated the loop and the page took > 30 s to start (the browser test timed out waiting for the first frame). One call site inside a loop fixed it. Any future change to the loop must re-check start-up time.

1. **Never read pixels one by one.** A first draft read ~100 000 individual pixels via `gl.readPixels` + `page.evaluate` and hung for 90 s. Analysis now happens inside the page on **one** read-back (`countLitPixels`, `sampleRegion`).
2. **Auto-orbit never "settles".** The scene drifts by default after 1.5 s idle, so tests that wait for a still camera switch it off first (`stopAutoOrbit`).
3. **Telemetry is published at ~4 Hz and lags.** Assertions about the camera read the live controller state (`liveView`), not telemetry.
4a. **Short toasts race the test.** The "Shared view opened" notice disappears after 3.2 s; a test that did other work first found it gone. Assert transient messages immediately after the action.
4b. **A link that opens a drifting view cannot be tested, or trusted.** Auto-orbit never lets the camera settle; opening a shared link now switches it off, which is also what a person wants (the view that was shared).
4d. **Tolerances must come from the method.** Two first-run failures in `blackbody.test.ts` were my tolerances: a 0.5 nm scan cannot locate a peak better than ±0.25 nm × T, and the Wien approximation differs from Planck by exactly e^−x (the dropped "−1"). Both tests now state that and check the exact relation.
4c. **A test that has never failed is unproven.** The phone test was checked against the old CSS and fails there.
4e. **Prove a direction test can fail.** The texture was turning against its own Doppler shift and no existing test noticed: nothing compared the *drift* of the pattern with the physics. The new tests measure the drift and were checked to fail with the sign reversed.
4f. **Measure the bright side with lensing on.** In flat-ray mode the left/right asymmetry is too weak to threshold (6 vs > 60 in summed RGB), so the direction test measures the approaching side lensed and the spot motion flat.
4g. **A new control can break the "no scroll bars" rule.** Two extra controls made Light & disk overflow (860 px in a 732 px panel); the audit caught it and the controls moved to the Scene tab, which had 180–270 px free.
4h. **A metric must see the thing it guards against.** The first winding test measured variation *around* a ring, but shear only makes the pattern finer *radially*; it passed with the bug. Radial structure frequency is what changed (0.225 → 0.715).
4i. **Overall agreement hides small features.** The lower arc is < 3 % of the frame, so "97 % of pixels agree" held even when every arc pixel was wrong. Recall and precision on the feature's own pixels are required.
4j. **Compile time is a feature of the code.** Writing the two turbulence layers out twice pushed start-up from 18 s to 30 s; one call site inside a loop restored it. Re-measure start-up after every shader change (the e2e ready-timeout is now 75 s because a cold start can be slower).
4k. **A test that has never failed is unproven — also for the new tests.** Nine deliberate shader bugs were tried against the first Kerr browser tests: two were not caught. Frame dragging at a camera 45 M away is ≈ 2a/r² ≈ 0.1 %, invisible to a 2·10⁻³ rad tolerance (a close camera at 9 M was added), and the azimuth of the disk crossing was not read back from the GPU at all (debug mode 5 added). A test that cannot see the bug passes with the bug in.
4l. **Your eyes found what 150 tests did not.** A picture you sent showed a thin vertical seam through the disk and a gap in the photon ring. It lies where the spin axis projects through the camera — rays that pass within ~10⁻³ of the axis, where dφ/dσ = λ/sin²θ is a narrow spike. Two causes: (a) 1 − μ² is useless next to the axis in single precision (μ rounds to 1), (b) a step sized only by the local rate can jump over the spike; **the float64 tracer had the same defect**, so GPU-vs-CPU agreement could not reveal it (it showed a random azimuth in both). The only independent check, the Hamiltonian integrator, refuses rays that close to the axis. What found it: comparing the CPU tracer with itself at ten times finer steps. Fixed with sin²θ = (μ̇² + λ²μ²)/(η + a²μ²) (exact first integral, no cancellation), a limit on how fast a ray may approach the axis, and a floor on |λ|; guarded by the "no seam" browser test and the strip test in `kerrRay.test.ts`, both of which fail without the fix.
4m. **Sample the pixel centre.** A half-pixel error in my own edge sampler looked like a 2 px physics error until the sampler interpolated between pixel centres.
4n. **Know what your reference cannot reach.** The Hamiltonian reference works in Boyer–Lindquist coordinates and stops at cos θ > 0.9994, so "agrees with the reference" says nothing about rays within 0.035 of the axis. Convergence against the tracer's own finer steps covers that region; neither is a substitute for the other.
4o. **A step budget is a physical parameter.** Rays that wind near the photon sphere need > 224 steps (the Kerr integrator ≈ 10 % more than the planar one at a = 0: 247 against ≤ 224 for the face-on ray at the critical curve, 30 M away); with the budget as it was they were painted black next to the shadow edge, and two old tests — "the first lit pixel is the photon ring" (blackhole.spec, observatory.spec) — failed by 5.6 and 7 px because the one-pixel sliver of the n ≥ 2 image at the critical curve was no longer drawn. Medium is now 256 steps (low 160, high 320, ultra 448 unchanged), both tests pass again, and the tests read the budget from the quality table instead of repeating the number. The unresolved rays are now drawn with the sky they currently point to and the analytic Bardeen curve sets the edge (0.23 px instead of 1.4–1.7 px); the rays in the axis plane that also wind cost ≈ 60 more steps with the pole limiter, so the azimuth step was loosened from 0.05 to 0.1 rad (1.4° worst-case azimuth error, 26 % fewer steps) to keep them inside the budget.
4p. **A uniform switch does not make code free.** The first version of the volume sampling used `texture()` inside the ray loop. With the volume switched *off* the frame took 52 ms instead of 15 ms: a gradient-requiring fetch in a loop that ends data-dependently makes the D3D compiler restructure the whole loop. `textureLod(…, 0.0)` (the volume has no mip-maps anyway) brought it to 17 ms. The shader-timing check (start-up and frame time with the feature off, against the committed shader) is now part of every shader change.
4q. **Pick test geometry that cannot hide the thing.** The first flat-space test put its markers inside the flat picture's black sphere and saw nothing; the third marker was cut by the top of the frame and its centroid was biased. Markers now sit between the camera and the hole and inside the frame, and the test prints where it expected and found them.
4r. **The key of a cache is part of the test hook.** A debug hook that keyed its frame on "the number of markers" showed the first marker forever when the second had the same count; the browser test caught it because it checked the *position* of three different markers, not just that something was drawn.
4s. **Run mutation checks with a timeout.** A mutated shader run was left hanging a pipeline for nine minutes; runs now use `timeout` and `--timeout`.
4. **Accessible names matter.** The mode switch is the radio *Physics* (its `title` is only a tooltip); the time multiplier is the radiogroup *Time multiplier* with radios *0.25× … 4×*.

## 7. Planned additions

| Milestone | Tests |
|---|---|
| 04 | **done:** overlays, share links, save image, reset, phone layout. **still open:** touch gestures on a real phone, clipboard in Firefox/Safari, large-screen/4K export |
| 02 | **done:** V-11. **still open:** visual regression snapshots of the first disk image (Milestone 09) |
| 03 | **done:** V-05 … V-09 and the per-pixel GPU↔CPU test. **still open:** float32 error study at close range (d < 6 M), measuring GPU conservation drift |
| 05 | g-factor spot checks against an independent strong-field benchmark (V-10, partly done) |
| 06 | **done:** V-12, V-13, V-14, V-20. **still open:** rays within 10⁻³ of the axis have no independent (non-self) reference; a float32 error study of the tracer at spin 0.998 close to the horizon; the other GPUs/drivers |
| 07 | **done:** V-15, V-21 … V-25. **still open:** the markers are not validated against a measured image; a many-body performance test; hydrodynamic disruption is out of scope |
| 09 | **done:** context-loss test, accessibility audit, bundle-size guard. **still open:** Firefox and Safari, frame-time budgets, visual regression snapshots |
