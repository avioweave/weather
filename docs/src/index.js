// AvioWeave Weather: procedural layered clouds (cumulus + stratus so far) and a
// time-of-day sky/ground system for three.js. Part of the AvioWeave family.
export const VERSION = '0.1.0';

export { CLOUD_TYPES, TYPE_KEYS, normalizeType } from './catalog.js';
export { buildCumulusLayerData, buildStratusLayerData, buildCloudLayerData } from './build.js';
export { buildCumulusMesh, buildStratusMesh, updateStratusTime, buildSkyDome, updateSkyDome, sunDirectionVector, buildGround } from './mesh.js';
export { skyForHour } from './sky.js';
export { makeRng, mixSeed, hashString } from './rng.js';
