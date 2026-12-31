// A single-call convenience wrapper around build.js + mesh.js + sky.js (+ wind/precipitation/
// visibility/lighting): the "Getting Started" path for a consumer who just wants clouds, sky dome,
// ground, rain/snow, wind-driven cloud drift, fog and sun/ambient lighting in their own three.js
// Scene with no other AvioWeave package installed and minimal boilerplate. Every option has a sane
// generic default (metres-ish world units, a temperate green ground) but nothing is hardcoded to
// any one scene — pass `bounds`, `groundColor`, `skyRadius`, etc. to fit your own world.
import * as THREE from 'three';
import { buildCumulusLayerData, buildStratusLayerData } from './build.js';
import { buildCumulusMesh, buildStratusMesh, updateStratusTime, buildSkyDome, updateSkyDome, buildGround, groundColorForSky } from './mesh.js';
import { skyForHour } from './sky.js';
import { createWind } from './wind.js';
import { createPrecipitation } from './precipitation.js';
import { fogForSky } from './visibility.js';
import { createSkyLights, applySkyLighting } from './lighting.js';

/**
 * createWeatherSystem(options) builds a sky dome, ground plane, cumulus/stratus cloud layers, a
 * rain/snow particle emitter and (by default) a sun + ambient light, groups the renderables under a
 * single THREE.Group, and returns a small controller object. Nothing here requires any other
 * AvioWeave package — only this package plus the `three` peer dependency.
 *
 * @param {object} [options]
 * @param {number} [options.hour=12] - initial time of day, 0..24.
 * @param {number} [options.seed=1] - RNG seed for cloud placement, deterministic per seed.
 * @param {number} [options.cumulusDensity=0.5] - 0..1.
 * @param {number} [options.stratusDensity=0] - 0..1.
 * @param {number} [options.bounds=6000] - world-unit half-extent clouds/precipitation scatter across.
 * @param {number} [options.skyRadius=12000] - sky dome sphere radius.
 * @param {number} [options.groundSize=24000] - ground plane size.
 * @param {number|null} [options.groundColor=null] - fixed ground hex colour; if null, ground is
 *   tinted live by time-of-day via groundColorForSky() instead of staying one flat colour.
 * @param {object} [options.cumulusTypeOverrides] - passed through to buildCumulusLayerData.
 * @param {object} [options.stratusTypeOverrides] - passed through to buildStratusLayerData.
 * @param {boolean} [options.lights=true] - create and manage a sun DirectionalLight + AmbientLight;
 *   set false to light the scene yourself (e.g. your own day/night rig).
 * @param {'none'|'rain'|'snow'} [options.precipType='none']
 * @param {number} [options.precipIntensity=0] - 0..1.
 * @param {number} [options.windSpeedKt=0] - knots.
 * @param {number} [options.windHeadingDeg=270] - degrees the wind blows FROM (aviation convention).
 * @param {number} [options.windGustKt=0] - knots, added on top of windSpeedKt in a slow wobble.
 * @param {number} [options.visibilitySm=10] - statute miles; drives the fog() descriptor's density.
 */
export function createWeatherSystem(options = {}) {
  const {
    hour = 12, seed = 1, cumulusDensity = 0.5, stratusDensity = 0,
    bounds = 6000, skyRadius = 12000, groundSize = 24000, groundColor = null,
    cumulusTypeOverrides, stratusTypeOverrides,
    lights = true, precipType = 'none', precipIntensity = 0,
    windSpeedKt = 0, windHeadingDeg = 270, windGustKt = 0, visibilitySm = 10,
  } = options;

  const state = {
    hour, seed, cumulusDensity, stratusDensity, cumulusMesh: null, stratusMesh: null, skyDome: null,
    visibilitySm, lastElapsedMs: null,
  };
  const ground = buildGround(groundSize, groundColor ?? 0x3f5a3a);
  const container = new THREE.Group();
  container.name = 'avioweave-weather';
  container.add(ground);

  // Clouds live in their own sub-group so wind can drift the whole deck as a rigid body each tick
  // without having to re-derive every cumulus puff / stratus offset from scratch per frame.
  const cloudsGroup = new THREE.Group();
  container.add(cloudsGroup);

  const wind = createWind({ speedKt: windSpeedKt, headingDeg: windHeadingDeg, gustKt: windGustKt, seed });
  const precip = createPrecipitation({ bounds, height: bounds * 0.4 });
  container.add(precip.group);
  precip.setType(precipType);
  precip.setIntensity(precipIntensity);

  let sunLight = null, ambientLight = null;
  if (lights) {
    ({ sunLight, ambientLight } = createSkyLights());
    container.add(sunLight, ambientLight);
  }

  function rebuildClouds() {
    if (state.cumulusMesh) { cloudsGroup.remove(state.cumulusMesh); state.cumulusMesh.geometry.dispose(); state.cumulusMesh.material.dispose(); }
    if (state.stratusMesh) { cloudsGroup.remove(state.stratusMesh); state.stratusMesh.geometry.dispose(); state.stratusMesh.material.dispose(); }
    const cumulusData = buildCumulusLayerData({ seed: state.seed, density: state.cumulusDensity, bounds, typeOverrides: cumulusTypeOverrides });
    state.cumulusMesh = buildCumulusMesh(cumulusData);
    cloudsGroup.add(state.cumulusMesh);
    const stratusData = buildStratusLayerData({ seed: state.seed, density: state.stratusDensity, bounds, typeOverrides: stratusTypeOverrides });
    state.stratusMesh = buildStratusMesh(stratusData);
    cloudsGroup.add(state.stratusMesh);
  }

  function applySky() {
    const sky = skyForHour(state.hour);
    if (!state.skyDome) { state.skyDome = buildSkyDome(sky, skyRadius); container.add(state.skyDome); }
    else updateSkyDome(state.skyDome, sky);
    if (groundColor == null) {
      const [r, g, b] = groundColorForSky(sky);
      ground.material.color.setRGB(r, g, b);
    }
    if (lights) applySkyLighting(sky, { sunLight, ambientLight, distance: skyRadius * 0.35 });
    return sky;
  }

  rebuildClouds();
  applySky();

  return {
    group: container,
    ground,
    precipGroup: precip.group,
    get cumulusMesh() { return state.cumulusMesh; },
    get stratusMesh() { return state.stratusMesh; },
    get skyDome() { return state.skyDome; },
    get sunLight() { return sunLight; },
    get ambientLight() { return ambientLight; },
    /** Change hour/seed/densities/wind/precip/visibility; rebuilds whatever changed. Returns the new sky descriptor. */
    set(partial = {}) {
      const cloudsChanged = ('seed' in partial && partial.seed !== state.seed) ||
        ('cumulusDensity' in partial && partial.cumulusDensity !== state.cumulusDensity) ||
        ('stratusDensity' in partial && partial.stratusDensity !== state.stratusDensity);
      if ('windSpeedKt' in partial || 'windHeadingDeg' in partial || 'windGustKt' in partial) {
        wind.set({
          speedKt: partial.windSpeedKt ?? wind.state.speedKt,
          headingDeg: partial.windHeadingDeg ?? wind.state.headingDeg,
          gustKt: partial.windGustKt ?? wind.state.gustKt,
        });
      }
      if ('precipType' in partial) precip.setType(partial.precipType);
      if ('precipIntensity' in partial) precip.setIntensity(partial.precipIntensity);
      if ('visibilitySm' in partial) state.visibilitySm = partial.visibilitySm;
      Object.assign(state, partial);
      if (cloudsChanged) rebuildClouds();
      return applySky();
    },
    /**
     * Advance the stratus noise shader, wind-driven cloud drift and precipitation fall by one
     * frame. `elapsedMs` is cumulative elapsed time in ms (matches the original tick() contract);
     * delta time is derived internally so this stays a drop-in call from a plain rAF loop.
     * Pass `camera` to re-center the precipitation volume on it each frame (falls "everywhere"
     * near the viewer without an unbounded particle count); omit it to keep precipitation fixed
     * around the world origin.
     */
    tick(elapsedMs, camera) {
      const dt = state.lastElapsedMs == null ? 0 : Math.max(0, Math.min(0.25, (elapsedMs - state.lastElapsedMs) / 1000));
      state.lastElapsedMs = elapsedMs;
      if (state.stratusMesh) updateStratusTime(state.stratusMesh, elapsedMs);
      if (dt > 0) {
        const w = wind.update(dt);
        cloudsGroup.position.x += w.x * dt;
        cloudsGroup.position.z += w.z * dt;
        precip.setWind(w.x, w.z);
        precip.update(dt);
      }
      if (camera) precip.group.position.set(camera.position.x, 0, camera.position.z);
    },
    /** Wind descriptor (knots/heading + current gust-adjusted effective speed), for a METAR-style readout. */
    wind() { return { ...wind.state }; },
    /** Fog colour/density descriptor for the current sky + visibility; apply as `scene.fog = new THREE.FogExp2(f.colorHex, f.density)`. */
    fog() { return fogForSky(skyForHour(state.hour), state.visibilitySm); },
    sky() { return skyForHour(state.hour); },
    dispose() {
      if (state.cumulusMesh) { state.cumulusMesh.geometry.dispose(); state.cumulusMesh.material.dispose(); }
      if (state.stratusMesh) { state.stratusMesh.geometry.dispose(); state.stratusMesh.material.dispose(); }
      if (state.skyDome) { state.skyDome.geometry.dispose(); state.skyDome.material.dispose(); }
      ground.geometry.dispose(); ground.material.dispose();
      precip.dispose();
    },
  };
}
