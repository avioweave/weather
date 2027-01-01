// AvioWeave Weather: procedural layered clouds (cumulus + stratus + cumulonimbus storm cells),
// rain/snow precipitation + lightning, wind-driven cloud drift, visibility/fog, day/night and
// seasonal lighting for three.js. Part of the AvioWeave family.
export const VERSION = '0.4.0';

export { CLOUD_TYPES, TYPE_KEYS, normalizeType, mergeCloudType } from './catalog.js';
export { buildCumulusLayerData, buildStratusLayerData, buildCloudLayerData, buildCumulonimbusLayerData } from './build.js';
export {
  buildCumulusMesh, buildStratusMesh, updateStratusTime, buildSkyDome, updateSkyDome,
  sunDirectionVector, buildGround, groundColorForSky,
} from './mesh.js';
export { skyForHour, seasonForDayOfYear } from './sky.js';
export { makeRng, mixSeed, hashString } from './rng.js';
export { createWeatherSystem } from './scene.js';
export { buildWeatherReport } from './report.js';
export { createWind, windVector, metarWind } from './wind.js';
export { createPrecipitation } from './precipitation.js';
export { visibilityToFogDensity, visibilityToFogRange, fogForSky, VISIBILITY_PRESETS } from './visibility.js';
export { createSkyLights, applySkyLighting } from './lighting.js';
export { createLightning } from './lightning.js';
