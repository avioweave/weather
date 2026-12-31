# AvioWeave Weather

<img src="icon.svg" width="72" height="72" alt="icon" align="right">


An in-world weather system: what you see, what you hear on the radio, and what it does to flight.

Part of the [AvioWeave](https://github.com/avioweave) family, but **genuinely standalone**: the
only runtime dependency is `three` (a peer dependency), not any other AvioWeave package. See
Getting Started below for a zero-other-AvioWeave-packages example.

[**Live demo**](https://avioweave.github.io/weather/) — drag to orbit, right-drag to pan, scroll to zoom.

## Getting Started

Install `three` (this package only peer-depends on it — nothing else from AvioWeave is required):

```sh
npm install @lewismoten/avioweave-weather three
```

The quickest path is the one-call convenience API, `createWeatherSystem()` — it builds the sky
dome, ground, and both cloud layers and groups them under one `THREE.Group` for you:

```js
import * as THREE from 'three';
import { createWeatherSystem } from '@lewismoten/avioweave-weather';

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 1, 30000);
camera.position.set(0, 400, 3000);

const weather = createWeatherSystem({ hour: 14, seed: 7, cumulusDensity: 0.5, stratusDensity: 0.3 });
scene.add(weather.group);

// Later: change time of day / density, or match your own world scale (defaults are metre-ish units).
weather.set({ hour: 19 });
```

That's it — no terrain, camera rig, or other AvioWeave package required. `weather.set({...})`
reruns the sky/cloud update; `weather.tick(elapsedMs)` animates the stratus shader each frame;
`weather.dispose()` frees the geometry/materials.

### Config options instead of hardcoded assumptions

Every number that used to only make sense for one specific scene is now a constructor option with
a sane generic default:

| Option | Default | What it controls |
| --- | --- | --- |
| `bounds` | `6000` | world-unit half-extent clouds scatter across — shrink for a small scene, grow for a big one |
| `skyRadius` | `12000` | sky dome sphere radius, independent of your camera's far plane |
| `groundSize` / `groundColor` | `24000` / auto (time-of-day tinted) | ground plane size/colour; pass a fixed `groundColor` to opt out of the live sky-driven tint |
| `cumulusTypeOverrides` / `stratusTypeOverrides` | none (built-in catalog) | override altitude range, cluster counts/sizes, colours per cloud type — see `mergeCloudType()` |

### Using the lower-level library directly

If you want to assemble the pieces yourself instead of `createWeatherSystem()` (e.g. to only use
the sky, or to add your own cloud layer lifecycle):

```js
import { buildCumulusLayerData, buildCumulusMesh, buildStratusLayerData, buildStratusMesh,
         buildSkyDome, updateSkyDome, buildGround, groundColorForSky, skyForHour } from '@lewismoten/avioweave-weather';

const cumulusData = buildCumulusLayerData({ seed: 7, density: 0.5, bounds: 6000 }); // 0..1 density, any world scale
scene.add(buildCumulusMesh(cumulusData));

const stratusData = buildStratusLayerData({ seed: 7, density: 0.3, bounds: 6000 });
scene.add(buildStratusMesh(stratusData));

const sky = skyForHour(14); // 0..24, wraps
scene.add(buildSkyDome(sky, 12000));
scene.add(buildGround(24000, 0x3f5a3a));
```

See [`docs/demo.js`](docs/demo.js) for a complete scene (lighting, fog, UI wiring, resize, the new
bounds slider and radio-report panel) and [`docs/CREDITS.md`](docs/CREDITS.md) for what's vendored
vs. generated.

TypeScript types are published in [`src/index.d.ts`](src/index.d.ts) (hand-written — the package
itself ships as plain JS/ESM, no build step).

## v1 scope

Scoped down from the full Vision below to one demonstrable slice:

- Procedural layered clouds by type and altitude: **cumulus** (lower, puffy — real instanced three.js
  geometry, not sprites) and **stratus** (higher, flat hazy sheet — a hand-written GLSL noise shader,
  not a static texture), clearly distinct from each other and from one another's altitude band.
- A simple ground/horizon plane under a gradient sky dome.
- A basic time-of-day/sky colour system (sun elevation/azimuth, sky gradient, fog and sun glow all
  driven by one `skyForHour(hour)` function).
- A simple UI (sliders, checkboxes, hour presets, seed) to switch cloud density/type live and see it
  change in the 3D view immediately.

## v1.1: portability + radio weather reports

Once the content above was working, this pass made it genuinely drop-in for *any* three.js
project (not just this org's own demo) and built out one of the originally out-of-scope items:

- **Config options, not hardcoded assumptions:** `bounds`, `skyRadius`, `groundSize`/`groundColor`,
  and per-cloud-type `typeOverrides` (altitude range, cluster counts, colours) replace what used to
  be fixed numbers tuned to one scene.
- **`createWeatherSystem()`** — a single-call convenience API (see Getting Started) that needs
  nothing but this package + `three`.
- **Radio weather-report text generation** (`buildWeatherReport()`): an AWOS/ATIS-style automated
  report — station ID, wind, visibility, cloud layers (METAR-style FEW/SCT/BKN/OVC coded from the
  same cloud density/altitude the sky uses), temperature/dewpoint/altimeter (accepted as inputs —
  this package doesn't simulate atmospheric physics), flight category (VFR/MVFR/IFR/LIFR), plus a
  phonetic `spoken` script ready for a TTS layer. Wiring that TTS layer up to radio-chatter's voice
  pipeline is still future work (see Vision below).
- **`.d.ts` types** (`src/index.d.ts`) for every export.

**Still out of scope** (see Vision below for the full plan): map overlay rendering (depends on
Trace's data model) and flight-performance effects (needs real aerodynamics sourcing before any
numbers go in, per the note below) — these remain open for a future pass.

## Vision
- **Clouds, drawn by type and altitude, not just a sky texture:** cumulus, stratus, low valley/mountain fog that
  sits on ridgelines (as seen around Front Royal's mountains), layered rather than one flat cloud deck.
- **Map rendering:** a weather overlay for [Trace](https://github.com/avioweave/trace)-style maps and for Sim's
  own map view, driven by the same data the sky uses.
- **Radio broadcast:** AWOS/ASOS-style automated weather reports the player can tune in, generated from the same
  simulated conditions (reuses voice/audio work from [radio-chatter](https://github.com/avioweave/radio-chatter)).
  The text-generation half of this now ships as `buildWeatherReport()` (see v1.1 above); hooking it up to an
  actual synthesized voice is the remaining step.
- **Flight effects:** thermals and ridge lift/sink for gliders and paragliders near mountains and water, wind
  shear and gusts for powered aircraft, density altitude effects. Needs real aerodynamics research, not
  guesswork — this is a 'use your judgment but check sources' area, flagged for care before release.
