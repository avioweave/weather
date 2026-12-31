// Visibility -> fog helpers. Pure math (no three.js import), consistent with report.js's
// visibilitySm (statute miles) and sky.js's fogColor so a consumer's own scene.fog matches both
// what's rendered and what the radio report says.
const SM_TO_M = 1609.344;

/**
 * THREE.FogExp2 density for a prevailing visibility in statute miles, using the "visibility =
 * distance where transmittance falls to 2%" definition. FogExp2's falloff is
 * `exp(-(density*dist)^2)` (squared, not plain exp), so solving `exp(-(density*distance)^2) = 0.02`
 * gives `density = sqrt(-ln(0.02)) / distance ≈ 1.978 / distance`.
 */
export function visibilityToFogDensity(visibilitySm) {
  const distanceM = Math.max(10, visibilitySm * SM_TO_M);
  return 1.978 / distanceM; // sqrt(-ln(0.02)) ≈ 1.978, matching THREE.FogExp2's squared falloff
}

/**
 * THREE.Fog (linear) near/far for a prevailing visibility in statute miles: `far` is the
 * visibility distance itself (the textbook definition — a dark object becomes indistinguishable
 * from the sky at that range). `near` keeps the fogged BAND a reasonably wide, visually smooth
 * gradient (up to 14,000 world units, shrinking proportionally at very low visibility) rather than
 * a knife-edge cutoff right at `far`. World units are treated as metres-ish, matching this
 * package's other distance options (bounds, skyRadius, cloud altitudeRange).
 */
export function visibilityToFogRange(visibilitySm, { maxBand = 14000 } = {}) {
  const far = Math.max(50, visibilitySm * SM_TO_M);
  const band = Math.min(far * 0.9, maxBand);
  const near = Math.max(far * 0.02, far - band);
  return { near, far };
}

/** METAR-style visibility presets, in statute miles, from clear to zero-zero (matches report.js's bands). */
export const VISIBILITY_PRESETS = {
  clear: 10, haze: 6, mist: 3, fog: 1, 'dense-fog': 0.25, 'zero-zero': 0.05,
};

/**
 * Fog colour + range/density for the current sky and a visibility setting: blends sky.js's own
 * fogColor toward a neutral haze grey as visibility drops, so fog reads as "thickening air", not
 * just a colour change. Returns a plain descriptor with BOTH a linear near/far (for
 * `new THREE.Fog(color, near, far)`, matching this demo's own convention) and an exponential
 * density (for `new THREE.FogExp2(color, density)`) — this module has no three.js dependency, so
 * `color` is a raw 0..1 RGB triplet (same convention as sky.js's own `fogColor`/`sunColor`); build
 * the actual `THREE.Color`/hex the same way the rest of this codebase does (`new THREE.Color(r, g,
 * b)`) so it goes through three.js's own colour-management pipeline instead of being hand-packed
 * into an un-managed hex value that would read darker/flatter than every other colour in the scene.
 */
export function fogForSky(sky, visibilitySm = 10) {
  const { near, far } = visibilityToFogRange(visibilitySm);
  const density = visibilityToFogDensity(visibilitySm);
  const haze = [0.65, 0.68, 0.72];
  const t = Math.max(0, Math.min(1, 1 - visibilitySm / 10));
  const color = sky.fogColor.map((v, i) => v + (haze[i] - v) * t);
  return { near, far, density, color };
}
