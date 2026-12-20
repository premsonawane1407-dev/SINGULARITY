# Rendering Research

_Purpose: decide **how** the black hole is drawn, with the trade-offs written down before the ray-tracing engine (Milestone 03) is built. Items marked **[measured]** were measured on this machine in Milestone 01; everything else is analysis or literature and is marked **[estimate]**, **[literature]** or **[to decide]**. Companion documents: `PHYSICS_SPECIFICATION.md` (equations, validation matrix), `REFERENCE_STUDY.md` (what other projects do), `PROJECT_ARCHITECTURE.md`._

## 1. What has to be drawn

For every pixel: start a light ray at the camera, follow it backwards through curved spacetime, and decide what it hits first.

| Outcome | Appearance |
|---|---|
| Falls through the horizon | exactly black (the shadow) |
| Crosses the equatorial disk | disk emission, shifted in frequency and brightness (g-factor) |
| Crosses it a second, third … time | the secondary (lower arc), tertiary … images; they pile up into the **photon ring** |
| Escapes to infinity | the background sky, in a deflected direction (lensing, Einstein ring) |

The reference image (`ref/1.webp`, edge-on emerald disk with a tall arch and a thin lower arc) is exactly the n = 0 / n = 1 image structure of this table, so **the target look and the physically correct method coincide**. A cheaper method that cannot make the second image would be a different picture, not a cheaper version of this one (decision C-06: the lower arc is never a mirrored copy).

## 2. Candidate approaches

| # | Approach | Idea | Gets right | Gets wrong / cost | Verdict |
|---|---|---|---|---|---|
| A | Ordinary 3D scene (sphere, disk mesh, particles) | Rasterise, add glow | Cheap, familiar | No lensing at all; the lower arc has to be faked. Rejected by D-02 | **Reject** |
| B | Screen-space "lens" post effect | Re-sample the rendered image around the hole with an offset ≈ 4M/b | Looks plausible for the main arch, trivial | Weak-field only; no Einstein ring from behind, no multiple images, no photon ring, wrong near b_c; the disk behind the hole cannot be seen. Used by several demos | **Reject as final**; acceptable only as a clearly labelled stop-gap |
| C | Per-pixel geodesic integration in the fragment shader | Integrate each ray with RK4 / symplectic steps | Everything in §1, any observer position, extends to Kerr | Cost ∝ pixels × steps; float32 precision near b_c; shader compile time | **Chosen** (D-02, D-03) |
| D | Precomputed lookup tables + beam tracing (Bruneton 2020) | Tabulate Schwarzschild deflection and ray bundles; filter by ray-bundle shape | Fast, excellent anti-aliasing, no steps in the pixel shader | Schwarzschild only, large tables, more complex pre-pass; BSD-3 code to study, not copy | **Study** for M05 filtering; keep as an optimisation option |
| E | Hybrid: planar Schwarzschild integration + 1-D deflection table | All Schwarzschild rays lie in one plane, so one scalar table b → Δφ plus disk crossings suffice | Very fast, exactly the physics of C | Tables must be validated against C; gives no Kerr | **Option for M09** if C is too slow on weak GPUs |
| F | Compute (WebGPU) path | Same as C with compute shaders | More flexible | WebGPU must not be mandatory (D-03) | **Not now** |

**Decision proposal (for the review gate):** build **C** first, in two stages — a Schwarzschild planar integrator (M03) and the disk/ring pipeline (M02 visuals, M05 physics) — then profile. Keep **E** as a drop-in replacement of the inner integration loop, and **D**'s filtering ideas for anti-aliasing. This does not change any confirmed decision.

## 3. Pipeline for the geodesic renderer (Milestones 03 → 05)

```
uniforms: camera pose (position, basis), fov, lens shift, M-scaled disk parameters, time
vertex:   one full-screen triangle (no vertex buffers)                       [implemented M01]
fragment: 1. build the view ray in the camera's local frame                  [implemented M01]
          2. aberrate (only for moving cameras, M08)
          3. integrate the null geodesic in steps, N_max steps
             a. each step: test r < r_h (captured), r > r_far (escaped), y changes sign (disk plane)
             b. at a disk crossing: interpolate the crossing, if r_in < r < r_out accumulate emission
          4. escaped: look up the sky in the *final* direction (starfield / nebula)
          5. write linear HDR radiance to a half-float target
post:     bloom (M02/M05), tone mapping + output (implemented as ACES; see §7)
```
The material, the shader chunks and the post pipeline in `src/rendering/` already follow this structure; step 3 is the only part that is missing. The analytic shadow in M01 is the exact answer to step 3 for "did the ray end up on the horizon?", which is why it is kept as a validation oracle after M03 (V-09).

### 3.1 Why planar integration
In Schwarzschild a ray stays in the plane through the origin spanned by its start position and initial direction. The shader can therefore integrate a 2-D orbit `u(φ)` (Binet: `u'' = −u + 3Mu²`) or the equivalent Cartesian acceleration `−3M h² x / r⁵` and then rotate the result back; no angle singularities at the poles, and the same loop works for any camera orientation. Kerr breaks planarity (M06); the loop will then integrate the Hamiltonian or Mino-time system in 3-D.

### 3.2 Disk plane crossings
Detect `y_k · y_{k+1} < 0` between steps, then linear interpolation (or one Newton step on the cubic Hermite segment) for the crossing point. A fixed step in φ is *not* enough near b_c where the ray winds around many times; step size must shrink as r → 3M (rule of thumb: Δφ ≤ 0.05 rad, Δφ ≤ 0.01 near r ∈ [2.8, 3.4] M — **[to decide]** by experiment against the CPU reference, V-06/V-07).

### 3.3 Higher-order images
Count crossings. n = 0 is the primary image, n = 1 the secondary (the lower arc in `ref/1.webp`), n ≥ 2 the photon-ring sub-images. For Schwarzschild each successive image is demagnified by ≈ e^{−π} ≈ 1/23.1 (the Lyapunov exponent of the photon orbit, Johnson et al. 2020 **[literature]**), so beyond n = 2 they are far below one pixel and only matter as a brightness ring. Plan: integrate up to n = 2 explicitly (+ analytic ring brightness approximation, labelled), compare against the high-order CPU result.

### 3.4 As implemented (Milestones 02–03, 2026-12-20)

- **Approach C is in use** (per-pixel integration in the fragment shader). It was built on your request for the ring and glow; the approval question from the review gate is therefore *answered by use* but still open for your confirmation.
- Planar Binet integration with classical RK4 in φ; step Δφ = min(0.05, 0.25·u/|u′|); steps are cut to land **exactly** on the disk-plane crossings φ_c + kπ (no interpolation error). Escape is declared when an outward ray reaches r = 200 M and its exit direction is extrapolated analytically; rays that exhaust the step budget (160 / 224 / 320 / 448 by quality) are drawn black.
- Higher-order images are **not** special-cased: the integrator simply follows the ray, so the secondary arc and the photon ring (n ≥ 1) appear as real images, limited by the step budget and by pixel size (a ring image is ≈ e^−π thinner per half-turn). Rays within 5 % of b_c are supersampled 5× to stop the ring from dotting.
- The GLSL and the TypeScript reference (`src/physics/geodesics/schwarzschildRay.ts`) share the constants (injected as `#define`s) and are compared pixel by pixel in the browser tests (§ V-06 in the physics specification).
- The deferred decision *"approximate the photon ring analytically"* was **not needed**: nothing in the picture is an analytic approximation of the ring.

### 3.5 Kerr (Milestone 06, 2026-12-20; decision P-22)

- The planar integrator of §3.4 does not exist for a spinning hole (the orbit is not planar). The shader now integrates the **Carter-constant / Mino-time** system in (1/r, ṙ, cos θ, polar rate, φ) with RK4; the same code runs for every spin, spin 0 included. Its float64 twin is `kerrRay.ts`; an independent Hamiltonian integrator (`kerrHamiltonianReference.ts`) is used only in tests.
- Step size: the minimum of a radial limit (0.25 · (r − r₊) u² / |u̇|), a polar limit (0.05 / √(η + λ²)), an azimuthal limit (0.1 sin²θ / |λ|; φ̇ = λ/sin²θ is a narrow spike near the axis) and, for a ray heading for the axis, a pole-approach limit (sin²θ may shrink by at most 80 % per step). sin²θ comes from (μ̇² + λ²μ²)/(η + a²μ²), not from 1 − μ². On the way out the last step lands on r = 200 M. Without the last two the rays in the plane of the spin axis and the camera got a random azimuth (a vertical seam; found from a screenshot, TESTING.md lesson 4l).
- Disk crossings are the sign changes of cos θ between steps; the radius and azimuth are then interpolated (cubic Hermite, four Newton iterations). They are processed at the top of the next iteration so the loop keeps **one** `diskShade` call site and four `kerrRates` call sites (lesson 0b: duplicated call sites make the driver compile for > 30 s; start-up is unchanged at ≈ 20 s).
- The observer is a ZAMO at the camera; the shadow is Bardeen's curve as a 64-entry table in the picture plane. Rays that wind so often that the step budget ends first (a band ≲ 1.5 px outside the edge, step counts of 255–276 against a budget of 256 at medium quality (224 before the Kerr integrator, which needs ≈ 10 % more steps than the planar one)) are drawn with the sky they currently point to and the table sets the dark edge — measured: the edge is within 0.23 px of the analytic curve; before this rule a budget-dependent black band was 1.4–1.7 px off.
- Supersampling: `winding = Σ h √(η + λ²)` above 4.3 marks rays that wind a lot (≈ 3 % of the frame at a = 0); they are sampled five times, as before.
- Cost (medium quality, Radeon iGPU through ANGLE/D3D11, 165 Hz display cap): spin 0 — 11.1 ms default, 13.9 ms face-on, 16.7 ms close-up (Schwarzschild baseline 8–15 ms); spin 0.9 — 11.9 ms default, 20.0 ms close-up; spin 0.998 — 12.4 ms default, 18.6 ms close-up (±2 ms between runs; the pole-approach limit and the larger medium budget cost ≈ 10 % together).

### 3.6 Experiment bodies inside the ray tracer (Milestone 07, 2026-12-21; decision P-25)

- **Problem.** A probe, a photon or a torn star must be lensed like the sky: a second image behind the hole, an arc around the shadow, hidden by the shadow and by the disk. Sprites drawn over the finished picture cannot do that.
- **Options.** (a) 2-D sprites on top — wrong; (b) a uniform list of spheres tested at every step of every ray — correct but costs (number of bodies) tests per step and the list is tiny at 12 bodies + 48 fragments each; (c) **an emission volume** painted on the CPU and sampled along the ray — cost independent of the number of bodies, trails come for free. (c) was chosen.
- **The volume.** 96³ RGBA8 (premultiplied emission colour, extinction density), a cube of edge 2 × {8, 10, 12, 16, 20, 24, 32, 40, 48, 64, 80} M around the hole, chosen from the content (shrinks only below 40 % use; photons beyond 20 M do not count, so light does not coarsen the markers). Markers are Gaussian blobs no smaller than about one voxel (σ = max(R, 1.1 voxel) / 2; the star keeps its real radius when larger), trails are continuous lines of smaller blobs that fade with age. It is rebuilt only when the bodies' state changes (the frame key); a still scene costs nothing.
- **In the shader.** After each RK4 step of the Kerr loop the straight chord between the old and new scene position is sampled (up to six points, `textureLod`, extinction `1 − exp(−density · K · dl)`, K = 2 / voxel); `radiance += transmit · colour · gain · alpha`. The scene position of a Boyer–Lindquist state is (r√(1−μ²) cos(−φ), r μ, r√(1−μ²) sin(−φ)). The loop ends when the ray is opaque (`transmit < 0.02`). In flat space (lensing off) the volume is marched along the straight ray in front of and behind the disk plane. Everything is guarded by one uniform (`uVolOn`); the integrator keeps its one `traceView` call site.
- **Cost, measured (Radeon iGPU, ANGLE/D3D11, medium quality).** Start-up 15.5–16.0 → 19.0–19.7 s (three interleaved runs each). Frame time with no body 15.3–15.5 → 16.7–17.4 ms; with four bodies 30 ms. **The first version used `texture()` in the loop and cost 52 ms per frame even with the volume off** (TESTING.md lesson 4p): a gradient-requiring fetch inside a loop with a data-dependent exit makes the D3D compiler restructure the loop; `textureLod` removed it. A variant with the flat march as a separate small loop (one `volumeMarch` site) compiled no faster (28.5 s average against 24.1 s in a noisy interleaved test) and was dropped.
- **Limits.** A marker is a snapshot (no light-travel delay, no redshift), never smaller than about one voxel (0.2 – 1.7 M), and nothing beyond 80 M is drawn. Light that travels along the ray inside a dense trail is drawn brighter (longer path through the emitter), which is the correct behaviour of an emitting line seen end-on.
- **Check.** `experiments.spec.ts`: for 14 400 pixels the float64 tracer's path is compared with the GPU image of a marker behind the hole (one threshold separates lit from dark pixels: 0.55 M against 0.70 M at spin 0, 0.57 M against 0.72 M at spin 0.9); three deliberate shader bugs are caught.

### 3.7 The pilot's view (Milestone 08, 2026-12-21; decision P-27)

- **Problem.** A first-person pilot moves at a large fraction of c; the picture they see is the ZAMO's picture with every direction aberrated and every frequency shifted. The ray tracer must show that without a second integrator.
- **Options.** (a) a screen-space warp of the finished picture — wrong in the strong field (the rays that bend around the hole are different rays for a moving observer); (b) a second pass; (c) **change the ray's starting direction and the frequency factor in the shader** — the ray the pilot sees at pixel p is the ray the ZAMO sees at the boosted direction. (c) was chosen: the Carter / Mino-time loop, the disk and the volume are untouched.
- **In the shader.** `traceView(rayShip, pixelAngleShip)` maps the view direction to the ZAMO's by the boost (`rayDir`), sets a global `pilotD`, scales the pixel footprint by it and multiplies the observer factor of the disk by it. The sky is multiplied by clamp(D^1.6, 0.04, 12) and a tint D^(−0.5, 0, 0.5) (an approximation, P-29). With `uPilot = 0` nothing changes. There is still **one** `traceView` call site, which is what kept the compile time down in Milestone 06.
- **Cost, measured** (A/B on the test GPU, one run each): start-up 32.6 s with the pilot path, 31.8 s without; observatory frame 14.8 against 18.6 ms; flight frame 19.1 ms (HUD, per-frame shadow table: ≈ 2–3 ms). The pilot code is skipped by a uniform; no `texture()` inside the loop.
- **Check.** `flight.spec.ts`: GPU against the float64 tracer plus the boost, radius 1.1·10⁻³ M, azimuth 0.003°, g 10⁻⁴; a reversed β is caught.

### 3.8 The ship drawn over the picture (Milestone 08, 2026-12-21; decision P-30)

- **Problem.** You asked for an actual shuttle you can fly, seen from the pilot's seat or from behind. The black hole is traced per pixel in a full-screen shader; a ship a few metres long in a scene whose unit is the mass (≈ 6·10⁶ km for Sgr A*) cannot sit in that scene.
- **Options.** (a) trace the ship in the ray tracer — impossible at this scale difference and it would multiply the cost of the loop; (b) draw the ship as ordinary meshes in a second scene after the tone-mapped picture — chosen; (c) CSS art — what the first version was, and it did not look like a shuttle.
- **How.** `ShipOverlay` owns a second Three.js scene and a `PerspectiveCamera` with the pilot's vertical field of view. After the post-processing pipeline has written the picture, the depth buffer is cleared and the overlay is drawn on top (`autoClear = false`; the renderer is created with `depth: true`). In the cockpit view the eye is at the origin and the ship's axes are the camera's. In the chase view the shuttle sits 15.5 units ahead and 3.4 below the camera, turned by the ship's attitude in the camera's basis; the camera basis follows the attitude with a 0.22 s time constant, so a turn is visible. The picture's look direction uses the same lagging basis, so the sky and the shuttle always agree.
- **Light.** A directional light from the hole's apparent direction (aberrated by the ship's velocity), with an intensity of 14 / r so it dims on the way out; a fill and an ambient light so the shadow side is not a black hole; the engine's point light; a screen light in the cockpit. The three dashboard screens are canvas textures redrawn from the real readings (speed, γ, distance, clocks, tide, fuel).
- **Not done.** The ship is not lensed or redshifted, does not cast light on the disk, and the debug read-back modes (`renderDebug`) never include it, which is what keeps the GPU-vs-float64 tests clean.
- **Cost.** Not separately measured; see `TESTING.md` for the flight frame time.

## 4. Numerical precision on WebGL2 **[estimate, to be measured in M03]**

- WebGL2 / GLSL ES 3.00 `highp float` is 32-bit IEEE-ish (relative error ≈ 6 × 10⁻⁸). No float64 on the GPU in WebGL2.
- Rays with b close to b_c wind around the photon sphere; the error grows with the number of windings (≈ Lyapunov exponent π per half-orbit). Expect a floor on how thin a ring can be resolved; **quantify it** by running the same ray in float32 emulation on the CPU (`Math.fround` arithmetic) and in float64.
- Keep world quantities in units of M (D-P-01) so magnitudes stay near 1–10³; avoid squaring huge distances (the default camera is at 60 M, the maximum at 600 M).
- Prefer formulations without catastrophic cancellation: use `u = 1/r` and `(1 − 2Mu)` carefully; avoid `acos` near ±1.
- RK4 with a step controlled by curvature is **[estimate]** about 8–10× cheaper than a high-order method at the same visual accuracy but must pass V-05…V-09.

## 5. Anti-aliasing and image quality

1. **Analytic edges (implemented M01):** the shadow edge uses a smoothstep whose width is one pixel in angle; no supersampling needed.
2. **Ray differentials** (cheap approximation): integrate two neighbouring rays (or use the Jacobian from the table in approach D) and filter the sky/disk lookup over the footprint. Needed when lensing magnifies/minifies a region (near the Einstein ring and photon ring). Bruneton's beam-tracing is the high-quality reference **[literature]**.
3. **Progressive accumulation when still:** when the camera and time are frozen, accumulate jittered frames into a float target and display the running average. Free quality on a paused scene; the idle path (no redraw while nothing changes) already exists.
4. **Stars:** point sources under lensing become arcs. Procedural stars must be evaluated from the *deflected direction* with filtering, otherwise they shimmer. The M01 shell-based starfield (`abs(radius − scale) > 1 → skip`) was built so that this later step only changes the direction, not the star function.
5. **Temporal AA is avoided** (ghosting on a continuously changing, strongly non-linear scene).

## 6. Compile time and driver risks **[measured on this machine, to be repeated elsewhere]**

- On Windows, browsers translate GLSL through ANGLE to Direct3D 11 (HLSL). Long loops with heavy bodies can be **unrolled** and take many seconds to compile or fail with "loop unrolling" errors on some drivers.
- Mitigations designed in: loop bounds from a single `const int`, `#pragma optimize(on)` avoided, branches moved out of the loop where possible, shader built once at start (`compileAsync` warm-up with `KHR_parallel_shader_compile` where present), a visible "Compiling…" state (implemented), and a clear error card if the build fails (implemented).
- M01 shader (starfield + analytic shadow): compiles quickly; frame time ≈ 6 ms at 1224×765 on the AMD integrated GPU through Chromium/ANGLE.
- **M07 volume [measured]:** start-up +≈ 3.5 s, see §3.6. Lesson: a texture fetch in a ray loop must be `textureLod`.
- **M02/M03 integrator [measured]:** compiles in a few seconds through ANGLE/D3D11 with a single `for` loop (bound 512). **A first version that called the integrator from five separate places made the page wait > 30 s for the shader to build** (the compiler duplicated the loop); the five-sample supersampling now loops over one call site. Frame time at the default `medium` quality (1088×612): default view 9 ms, face-on 8 ms, close-up 13–15 ms, with bloom and the glass interface on. Not yet measured on the NVIDIA GPU, on other browsers, on phones.

## 7. Colour pipeline

- Render in **linear half-float HDR** targets, tone-map once at the end (implemented: `EffectComposer → RenderPass → OutputPass`, ACES Filmic, exposure uniform).
- Known issue to evaluate in M02 **[to decide]**: ACES applies a hue skew that pushes saturated emerald toward cyan/white at high intensity. Candidates: Khronos PBR Neutral, AgX, or a custom filmic curve; judge on the reference palette (D-10, D-11) rather than on theory.
- The disk's *physical* colour (blackbody ∝ g·T) is orange/white; the emerald palette is an **artistic transfer function** applied to the observed temperature. It is switchable and labelled in the UI (PHYSICS_SPECIFICATION §4), so the picture never claims to be a true-colour rendering.
- Bloom is treated as a **camera/eye effect** (scattering in the lens), tuned conservatively, and can be switched off; it never carries physical information.

## 8. Performance plan

Budget for the future integrator (**[estimate]**, to be replaced by measurements in M03):

| Quantity | Value |
|---|---|
| Pixels (1080p at scale 1.0) | 2.07 M |
| Steps per ray (typical / worst) | ~96 / 256 |
| Cost per step (RK4, planar) | ≈ 100–150 flops |
| Work per frame | ≈ 2.07 M × 96 × 125 ≈ 25 GFLOP |
| Ideal time on a ~6 TFLOP/s laptop GPU | ≈ 4 ms; realistically 3–5× that |

Levers, in order of preference (none of them silently lowers physical accuracy; the UI states what each changes):
1. Resolution scale and DPR cap (**implemented** M01; the only cost today).
2. Early termination: captured rays stop at r < r_h; escaped rays stop at r > r_far and use the analytic asymptotic direction.
3. Adaptive step size (fewer steps far from the hole).
4. Quality preset changes the step cap and the number of images (n ≤ 1 / 2 / 3) — M03.
5. Idle rendering (**implemented**): no frames while nothing changes.
6. Option E (lookup table) for low-end GPUs — M09.

Targets (D-14): 60 fps on a mid-range discrete GPU, 30 fps floor on integrated GPUs by lowering resolution; report software rendering explicitly (**implemented** detection and warning).

## 9. Open points to settle at the review gate

1. Approve **approach C with later E/D options** (§2).
2. Approve integrating up to **n = 2 explicitly** and approximating higher orders (labelled), vs. spending more steps for more rings.
3. Tone mapper: keep ACES until M02, then decide by looking at the reference palette (§7).
4. Whether the first lensed picture (M02) should include the **labelled approximation** of the photon ring, or wait for real integration in M03 (C-05 allows either).

## 10. References

See `REFERENCE_STUDY.md` §6 for the full source table with Verified/Cited status. Used here: James et al. 2015 (arXiv:1502.03808, verified); Bruneton 2020 (arXiv:2010.08735, verified); Luminet 1979 (cited); Johnson et al., *Universal interferometric signatures of a black hole's photon ring*, Sci. Adv. 6, eaaz1310 (2020) (cited); Bozza et al. 2001 (cited).
