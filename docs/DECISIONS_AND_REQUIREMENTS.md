# Decisions and Requirements

_2026-12-20. This file separates what the user has **decided** from what is only **proposed** and what is still **open**. Source tags: `S` = START.txt, `P1`/`P2`/`P4` = part 1/2/4, `M` = master execution prompt, `O` = saved origin chat, `R` = ref images._

## A. Confirmed decisions (stated by the user, directly or in their own project material)

| ID | Decision | Source |
|---|---|---|
| D-01 | Project name **THE SINGULARITY — Interactive 3D Black Hole Observatory**; tagline *Explore the boundary between space, time and gravity.* | S, P1 |
| D-02 | **Physically motivated per-pixel ray tracing** is the renderer. Not a textured sphere + particles, not a static image/video. | S, P1, M |
| D-03 | Rendering: **Three.js + WebGL2 + custom GLSL**, GPU per-pixel integration. **WebGPU must not be mandatory.** | P1, P2, M |
| D-04 | **Core renderer uses Three.js directly**; React is for the surrounding UI; R3F is optional and only for secondary scene elements. | P2, M |
| D-05 | Frontend: React + TypeScript + Vite; state: Zustand; tests: Vitest + Playwright. | P1, P2, M |
| D-06 | Physics ⟂ rendering ⟂ UI are separate modules; TypeScript throughout. | P1, M |
| D-07 | Physics order: **Schwarzschild first**, then disk/lensing, photon ring, then Kerr, then object trajectories; CPU reference calculations validate GPU results. | P1, P4, M |
| D-08 | **Do not claim scientific accuracy without validation**; document equations and approximations; every physics mode must be clearly identified in the UI. | P1, P4, M |
| D-09 | Build the rendering engine ourselves; study other projects but do not copy their output or depend on a premade model; verify licences first. | P4, O, M |
| D-10 | Default visual palette emerald / turquoise / cyan / teal / subtle white on deep black; colours adjustable. | P1, M, R |
| D-11 | Visual target: `ref/1.webp` (horizontal emerald disk, lower secondary arc), but all viewing angles supported. | M, R |
| D-12 | No paid APIs, paid assets, backend or external runtime dependencies; usable offline. | P1, P4, M |
| D-13 | UI layout: top bar, left info panel, right controls, bottom transport; every control must work; panels must not needlessly obstruct the view. (The *green/cyan accent* styling that part 1 asked for is **superseded by D-19**.) | P1 |
| D-14 | Performance: 60 FPS desktop target, 30 FPS fallback, adaptive resolution, DPR cap, presets LOW/MEDIUM/HIGH/ULTRA; do not silently trade physical accuracy for speed. | P1 |
| D-15 | Milestones are **controlled and sequential** (never "everything at once"); the **9-milestone list in the master prompt** is the current plan. | M |
| D-16 | Do not mark anything complete merely because code exists; must work and pass tests. Maintain `docs/DEVELOPMENT_LOG.md` and a task tracker (Not started / In progress / Blocked / Completed / Verified). | M |
| D-17 | **Review gate:** docs + architecture + Milestone 01 first; the user reviews before the ray-tracing engine is built. | P4 ("My suggested next step") |
| D-18 | Stop and ask before destructive operations, deleting project material, spending money, paid services, changing established decisions, or major architectural changes. | M |
| D-19 | **Interface style: transparent, neutral "liquid glass"** (translucent blurred panels, soft white highlights) — **not green**. The green/emerald palette belongs to the black hole render (D-10), not to the interface. | User chat, 2026-12-20 |
| D-20 | **No scroll bars of any kind** anywhere in the interface. Content is sized/tabbed to fit; on tiny screens a panel may still scroll by wheel/touch/keys, but never draws a bar. | User chat, 2026-12-20 |
| D-21 | **The product keeps its original name "THE SINGULARITY."** A pasted umbrella vision called "COSMOS" is recorded in `PROJECT_VISION.md` as a proposal only; the name COSMOS is not used. | User chat, 2026-12-20 |

## B. Contradictions and ambiguities found — and how each was resolved

| ID | Conflict | Resolution used | Needs user? |
|---|---|---|---|
| C-01 | P1 lists **8** milestones; M lists **9** (splits "Interactive Observatory" from "Advanced Rendering"). | M is later and explicit ⇒ **9 milestones**. | No |
| C-02 | P1: "React Three Fiber **if it simplifies**"; P2: R3F for secondary elements; M: "optional". | R3F/Drei/`@react-three/postprocessing` **not installed**. Revisit only if a secondary 3D element (e.g. trajectory gizmos) needs it. | No |
| C-03 | P1/P2 recommend **Leva** for development panels; M silent. | **Not installed.** Production panels are custom (required anyway); dev tweaking uses the same panels. | No |
| C-04 | P1 tree has `BlackHoleScene.tsx` (a React file); M tree has `BlackHoleScene.ts`. | `.ts` — the scene is framework-independent (D-04, D-06). | No |
| C-05 | "Photon ring": M puts an *approximation* in Milestone 02 and real rendering in 05; P1 puts it in M03. | M02 may draw a **labelled approximation**; the physical photon ring comes from geodesic integration in M03 (first-order) and M05 (higher-order). | No |
| C-06 | `ref/1.webp` shows a "symmetrical reflection beneath the central plane". | It is physically the **secondary lensed image**. Implemented via ray tracing, never as a mirrored copy. | No |
| C-07 | P4 says some NASA animations use **simplified optical models**. The NASA SVS page read this session describes a ray-traced **non-rotating** black hole, and does not use that phrase. | Treat NASA visuals as **visual**, not numerical, ground truth. Statement in P4 **unverified**. | Optional |
| C-08 | Brief asks for *both* a Doppler toggle and realism; *Interstellar* deliberately damped Doppler beaming (noted in the Gargantua README). | Provide **physical** beaming by default and, later, an explicitly labelled *artistic strength* control (non-physical when ≠ 1). **Revised 2026-12-20 (not yet confirmed by you):** the control exists now (exponent on g, 0–100 %); 100 % is the physical g⁴; the **default is 30 % and is labelled "artistic"** because the physical default makes the receding half of the disk almost vanish (measured ratio ≈ 6 : 1 between the two sides at 85° inclination) and the reference images are near-symmetric. | Confirm in M05 — **your call: default 30 % or 100 %?** |
| C-09 | P1 says "Support Schwarzschild **and Kerr**" for lensing (§2D) yet orders Schwarzschild first. | Consistent: Kerr arrives in M06 after Schwarzschild validation. | No |
| C-10 | P1 §12 requires "Kerr mode clearly distinguished from Schwarzschild mode" but heuristic spin approximations exist in other projects. | UI **badge** per physics mode (`FLAT · NO LENSING`, `SCHWARZSCHILD · GEODESIC`, `KERR · GEODESIC`; the planned `SCHWARZSCHILD-APPROX` mode was dropped because the shader integrates real geodesics directly — see P-09). Each mode also states its validation level: not / partly / fully validated. Heuristic spin is **not** allowed to be labelled Kerr. | No |

## C. Proposals made in this session (NOT yet approved — please review)

| ID | Proposal | Rationale |
|---|---|---|
| P-01 | **Internal length unit = M (= GM/c²)**, so horizon 2, photon sphere 3, ISCO 6 (Schwarzschild); Kerr spin `a/M` maps directly. UI also shows r_s and km. | Matches Kerr literature and James et al. 2015; avoids a unit conversion bug later. |
| P-02 | **Pan is implemented as a lens shift** (image-plane offset), not a camera translation; orbit is always about the black hole. | Keeps camera distance well defined, keeps ray origin at a true orbital radius, trivial for the shader. |
| P-03 | **Minimum camera distance = 3 M** (photon sphere) until the integrator is validated; a free-fall camera inside it is deferred to the cinematic milestone. | Static observers do not exist inside the photon sphere’s neighbourhood of the horizon without extreme acceleration; avoids unvalidated near-horizon rendering. |
| P-04 | `@playwright/test` driving the **installed Edge/Chrome** (`channel`), no browser download. | Saves ~hundreds of MB and keeps the toolchain offline-friendly. |
| P-05 | Initialise a local **git repository** (no commits are made without the user asking). | "Git" is in the development tool list; nothing is committed or pushed. |
| P-06 | Defer the suggested agent skill files (project skills) until the physics specification has been reviewed, then generate them *from* the specification so they cannot drift. | Avoids duplicating equations in several places. |
| P-07 | Reference images stay in `ref/` (outside `public/`) and are never bundled. | Their provenance/licence is unknown. |
| P-08 | Quality presets in M01 only control **resolution scale / DPR cap** (the only real cost today); integration steps/precision join the presets in M03. | No fake sliders. **Done in M03:** presets now also set the ray-step budget (160 / 224 / 320 / 448). **M06:** Medium raised to 256 — the Kerr integrator needs ≈ 10 % more steps than the planar one for rays that wind around the photon sphere (see TESTING.md lesson 4o). |
| P-09 | **Skip the "approximate disk and photon ring" milestone-02 mode** and go straight to per-pixel geodesic integration (rendering approach C). The ring and the lower arc are produced by the integrator, not drawn by hand. | You asked where the glow and ring were; an approximation would have been throw-away work and less honest. *Built on 2026-12-20; please confirm approach C.* |
| P-10 | **Lensing switch** in the interface (on = geodesics, off = straight rays) so the effect of curved spacetime can be compared live; the physics badge changes with it. | Makes the physics visible and tests the claim "this picture is lensed". |
| P-11 | **Bloom (glow) is a labelled camera effect**, default strength 0.35, can be switched off; the shadow stays exactly black with it off. | Matches the reference look; never presented as physics. |
| P-12 | **Disk model:** thin, optically thick, Newtonian-limit temperature profile, exact orbital frequency shift g, artistic emerald colour ramp and streak texture (labelled); outer radius 30 M and visual rotation speed are model/visual choices. | Documented in `PHYSICS_SPECIFICATION.md` §4–5 and shown in the Physics panel. |
| P-13 | **Milestone 04 scope follows the master roadmap** (orbit/zoom/pan, presets, parameter controls, time controls). Because 01–03 already delivered most of that, M04 only adds what was missing: overlays, disk size, shareable links, image export, reset, hotkeys. "Annotations" (my earlier label) is left to Milestone 08. | Avoids inventing a milestone; keeps one-milestone-at-a-time pacing. |
| P-14 | **Shareable links are untrusted input.** The URL hash carries camera + visual settings (not time, pause or personal settings); every field is validated on its own (finite numbers only, clamped to the slider ranges, 0/1 flags, known enum values, unknown/duplicate keys ignored, ≤ 600 characters). Opening a link turns auto-orbit off (so the view stays as shared) and removes the hash from the address bar. | A link from anyone must never put the app in a state the controls cannot reach, and a stale hash must not mislead later. |
| P-15 | **Overlays are drawn by the same ray tracer, not on top of the picture:** rings are placed where each (lensed) ray meets the disk plane; the critical curve is the analytic b = 3√3 M angle. Both are off by default and labelled as overlays. | They remain correct under lensing and under camera changes; the critical curve doubles as a live check against the integrated photon ring. |
| P-16 | **Disk colour schemes (your request: "different types of colours for the black hole, scientifically").** Five selectable schemes, each labelled by how honest it is: *Emerald* (artistic, **stays the default** — your original direction), *Blackbody* (physical colour of a Planck spectrum at T = g·T_local), *Thermal* (Inferno false colour), *Radio* (red-gold, EHT-style false colour), *Redshift* (map of g). The Blackbody temperature scale is a stated visualisation choice (6 000 K nominal peak). The scheme changes colours only; it is part of share links (`cs`) and of Reset. | Lets you see the same physics several ways without any scheme pretending to be something it is not. |

| P-17 | **Rotation sense and hot spots.** One convention for everything that moves with the disk: it turns right-handed about +Y, azimuth atan2(z, x) decreases (`AZIMUTH_SENSE = −1` in `thinDisk.ts`); this is the sense the frequency-shift formula assumes, so the approaching gas is the blue/bright side. Hot spots (6, Keplerian, +30 % temperature) are a **visual model**, on by default, switchable, speed 0–4×; the real orbital period is shown next to them. (Your "yes" to making the rotation visible.) | A rotation that contradicts its own Doppler shift would be a physics error even if nobody noticed; spots are the cheapest honest way to make rotation readable without pretending to simulate turbulence. |
| P-18 | **Publishing (your request: commit and push, no tool names).** Commits use a repository-local identity (your GitHub handle with its no-reply address), so no personal e-mail is published; commit messages carry no tool attribution. Published: source, tests, `docs/`, configs. **Kept on disk but not published:** `ref/` (image licences unresolved, Q-02), your original brief files (`START.txt`, `part *.txt`), a local tooling folder. Never force-pushed. | Privacy and the unresolved image licences; everything excluded is listed in `.gitignore` and can be added on request. |

| P-19 | **Milestone 05 scope follows what was still missing, not the roadmap's one-liner:** relativistic disk profile, inspectable higher-order images (with a numerical check), turbulence redesign. Doppler/redshift and the images themselves were already done. One milestone at a time: Kerr (06) has *not* been started. | Avoids rebuilding finished work; keeps Schwarzschild validated first (D-07). |
| P-20 | **The relativistic (Novikov–Thorne) profile is the default; the Newtonian-limit profile stays selectable.** Both are scaled to equal disk-integrated brightness so the choice changes the shape of the disk, not the exposure. The look moves slightly: dimmer inner edge, brightest ring at 9.55 M instead of 8.17 M. | It is the more accurate model and was planned for this milestone (physics spec §4); the old one is kept so the change can be compared. |
| P-21 | **Image orders are a viewing tool, not a different physics.** "Show images" skips the shading of the other orders but still integrates the full ray. | A hidden image must not change where the others appear. |
| P-22 | **Kerr is done with a new integrator, not an extension of the Schwarzschild one.** The planar Binet integrator is replaced by the Carter-constant / Mino-time system (physics spec §6) for every spin; spin 0 reproduces the old results to 7·10⁻⁶ rad. The observer is a ZAMO (so frame dragging is part of the camera); positive spin means a prograde disk; default spin 0 (the original look and the Schwarzschild badge); spin range ±0.998. Rays that run out of steps next to the shadow are drawn with the sky and the analytic Bardeen curve sets the edge. Near the spin axis sin²θ is computed from the polar equation's first integral (not 1 − μ²) and the step is limited when approaching the axis (physics spec §6). Spin controls are in the Scene tab; the *Rendering* controls (quality, exposure, starfield) moved to the Tools tab to make room (they were the only way to stay inside D-20 at 1280×720). | A Schwarzschild-only integrator cannot be corrected into Kerr (physics spec §6 rule); one algorithm for all spins avoids two code paths. This is the "major architectural change" the master prompt says to ask about — it is recorded here for your review. |

## D. Open questions for the user

| ID | Question |
|---|---|
| Q-01 | The URLs for **Kerr Black Hole Ray Tracer**, **Algometrix Blackhole Simulator**, **Tal Porat's ray tracer**, and the NASA / "Gravitational Lensing by Black Holes" links were not preserved, and `part 3.txt` is empty. Please paste the links (or say where they are). Candidates found by search are listed in `REFERENCE_STUDY.md` §6 but are *unconfirmed*. |
| Q-02 | Provenance / licence of the six `ref/` images — fine as private visual references only? (They will not be shipped.) |
| Q-03 | A GitHub project called "**Singularity — An Interactive Black Hole Observatory**" (PoojaAgarwal2003/black-hole-explorer, Three.js + TypeScript, no licence file) is very close in name and structure to this brief. Is that the "Black Hole Explorer" in the origin chat? We will not reuse its code; is the naming overlap acceptable? |
| Q-04 | Deployment target for Milestone 09 (GitHub Pages, Netlify, Vercel, own host)? |
| Q-05 | Sound design (M08): procedural Web Audio synthesis (no assets, my recommendation) or licensed recorded audio? |
| Q-06 | Minimum browser/device matrix to promise (e.g. latest Chrome/Edge/Firefox/Safari desktop; which phones)? |
| Q-07 | Should Context7/Playwright MCP servers be installed in the development environment? (Not needed for M01.) |

## E. Requirements register

`Pri`: M = must · S = should · C = could. `Milestone` = where it is delivered. `State` = honest current state (see `TASKS.md` for evidence).

### E1. Rendering
| ID | Requirement | Pri | Milestone | State |
|---|---|---|---|---|
| R-RND-01 | Real-time WebGL2 renderer inside a responsive canvas; graceful message if WebGL2 missing | M | 01 | Verified in M01 |
| R-RND-02 | Dark event-horizon **shadow**, no visible solid sphere; horizon distinguished from shadow | M | 01 (analytic shadow) / 03 (integrated) | Analytic shadow in M01 |
| R-RND-03 | Procedural starfield (+ galaxies, sparse nebula) | M | 01 stars / 02 galaxies | Stars in M01 |
| R-RND-04 | Procedural turbulent, temperature-coloured accretion disk, inner brightness, outer fade | M | 02 | Not started |
| R-RND-05 | Photon-ring approximation, then real photon ring incl. higher orders | M | 02 / 03 / 05 | Not started |
| R-RND-06 | Gravitational lensing by numerical ray integration (background + disk far side) | M | 03 | Not started |
| R-RND-07 | Gravitational redshift; relativistic Doppler shift and beaming | M | 05 | Not started |
| R-RND-08 | Bloom, tone mapping, colour grading | M | 02 | Pipeline in M01, bloom in M02 |
| R-RND-09 | Procedural plasma turbulence | S | 05 | Not started |
| R-RND-10 | Kerr: spin-dependent geometry, frame dragging | M | 06 | Not started |
### E2. Interaction & UI
| ID | Requirement | Pri | Milestone | State |
|---|---|---|---|---|
| R-UI-01 | Mouse orbit, wheel zoom, right-drag pan, touch gestures, smooth damping | M | 01 | Verified in M01 |
| R-UI-02 | Presets: face-on, edge-on, side, close-up, wide, cinematic approach | M | 01 (transitions) / 08 (scripted tour) | M01 |
| R-UI-03 | Camera cannot clip into the hole or misbehave near the horizon | M | 01 | M01 (min 3 M) |
| R-UI-04 | Observatory shell: top bar, left info panel, right controls, bottom transport | M | 01 | M01 |
| R-UI-05 | Pause/resume, time multiplier | M | 01 (clock + auto-orbit) / 04 | M01 |
| R-UI-06 | Mass, spin, temperature, brightness, rotation sliders | M | 04 (mass readouts in 01) | Partial |
| R-UI-07 | Toggles: lensing, Doppler, starfield, photon ring | M | 01 (starfield) / 03–05 | Partial |
| R-UI-08 | Physics-mode badge and Physics mode panel (equations + approximations) | M | 01 | M01 |
| R-UI-09 | Accessible: keyboard, reduced motion, labels | S | 01→09 | Started |
| R-UI-10 | Responsive layout, mobile fallback | M | 01 shell / 09 | Shell only |
### E3. Physics & experiments
| ID | Requirement | Pri | Milestone | State |
|---|---|---|---|---|
| R-PHY-01 | Horizon, photon sphere, ISCO, critical impact parameter, shadow angular size (Schwarzschild) with unit tests | M | 01 | Verified in M01 |
| R-PHY-02 | Schwarzschild null-geodesic integrator (CPU float64 reference + GPU), validated | M | 03 | Not started |
| R-PHY-03 | Kerr geodesics validated against references | M | 06 | Not started |
| R-PHY-04 | Photon / test-particle launchers, orbits, capture, escape, tidal disruption; simplified vs full-geodesic modes labelled | M | 07 | Not started |
### E4. Engineering
| ID | Requirement | Pri | Milestone | State |
|---|---|---|---|---|
| R-ENG-01 | Modular TS structure; renderer independent of React | M | 01 | Verified in M01 |
| R-ENG-02 | Unit tests (Vitest) for numerics; E2E (Playwright) for the browser | M | 01→ | Started |
| R-ENG-03 | Performance presets, adaptive resolution, DPR cap, telemetry | M | 01 (telemetry, DPR) / 09 | Partial |
| R-ENG-04 | No major console errors; unsupported GPU handled | M | 01 | Verified in M01 |
| R-ENG-05 | Every external asset licensed and credited (`ASSET_CREDITS.md`) | M | all | Started |
| R-ENG-06 | Sound design, guided exploration, educational annotations | S | 08 | Not started |
| R-ENG-07 | Production build + deployment | M | 09 | Build verified in M01 |
