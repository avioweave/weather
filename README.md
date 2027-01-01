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
npm install @avioweave/weather three
```

The quickest path is the one-call convenience API, `createWeatherSystem()` — it builds the sky
dome, ground, both cloud layers, a rain/snow particle emitter and (by default) a sun + ambient
light, groups the renderables under one `THREE.Group`, and returns a controller:

```js
import * as THREE from 'three';
import { createWeatherSystem } from '@avioweave/weather';

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 1, 30000);
camera.position.set(0, 400, 3000);

const weather = createWeatherSystem({
  hour: 14, seed: 7, cumulusDensity: 0.5, stratusDensity: 0.3,
  precipType: 'rain', precipIntensity: 0.4,            // 'none' | 'rain' | 'snow', 0..1
  windSpeedKt: 12, windHeadingDeg: 270, windGustKt: 5,  // knots, degrees FROM (aviation convention)
  visibilitySm: 6,                                     // statute miles
});
scene.add(weather.group);

function frame(elapsedMs) {
  weather.tick(elapsedMs, camera); // drifts clouds + rain/snow with wind, animates the stratus shader
  // Apply the fog descriptor yourself (keeps this package DOM/renderer-agnostic):
  const fog = weather.fog();
  scene.fog = new THREE.Fog(new THREE.Color(...fog.color), fog.near, fog.far);
  renderer.render(scene, camera);
}

// Later: change conditions live, or match your own world scale (defaults are metre-ish units).
weather.set({ hour: 19, precipType: 'snow', windSpeedKt: 25 });
```

That's it — no terrain, camera rig, or other AvioWeave package required. `weather.set({...})`
reruns the sky/cloud/precip update; `weather.tick(elapsedMs, camera?)` advances the stratus shader,
wind-driven cloud drift and precipitation fall each frame (pass `camera` to re-center
precipitation on the viewer); `weather.fog()`/`weather.wind()` return plain descriptors to apply or
read as you like; `weather.dispose()` frees the geometry/materials.

### Config options instead of hardcoded assumptions

Every number that used to only make sense for one specific scene is now a constructor option with
a sane generic default:

| Option | Default | What it controls |
| --- | --- | --- |
| `bounds` | `6000` | world-unit half-extent clouds scatter across — shrink for a small scene, grow for a big one |
| `skyRadius` | `12000` | sky dome sphere radius, independent of your camera's far plane |
| `groundSize` / `groundColor` | `24000` / auto (time-of-day tinted) | ground plane size/colour; pass a fixed `groundColor` to opt out of the live sky-driven tint |
| `cumulusTypeOverrides` / `stratusTypeOverrides` | none (built-in catalog) | override altitude range, cluster counts/sizes, colours per cloud type — see `mergeCloudType()` |
| `lights` | `true` | manage a sun `DirectionalLight` + `AmbientLight` for you, kept in sync with time of day; `false` to light the scene yourself |
| `precipType` / `precipIntensity` | `'none'` / `0` | `'none' \| 'rain' \| 'snow'`, intensity 0..1 |
| `windSpeedKt` / `windHeadingDeg` / `windGustKt` | `0` / `270` / `0` | knots, degrees the wind blows FROM, gust knots — drives cloud drift + precipitation lean |
| `visibilitySm` | `10` | statute miles; read back via `weather.fog()` as a near/far + density descriptor |

### Using the lower-level library directly

If you want to assemble the pieces yourself instead of `createWeatherSystem()` (e.g. to only use
the sky, or to add your own cloud layer lifecycle):

```js
import { buildCumulusLayerData, buildCumulusMesh, buildStratusLayerData, buildStratusMesh,
         buildSkyDome, updateSkyDome, buildGround, groundColorForSky, skyForHour,
         createPrecipitation, createWind, fogForSky, createSkyLights, applySkyLighting } from '@avioweave/weather';

const cumulusData = buildCumulusLayerData({ seed: 7, density: 0.5, bounds: 6000 }); // 0..1 density, any world scale
scene.add(buildCumulusMesh(cumulusData));

const stratusData = buildStratusLayerData({ seed: 7, density: 0.3, bounds: 6000 });
scene.add(buildStratusMesh(stratusData));

const sky = skyForHour(14); // 0..24, wraps
scene.add(buildSkyDome(sky, 12000));
scene.add(buildGround(24000, 0x3f5a3a));

const { sunLight, ambientLight } = createSkyLights();
scene.add(sunLight, ambientLight);
applySkyLighting(sky, { sunLight, ambientLight });

const precip = createPrecipitation({ bounds: 6000, height: 2500 });
scene.add(precip.group);
precip.setType('rain'); precip.setIntensity(0.5);

const wind = createWind({ speedKt: 12, headingDeg: 270 });
function frame(dt) {
  const w = wind.update(dt);
  precip.setWind(w.x, w.z);
  precip.update(dt);
  const fog = fogForSky(sky, 6); // 6 statute miles
  scene.fog = new THREE.Fog(new THREE.Color(...fog.color), fog.near, fog.far);
}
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

## v1.2: precipitation, wind-driven drift, visibility fog, day/night lighting

This pass turned several previously-static pieces into real, physically-motivated effects:

- **Rain and snow** (`createPrecipitation()`): real GPU particle systems (`THREE.Points`), not a
  shader trick on the sky dome — elongated streak sprites for rain (fast fall), soft round flakes
  for snow (slower fall, side-to-side sway), both drawn from canvas textures generated at runtime
  (no image downloads). Intensity (0..1) scales particle count, opacity and size.
- **Wind** (`createWind()`, `windVector()`, `metarWind()`): a small deterministic gust envelope on
  top of a steady speed/heading (aviation convention — degrees the wind blows FROM), driving both
  the cloud layer's drift (`createWeatherSystem()`'s `tick()` translates the whole cloud group
  downwind) and precipitation's horizontal lean. Formats as a METAR wind group for the radio report.
- **Visibility / fog** (`visibilityToFogDensity()`, `visibilityToFogRange()`, `fogForSky()`): turns
  a METAR-style prevailing visibility (statute miles) into both a `THREE.FogExp2` density and a
  `THREE.Fog` linear near/far, blending the fog colour toward a neutral haze grey as visibility
  drops. Deliberately returns plain numbers/arrays (no `THREE.Color`) so this stays a three.js-free,
  node-testable module; build the actual `THREE.Color` in your own render code, same as every other
  colour in this package.
- **Day/night lighting integration** (`createSkyLights()`, `applySkyLighting()`): wires
  `skyForHour()`'s sun colour/intensity and ambient level directly onto real
  `THREE.DirectionalLight`/`THREE.AmbientLight` objects. `createWeatherSystem()` now creates and
  manages these by default (`lights: false` to opt out and light the scene yourself).
- `createWeatherSystem()` gained `precipType`/`precipIntensity`, `windSpeedKt`/`windHeadingDeg`/
  `windGustKt`, `visibilitySm` and `lights` options, plus `wind()`/`fog()` accessors and a
  wind/precipitation-aware `tick(elapsedMs, camera?)`.
- 17 new unit tests (39 total) covering wind vectors/METAR formatting, fog density and near/far
  ranges vs. visibility, particle fall/recycle/wind-drift behaviour, and the new
  `createWeatherSystem()` wiring (lights on/off, wind-driven cloud drift measured over simulated
  time). Live demo re-verified headless (Playwright, 6 shots + a cumulus-vs-stratus distinctness
  check, 0 console errors) with new precipitation/wind/visibility controls and a real social-preview
  image generated from an actual render (`scripts/social-preview.mjs`).

**Still out of scope**: map overlay rendering and flight-performance effects (thermals/ridge lift,
wind shear/gusts beyond the cosmetic gust wobble above, density altitude) — see Vision below.

## v1.3: storm variety, seasonal transitions, radio-report accuracy (audit pass)

An audit of v1/v1.1/v1.2 against genuine gaps (see `AUDIT.md` for the full methodology and honest
scope notes) found and fixed real, narrowly-scoped issues rather than cosmetic polish:

- **Storm/severe-weather variety**: a third cloud type, **cumulonimbus** (`CLOUD_TYPES.cumulonimbus`),
  joins cumulus/stratus — taller (towers to 3,200m AGL vs. cumulus's 1,400m), fewer but much bigger,
  darker storm-grey clusters, reusing the same instanced-puff mesh builder (`buildCumulusLayerData({
  type: 'cumulonimbus' })` / `buildCumulonimbusLayerData()`). A new **lightning** module
  (`createLightning()`) drives a deterministic, intensity-scaled flash timer (pure data, no three.js
  import, same division of labour as `fogForSky()`) that `createWeatherSystem()` wires into a brief
  ambient/sun-light brighten each strike via the new `cumulonimbusDensity`/`lightningIntensity`
  options. The demo ships a **Thunderstorm preset** (storm cell + heavy wind-driven rain + reduced
  visibility + active lightning).
- **Radio-report accuracy vs. actual simulated conditions**: `buildWeatherReport()` previously never
  mentioned precipitation at all — the demo could show heavy rain falling on screen while the radio
  report said nothing about it. It now takes the same `precipType`/`precipIntensity` the particle
  system uses and codes a real METAR-style present-weather group (`-RA`/`RA`/`+RA`,
  `-SN`/`SN`/`+SN`). A `cumulonimbus` layer (or an explicit `thunderstorm: true`) codes `TS`
  present weather (e.g. `TSRA`) and forces the flight category to at least IFR, matching real
  AWOS/METAR convention that convective activity downgrades the category regardless of ceiling/
  visibility.
- **Seasonal transitions**: `skyForHour(hour, { dayOfYear })` and the new `seasonForDayOfYear()`
  add an opt-in, deliberately simple sinusoidal day-length model (day 172 ≈ summer solstice/longest
  day, day 355 ≈ winter solstice/shortest day, ~day 81/266 ≈ the equinoxes at the original fixed
  6:00/18:00 day length) — shifting sunrise/sunset so "winter" and "summer" presets actually look
  and feel different (shorter/longer days, lower/higher sun at the same clock hour) without
  pretending to be real lat/lon solar geometry. Omitting `dayOfYear` (the default) reproduces the
  original fixed-6/18 behaviour bit-for-bit, so every pre-existing caller is unaffected.
  `buildWeatherReport({ dayOfYear })` also drives a simple seasonal default temperature/dewpoint
  (explicit `temperatureC`/`dewpointC` always win). The demo gained a Season day-of-year slider plus
  Spring/Summer/Fall/Winter preset buttons.
- Demo coverage: `docs/` now exercises every new control (cumulonimbus layer, lightning, season
  slider/presets, the Thunderstorm preset) and `test/browser-demo.mjs` captures dedicated
  screenshots proving the storm cell renders as a visibly distinct dark cluster and that a winter
  vs. summer dawn at the same clock hour actually differs (see `docs/screenshots/`). 13 new unit
  tests (52 total) cover the catalog/build changes, the present-weather/thunderstorm report coding,
  the seasonal sky model (including the exact-backward-compatibility guarantee above), and the
  lightning flash timer.

**Still out of scope, honestly** (see `AUDIT.md` for the full list and why): true lat/lon/date solar
geometry (this is a sinusoidal approximation, not astronomy); seasonal *visual* transitions beyond
day length (no snow-covered ground, bare trees, or autumn foliage — there's no vegetation/terrain
system in this package to retint); hail/tornado/severe-wind-shear weather types beyond the
thunderstorm cell above; precipitation-driven visibility reduction (the demo's `visibility` slider
is still independent of `precipIntensity` — a consumer can set any combination, including physically
inconsistent ones, same as v1.2); and the still-pending map overlay/flight-performance items above.

## Vision
- **Clouds, drawn by type and altitude, not just a sky texture:** cumulus and stratus now ship (see v1 above);
  low valley/mountain fog that sits on ridgelines (as seen around Front Royal's mountains) is still open.
- **Map rendering:** a weather overlay for [Trace](https://github.com/avioweave/trace)-style maps and for Sim's
  own map view, driven by the same data the sky uses.
- **Radio broadcast:** AWOS/ASOS-style automated weather reports the player can tune in, generated from the same
  simulated conditions (reuses voice/audio work from [radio-chatter](https://github.com/avioweave/radio-chatter)).
  The text-generation half of this now ships as `buildWeatherReport()` (see v1.1 above, now wind/visibility-aware
  per v1.2); hooking it up to an actual synthesized voice is the remaining step.
- **Flight effects:** thermals and ridge lift/sink for gliders and paragliders near mountains and water, and
  density altitude effects remain open — needs real aerodynamics research, not guesswork, before any numbers ship.
  Wind shear/gusts has a first cosmetic pass (`createWind()`'s gust wobble, v1.2 above) but no actual effect on
  flight performance yet.
