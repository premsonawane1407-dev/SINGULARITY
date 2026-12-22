# THE SINGULARITY

An interactive black hole observatory that runs entirely in your browser: no server, no accounts, no downloads
beyond the page itself. Every pixel is computed on your GPU by tracing the path of light through the curved
spacetime of a Schwarzschild or Kerr black hole, so the lensing, the shadow, the photon ring, the Doppler-shifted
accretion disk and the sky bent around the hole are results of the equations rather than pictures.

- **Observatory:** orbit, zoom and pan; mass from 3 M☉ to 6.6·10¹⁰ M☉; spin from −0.998 to +0.998; disk models
  and colour schemes; time controls; share links; image export; overlays for the photon sphere, ISCO and shadow.
- **Experiments:** launch light, probes and stars next to the hole and watch them bent, captured, escaping or torn
  apart (full geodesic model and a simplified model, side by side).
- **Fly:** pilot a shuttle at relativistic speed, from the cockpit or from behind it (V), with five missions and a
  scripted descent. The picture is the one a moving observer would see: aberration, Doppler shift and all.
- **Physics:** a panel that says what is computed, how it was checked and how accurate it is.

## Run it

Requires a current desktop browser with **WebGL 2** and hardware acceleration (tested in Edge and Chrome; see
`docs/TESTING.md` for what has and has not been tried). A discrete or recent integrated GPU is recommended; the first
load compiles a large shader and can take from a few seconds to about half a minute depending on the GPU and driver
(later loads are faster).

```powershell
npm install
npm run dev        # development server on http://127.0.0.1:5173
npm run build      # type-check and production build into dist/
npm run preview    # serve the production build on http://127.0.0.1:4173
npm test           # unit tests (physics and maths)
npm run test:e2e   # browser tests (use the installed Edge; PW_CHANNEL=chrome for Chrome)
npm run test:release   # builds, then checks the published files: sub-path hosting and offline start
npm run check:bundle   # size budget of dist/
```

`dist/` is a static site with relative paths: host it on GitHub Pages or any static host, below any sub-path. It has to
be served over HTTPS (or from `localhost`), not opened as a file. After one visit it also starts without a network.

`.github/workflows/pages.yml` tests and builds every push; pushes to `main` are published to GitHub Pages once Pages is
switched on (repository Settings → Pages → Source: **GitHub Actions**), and tags named `v*` get a release with the
built site as a zip.

## On slower machines and phones

The renderer lowers its own pixel count when frames get slow and restores it when the GPU keeps up (Settings →
Adaptive resolution; the physics is the same, the picture is softer). Touch screens start on the Low preset.
Phones are checked only in the browser's phone emulation, not on real devices.

## Controls

| Where | Keys |
|---|---|
| Observatory | drag to orbit, scroll or pinch to zoom, right-drag or two fingers to pan, arrows orbit, + / − zoom, Space pause, R reset view, A auto-orbit, L lensing, O overlays, 1–6 view presets, H hide the interface |
| Modes | E experiments, F fly, P physics, Esc back |
| Fly | W S A D thrust, Space / C up and down, Shift boost, X brake, Q E roll, mouse look, T face the hole, G face the velocity, V cockpit / chase view, P pause, M sound, I hint, Esc end the flight. On a touch screen: drag to look; on-screen buttons to thrust, brake and face the hole or your velocity; the top buttons pause, mute and change view |

## How accurate is it?

The honest short version (the full version, with the test that backs each line, is in `docs/PHYSICS_SPECIFICATION.md`
and `docs/TESTING.md`):

- Light follows null geodesics of the Kerr metric, integrated per pixel on the GPU in single precision. The GPU
  result is checked against an independent double-precision integrator on the CPU; the shadow against the closed
  Bardeen curve; the disk's frequency shift and flux against closed forms.
- The disk is a thin, flat, Novikov–Thorne-style model. Its colours and turbulence are artistic; its brightness is
  not a calibrated spectrum. The sky is procedural, not a measured star map.
- Fly mode: the pilot's view uses the exact Lorentz boost for the direction of every ray and the exact frequency
  shift of the disk; the brightening of the sky at high speed is a visual approximation. Nothing is drawn from
  inside the horizon. The shuttle is drawn over the picture and is not itself lensed.
- Only the physics is claimed to be validated; "partly validated" is what the badge in the interface says, and
  `docs/TASKS.md` lists every known limitation.

## Project layout

```
src/physics        pure TypeScript: metrics, geodesics, disks, particles, the moving observer (no DOM, no GPU)
src/rendering      shaders, materials, post-processing, the 3D ship overlay
src/simulation     controllers that join physics, rendering and the stores
src/components     the interface (React)
src/game           missions and the scripted descent
tests/e2e          browser tests (Playwright)
tests/release      tests of the production build
public             offline service worker, install manifest, icon
docs               specification, architecture, decisions, tasks, testing, development log
```

## Credits and licence

Third-party packages are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md); the application contains no
external assets. The physics follows the published literature cited in `docs/PHYSICS_SPECIFICATION.md`.

**Licence:** not chosen yet. Until the owner adds a licence file, all rights are reserved.
