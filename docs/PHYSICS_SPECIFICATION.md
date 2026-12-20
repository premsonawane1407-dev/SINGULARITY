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

**Geodesic method (implemented, Milestone 06; decision P-22).** Option (b): the separable Carter-constant system in Mino time σ. Rays are traced *backwards* from the camera. Constants of motion: λ = L_z/E and η (Carter), with c = a² − aλ and K = η + (λ − a)². With u = 1/r and μ = cos θ the radial and polar potentials are P(u) = 1 + (2c − K)u² + 2Ku³ + (c² − a²K)u⁴ and Θ(μ) = η + a²μ² − μ²(λ²/(1 − μ²) + a²) written as second-order equations (ü = u(A₁ + u(A₂ + uA₃)) with A₁ = 2c − K, A₂ = 3K, A₃ = 2(c² − a²K); μ̈ = −μ(E + 2a²μ²), E = η + λ² − a²), which have no turning-point square roots, and φ̇ = −[λ/(1 − μ²) − a + a(1 + cu²)/(1 − 2u + a²u²)] for the traced direction. RK4 in σ with a step limited by the radial, polar and azimuthal speeds. **Next to the spin axis** the term λ/sin²θ is a narrow spike (a Lorentzian of width ≈ λ/(η + a²) in σ, whose integral across the axis is exactly π sign λ). Three measures keep it right: (i) sin²θ is not computed as 1 − μ² (useless in single precision where μ rounds to 1) but from the exact first integral of the polar equation, μ̇² = sin²θ (η + a²μ²) − λ²μ², solved for sin²θ = (μ̇² + λ²μ²)/(η + a²μ²) (all terms positive, no cancellation); (ii) a ray heading for the axis may shrink sin²θ by at most 80 % per step, so that the azimuth limit (0.1 rad per step) sees the spike coming instead of jumping over it; (iii) |λ| ≥ 10⁻⁶ (a ray exactly in the plane of the axis and the camera would otherwise bounce at the axis instead of passing over it). Without (i)–(ii) every ray in the plane of the axis and the camera gets a random azimuth — in float64 as well — which draws a seam through the picture (TESTING.md lesson 4l). Disk crossings are sign changes of μ, located by cubic Hermite interpolation. The *observer* is a ZAMO at the camera (α = √(ΣΔ/A), ω = 2ar/A, ϖ = √(A sin²θ/Σ)): E_loc = 1/(α − ωϖ d_φ), λ = −ϖ d_φ E_loc, p_θ = −√Σ E_loc d_θ, ṙ = √(ΔΣ) E_loc d_r. Option (a) is used **only as the independent reference in the tests** (`kerrHamiltonianReference.ts`: Hamiltonian integration in Boyer–Lindquist coordinates, Dormand–Prince); option (c) was not needed. The GPU runs the same algorithm in float32; `kerrRay.ts` is its float64 twin.

Scene ↔ Boyer–Lindquist: the spin axis is +Y, cos θ = y/r, φ_BL = −atan2(z, x). **Positive a is prograde: the disk circulates in the direction of the hole's rotation (counter-clockwise seen from +Y); negative a is a retrograde disk** (the disk is always drawn turning the same way, the hole's spin flips). The disk's angular velocity is Ω = 1/(r^(3/2) + a).

**Shadow (V-13).** The shadow outline is Bardeen's spherical-photon-orbit curve projected on the camera's picture plane (a 64-entry table ρ(ψ) uploaded to the shader). It is used (i) as the analytic edge for rays that wind too often to finish inside the step budget and (ii) as the reference in the tests.

**Disk (Page–Thorne 1974, any spin).** F(r) = (−Ω′ / (4π r)) (E − ΩL)⁻² ∫_{r_isco}^{r} (E − ΩL) L′ dr, zero torque at the true ISCO. The shader reads ln[F/(F_max (r − r_isco)²)] from a 128-entry table (nodes uniform in √(r − r_isco), built in float64 by a cumulative Simpson integral). The frequency shift is g = [(1 − ω_o λ)/α_o] / [uᵗ (1 − Ωλ)] with the ZAMO observer. A gain keeps the disk-integrated brightness equal to the Newtonian-limit profile's, so spin changes the shape, not the exposure.

**Rule:** perturbative "spin" corrections to a Schwarzschild solver (a common shortcut in other projects) may be offered only under a separate badge such as `SCHWARZSCHILD + SPIN HEURISTIC`, never as Kerr.

## 7. Observer model

Milestones 01–06: **static observer** at areal radius d (needs acceleration ≈ M/(d²√(1−2M/d)); existence requires d > 2M). Camera minimum d = 3M (decision P-03). Milestone 08: a *moving* observer — the pilot of Fly mode — with relativistic aberration and Doppler shift, §7.1. (The camera minimum of 3 M does not apply to the pilot.)

### 7.1 The pilot (Milestone 08, decision P-27) **[implemented: `physics/flight/`, `blackhole.frag.glsl`]**

The pilot is an observer at a point of the Kerr spacetime moving with velocity **β** (|β| < 1, measured by the local ZAMO, written in the scene's axes: the vectors of the local frame are identified with the scene's through the spherical triad r̂, θ̂, φ̂ — the same identification the static camera uses). Its axes are the ZAMO's axes boosted along β.

- **Aberration.** A photon that the pilot sees arriving from the direction n′ (a unit vector in the pilot's frame) arrives at the ZAMO from
  n_∥ = (n′_∥ − β) / (1 − β·n′), n_⊥ = n′_⊥ / (γ (1 − β·n′)), with n_∥ the component along β and γ = (1 − β²)^(−1/2).
  The shader traces the ray in the direction n (the Milestone 06 tracer, unchanged). Seen from the pilot the sky bunches up towards the direction of motion (a source at 90° to β for the ZAMO appears at cos θ′ = β).
- **Doppler.** ν_pilot / ν_ZAMO = D = 1 / (γ (1 − β·n′)): above 1 ahead, below 1 behind. The disk's frequency-shift factor becomes g = D · g_ZAMO with g_ZAMO = (1 − ω λ) / (α u^t (1 − Ω λ)), where α, ω are the ZAMO's lapse and frame-dragging rate at the ship, λ = L/E of the photon and u^t, Ω those of the gas on a circular equatorial orbit (the Milestone 06 expressions).
- **Solid angle.** A pixel of the pilot's picture covers D² times its solid angle in the ZAMO's sky (linear scale D); the shader scales the pixel footprint by D so anti-aliasing and the disk's pixel footprint stay right.
- **The ship.** A massive Kerr geodesic from the Milestone 07 engine, started with the speed β relative to the ZAMO. A burn δ (pilot axes) gives the new ZAMO-frame velocity [β + δ/γ + γ/(1 + γ) (β·δ) β] / (1 + β·δ) and costs atanh |δ| of fuel in any direction (a rapidity budget, measured in the pilot's own frame: the relativistic rocket equation; the speed is capped at 0.99999 c); a continuous thrust is a sequence of burns of 0.05 c per M of ship time (× 3 with the afterburner).
- **Clocks.** The ship's proper time τ and coordinate time t come from the engine. The game runs on τ at 4.6 M per second; the disk, the hot spots and the experiment bodies are drawn at t / 4.6 seconds on their own clock.
- **Sky beaming** is *not* exact (P-29 b); the disk's is.
- **Tides** are the Milestone 07 tidal tensor in the ship's frame (g across 2 m); the lethal limit of 200 g is a game rule, not a physical one.

## 8. Test particles and experiments (Milestone 07) **[implemented: `physics/particles/`]**

Bodies are launched from the Experiments panel: **light** (a photon), a **probe** (a point mass) or a **star** (a point mass that can be torn apart). Each runs on one of two labelled models. Coordinate time is the disk's clock (one second at 1× is 4.6 M), so a probe on a circular orbit keeps pace with the gas beside it.

### 8.1 Full geodesic model (default)

Forward-in-time geodesics of the Kerr metric for a body of rest mass m (m² = 1 for matter, 0 for light), in Mino time σ (dσ = dτ/Σ for matter). The constants of the motion are E, L and Carter's Q:

```
R(r)  = [E(r² + a²) − aL]² − Δ [m² r² + (L − aE)² + Q]          (dr/dσ)² = R(r)
Θ(μ)  = Q − (Q + L² + A) μ² + A μ⁴ ,  A = a²(m² − E²)            (dμ/dσ)² = Θ(μ)   [μ = cos θ]
dφ/dσ = a[E(r² + a²) − aL]/Δ − aE + L/(1 − μ²)
dt/dσ = (r² + a²)[E(r² + a²) − aL]/Δ − a(aE(1 − μ²) − L)
```

- **Launch.** A position, a direction and a speed in the local ZAMO frame (the frame of the static-looking observers dragged with the hole, the same family as the camera) are mapped to E = α p₍₀₎ + ωL, L = ϖ p₍φ₎ and Q = p_θ² + μ²[a²(m² − E²) + (A_Kerr/Σ) p₍φ₎²]. |L| is floored at 10⁻⁶ (a particle exactly over a pole needs its azimuth to swing by π).
- **Integration.** RK4 on (u = 1/r, u̇, μ, μ̇, φ, t, τ) with ü = ½ U′(u), U(u) = (E + (a²E − aL)u²)² − (1 − 2u + a²u²)(m² + Ku²). Stepping r itself fails at large radius: the truncation error of the huge E²r⁴ term swamps the small centrifugal term (a near-critical photon launched at r = 300 was wrongly scattered; found by a test). The step is the smallest of the radial, polar, azimuthal-rate, time (0.4·max(1, r/25)/|dt/dσ|), pole-approach (0.8) and pole-curvature (0.15 √(q/|q̈|) for sin²θ < 0.05) limits.
- **Outcomes.** Captured at r < r₊ + 0.01 M (a distant observer would see it freeze; the marker fades out); escaped at r > 400 M moving outward with E ≥ 1 (or light); "far away" beyond 3000 M. The engine runs forward only: rewinding the clock replays from the launch.
- **Clock and speed readouts.** `localMotion`: the speed and Lorentz factor measured by the ZAMO, and dτ/dt (the clock rate).

### 8.2 Simplified model

Newtonian motion in the Paczyński–Wiita potential Φ = −M/(r − 2M), RK4. It has the right ISCO (6 M), marginally bound orbit (4 M) and binding energy (1/16), and **no** spin, **no** time dilation, **no** speed limit and an angular velocity 25 % too high at r = 10 M. Light is a Newtonian corpuscle: it is bent by about half the true angle (4M/b). Capture at r ≤ 2.01 M. It is exactly what its label says; it exists so the effect of the full treatment can be seen.

### 8.3 Tidal forces

Kerr is type D. In Carter's orthonormal frame the complex tensor 𝓠 = E + iB is Ψ₂·diag(2, −1, −1) with Ψ₂ = −M/(r − ia cos θ)³. An observer with 3-velocity v (boost ζ, direction n) sees 𝓠′ = Λ 𝓠 Λᵀ with the complex rotation Λ = cosh ζ·1 + i sinh ζ [n]ₓ + (1 − cosh ζ) n nᵀ; the tidal tensor is E′ = Re 𝓠′ and the relative acceleration is D²ξ = −E′ξ (negative eigenvalue: stretching, positive: squeezing). The human readout is the stretching across 2 m, in g (4.3·10⁶ M☉ at the horizon ≈ 10⁻⁴ g; 10 M☉ ≈ 10⁷ g). Validated against Marck's closed form for Schwarzschild and against a numerical Riemann tensor of the metric (V-23).

### 8.4 Stars and disruption

A star is a single geodesic until it crosses the tidal radius r_t = R★ (M_BH/M★)^{1/3} (an order-of-magnitude estimate, flagged as such; ≈ 18 M for 1 R☉ and 1 M☉ at 4.3·10⁶ M☉; inside the horizon above ≈ 10⁹ M☉, where it is swallowed whole). Then it becomes **48 pressureless comoving fragments** spread over the star's size, each following its own geodesic from the star's position and velocity: no self-gravity, no pressure, no shocks, no nuclear burning. The cloud's stretch along the orbit is the measurable outcome (> 3 R★ in the tests). This is a labelled model of a disruption, not a simulation of one.

### 8.5 What is not modelled

Light-travel delay (bodies are drawn where they are *now*), redshift and Doppler shifting of the markers' light, gravitational radiation and back-reaction, the star's own gravity, the disk's interaction with a body, bodies beyond 80 M from the hole (not drawn), and the hole's growth.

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
| V-12 | Kerr: horizons, ISCO, photon orbits, ergosphere (table §6) | BPT / Bardeen | 1e-10 | 06 | **Passing** — `Kerr.test.ts` (22): ISCO 6 / 4.233 / 2.321 / 1.237 / 1 M for a = 0 / 0.5 / 0.9 / 0.998 / 1, 9 M at a = −1; r_ph = 3 / 1 / 4 M; r₊ = 1 M at a = 1; ergosphere touches the horizon at the poles |
| V-13 | Kerr shadow outline vs Bardeen's curve | Bardeen 1973 | 0.5 % | 06 | **Passing** — the *traced* capture boundary (bisection on the Kerr tracer, 36 directions, a = 0.9) lies on the analytic curve to 9.4·10⁻⁹ (relative); browser: the GPU's dark edge is within 0.23 px of the curve at spins 0.9 / −0.6 / 0.998 (`kerr.spec.ts`) |
| V-14 | Kerr geodesic deflection vs an independent integrator | Hamiltonian integration in BL coordinates, Dormand–Prince (written for the tests, not shared with the tracer); spin 0 also vs the Binet integrator | 1e-4 rad | 06 | **Passing** — 630 rays at spins ±0.9, 0.998, 0.5: exit direction ≤ 3.3·10⁻⁵ rad, radius ≤ 1.4·10⁻⁶, azimuth ≤ 8·10⁻⁵; vs Binet at a = 0 (1 074 rays) ≤ 7·10⁻⁶ rad; step halving 5·10⁻⁶; browser: GPU vs float64 twin, six camera/spin cases, deflection ≤ 3.4·10⁻⁴ rad, hit radius ≤ 1.2·10⁻³ M, hit azimuth ≤ 2.2·10⁻³ rad |
| V-16 | Blackbody colour: Planck spectrum peaks at Wien’s wavelength, Rayleigh–Jeans and Wien limits, CIE ȳ peaks at ≈ 555 nm, chromaticity of 2 000 – 10 000 K lies on the CIE Planckian locus, D65 white maps to (1,1,1) | Wien 1893 / CIE 1931 tables | locus ≤ 0.012 in x, y | 04 | **Passing** — `blackbody.test.ts` (17 tests) |
| V-17 | Higher-order disk images: bands of successive orders shrink by e^−π; band edges map to the disk edges | Gralla–Holz–Wald 2019 / Johnson 2020 (cited; verified here) | 1 % (n ≥ 4), 5 % (n = 3) | 05 | **Passing** — `imageOrders.test.ts` (3 tests) |
| V-18 | Novikov–Thorne flux: closed form vs numerical quadrature of the general formula; F ∝ (r−6)²; peak radius; large-r law | Page & Thorne 1974 (formula derived here) | 2·10⁻⁶ | 05 | **Passing** — `novikovThorne.test.ts` |
| V-19 | **Energy conservation:** 4π ∫ r E F dr equals the binding energy 1 − √(8/9) | Page & Thorne 1974 | 1·10⁻⁴ | 05 | **Passing** — `novikovThorne.test.ts` |
| V-20 | Page–Thorne flux for Kerr: numerical flux (quadrature of the general formula) vs the published closed form; **energy conservation** 4π ∫ r E F dr = 1 − E_isco for a = −0.998 … 0.998; GPU table lookup vs the CPU flux | Page & Thorne 1974 (closed form 15n) | 1e-5 / 1e-3 / 1 % | 06 | **Passing** — worst difference 5.0·10⁻⁶; conservation to 3 digits; GPU lookup within 0.95 % at spins 0 / 0.9 / 0.998 / −0.7 (`kerrDisk.test.ts`, `kerr.spec.ts`) |
| V-15 | Timelike orbits: circular-orbit speed and period, ISCO stability, E = 1 capture threshold (L = 4 M), photon critical impact parameter 3√3 M, drop-from-rest τ and t (MTW 25.31 closed forms), Schwarzschild periapsis advance vs exact quadrature, E/L/Q/mass-shell conservation, step-halving | analytic closed forms | 1e-6 … 1e-11 | 07 | **Passing** — `kerrParticle.test.ts` (24 tests): launch map on the mass shell to 1e-11 for 2000+ cases; conservation drift 7·10⁻¹⁰ (radial) / 10⁻⁸ (polar); periapsis advance 2·10⁻⁶; pole pass ≤ 10⁻⁴ against a 10× finer run |
| V-21 | Kerr particle and photon paths vs an independent Hamiltonian integrator (Dormand–Prince in Boyer–Lindquist coordinates, `kerrParticleReference.ts`, not shared with the engine) | independent integration | 1e-6 | 07 | **Passing** — five cases incl. retrograde, polar and high-spin |
| V-22 | Simplified model: E and L conserved, Keplerian limit, ISCO 6 M stability and plunge at 4.8 M, binding 1/16, light deflection ≈ ½ of the full model's | PW potential closed forms | 1e-9 / 5 % | 07 | **Passing** — `pseudoNewtonian.test.ts` (8 tests) |
| V-23 | Kerr tidal tensor: Schwarzschild static and Marck's closed form for a general orbit, trace-free, E² − B² = 6 Re Ψ₂², and 300 random Kerr states vs a numerical Riemann tensor of the metric (finite differences, `tidalReference.ts`) | Marck 1983 / Riemann tensor | median 8·10⁻⁷, worst 4·10⁻⁵ (states ≥ 0.3 M above the horizon; the reference's own stencil fails closer) | 07 | **Passing** — `tidal.test.ts` (10 tests) |
| V-24 | Experiments: presets run in both models and spins, impact parameters, rewind by replay, tidal disruption (48 fragments, stretch > 3 R★), swallowed whole at 10⁹ M☉, world change clears bodies | self-consistency | — | 07 | **Passing** — `experiment.test.ts` (18 tests) |
| V-25 | Bodies drawn in the ray tracer: the GPU image of a marker behind the hole is the one the float64 ray paths predict (lit pixels = rays that pass within one threshold of the marker, 14 400 rays, spins 0 and 0.9); in flat space the marker is at its projected pixel; the volume is invisible when empty | float64 CPU tracer (`onStep` hook) | farthest lit path 0.55 / 0.57 M vs nearest dark 0.70 / 0.72 M (spin 0 / 0.9); flat: ≤ 0.3 px | 07 | **Passing** — `experiments.spec.ts`; checked to fail with the azimuth sign, the box mapping and the chord start each deliberately broken |
| V-26 | Moving observer: aberration and Doppler of the pilot against an explicit 4 × 4 Lorentz boost of the photon's 4-momentum, limits (β = 0 is the identity, a source straight ahead stays ahead, cos θ′ = β for a source at 90°), the inverse map, D = ω′/ω, the composition of boosts by velocity addition | special relativity | 1e-12 | 08 | **Passing** — `observer.test.ts` (8) |
| V-27 | The ship: with the engine off it follows the particle engine exactly; a burn is velocity addition and costs its rapidity; the tank limits Δv; braking stops the ship; proper time of a radial fall to the horizon against the cycloid; the tide readout | closed forms | 1e-9 … 0.5 M | 08 | **Passing** — `ship.test.ts` (9), `attitude.test.ts` (7), `start.test.ts` (3). Note: an "at rest" ship has a speed of 3·10⁻⁸ because the engine floors |L| at 10⁻⁶ (tolerances in the tests are 10⁻⁶) |
| V-28 | **GPU picture of a moving pilot against the float64 tracer plus the boost** (aberration and Doppler): first disk hit's radius and azimuth, and the frequency-shift factor g, for 176 rays of a pilot at r = 16 M, spin 0.9, β = 0.6 c across the view, D from 0.54 to 1.50; an un-aberrated prediction is wrong for 199 of 364 pixels (so the test can tell) | float64 `traceKerrRay` + `zamoRayDirection` + the unit-tested boost | radius ≤ 0.08 M, azimuth ≤ 0.7°, g ≤ 3 % | 08 | **Passing** — `flight.spec.ts`: worst radius 1.1·10⁻³ M, azimuth 0.003°, g 1.0·10⁻⁴ (relative), 0 hit mismatches. **Mutation check:** the sign of β in the shader reversed → the test fails (61 hit mismatches, radius off by 23 M, azimuth by 148°); restored |
| V-29 | Missions and landmarks: each mission's objective logic, failure by horizon / lost / tide (free flight ignores the tide only), the landmark order and hysteresis, the tour's start passes inside the ISCO (2.26 M against 2.32 M at spin 0.9) and climbs out without falling in | self-consistency + simulation with the engine | — | 08 | **Passing** — `missions.test.ts` (6), `landmarks.test.ts` (5). The fuel budgets of the missions are **not** shown to be sufficient by an exhaustive play-through (estimated by hand) |

A mode is promoted from "not validated" to "validated" in the UI only when every check in its row set passes in CI.

## 10. Known limitations (current)

- Hot spots are a visual model (see §4): no shear, no light-travel delay, fixed orbits.
- Milestone 01 does **no** lensing, disk, redshift or Doppler; the background is not distorted.
- Spin is limited to |a| ≤ 0.998 (Thorne limit). The disk is thin, flat and always circulates in +φ. The returning radiation and the disk's self-lensing are ignored. Rays that wind many times just outside the shadow are masked by the analytic shadow curve rather than integrated to the end (a band ≲ 1.5 px).
- Experiments (§8): the simplified model is a labelled approximation; torn stars are non-interacting fragments; markers are snapshots (no light-travel delay or redshift) and no smaller than about one voxel of the 96³ volume (0.2 – 1.7 M depending on the box); nothing beyond 80 M from the hole is drawn; a body that crosses r₊ + 0.01 M is "captured" although a distant observer would see it freeze.
- The background is procedural noise, not a measured sky.
- The photon-ring, turbulence and colour mapping will be visual modelling choices as documented in §4–§5.
- The Blackbody scheme shows the *colour* of a thermal spectrum; it does not model the disk spectrum (no spectral hardening, no band-limited detector response, no emission lines). The CIE colour-matching functions are an analytic fit (≈ 1 %).
- Fly mode (§7.1): nothing is drawn from inside the horizon (the run ends at r₊ + 0.01 M); the sky's beaming is a visual approximation (the disk's Doppler shift is exact); for a pilot inside the photon region at non-zero spin the analytic shadow table lists inward-looking directions only, so a thin band at the shadow's edge is approximate; the ship has no mass model (fuel is a rapidity budget) and no radiation or back-reaction; the tide limit is a game rule.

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
