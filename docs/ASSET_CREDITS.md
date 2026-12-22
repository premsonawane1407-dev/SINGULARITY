# Asset Credits and Licences

_Updated 2026-12-22. Principle: nothing third-party is shipped unless its licence is verified and recorded here._

## 1. What the shipped application contains

| Item | Source | Licence / status |
|---|---|---|
| Application code, shaders, UI icons (inline SVG), logo mark, install icon (`public/icon.svg`), CSS | written for this project | project's own |
| Procedural starfield, galactic band, nebulae | generated in the shader from noise functions | project's own; no textures, no star catalogue |
| Fonts | system font stack (`Segoe UI Variable`, `system-ui`, …) | nothing bundled or downloaded |
| Images, audio, 3-D models, videos | **none** | — |
| Network requests at run time | **none** (the bundle contains only XML-namespace and React error-documentation strings) | works offline |

## 2. Runtime libraries (bundled into the app)

| Library | Version | Licence |
|---|---|---|
| three | 0.187.0 | MIT |
| react, react-dom | 19.3.1 | MIT |
| zustand | 5.1.0 | MIT |

## 3. Development tooling (not shipped)

Vite, `@vitejs/plugin-react`, Vitest (MIT); TypeScript, Playwright (Apache-2.0); `@types/*` (MIT); transitive tooling in MIT, ISC, BSD-3-Clause and **MPL-2.0** (`lightningcss`, build-time only). Full scan of `package-lock.json`: 105 packages, none unlicensed. See `PROJECT_ARCHITECTURE.md` §4.

## 4. Reference material (studied, **not** used as assets)

| Item | Use | Licence / status |
|---|---|---|
| `ref/1.webp … 6.jpg` (supplied by the project owner) | private visual direction only; kept in `ref/`, never copied to `public/` or the build | **provenance and licence unknown** (question Q-02). Do not publish them. |
| Other black-hole simulators and papers listed in `REFERENCE_STUDY.md` | ideas, equations and warnings only | **No code or images copied.** Where a project has no licence (e.g. the similarly named "Singularity" repository) nothing was taken at all; MIT/BSD code (e.g. Gargantua, Bruneton's shader) was read, not reused. |
| Equations and constants | standard physics literature (see `PHYSICS_SPECIFICATION.md` §10 and `REFERENCE_STUDY.md` §6), implemented from scratch and unit-tested | formulas are not copyrightable; sources are cited with Verified / Cited status |

## 5. Rules going forward

1. A new asset or dependency is added here **in the same change** that introduces it.
2. Paid assets, paid APIs and anything that needs the network at run time are excluded by decision D-12.
3. If recorded audio is ever used (Milestone 08, question Q-05) each file needs a verified licence; the default recommendation is procedural Web Audio synthesis with no assets.
