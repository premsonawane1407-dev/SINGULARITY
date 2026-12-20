# Testing

_Last full run: 2026-12-20, end of Milestone 01. Everything below was executed; nothing is claimed that was not run._

## 1. How to run

```powershell
npm test                 # Vitest — pure maths, ~0.4 s
npm run typecheck        # tsc --noEmit (strict)
npm run build            # tsc + vite build
npm run test:e2e         # Playwright against the installed Edge; starts/reuses `npm run dev` on 127.0.0.1:5173
```
Review screenshots (not a regression test; writes `artifacts/screens/*.png`, which is git-ignored):
```powershell
$env:CAPTURE = '1'; npx playwright test capture
```
Use Chrome instead of Edge: `$env:PW_CHANNEL = 'chrome'`. No browser is downloaded (decision P-04).

## 2. Results at the end of Milestone 05 (2026-12-20)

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

## 5. What is **not** tested (be aware)

- **Visual appearance** is reviewed by eye from the captured screenshots; there is no pixel-diff baseline yet (Milestone 09).
- **Browsers:** only Chromium-based Edge. Firefox and Safari are untested.
- **Real touch devices:** pinch, two-finger pan and the phone layout are implemented and the layout is screenshotted at 390 px, but multi-touch has not been exercised on a device.
- **WebGL context loss/restore and shader-compile failure** paths are implemented (`onContextLost`, `onContextRestored`, `onShaderError`, error card) but not yet exercised by a test.
- **Software rendering (SwiftShader):** detection and warning exist; the suite has only been run with hardware acceleration.
- **Performance** is observed (frame time readout), not asserted; budgets arrive with the integrator (Milestone 03+).
- **Accessibility** is built in (roles, names, focus ring, reduced motion, forced colours) but there is no automated audit yet.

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
4. **Accessible names matter.** The mode switch is the radio *Physics* (its `title` is only a tooltip); the time multiplier is the radiogroup *Time multiplier* with radios *0.25× … 4×*.

## 7. Planned additions

| Milestone | Tests |
|---|---|
| 04 | **done:** overlays, share links, save image, reset, phone layout. **still open:** touch gestures on a real phone, clipboard in Firefox/Safari, large-screen/4K export |
| 02 | **done:** V-11. **still open:** visual regression snapshots of the first disk image (Milestone 09) |
| 03 | **done:** V-05 … V-09 and the per-pixel GPU↔CPU test. **still open:** float32 error study at close range (d < 6 M), measuring GPU conservation drift |
| 05 | g-factor spot checks against an independent strong-field benchmark (V-10, partly done) |
| 06 | Kerr horizons/ISCO/photon-orbit table (V-12), Bardeen shadow curve (V-13) |
| 07 | timelike-orbit stability, capture/escape thresholds (V-15) |
| 09 | context-loss test, Firefox (+ Safari if available), performance budgets, accessibility audit, bundle-size guard |
