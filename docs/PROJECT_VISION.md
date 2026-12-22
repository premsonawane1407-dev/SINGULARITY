# Project Vision — review of the "COSMOS" proposal

_Written 2026-12-20. **Decided 2026-12-22 (D-22): build it, around the black hole.** Sections 1–5 are the review as it was written; §6 says what was built._

## 1. What was received

A revised vision document describing an umbrella product ("COSMOS"): a universe-scale, game-like learning platform with an Observatory hub, a Cosmic Map, six zones (Solar System, Stellar Nursery, **THE SINGULARITY**, Galactic Frontiers, Cosmic Origin, Worlds Unknown), per-topic labs (gravity, orbital, black hole, stellar, galaxy, cosmology), missions, discovery/XP/achievements, an encyclopedia, three explanation levels, IndexedDB persistence, and a stack that adds React Three Fiber, Drei, Leva and Framer Motion. It proposes a first release of Observatory + Cosmic Map + Solar System + Gravity Lab, with THE SINGULARITY as the first major expansion afterwards. It asks for six documents (vision, architecture, game design, physics, education, roadmap) plus a status file and a decisions file, and for the architecture, risks and plan to be reviewed before coding.

Your own instruction on it: **keep the original name "THE SINGULARITY".** Done: the product, window title, interface and documents all keep that name (decision D-21). "COSMOS" is not used anywhere.

## 2. How it fits what already exists

| Topic | COSMOS proposal | Current project (decision) | Verdict |
|---|---|---|---|
| Name | COSMOS | THE SINGULARITY (D-21, your instruction) | **Resolved** — name kept |
| Order of work | Solar System + Gravity Lab first, black hole later | Black hole first (master prompt, milestones 01–09); you asked for its glow and ring now, so the black-hole renderer was built first | **Needs your decision** (§5) |
| Interface colours | "Green, cyan and blue accents" | Neutral transparent liquid glass, not green (D-19, your message earlier today) | **Conflict** — I kept D-19; tell me if the umbrella should differ |
| Stack: React Three Fiber, Drei | Adopt | Not installed (C-02): the black hole is one full-screen shader; R3F adds a layer and no capability there | Reasonable *later*, for zones with many scene objects (Solar System, Gravity Lab). Decide when such a zone starts |
| Stack: Leva | Adopt | Not installed (C-03): production panels are custom | Not needed; own glass panels already work |
| Stack: Framer Motion | Adopt | Not installed: CSS transitions cover today's needs; ≈ 50–100 kB gzip | Optional; revisit with missions/transitions |
| Persistence (IndexedDB), XP, missions, encyclopedia, 3 explanation levels | New | Not started | No conflict; large new scope (§4) |
| Documents | VISION, ARCHITECTURE, GAME_DESIGN, PHYSICS, EDUCATION, ROADMAP, STATUS, DECISIONS | Present with other names: `PROJECT_ARCHITECTURE`, `PHYSICS_SPECIFICATION`, `TASKS` (status), `DECISIONS_AND_REQUIREMENTS`, `DEVELOPMENT_LOG`. **Missing:** GAME_DESIGN, EDUCATION, ROADMAP | GAME_DESIGN and EDUCATION are **not written on purpose**: they would invent a product you have not yet chosen to build. ROADMAP for the black hole is in `TASKS.md` |

## 3. Architecture review — can the current code become the first zone?

Yes, without a rewrite, because of boundaries that already exist:

- `src/physics/` is pure TypeScript with no DOM, no GPU, no React. Any future lab (orbits, gravity wells, stellar structure) gets its own folder next to it and its own validation table.
- `src/rendering/` and `src/simulation/` are the black-hole engine. A zone would own one `SimulationController`-style class that is created when the zone opens and fully disposed (context, buffers, listeners) when it closes.
- `src/stores/` splits simulation state from UI state; a zone would add its own store, and a small shell store (current zone, discoveries, settings) would sit above them.
- The glass interface components (`Controls`, panels, badge) are already independent of the black hole and would be shared.

What would have to be **added** (none of it exists): a zone registry and router; a persistence layer (IndexedDB, schema versioning, export/reset); a content system for missions/encyclopedia text with the three explanation levels; an accessibility pass for game-style flows; and a rule that each zone declares its physics mode and validation level in the same badge used today.

## 4. Technical and product risks

1. **Scope.** Six zones, ≥ 6 labs, missions, XP and an encyclopedia is several products. Each lab needs its own physics specification and validation table (otherwise the "never feel educational" goal collides with the "never fake physics" rule). Recommendation: no zone starts before the previous one is verified.
2. **Honesty vs. immersion.** The project rule is that every approximation is labelled. A game-like surface must still show the physics badge; this is a design question, not a technical one.
3. **Performance.** One WebGL context per zone, disposed on exit; the black-hole shader is already the heaviest piece (measured 6–15 ms per frame on an integrated AMD GPU at medium quality).
4. **Offline requirement.** An encyclopedia and real-data zones (ephemerides, textures, catalogues) must ship inside the bundle or be cached; real datasets raise licence questions. Nothing may be fetched at run time (decision: no backend).
5. **Persistence.** Progress data needs a versioned schema and a reset/export path from day one, or later migrations will lose user progress.
6. **Educational claims.** "Explain at three levels" means three sets of reviewed text per topic; unreviewed text is where factual errors enter.

## 5. Decision needed from you

Which order do you want?

- **A (recommended, matches the master prompt and your latest request):** finish THE SINGULARITY as a standalone observatory (Milestones 04–09: annotations/overlays, disk physics, Kerr, experiments, cinematic, release). Only then extract the zone shell and decide on the umbrella.
- **B:** pause the black hole now and build the umbrella shell first (Observatory hub, Cosmic Map, Solar System, Gravity Lab), with THE SINGULARITY as the first expansion — as the COSMOS text proposes.
- **C:** keep THE SINGULARITY as the product and add the extra labs later as "experiments" inside it.

Until you choose, nothing outside the black-hole project is built, and the repository layout stays as it is.

## 6. What was built (2026-12-22)

| Proposal | Built | Not built |
|---|---|---|
| Observatory hub and Cosmic Map | Title screen, main menu, star chart with travel | A walkable or 3-D hub |
| Six zones | **THE SINGULARITY** (the existing observatory), **Sol System** | Stellar Nursery, Galactic Frontiers, Cosmic Origin, Worlds Unknown (shown as unresolved signals) |
| Labs | **Gravity Lab** (Newtonian N-body); the black-hole experiments and flight were already there | Orbital, stellar, galaxy and cosmology labs |
| Missions, discovery, XP, achievements | 14 objectives, XP, ranks, 21 codex entries | Daily or story missions |
| Encyclopedia with three explanation levels | Codex: Cadet, Navigator, Astrophysicist | External review of the text |
| IndexedDB persistence | Versioned save, export, reset | Sync between devices (there is no server) |
| React Three Fiber, Drei, Leva, Framer Motion | Not installed: not needed yet (P-32) | |
| Green, cyan and blue accents | Refused by you (D-23): warm black, ivory, amber | |

The interface colours and the name in §2 are settled by D-21 and D-23; the order question in §5 by D-22.
