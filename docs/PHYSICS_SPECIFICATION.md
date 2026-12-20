# Physics Specification

_Status: Milestone 01. Sections marked **[implemented]** exist in code and are unit-tested; everything else is the specification the later milestones must meet. **No claim of scientific accuracy is made for anything that has not passed §9.**_

## 0. Honest model labels

Every physics mode shows a permanent badge in the UI (`src/simulation/SimulationState.ts → PHYSICS_MODES`).

| Badge | Milestone | Meaning | Validated? |
|---|---|---|---|
| `FLAT · FOUNDATION` | 01 | Straight view rays; exact analytic Schwarzschild shadow; **no lensing** | closed-form radii only |
| `SCHWARZSCHILD · APPROX` | 02 | Procedural disk and a *visual* photon-ring approximation around the analytic shadow | no |
| `SCHWARZSCHILD · GEODESIC` | 03 | Numerically integrated null geodesics | after §9 passes |
| `KERR · GEODESIC` | 06 | True Kerr null geodesics. **Heuristic spin tricks may never use this badge.** | after §9 passes |

A visual approximation must never be described as "general-relativistic".

## 1. Units and conventions **[implemented: `physics/calculations/constants.ts`]**

- Geometrised units: **G = c = 1**, and lengths in **M ≡ GM/c²** (decision P-01). The black-hole mass is therefore M = 1.
- One length unit = `GRAVITATIONAL_RADIUS_SUN_M · (M/M☉)` ≈ 1476.625 m per solar mass; one time unit = GM/c³ ≈ 4.9255 µs per solar mass.
- Constants: c = 299 792 458 m/s (exact); GM☉ = 1.3271244 × 10²⁰ m³ s⁻² (IAU 2015 B3 nominal); 1 au = 149 597 870 700 m (exact).
- Coordinates: black hole at the origin, spin axis **+Y**, disk in the X–Z plane. Camera in spherical coordinates (r, θ from +Y, φ); Boyer–Lindquist/Schwarzschild `(r, θ, φ)` coincide with these.
- Signature (−,+,+,+).

Because every length is in units of M, **rays and shapes are mass-invariant**: changing the mass rescales only the physical size labels (and, from Milestone 02, the disk temperature scale), not the geometry of the picture.

## 2. Schwarzschild spacetime **[implemented: closed forms]**

```
ds² = −(1 − 2M/r) dt² + (1 − 2M/r)⁻¹ dr² + r² (dθ² + sin²θ dφ²)
```

| Quantity | Value (M units) | In r_s = 2M | Code |
|---|---|---|---|
| Event horizon | 2 | 1 | `EventHorizon.ts` |
| Photon sphere (unstable circular light orbit) | 3 | 1.5 | `PhotonSphere.ts` |
| ISCO (innermost stable circular orbit) | 6 | 3 | `ISCO.ts` |
| Critical impact parameter b_c | 3√3 ≈ 5.196 | 2.598 | `PhotonSphere.ts` |

**Event horizon vs shadow.** The horizon (r = 2M) is a surface in spacetime. The dark region a distant observer sees is the *shadow*, the set of directions whose backward-traced rays end on the horizon. Its radius is b_c = 3√3 M, **2.598 × the horizon**. The UI says so (left panel note).

### 2.1 Shadow seen by a static observer at areal radius d **[implemented]**
A photon arriving at angle ψ from the inward radial direction has impact parameter `b = d sin ψ / √(1 − 2M/d)` (Synge 1966). Setting b = b_c:

```
sin α = (3√3 M / d) · √(1 − 2M/d)        for d ≥ 3M   (α = shadow half-angle)
α  = π − asin(…)                         for 2M < d < 3M  (more than a hemisphere is dark)
```
Checks (all tested): α(6M) = 45° exactly; α(3M) = 90°; α → 3√3 M/d at large d; monotone for d > 3M; α → π as d → 2M⁺.
The shader receives α as a uniform from this tested CPU function (single source of truth) and the browser test measures the **GPU edge radius against an independently coded formula to < 2 px** at d = 12, 30, 60, 160 M.

### 2.2 Circular timelike orbits **[implemented]**
Per unit rest mass: `Ω = r^(−3/2)`, `E = (1 − 2/r)/√(1 − 3/r)`, `L = r/√(r − 3)` (r in M). Exist for r > 3; stable for r ≥ 6. The unit tests locate the ISCO independently as the **minimum of L(r) and of E(r)** (numerically, golden-section) and the photon sphere as the **maximum of V(r) = (1 − 2/r)/r²**, then compare with the closed forms. `E_ISCO = 2√2/3`, `L_ISCO = 2√3`, radiative efficiency of a thin disk `1 − 2√2/3 ≈ 5.72 %`.

## 3. Null geodesics in Schwarzschild (Milestone 03 specification)

Conserved: E = −p_t, L = p_φ, motion confined to a plane through the origin. With impact parameter b = L/E and u = 1/r:

```
(du/dφ)² = 1/b² − u² (1 − 2M u)         →      d²u/dφ² = −u + 3M u²
```
Capture iff b < b_c = 3√3 M (for inward rays). **Cartesian form for shaders:** with position **x**, `h² = |x × ẋ|²` conserved, and a parameter τ defined by dφ/dτ = h/r²,

```
d²x/dτ² = −3 M h² x / r⁵        (orbit shape exactly that of the Binet equation)
```
(τ is *not* the affine parameter. Coordinate-time delays, if ever needed, follow from dt/dφ = r²/[b (1 − 2M/r)] and dφ/dτ = h/r², i.e. dt/dτ = h/[b (1 − 2M/r)], which equals 1/(1 − 2M/r) for a unit-speed start where h = b.) Both the Binet and the Cartesian forms are scheduled for implementation and mutual cross-checking.

**Numerics.** RK4 (or higher-order adaptive Dormand–Prince on the CPU reference); step size controlled by the relative change of u or by arc-length in φ (smaller near r ≈ 3M). float32 on the GPU: relative error ~10⁻⁷ per operation, amplified near b ≈ b_c where deflection diverges logarithmically — expect the highest-order photon rings to be limited by precision, not by the model. Document and quantify (§9).

**Disk intersection.** Detect sign changes of y (the disk plane) between steps, linearly interpolate the crossing point, evaluate emission, continue integrating to collect higher-order images (n = 0, 1, 2, … crossings).

## 4. Thin accretion disk model (Milestones 02 → 05)

- Geometrically thin, optically thick, in the equatorial plane; inner edge at the ISCO (6M Schwarzschild; r_ISCO(a) for Kerr); outer edge a parameter.
- Keplerian angular velocity (Schwarzschild) Ω = M^{1/2}/r^{3/2}; Kerr (BPT 1972): `Ω = M^{1/2}/(r^{3/2} + a M^{1/2})`.
- **Temperature profile (Milestone 05, default).** Novikov–Thorne / Page–Thorne for a Schwarzschild hole, Ṁ = M = 1: `F(r) = (Ṁ/4π√−g)·(−Ω′)/(E−ΩL)²·∫_{r_isco}^{r}(E−ΩL)L′dr`, √−g = r. For circular geodesics E − ΩL = √(1−3/r) and L′ = (r−6)/(2(r−3)^{3/2}), so with s = √r
  `F(r) = (3/8π)·I(r)/(r^{5/2}(r−3)),   I(r) = [ s − (√3/2) ln((s−√3)/(s+√3)) ] from √6 to √r`;  T = (F/σ)^{1/4}.
  Properties (all unit-tested, `novikovThorne.test.ts`): F = 0 at the ISCO and rises like (r−6)² (the Newtonian-limit profile rises linearly); peak at **r = 9.551 M** (Newtonian: 8.17 M); far away F → (3/8π r³)(1 − C/√r) with C = 3.976 (Newtonian: √6) because the gas reaches the ISCO with the relativistic angular momentum 2√3 M; and **4π∫ r E F dr = 1 − √(8/9) = 5.72 %**, i.e. the disk radiates exactly the binding energy released — checked numerically to 1 : 10⁴. The closed form is also checked against a quadrature of the general formula built only from E, L and Ω. The shader reads a 128-entry table of ln[F/(F_max (r−6)²)] (0.3 % accuracy) built in float64.
  The *Newtonian-limit* form `T⁴ ∝ r⁻³ (1 − √(r_in/r))` remains selectable; both are scaled to the same disk-integrated brightness (gain 0.736 for the relativistic one). Peak temperature occurs at r = (49/36) r_in ≈ 1.361 r_in (derived by setting d/dr[r⁻³(1 − r^(−1/2))] = 0; will be a unit test).
- Colour: the user chooses among five **labelled** schemes (`src/rendering/colorSchemes.ts`). *Emerald* (default): the observed temperature mapped to an emerald/teal palette by an artist-controlled transfer function — **an artistic choice**, which is why the default look is not blackbody-orange. *Blackbody* (**physical colour**): the chromaticity of a Planck spectrum at T_obs = g · T_local (§5), computed Planck → CIE 1931 → XYZ → linear sRGB with the largest channel scaled to 1 (`src/physics/disk/blackbody.ts`); brightness stays bolometric ∝ T⁴. The temperature scale is a visualisation choice (nominal peak 6 000 K, slider 3 000 – 10 800 K): real disks are 10⁵ – 10⁷ K and would look uniformly blue-white in visible light. *Thermal* (Inferno) and *Radio* (red-gold, in the style of published Event Horizon Telescope images) are **false-colour maps**; *Redshift* maps the frequency-shift factor g itself (blue for g > 1, red for g < 1, undamped). The scheme changes colours only — never the geometry.
- Turbulence is **procedural**: noise advected on Keplerian shear, in two cross-faded realisations half a life (120 spin-seconds) apart, because shear alone winds any pattern into ever finer rings (verified: radial structure was 3× finer after 400 s with a single realisation). It is a visual texture, not MHD; the strength slider goes from 0 (the smooth physical profile) to 1.5.
- **Sense of rotation.** The disk turns right-handed about +Y, so a gas parcel's azimuth φ = atan2(z, x) *decreases* with time (dφ/dt = −Ω). The frequency-shift formula of §5 uses λ = L_y/E positive along the flow, which is this same sense, so the gas moving toward the observer is blueshifted. The noise texture (advected with φ + Ωt) and the hot spots follow the same sense. A first version of the texture ran the other way; found by the orbit-direction audit and now guarded by tests (far-field Doppler sign, shader-vs-model drift, mutation check).
- **Hot spots** (visual model, `physics/disk/hotSpots.ts`): six Gaussian patches (angular σ ≈ 0.9 + 0.08 r M along the orbit, 0.5 + 0.04 r M across) at r = 7, 9, 11.5, 15, 19.5, 25 M with golden-angle starting azimuths. Each moves with its own Ω(r) (Kepler), raises the local temperature by 30 % at its centre (brightness ∝ T⁴ ≈ 2.9×) and is then shifted by g like the rest of the disk. They do not shear, decay or lag by the light-travel time.
- **Higher-order images (Milestone 05).** A ray that crosses the plane y = 0 n + 1 times forms the n-th image (n = 0 direct, 1 secondary = the arc under the shadow, n ≥ 2 photon-ring images). Near the photon sphere the winding angle grows like −(1/π) ln(b − b_c), so the impact-parameter bands that image the same annulus shrink by e^{−π} ≈ 1/23.1 per order. Checked on the tracer for a face-on observer (V-17): measured ratios 0.04315, 0.04324, 0.04305 for n = 3→4, 4→5, 5→6. "Show images" draws one order and skips (does not block) the others.
- **Orbital period** (Schwarzschild, coordinate time): T = 2π r^{3/2} GM/c³ — 32.6 min at the ISCO of 4.3 × 10⁶ M☉, 4.5 ms for 10 M☉. The on-screen rotation is a visual speed (1× ≈ 20 s per innermost orbit), not real time.

## 5. Frequency shift and intensity (Milestone 05)

For an emitter on a circular equatorial orbit (Schwarzschild) seen by a distant static observer:

```
g = ν_obs/ν_em = √(1 − 3M/r) / (1 − Ω λ),      λ = L_z/E of the photon
g = √(1 − 2M/r)                                  (static emitter: pure gravitational shift)
```
- Specific intensity: `I_ν,obs = g³ I_ν,em` (since I_ν/ν³ is invariant); bolometric `I_obs = g⁴ I_em`.
- A blackbody seen through g is again a blackbody at **T_obs = g T_em** (algebra in the derivation: g³B_{ν/g}(T) = B_ν(gT)), so colour = blackbody(g·T).
- The film *Interstellar* deliberately damped the Doppler brightness asymmetry for legibility (stated in the Gargantua project README; the DNGR paper, James et al. 2015, discusses the film's imaging choices — **Cited**, to be re-read before relying on it). Decision C-08: physical beaming by default; an explicitly labelled *artistic strength* exponent is permitted and marks the mode as non-physical when ≠ 1.

## 6. Kerr spacetime (Milestone 06 specification)

Boyer–Lindquist: Σ = r² + a² cos²θ, Δ = r² − 2Mr + a², a = J/M, |a| ≤ M (astrophysical cap a ≈ 0.998 M, Thorne 1974).

| Quantity | Formula |
|---|---|
| Outer horizon | r₊ = M + √(M² − a²) |
| Ergosphere | r_E(θ) = M + √(M² − a² cos²θ) |
| Frame-dragging rate (ZAMO) | ω = 2Mar / [(r² + a²)² − a²Δ sin²θ] |
| Equatorial photon orbits | r_ph = 2M {1 + cos[(2/3) arccos(∓a/M)]}  (−: prograde, +: retrograde) |
| ISCO (BPT 1972), a in units of M, upper sign prograde | r = M {3 + Z₂ ∓ √[(3 − Z₁)(3 + Z₁ + 2Z₂)]}, Z₁ = 1 + (1 − a²)^{1/3}[(1 + a)^{1/3} + (1 − a)^{1/3}], Z₂ = √(3a² + Z₁²) |
| Shadow edge (Bardeen 1973) | ξ = [M(r² − a²) − r(r² − 2Mr + a²)] / [a (r − M)], η = r³[4a²M − r(r − 3M)²] / [a² (r − M)²] |

**Checks to be written *before* the implementation:** r_ISCO = 6M (a = 0), M (a → 1 prograde), 9M (a = −1), ≈ 1.237M (a = 0.998); r_ph = 3M, M, 4M for a = 0, +1, −1; horizon r₊ = M at a = M; prograde ISCO for a/M = 0, 0.5, 0.9, 0.998, 1 → 6, 4.233, 2.321, 1.237, 1 M (= 3, 2.117, 1.160, 0.618, 0.5 r_s), evaluated numerically from the BPT formula with a in units of M — the tests must reproduce these independently.

**Geodesic method — decision deferred to a spike in M06.** Candidates: (a) Hamiltonian integration in Boyer–Lindquist or Kerr–Schild coordinates (James et al. 2015 style); (b) Carter-constant/Mino-time first-order system (separable; polynomial R(r), Θ(θ)); (c) analytic elliptic-integral solutions (Gralla & Lupsasca) on the CPU as a reference. WebGL2 float32 is the risk; the CPU reference will be float64.

**Rule:** perturbative "spin" corrections to a Schwarzschild solver (a common shortcut in other projects) may be offered only under a separate badge such as `SCHWARZSCHILD + SPIN HEURISTIC`, never as Kerr.

## 7. Observer model

Milestones 01–06: **static observer** at areal radius d (needs acceleration ≈ M/(d²√(1−2M/d)); existence requires d > 2M). Camera minimum d = 3M (decision P-03). Milestone 08: free-fall camera with local-frame aberration and the associated change in apparent shadow size (James et al. 2015, §3.3 style).

## 8. Test particles and experiments (Milestone 07)

Two clearly separated models, selectable and labelled:
1. **Simplified** — pseudo-Newtonian (Paczyński–Wiita) potential `Φ = −M/(r − 2M)`, cheap, qualitatively right (ISCO at 6M).
2. **Full geodesics** — timelike geodesics in Schwarzschild (then Kerr): integrate (r, φ) with conserved E, L: `(dr/dτ)² = E² − (1 − 2M/r)(1 + L²/r²)`. Capture when r → 2M; escape when E ≥ 1 and r increases beyond a boundary.
Photons use §3.
**Tidal forces** (Schwarzschild, radial infall, local free-fall frame): stretch +2M/r³ along the radial direction, squeeze −M/r³ in each transverse direction. Disruption radius estimate r_t ≈ R★ (M_BH/M★)^{1/3} (Newtonian/Roche scaling) — flagged as an estimate; the visual disruption is a model.

## 9. Validation plan

| ID | Check | Reference | Tolerance | Milestone | Status |
|---|---|---|---|---|---|
| V-01 | r_horizon, r_ph, r_ISCO, b_c, E_ISCO, L_ISCO, efficiency | textbook values + independent extremum search | 1e-8 … 1e-12 | 01 | **Passing** (24 tests) |
| V-02 | Unit conversions (r_g☉, t_g☉, Sgr A*, M87* sizes) | published values | 1e-3 rel. | 01 | **Passing** |
| V-03 | Shadow angle α(d) closed form properties | analytic identities (α(6M) = π/4, …) | 1e-12 | 01 | **Passing** |
| V-04 | GPU shadow edge radius vs CPU formula | formula coded independently in the test | < 2 px | 01 | see TESTING.md |
| V-05 | Weak-field deflection α ≈ 4M/b + (15π/4)(M/b)² | analytic expansion | 1 % at b ≥ 100M | 03 | **Passing** — quadrature agrees to within the next series term (128/3)/b³ at b = 60 … 10⁴ (`geodesics.test.ts`) |
| V-06 | Deflection vs float64 CPU reference (elliptic/quadrature) | Darwin 1959 integral | 1e-4 rel. (CPU RK4), tolerance reported for GPU | 03 | **Passing** — CPU RK4 vs quadrature ≤ 1e-6 rad (b = 7 … 100), ≤ 1e-4 rad for rays winding 1.4 turns; **GPU vs CPU: worst 7.5e-5 rad over 1083 pixels** (`blackhole.spec.ts`) |
| V-07 | Strong-field limit: total deflection α̂(b) = −ln(b/b_c − 1) + b̄, b̄ = ln[216(7 − 4√3)] − π ≈ −0.4002 | Bozza et al. 2001 | 2 % as b → b_c | 03 | **Passing** — error < 20·ε at b = b_c(1+ε), ε = 10⁻³ … 10⁻⁷ (`geodesics.test.ts`) |
| V-08 | Conservation: h², and (E, L) along the ray | self-consistency | < 1e-6 drift (CPU), report GPU | 03 | **Passing (CPU)** — first integral w² + u²(1−2u) drifts < 1e-8 over 200 steps at b = 1.04 b_c; RK4 order-4 convergence checked. GPU drift is not measured separately (its result is compared with the CPU instead, V-06) |
| V-09 | Integrated shadow radius vs analytic b_c(d) | §2.1 | 0.5 % | 03 | **Passing** — CPU capture boundary = closed form to 1e-5 rad at d = 4 … 600 M; **GPU edge within 1 px** of the formula at d = 12, 30, 60, 160 M with lensing on (`foundation.spec.ts`) |
| V-10 | Gravitational-redshift & g-factor spot checks (static, circular) | closed forms §5 | 1e-12 (CPU) | 05 | **Partly passing** — g(r, λ, d) unit-tested (limits, sign, special-relativistic check at r = 400 M); on the GPU the approaching side is brighter than the receding side by the expected sign (`thinDisk.test.ts`, `blackhole.spec.ts`). No independent numerical g benchmark for strong-field emitters yet |
| V-11 | Peak disk temperature radius r = 49/36 r_in | derivation §4 | 1e-6 | 02/05 | **Passing** — found by golden-section search, matches 49/36 to 1e-6 (`thinDisk.test.ts`) |
| V-12 | Kerr: horizons, ISCO, photon orbits, ergosphere (table §6) | BPT / Bardeen | 1e-10 | 06 | not started |
| V-13 | Kerr shadow outline vs Bardeen's curve | Bardeen 1973 | 0.5 % | 06 | not started |
| V-14 | Kerr geodesic deflection vs independent integrator (Nieddu's BL tool, Krang/kgeo-class) | published | tbd | 06 | not started |
| V-16 | Blackbody colour: Planck spectrum peaks at Wien’s wavelength, Rayleigh–Jeans and Wien limits, CIE ȳ peaks at ≈ 555 nm, chromaticity of 2 000 – 10 000 K lies on the CIE Planckian locus, D65 white maps to (1,1,1) | Wien 1893 / CIE 1931 tables | locus ≤ 0.012 in x, y | 04 | **Passing** — `blackbody.test.ts` (17 tests) |
| V-17 | Higher-order disk images: bands of successive orders shrink by e^−π; band edges map to the disk edges | Gralla–Holz–Wald 2019 / Johnson 2020 (cited; verified here) | 1 % (n ≥ 4), 5 % (n = 3) | 05 | **Passing** — `imageOrders.test.ts` (3 tests) |
| V-18 | Novikov–Thorne flux: closed form vs numerical quadrature of the general formula; F ∝ (r−6)²; peak radius; large-r law | Page & Thorne 1974 (formula derived here) | 2·10⁻⁶ | 05 | **Passing** — `novikovThorne.test.ts` |
| V-19 | **Energy conservation:** 4π ∫ r E F dr equals the binding energy 1 − √(8/9) | Page & Thorne 1974 | 1·10⁻⁴ | 05 | **Passing** — `novikovThorne.test.ts` |
| V-15 | Timelike orbits: ISCO stability, capture/escape thresholds, E/L conservation | analytic | 1e-8 | 07 | not started |

A mode is promoted from "not validated" to "validated" in the UI only when every check in its row set passes in CI.

## 10. Known limitations (current)

- Hot spots are a visual model (see §4): no shear, no light-travel delay, fixed orbits.
- Milestone 01 does **no** lensing, disk, redshift or Doppler; the background is not distorted.
- Spin is fixed at 0.
- The background is procedural noise, not a measured sky.
- The photon-ring, turbulence and colour mapping will be visual modelling choices as documented in §4–§5.
- The Blackbody scheme shows the *colour* of a thermal spectrum; it does not model the disk spectrum (no spectral hardening, no band-limited detector response, no emission lines). The CIE colour-matching functions are an analytic fit (≈ 1 %).

## 11. References

Full table with Verified / Cited status: `REFERENCE_STUDY.md` §6. Those used in this document:

- J. L. Synge, MNRAS 131, 463 (1966) — shadow angular radius for a static observer. *Cited.*
- C. Wyman, P.-P. Sloan, P. Shirley, J. Comput. Graph. Techniques 2(2), 1 (2013) — analytic fit of the CIE 1931 colour-matching functions. *Cited from memory; the fit’s output is checked against the Planckian locus (V-16).*
- S. van der Walt & N. Smith (2015) — the Inferno colour map. K. Moreland, ISVC 2009 — the cool–warm diverging map. *Cited from memory; only used as published anchor colours.*
- C. W. Misner, K. S. Thorne, J. A. Wheeler, *Gravitation* (1973), §25 — null geodesics, effective potential. *Cited.*
- J.-P. Luminet, A&A 75, 228 (1979) — Schwarzschild disk image, redshift factor. *Cited.*
- V. Bozza et al., Gen. Rel. Grav. 33, 1535 (2001) — strong-field deflection coefficients (ā = 1, b̄ ≈ −0.4002; reproduced here by direct evaluation of −π + ln[216(7 − 4√3)]). *Cited.*
- J. M. Bardeen, W. H. Press, S. A. Teukolsky, ApJ 178, 347 (1972) — Kerr ISCO and circular-orbit angular velocity. *Cited.*
- J. M. Bardeen, in *Black Holes* (1973) — Kerr shadow curve. *Cited.*
- D. N. Page & K. S. Thorne, ApJ 191, 499 (1974); I. D. Novikov & K. S. Thorne (1973); N. I. Shakura & R. A. Sunyaev, A&A 24, 337 (1973) — thin-disk flux/temperature. *Cited.*
- K. S. Thorne, ApJ 191, 507 (1974) — spin limit ≈ 0.998. *Cited.*
- O. James, E. von Tunzelmann, P. Franklin, K. S. Thorne, CQG 32, 065001 (2015), arXiv:1502.03808 — ray-traced Kerr imagery, disk colour and Doppler choices. *Verified (exists, subject confirmed).*
- E. Bruneton, arXiv:2010.08735 — table-based real-time Schwarzschild rendering. *Verified (abstract).*
- S. E. Gralla & A. Lupsasca, PRD 101, 044031 (2020), arXiv:1910.12873 — analytic Kerr null geodesics. *Cited.*
- M. D. Johnson et al., Sci. Adv. 6, eaaz1310 (2020) — photon-ring sub-image scaling e^{−π} (used in `RENDERING_RESEARCH.md`). *Cited.*
- IAU 2015 Resolution B3 (nominal GM☉), IAU 2012 Resolution B2 (au). *Cited.*

Rule: a claim marked *Cited* is quoted from memory and must be checked against the primary text before it appears in any published statement.
