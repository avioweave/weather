// A single-call convenience wrapper around build.js + mesh.js + sky.js: the "Getting Started"
// path for a consumer who just wants clouds + sky dome + ground in their own three.js Scene with
// no other AvioWeave package installed and minimal boilerplate. Every option here has a sane
// generic default (metres-ish world units, a temperate green ground) but nothing is hardcoded to
// any one scene — pass `bounds`, `groundColor`, `skyRadius`, etc. to fit your own world.
import * as THREE from 'three';
import { buildCumulusLayerData, buildStratusLayerData } from './build.js';
import { buildCumulusMesh, buildStratusMesh, updateStratusTime, buildSkyDome, updateSkyDome, buildGround, groundColorForSky } from './mesh.js';
import { skyForHour } from './sky.js';

/**
 * createWeatherSystem(options) builds a sky dome, ground plane, and cumulus/stratus cloud layers,
 * groups them under a single THREE.Group, and returns a small controller object. Nothing here
 * requires any other AvioWeave package — only this package plus the `three` peer dependency.
 * See README "Getting Started" for the full ~8 line usage against a bare Scene/Camera.
 *
 * @param {object} [options]
 * @param {number} [options.hour=12] - initial time of day, 0..24.
 * @param {number} [options.seed=1] - RNG seed for cloud placement, deterministic per seed.
 * @param {number} [options.cumulusDensity=0.5] - 0..1.
 * @param {number} [options.stratusDensity=0] - 0..1.
 * @param {number} [options.bounds=6000] - world-unit half-extent clouds scatter across.
 * @param {number} [options.skyRadius=12000] - sky dome sphere radius.
 * @param {number} [options.groundSize=24000] - ground plane size.
 * @param {number|null} [options.groundColor=null] - fixed ground hex colour; if null, ground is
 *   tinted live by time-of-day via groundColorForSky() instead of staying one flat colour.
 * @param {object} [options.cumulusTypeOverrides] - passed through to buildCumulusLayerData.
 * @param {object} [options.stratusTypeOverrides] - passed through to buildStratusLayerData.
 */
export function createWeatherSystem(options = {}) {
  const {
    hour = 12, seed = 1, cumulusDensity = 0.5, stratusDensity = 0,
    bounds = 6000, skyRadius = 12000, groundSize = 24000, groundColor = null,
    cumulusTypeOverrides, stratusTypeOverrides,
  } = options;

  const state = { hour, seed, cumulusDensity, stratusDensity, cumulusMesh: null, stratusMesh: null, skyDome: null };
  const ground = buildGround(groundSize, groundColor ?? 0x3f5a3a);
  const container = new THREE.Group();
  container.name = 'avioweave-weather';
  container.add(ground);

  function rebuildClouds() {
    if (state.cumulusMesh) { container.remove(state.cumulusMesh); state.cumulusMesh.geometry.dispose(); state.cumulusMesh.material.dispose(); }
    if (state.stratusMesh) { container.remove(state.stratusMesh); state.stratusMesh.geometry.dispose(); state.stratusMesh.material.dispose(); }
    const cumulusData = buildCumulusLayerData({ seed: state.seed, density: state.cumulusDensity, bounds, typeOverrides: cumulusTypeOverrides });
    state.cumulusMesh = buildCumulusMesh(cumulusData);
    container.add(state.cumulusMesh);
    const stratusData = buildStratusLayerData({ seed: state.seed, density: state.stratusDensity, bounds, typeOverrides: stratusTypeOverrides });
    state.stratusMesh = buildStratusMesh(stratusData);
    container.add(state.stratusMesh);
  }

  function applySky() {
    const sky = skyForHour(state.hour);
    if (!state.skyDome) { state.skyDome = buildSkyDome(sky, skyRadius); container.add(state.skyDome); }
    else updateSkyDome(state.skyDome, sky);
    if (groundColor == null) {
      const [r, g, b] = groundColorForSky(sky);
      ground.material.color.setRGB(r, g, b);
    }
    return sky;
  }

  rebuildClouds();
  applySky();

  return {
    group: container,
    ground,
    get cumulusMesh() { return state.cumulusMesh; },
    get stratusMesh() { return state.stratusMesh; },
    get skyDome() { return state.skyDome; },
    /** Change hour/seed/densities; rebuilds whatever changed. Returns the new sky descriptor. */
    set(partial = {}) {
      const cloudsChanged = ('seed' in partial && partial.seed !== state.seed) ||
        ('cumulusDensity' in partial && partial.cumulusDensity !== state.cumulusDensity) ||
        ('stratusDensity' in partial && partial.stratusDensity !== state.stratusDensity);
      Object.assign(state, partial);
      if (cloudsChanged) rebuildClouds();
      return applySky();
    },
    /** Advance the stratus noise shader's time uniform; call once per frame with elapsed ms. */
    tick(elapsedMs) {
      if (state.stratusMesh) updateStratusTime(state.stratusMesh, elapsedMs);
    },
    sky() { return skyForHour(state.hour); },
    dispose() {
      if (state.cumulusMesh) { state.cumulusMesh.geometry.dispose(); state.cumulusMesh.material.dispose(); }
      if (state.stratusMesh) { state.stratusMesh.geometry.dispose(); state.stratusMesh.material.dispose(); }
      if (state.skyDome) { state.skyDome.geometry.dispose(); state.skyDome.material.dispose(); }
      ground.geometry.dispose(); ground.material.dispose();
    },
  };
}
