# AvioWeave Weather

<img src="icon.svg" width="72" height="72" alt="icon" align="right">


An in-world weather system: what you see, what you hear on the radio, and what it does to flight.

Part of the [AvioWeave](https://github.com/avioweave) family.

[**Live demo**](https://avioweave.github.io/weather/) — drag to orbit, right-drag to pan, scroll to zoom.

## v1 scope (this pass)

Scoped down from the full Vision below to one demonstrable slice:

- Procedural layered clouds by type and altitude: **cumulus** (lower, puffy — real instanced three.js
  geometry, not sprites) and **stratus** (higher, flat hazy sheet — a hand-written GLSL noise shader,
  not a static texture), clearly distinct from each other and from one another's altitude band.
- A simple ground/horizon plane under a gradient sky dome.
- A basic time-of-day/sky colour system (sun elevation/azimuth, sky gradient, fog and sun glow all
  driven by one `skyForHour(hour)` function).
- A simple UI (sliders, checkboxes, hour presets, seed) to switch cloud density/type live and see it
  change in the 3D view immediately.

**Explicitly out of scope for v1** (see Vision below for the full plan): map overlay rendering, radio
broadcast, and flight effects. These need their own passes — map overlay depends on Trace's data model,
radio broadcast reuses radio-chatter's voice pipeline, and flight effects need real aerodynamics sourcing
before any numbers go in, per the note below.

### Using the library

```js
import { buildCumulusLayerData, buildCumulusMesh, buildStratusLayerData, buildStratusMesh,
         buildSkyDome, updateSkyDome, buildGround, skyForHour } from '@lewismoten/avioweave-weather';

const cumulusData = buildCumulusLayerData({ seed: 7, density: 0.5 }); // 0..1
scene.add(buildCumulusMesh(cumulusData));

const stratusData = buildStratusLayerData({ seed: 7, density: 0.3 });
scene.add(buildStratusMesh(stratusData));

const sky = skyForHour(14); // 0..24, wraps
scene.add(buildSkyDome(sky));
scene.add(buildGround());
```

See [`docs/demo.js`](docs/demo.js) for a complete scene (lighting, fog, UI wiring, resize) and
[`docs/CREDITS.md`](docs/CREDITS.md) for what's vendored vs. generated.

## Vision
- **Clouds, drawn by type and altitude, not just a sky texture:** cumulus, stratus, low valley/mountain fog that
  sits on ridgelines (as seen around Front Royal's mountains), layered rather than one flat cloud deck.
- **Map rendering:** a weather overlay for [Trace](https://github.com/avioweave/trace)-style maps and for Sim's
  own map view, driven by the same data the sky uses.
- **Radio broadcast:** AWOS/ASOS-style automated weather reports the player can tune in, generated from the same
  simulated conditions (reuses voice/audio work from [radio-chatter](https://github.com/avioweave/radio-chatter)).
- **Flight effects:** thermals and ridge lift/sink for gliders and paragliders near mountains and water, wind
  shear and gusts for powered aircraft, density altitude effects. Needs real aerodynamics research, not
  guesswork — this is a 'use your judgment but check sources' area, flagged for care before release.
