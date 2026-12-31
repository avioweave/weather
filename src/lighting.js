// Day/night lighting integration: wires sky.js's skyForHour() output directly onto real three.js
// lights, so a consumer gets sun colour/intensity and an ambient fill "for free" instead of
// re-deriving the same blend the demo used to do by hand (same dogfooding idea as
// groundColorForSky()). Kept as plain functions (not a class) so createWeatherSystem() can own the
// lights while a consumer who built their own scene by hand can still call this directly.
import * as THREE from 'three';
import { sunDirectionVector } from './mesh.js';

/** Creates a sun DirectionalLight + a soft AmbientLight fill, both left at a neutral default. */
export function createSkyLights() {
  const sunLight = new THREE.DirectionalLight(0xffffff, 1);
  sunLight.position.set(0, 1000, 0);
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.3);
  return { sunLight, ambientLight };
}

/**
 * Applies a sky.js SkyState to existing lights: colour/intensity/direction for the sun, intensity
 * for the ambient fill (never fully dark, dims further at night). `distance` places the directional
 * light's position far enough from the origin for its direction to read correctly at any world scale.
 */
export function applySkyLighting(sky, { sunLight, ambientLight, distance = 4000 } = {}) {
  if (sunLight) {
    sunLight.color.setRGB(sky.sunColor[0], sky.sunColor[1], sky.sunColor[2]);
    sunLight.intensity = sky.sunIntensity;
    const dir = sunDirectionVector(sky);
    sunLight.position.copy(dir).multiplyScalar(distance);
  }
  if (ambientLight) {
    ambientLight.intensity = 0.2 + sky.ambient * 0.65;
  }
}
