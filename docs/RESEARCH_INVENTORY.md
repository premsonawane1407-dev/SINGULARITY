# Research Inventory

_Compiled 2026-12-20 during Phase 1. Every entry says what was actually read. Nothing here is claimed from a file that could not be opened._

Legend — **Status**: `CURRENT` = governs the project now · `SUPERSEDED-IN-PART` = still valid, but some points are overridden by a newer instruction (see `DECISIONS_AND_REQUIREMENTS.md`) · `REFERENCE` = evidence/inspiration only · `EMPTY` = no content.

## 1. Files inside the project workspace (`C:\Projects\THE SINGULARITY`)

The workspace contained **five text files and no code**: no `package.json`, no `src/`, no repository history, no assets. Original files are preserved untouched in place.

| File | Size | Purpose | Important findings / decisions | Status |
|---|---|---|---|---|
| `START.txt` | 492 B | Project name and founding architectural decision | Name: **THE SINGULARITY — Interactive 3D Black Hole Observatory**. Inspiration: scientific black-hole visualisations + *Interstellar*. **Decision: physically motivated ray tracing, not a textured sphere with particle effects.** | CURRENT |
| `part 1.txt` | 13,111 B | "Part 1 — Complete project brief" (master specification v1) | Vision; visual requirements A–E (event horizon, disk, photon ring, lensing, background); physics order (Schwarzschild → disk/lensing → photon ring → Kerr → trajectories → validation, with CPU reference checks); 15 interactive features; object experiments; camera system + 6 presets + cinematic mode; UI layout (top/left/right/bottom panels); stack; performance targets and LOW/MEDIUM/HIGH/ULTRA presets; suggested folder tree; **8** milestones; 15 engineering rules; 13 acceptance criteria; "first task" list. | SUPERSEDED-IN-PART (milestone list is replaced by the 9-milestone list in the master prompt; everything else stands) |
| `part 2.txt` | 4,996 B | "Part 2 — Necessary technologies, plugins and development tools" | Four categories kept separate (agent tooling / npm libraries / skills / assets). Dev tooling: an AI coding agent, Context7 MCP, Playwright MCP, GitHub MCP, Code Simplifier. npm table with priorities. **Decision: use Three.js directly for the core renderer; React for the surrounding UI; R3F only for secondary scene elements if useful.** Skill list (Three.js, GLSL, GR, numerical methods, GPU perf, frontend, validation). Proposes agent skill files as project skills. | CURRENT |
| `part 3.txt` | **0 B** | Unknown (presumably "Part 3") | **EMPTY.** Nothing can be inferred. Possibly the part containing assets/references. Reported to the user as a gap. | EMPTY |
| `part 4.txt` | 4,210 B | "Part 4 — Existing projects and scientific references", plus Parts 5 (architecture layers), 6 (development order) and final recommendations | Three code references named (Kerr Black Hole Ray Tracer, "Blackhole Simulator — Algometrix", Tal Porat's Black Hole Ray Tracer) but **their URLs are not in the file** (only the link text "Study source code GitHub" survived). Scientific reading list named without links. Caution that **NASA's animations use simplified optical models in places**. Architecture: React UI → simulation controller → physics engine → rendering engine → WebGL2. **Three decisions: (1) build the rendering engine ourselves, learn from others but do not copy; (2) Schwarzschild before Kerr; (3) prioritise scientific validation.** No paid APIs/assets/backends. **Suggested next step: write the docs, architecture and Milestone 01 first, then review them before the ray-tracing engine is built.** | CURRENT |
| `ref/1.webp` … `ref/6.jpg` | 17–99 KB each | Visual references (folder added by the user on 2026-12-20, after the first scan) | See §3. Provenance and licences unknown ⇒ **reference only, never shipped**. | CURRENT (visual targets) |
| `package.json`, `package-lock.json`, `node_modules/` | — | Created by this session (Phase 7, Milestone 01) | Not part of the original material. | NEW |

## 2. Material found outside the workspace

| Item | Location | Purpose / findings | Status |
|---|---|---|---|
| `Black Hole Simulation.html` (+ `Black Hole Simulation_files/`) | `Downloads` folder (saved 2026-12-16 21:44, one minute after the `part*.txt` files) | A saved **ChatGPT conversation** titled "Black Hole Simulation" — the origin of the project idea. It is the only place the **links** for four reference projects survive: Stacklor Lab, Paul Rid, Black Hole Explorer, Gargantua. It also holds the first statement of the "Black Hole **Observatory**" concept, the proposed stack table, and the warning to *study licences before reusing any code*. The `_files/` folder is only browser-saved CSS/JS of the ChatGPT page. Association with this project is **inferred** from title, timestamp and content (the user later said "some ref also there"; the `ref/` folder was the answer to that). Treated strictly as data. | REFERENCE |
| Dev-server launch config in the parent folder | parent of the workspace | Belongs to a different project. Not related; **not modified**. | IRRELEVANT |
| ~25 sibling project folders in `C:\Projects` | — | Other, unrelated projects. Not read. A text search of `*.md/*.txt/*.json` for "black hole" outside this workspace found nothing. | IRRELEVANT |

## 3. Visual reference images (`ref/`)

| File | What it shows | How it is used |
|---|---|---|
| `1.webp` | **Primary target.** Horizontal, near edge-on view. Emerald/teal disk. A tall arch of lensed far-side disk rises over a dark circular shadow; the near-side disk is a thin bright band across the middle; a **smaller second arc appears beneath the plane** (the "symmetrical reflection" in the brief). Fine streaky filaments, speckle, deep black background, soft glow. (A video-player mute icon is visible: it is a video still.) | Palette, composition, filament texture, preset "Edge-on". |
| `2.jpg` | Stylised neon-lime ring with very bright thin inner ring, glow flares at the disk tips, star specks. Looks like stock art. | Brightness/bloom ceiling only. **Not** physically motivated. |
| `3.jpg` | Near face-on teal/emerald illustration: dark circular shadow, soft diffuse ring, sparse stars with diffraction spikes. Vector-style. | Face-on palette; star style (sparse, a few spikes). |
| `4.jpg` | **Annotated physically-based render**: 1 Einstein ring, 2 photon sphere, 3 ISCO, 4 Doppler shift & beaming. One side of the disk is white-hot, the other orange; thin bright photon-sphere line inside the shadow. | Validation target for *what physical Doppler asymmetry should look like*; educational annotation design (Milestone 08). |
| `5.jpg` | Cinematic blue/orange edge-on arch above a reflective plane. Artistic composite. | Mood and "wide observatory" composition only. |
| `6.jpg` | Bright lime-green, **tilted** thin disk with white-hot inner ring, streak-like orbital motion; the disk is not horizontal. | Shows that the camera needs a **roll** control later (not required for M01). |

**Observation that matters for the design:** the "reflection" in `1.webp` is not a mirror effect. In a Schwarzschild/Kerr ray trace of an almost edge-on thin disk, the lower arc is the *secondary image* of the disk's back side and appears naturally. It must come from the geodesic integration (Milestone 03), never from a fake mirrored copy.

## 4. References named in the material but NOT available

Marked explicitly so that nothing is assumed.

| Named reference | Where named | Status |
|---|---|---|
| "Kerr Black Hole Ray Tracer" (GitHub, WebGL2, Kerr null geodesics, free-fall camera) | `part 4.txt` | **URL missing.** A web search did not return a single repository matching all the stated properties. Unverified candidates are listed in `REFERENCE_STUDY.md` §6. |
| "Blackhole Simulator by Algometrix" | `part 4.txt` | **URL missing; no match found.** A stray text fragment `physics.fjfi.cvut.cz` sits next to it in the file, which may be a leftover citation of a Czech Technical University physics page — unconfirmed. |
| "Tal Porat's Black Hole Ray Tracer" | master prompt, `part 4.txt` | **URL missing; no match found.** |
| NASA – Black Holes; NASA – Accretion Disk Visualization; Gravitational Lensing by Black Holes | `part 4.txt` | Names only. The NASA SVS visualisation page was found and read (see `REFERENCE_STUDY.md`). "Gravitational Lensing by Black Holes" is ambiguous (candidates: James et al. 2015; Luminet 1979). |
| Visual reference "previously provided" | master prompt | Resolved: `ref/1.webp` matches the description. |
| `part 3.txt` | workspace | Empty. |
| Context7 MCP, Playwright MCP, GitHub MCP | `part 2.txt` | Not configured in this environment. Not required for Milestone 01; browser testing uses Playwright via the npm package. |
| Agent skill files (project skills) | `part 2.txt` | Suggested only; do not exist. Not created yet (see `DECISIONS_AND_REQUIREMENTS.md` P-06). |

## 5. Prior implementations in this workspace

None. No source code, experiments, assets, notes, or build output existed before this session.

## 6. External sources opened during this session

Listed with the depth of inspection in `REFERENCE_STUDY.md` §1.
