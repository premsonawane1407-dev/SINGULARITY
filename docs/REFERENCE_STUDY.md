# Reference Study

_2026-12-20. Phase 3. Each project below lists **what was actually read**, so claims can be weighed accordingly. "Source read" means the code was opened; "page only" means only the public description was available. Nothing here is copied; D-09 says we build our own engine and learn from others._

## 1. Depth of inspection

| Source | What I opened |
|---|---|
| Black Hole Explorer (GitHub `PoojaAgarwal2003/black-hole-explorer`) | Full file tree; `README.md`; `src/shaders/blackhole.frag.glsl` (whole); `src/physics.ts` (whole). Not read: `observatory.ts`, `ui.ts`, tests, Windows wallpaper host. |
| Gargantua (GitHub `andrefigueira/gargantua`) | Full file tree; `README.md`; header comments, constants and key lines of `src/BlackHole.js` (grep-level, not a line-by-line read). |
| adriwin06 black-hole (GitHub Pages) | `docs/physics.html` — the sections on units, Binet equation, Kerr approximation, ISCO and limitations. Code not read. |
| oseiskar black-hole | README page (the "known artefacts" list). Code not read. |
| Kerr Black Holes (alexnieddu) | Landing page text. Code not read. |
| Stacklor Lab | Page HTML, metadata and visible text. The Next.js bundle was **not** analysed. |
| Paul Rid | Page description only. No source available. |
| NASA SVS "Black Hole Accretion Disk Visualization" (#13326) | Search-result summaries only; the page itself was not opened in full. |
| James et al. 2015; Bruneton 2020 | Abstract/metadata level (arXiv). Papers not read in full this session. |
| Kerr Black Hole Ray Tracer; Algometrix; Tal Porat | **Not found** — see §6. |

## 2. Per-project study

### 2.1 Black Hole Explorer — *"Singularity — An Interactive Black Hole Observatory"*
- **Rendering method.** One full-screen fragment shader (three.js `ShaderMaterial`) marching rays with adaptive step `max(0.035 r_s, 0.105 r)` and a cap of 64/96/144 steps by quality. Bloom, a 15,500-star generated texture, and 16 k GPU infall particles (vertex shader) on top.
- **Physics model.** *Schwarzschild-inspired*: acceleration `−1.5 r_s h² x / r⁵` integrated with a velocity-Verlet-style step. Capture at `r < 1.015 r_s`. The **photon ring is an analytic Gaussian glow at b ≈ 2.598 r_s added on top**, not the result of integration. Spin is an "artistic" frame-drag velocity kick. Probes use velocity Verlet at fixed 120 Hz in a softened Paczyński–Wiita potential. The README states plainly that it is **not a scientific GR solver**.
- **Camera.** Three.js orbit with keyboard, touch and pinch; click-on-scene probe launching that distinguishes click from drag.
- **Accretion disk.** Procedural noise bands, thin-plane crossing detection (`y₀·y₁ < 0`) with interpolation, plus a finite-height "atmosphere" so an edge-on disk stays visible; temperature changes the colour palette, not a blackbody.
- **Lensing method.** Per-pixel coarse ray stepping (≈10 % of the radius per step — coarse near the photon sphere).
- **GPU architecture.** Single pass + bloom; quality = steps × pixel ratio (0.8 / 1.15 / 1.65).
- **Performance.** Performance mode is the mobile default. No measurements published.
- **Useful ideas.** Quality tiers; a pure-TS framework-independent physics step with a fixed-timestep accumulator; click-to-launch from a screen position; reduced-motion handling; a browser test strategy; making the model limitations an explicit README section (we do the same, in the UI).
- **Limitations.** Not GR. "Doppler-inspired beaming" scales with **spin**, not with the disk's orbital velocity, so it is not physical. Photon ring is faked on top of a coarse integration.
- **Licence.** **None declared** (no `LICENSE` file; GitHub reports none) ⇒ all rights reserved. **Do not copy code.** Ideas only.
- **Naming note.** The repository calls itself *Singularity — An Interactive Black Hole Observatory*, very close to this project's name and brief (open question Q-03).

### 2.2 Gargantua (Three.js)
- **Rendering method.** One self-contained module that is an `EffectComposer` pass (must run first), up to 180 steps per pixel, procedural everything — no textures.
- **Physics model.** Schwarzschild null geodesics in Cartesian form, **symplectic Euler** on `a = −1.5 h² r̂ / r⁴` (units `r_s = 1`), `h² = |r×v|²` conserved. The **shadow is computed analytically** (`b < 3√3/2 · r_s` ⇒ captured) and decoupled from the integration so the silhouette stays a smooth circle at every angle. Gravitational redshift `√(1 − r_s/r)`; Doppler deliberately **damped** (`clamp(1/(1−β), 0.7, 1.7)^1.1`), explicitly to mirror *Interstellar*'s legibility choice.
- **Camera.** Orbit + zoom with automatic slow orbit after inactivity.
- **Accretion disk.** Thin Keplerian disk (`h/r ≈ 0.02`, Ω ∝ r^{-3/2}) sampled volumetrically with stratified sub-sampling (4 or 8 sub-steps when a segment crosses the slab) and Beer–Lambert compositing; two-layer dust profile.
- **GPU architecture.** Fragment-shader pass + bloom + output pass.
- **Performance.** Self-reported ~60 fps at 1440p on an Apple M1 (not verified here); knobs: pixel ratio, `MAX_STEPS`, `SUBS`.
- **Useful ideas.** The analytic-shadow / numerical-ray split (adopted in M01); sub-stepping through the disk slab; cube-projected hash starfield; tidy tuning constants with comments.
- **Limitations.** Schwarzschild only; first-order integrator not validated; Doppler is artistic.
- **Licence.** MIT (`LICENSE` present) — could be adapted with attribution, but our decision D-09 is to write our own.

### 2.3 adriwin06 black-hole *(not in the user's list; found while looking for the Kerr references)*
- WebGL + three.js; **exact Binet equation** for photons, `d²u/dφ² = −u + 1.5u²` (`r_s = 1`), solved with RK4 and a leapfrog fallback, step limited by relative change in `u`.
- Its physics document is a model of honesty: it separates "exact" from "heuristic". Public spin modes **keep the Schwarzschild solver and add a perturbative frame-dragging term plus a heuristic shadow squeeze**, "not an exact Kerr critical-curve result". A true Kerr Mino-time integrator exists in the code but is **experimental, not exposed and not validated**. (This is the standard we want to hold ourselves to: see criterion C-10.)
- Covers ISCO (BPT 1972 closed form), Novikov–Thorne/Shakura–Sunyaev disks, blackbody + redshift, Liouville invariance, aberration, free-fall observer frames.
- Licence: GitHub reports `NOASSERTION` — **not checked further; do not reuse code**.

### 2.4 oseiskar black-hole
- Schwarzschild geodesic ODE integrated on the GPU in GLSL via three.js; relativistic effects toggleable. Normalised units `r_s = 1, c = 1`.
- **Important documented defect:** "light paths bend a bit more than they should due to low ODE solver step counts (see numeric tests)", systematically. This is the exact risk we must measure: *integration error shows up as a wrong shadow/Einstein-ring size, not as noise.* Our validation plan (PHYSICS_SPECIFICATION §9) tests deflection angles against a float64 reference.
- Other honest artefacts: fake striped disk texture, arbitrary Doppler spectrum for the Milky Way, star blinking from texture sampling.
- Licence: `NOASSERTION` (a `COPYRIGHT.md` is referenced) — not reusable without reading it.

### 2.5 Kerr Black Holes — Alexander Nieddu
- A teaching tool from a master's thesis: Kerr visualizer (Cartesian and Boyer–Lindquist) and a Kerr-geodesics simulator, p5.js/WebGL. Useful as a *cross-check oracle* for Kerr geodesics in M06 (BL coordinates are shown). No licence declared.

### 2.6 Stacklor Lab — Interactive Black Hole (page only)
- Advertises a **10,000-particle accretion disk**, gravitational lensing, Einstein ring, relativistic Doppler beaming, and matter crossing the event horizon. The rendering architecture is not inspectable from the page. Useful idea for Milestone 07: visible infall of particles through the horizon. Cannot be assessed scientifically.

### 2.7 Paul Rid — Interactive Black Hole Simulation (page only)
- Says: **real-time per-pixel ray tracing of a spinning (Kerr) black hole in WebGL2**; mass 1 – 66 × 10⁹ M☉; Novikov–Thorne disk with blackbody colours shifted by Doppler and gravitational redshift; scale rings (Earth, Sun, Neptune's orbit); "method follows James et al. (2015)". Source not available, so none of this can be verified. Useful UI idea: *scale comparison rings* for the horizon.

### 2.8 Other pieces seen during the search (not studied in depth)
- **Bruneton, *Real-time High-Quality Rendering of Non-Rotating Black Holes* (arXiv:2010.08735; repo `ebruneton/black_hole_shader`, BSD-3-Clause).** Beam tracing with **precomputed tables** giving constant cost per pixel plus proper texture filtering (no star flicker, no aliasing). This is the strongest candidate technique for Milestone 09 performance work and for anti-aliasing the photon ring. Only the abstract was read.
- **`mal0ware/Singularity`** (MIT): Schwarzschild/Kerr geodesic ray tracer using a Hamiltonian Kerr integrator compiled to WebAssembly; **requires WebGPU** (per search summary) so it does not match D-03.
- **`20k/geodesic_raytracing`** (MIT, C++/OpenCL): geodesic raytracer with free-fall camera; a possible match for "free-fall camera" in the Kerr reference described in `part 4.txt` but not browser-based.
- **NASA SVS #13326, *Black Hole Accretion Disk Visualization*** (Jeremy Schnittman, Goddard): ray-traced, non-rotating black hole, "mass invariant", Doppler-beamed disk, nested photon rings. Used as a visual reference, not numerical ground truth (C-07).

## 3. Comparison matrix

| | Method | Lensing integrator | Photon ring | Kerr | Disk physics | Licence | Honest about limits? |
|---|---|---|---|---|---|---|---|
| Black Hole Explorer | frag-shader marching | coarse Verlet-style, ~10 %·r steps | **faked Gaussian glow** | artistic kick | noise bands | none | yes (README) |
| Gargantua | frag-shader pass | symplectic Euler, ≤180 steps | emerges from integration | no | thin Keplerian, volumetric | MIT | partly (comments) |
| adriwin06 | frag-shader | exact Binet ODE, RK4 | integration | heuristic (+ experimental true Kerr) | NT/SS | unclear | **very** (full doc) |
| oseiskar | frag-shader | Schwarzschild ODE, GPU | integration | no | fake stripes | unclear | yes (artefacts list) |
| Bruneton | tables + beam tracing | precomputed | filtered | no | disk + stars | BSD-3 | paper |
| Paul Rid | frag-shader (claimed) | Kerr (claimed) | — | claimed | Novikov–Thorne (claimed) | n/a | n/a |
| Stacklor Lab | particles (claimed) | ? | ? | no | 10 k particles | n/a | n/a |

## 4. What this means for THE SINGULARITY

1. **Split the shadow from the integration** (Gargantua): draw an exact analytic silhouette and let rays decide what is *outside* it. *Adopted in M01*; in M03 the integrated and analytic edges are compared as a validation test.
2. **Measure integration error against float64 references** (oseiskar's confession). Step count/precision are quality-tier settings *and* are labelled in the UI.
3. **Do not fake the photon ring** (Black Hole Explorer). A first-order ring comes from rays that wind once around the photon sphere; higher orders arrive in M05. Any M02 approximation is labelled `SCHWARZSCHILD · APPROX`.
4. **Physical Doppler by default; artistic damping as a labelled option** (Gargantua / *Interstellar*) — decision C-08.
5. **Label spin approximations honestly** (adriwin06). Nothing may be tagged `KERR` until validated.
6. **Plan for anti-aliasing from the start** (Bruneton): star flicker and a razor-thin photon ring need filtering/ray-differentials; budget for this in M05/M09.
7. **Good UI ideas to adopt later:** scale-comparison rings (Paul Rid), click-to-launch probes with a click-vs-drag guard and a probe cap (Black Hole Explorer), visible infall particles (Stacklor).

## 5. Licence summary (as reported by GitHub; verify before any reuse)

| Repository | SPDX reported | Consequence |
|---|---|---|
| PoojaAgarwal2003/black-hole-explorer | none | Do not copy. |
| andrefigueira/gargantua | MIT | May adapt with attribution (not planned). |
| adriwin06/black-hole | NOASSERTION | Do not reuse. |
| oseiskar/black-hole | NOASSERTION | Do not reuse. |
| alexnieddu/Kerr-Black-Holes | none | Cross-check only. |
| ebruneton/black_hole_shader | BSD-3-Clause | Reusable with notice; algorithm is the draw. |
| mal0ware/Singularity | MIT | Needs WebGPU; not applicable. |
| 20k/geodesic_raytracing | MIT | C++/OpenCL; reference only. |

## 6. The three references that could not be identified

`part 4.txt` lost its URLs. A web search found **no project named "Algometrix"** or **"Tal Porat's" ray tracer**, and no single repository that is a WebGL2 **Kerr** ray tracer with a **free-fall camera**. Nearest, *unconfirmed* candidates:

| Named in part 4 | Closest finds (unverified) |
|---|---|
| Kerr Black Hole Ray Tracer (WebGL2, Kerr, free-fall camera) | `alexnieddu/Kerr-Black-Holes` (WebGL, Kerr), `20k/geodesic_raytracing` (free-fall camera, not WebGL), `achael/kgeo` (Gralla–Lupsasca Kerr geodesics, Python), Krang (JOSS, analytic Kerr null geodesics) |
| Blackhole Simulator — Algometrix | `blackhole-simulation.vercel.app` (Schwarzschild vs Kerr, spaghettification), `coderback/blackhole` (Schwarzschild & Kerr, spin 0–0.998) |
| Tal Porat's Black Hole Ray Tracer | `guruprasadregar1-afk/blackhole-physics` (MIT, per-pixel RK4 Schwarzschild), `ambrois` portfolio (C++/SFML/GLSL RK4) |

None of these has been confirmed as the intended reference. **Please paste the links** (open question Q-01).

## 7. Scientific sources

"Verified" = the existence and subject were confirmed during this session by search/metadata; "Cited" = standard literature quoted from memory, to be confirmed against the primary text before being relied on in a published claim.

| Source | Used for | Status |
|---|---|---|
| O. James, E. von Tunzelmann, P. Franklin, K. S. Thorne, *Gravitational lensing by spinning black holes in astrophysics, and in the movie Interstellar*, Class. Quantum Grav. 32, 065001 (2015) — [arXiv:1502.03808](https://arxiv.org/abs/1502.03808) | Kerr ray tracing method, disk colour/Doppler, camera model, DNGR design choices | Verified |
| E. Bruneton, *Real-time High-Quality Rendering of Non-Rotating Black Holes* — [arXiv:2010.08735](https://arxiv.org/abs/2010.08735), [code](https://github.com/ebruneton/black_hole_shader) | Table-driven beam tracing, filtering | Verified (abstract) |
| NASA SVS, *Black Hole Accretion Disk Visualization* — [svs.gsfc.nasa.gov/13326](https://svs.gsfc.nasa.gov/13326/) | Visual reference | Verified (summary) |
| adriwin06, *Physics of the Black Hole Simulation* — [docs](https://adriwin06.github.io/black-hole/docs/physics.html) | Binet formulation, ISCO values, honesty model | Read |
| oseiskar, *Ray-traced simulation of a black hole* — [README](https://oseiskar.github.io/black-hole/README) | Known artefacts of low step counts | Read |
| A. Nieddu, [Kerr Black Holes](https://alexnieddu.github.io/Kerr-Black-Holes) | Kerr geodesic cross-check tool | Read (landing page) |
| Gralla & Lupsasca, *Lensing by Kerr black holes*, Phys. Rev. D 101, 044031 (2020), [arXiv:1910.12873](https://arxiv.org/abs/1910.12873) | Analytic Kerr null geodesics (Krang, kgeo) | Cited |
| J. L. Synge, *The escape of photons from gravitationally intense stars*, MNRAS 131, 463 (1966) | Shadow angular radius for a static observer | Cited |
| J.-P. Luminet, *Image of a spherical black hole with thin accretion disk*, A&A 75, 228 (1979) | Classic Schwarzschild disk image; redshift factor | Cited |
| J. M. Bardeen, W. H. Press, S. A. Teukolsky, *Rotating black holes: locally nonrotating frames, energy extraction, and scalar synchrotron radiation*, ApJ 178, 347 (1972) | Kerr ISCO, circular-orbit Ω | Cited (formula cross-read in adriwin06 doc) |
| J. M. Bardeen, *Timelike and null geodesics in the Kerr metric*, in *Black Holes* (Les Houches 1972), 1973 | Kerr shadow / critical curve | Cited |
| R. P. Kerr, PRL 11, 237 (1963); B. Carter, Phys. Rev. 174, 1559 (1968) | Kerr metric; separability, Carter constant | Cited |
| I. D. Novikov & K. S. Thorne (1973); D. N. Page & K. S. Thorne, ApJ 191, 499 (1974); N. I. Shakura & R. A. Sunyaev, A&A 24, 337 (1973) | Thin-disk temperature/flux profiles | Cited |
| K. S. Thorne, ApJ 191, 507 (1974) | Spin limit a/M ≈ 0.998 | Cited |
| V. Bozza et al., Gen. Rel. Grav. 33, 1535 (2001) | Strong-field deflection coefficients (validation target) | Cited |
| Event Horizon Telescope Collaboration, ApJL 875, L1 (2019) | Real-world shadow, M87* mass | Cited |
| C. W. Misner, K. S. Thorne, J. A. Wheeler, *Gravitation* (1973), §25 | Null geodesics in Schwarzschild | Cited |
| IAU 2015 Resolution B3 (nominal GM☉); IAU 2012 Resolution B2 (au) | Constants in `constants.ts` | Cited |
