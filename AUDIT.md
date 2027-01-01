# Audit: avioweave/weather v1/v1.1/v1.2 against genuine gaps (v1.3 pass)

Scope of this audit, per the brief: **storm/severe-weather variety, seasonal transitions, live demo
coverage, radio weather-report accuracy against actual simulated conditions**. This document
records what was found, what was fixed, how it was verified, and — honestly — what's still missing
and why.

## What was audited

Read every source module (`catalog.js`, `build.js`, `mesh.js`, `sky.js`, `wind.js`,
`precipitation.js`, `visibility.js`, `lighting.js`, `scene.js`, `report.js`), the demo
(`docs/demo.js`, `docs/index.html`) and both test files, then traced each of the four audit
dimensions through the actual code rather than just the README's claims.

## Findings and fixes

### 1. Storm/severe-weather variety — genuine gap, fixed

Before this pass, `CLOUD_TYPES` had exactly two entries (`cumulus`, `stratus`) and there was no
storm cell, no lightning, and no way for the radio report to ever say "thunderstorm". Fixed:

- Added `CLOUD_TYPES.cumulonimbus`: towers to 3,200m AGL (vs. cumulus's 1,400m), bigger/darker/
  fewer clusters, a `severe: true` flag. Reuses `buildCumulusLayerData()`'s existing puffy-cluster
  builder (generalized to take a `type` param) rather than a parallel code path — matches the
  existing pattern where `mergeCloudType()`/`typeOverrides` already made cloud types data-driven.
- Added `src/lightning.js` (`createLightning()`): a pure, seed-deterministic flash-timing module
  with zero three.js dependency, same division of labour as `wind.js`/`visibility.js` (produces a
  plain `{flashStrength, struck}` descriptor; applying it to real lights is the consumer's job).
  `createWeatherSystem()` wires it into a brief ambient/sun-light brighten per tick via the new
  `cumulonimbusDensity`/`lightningIntensity` options.
- Added a demo "Thunderstorm" preset (storm cell + heavy wind-driven rain + reduced visibility +
  active lightning) and UI controls (Cumulonimbus checkbox/density slider, Lightning intensity
  slider).

**Verified**: 6 new unit tests (catalog entry shape, layer-data distinctness, the
`buildCumulonimbusLayerData` convenience wrapper, `createWeatherSystem` wiring, lightning flash
timing/decay). Live: a dedicated `docs/screenshots/thunderstorm.png` (camera pulled back/up since
storm cells tower well outside the default cumulus-tuned framing) visibly shows a dark storm-grey
cluster distinct from the white fair-weather cumulus around it.

### 2. Radio-report accuracy vs. actual simulated conditions — genuine gap, fixed

This was the clearest real bug: `buildWeatherReport()` took no precipitation input at all. The
demo's own `syncOut()` called it with only `cumulus`/`stratus`/wind/visibility — **a scene showing
heavy rain falling on screen could read "Sky clear" or cloud-only text on the radio report**, with
no mention of rain or snow whatsoever. That's a direct accuracy failure against the brief.

Fixed:
- `buildWeatherReport()` now takes `precipType`/`precipIntensity` (same shape as
  `createPrecipitation()`'s own state) and codes a real METAR-style present-weather group
  (`-RA`/`RA`/`+RA` for rain, `-SN`/`SN`/`+SN` for snow) into both `text` and `spoken`.
- A `cumulonimbus` layer input (or an explicit `thunderstorm: true`) codes `TS` present weather
  (e.g. `TSRA` for a thunderstorm with rain) and forces the flight category to at least IFR —
  matching real AWOS/METAR convention that convective activity downgrades the category regardless
  of what ceiling/visibility alone would read.
- The demo's `syncOut()` now passes `precipType`/`precipIntensity`/`cumulonimbus` through to
  `buildWeatherReport()` so the report always matches the current scene state.

**Verified**: 2 new report tests assert the present-weather coding and the thunderstorm category
override; all 5 pre-existing `buildWeatherReport` tests still pass unchanged.

**Still imperfect, noted honestly**: the demo's `visibility` slider is still independent of
`precipIntensity` — nothing stops a consumer from dialing up "heavy rain" and "10 statute miles
visibility" at the same time, which is physically inconsistent (real heavy rain/snow reduces
visibility). Coupling them automatically would remove a legitimate use case (a consumer modelling
visibility from something other than local precipitation, e.g. regional haze), so this was left as
manual consumer responsibility rather than silently overridden — same design stance the package
already takes for temperature/dewpoint/altimeter ("accepted as inputs, not simulated").

### 3. Seasonal transitions — genuine gap, fixed (narrowly)

There was no seasonal model at all: `skyForHour(hour)` always used a fixed 6:00/18:00 sunrise/
sunset regardless of time of year, and the file's own comment said so explicitly ("no lat/lon/date
refinement; future work").

Fixed, narrowly and honestly:
- Added `seasonForDayOfYear(dayOfYear)`: a deliberately simple sinusoidal day-length model (day 172
  ≈ summer solstice/longest day, day 355 ≈ winter solstice/shortest day, ~day 81/266 ≈ the
  equinoxes at the original fixed 6:00/18:00 day length).
- `skyForHour(hour, { dayOfYear })` is opt-in: passing `dayOfYear` shifts sunrise/sunset (and
  therefore sun elevation, ambient brightness, fog colour blend) per the model above; **omitting it
  reproduces the original fixed-6/18 behaviour bit-for-bit**, verified by a dedicated test, so this
  is additive and doesn't change any existing caller's output.
- `buildWeatherReport({ dayOfYear })` drives a simple seasonal default temperature/dewpoint when
  not given explicitly (an explicit `temperatureC`/`dewpointC` always wins).
- Demo: a "Season" day-of-year slider plus Spring/Summer/Fall/Winter preset buttons.

**Verified**: 4 new unit tests (day-length amplitude, exact backward-compatibility guarantee,
winter-vs-summer elevation at the same clock hour) plus a live `test/browser-demo.mjs` check that
renders `winter-dawn`/`summer-dawn` at the identical clock hour (6:30) and asserts the sun elevation
differs by a real, visible margin — confirmed visually: winter-dawn renders as still-dark night,
summer-dawn renders as full daylight, at the same 6:30 clock hour.

**Out of scope, honestly**: this is a sinusoidal day-length approximation, **not** real
latitude/longitude solar-declination astronomy — there's no actual sun-path geometry, time zone, or
hemisphere handling. It also only affects lighting/day-length, not visuals that a real seasonal
transition would include: no snow-covered ground, bare trees in winter, or autumn foliage colour —
this package has no vegetation/terrain system to retint (`groundColorForSky()` tints by time-of-day
ambient only, not by season). Building genuine lat/lon solar geometry or a seasonal
vegetation/ground system is real, separate scope beyond what a narrow audit-and-fix pass should
attempt without dedicated design time; flagged here rather than either skipped silently or
over-built speculatively.

### 4. Live demo coverage — fixed incidentally, verified directly

Every new option above got a real UI control in `docs/index.html`/`docs/demo.js` (not just a
library-level API addition): Cumulonimbus visibility/density, Lightning intensity, a Season
day-of-year slider with 4 preset buttons, and a Thunderstorm preset button alongside the existing
four. `window.demo.set()`/`info()` both carry the new state fields through for the test harness.

**Verified live** (not just "tests pass"): re-ran `test/browser-demo.mjs` against a real headless
Chromium (Playwright + SwiftShader) after every change — 9 screenshots, 0 console errors, all pixel-
sanity and distinctness checks passing, including the two new checks this pass added (storm cell
visibly renders, season visibly changes sun elevation at a fixed hour). Manually inspected the
`thunderstorm.png`, `winter-dawn.png`, and `summer-dawn.png` screenshots by eye (not just the
automated pixel-count heuristic) to confirm they show what they claim to.

## Test summary

- `npm test`: 52/52 passing (39 pre-existing + 13 new for this pass), fresh `npm install` + fresh
  run, no `--silent` swallowing of install errors.
- `test/browser-demo.mjs`: 9/9 shots pass, 0 console/page errors, all `results.checks` green
  (`docs/screenshots/results.json`).
- `scripts/social-preview.mjs` re-run cleanly (no breaking API changes to its call shape).

## What was deliberately NOT touched (pre-existing, out of this audit's scope)

Carried forward from the v1.2 README "still out of scope" note, unchanged by this pass: map overlay
rendering (depends on Trace's data model) and flight-performance effects (thermals/ridge lift, real
wind shear beyond the cosmetic gust wobble, density altitude) — these need real aerodynamics/data-
model sourcing this audit pass did not attempt, consistent with the project's own standing rule
(*"needs real aerodynamics research, not guesswork, before any numbers ship"*).
