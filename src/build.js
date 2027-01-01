// Pure data builders for cloud layers: no three.js dependency, deterministic given a seed,
// so these are directly unit-testable. mesh.js turns this data into real three.js geometry.
import { makeRng, mixSeed } from './rng.js';
import { CLOUD_TYPES, mergeCloudType } from './catalog.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));

/**
 * Cumulus-style puffy layer: a field of puffy clusters (each cluster = several overlapping "puff"
 * spheres) scattered over a square region, at a fixed altitude band. density 0..1 controls cluster
 * count. `type` selects which catalog entry drives altitude/size defaults — 'cumulus' (fair-weather,
 * the default) or 'cumulonimbus' (storm cells: taller, fewer, much bigger clusters, darker
 * storm-grey palette) both use this same builder since they share the same puffy-instanced-sphere
 * look; only the catalog numbers differ.
 *
 * `bounds` (world units the clouds scatter across) and `typeOverrides` (altitude range, cluster
 * counts/sizes, colours) are the two portability knobs: a consumer on a different world scale or
 * unit system can retune both instead of being stuck with values tuned to one specific scene.
 */
export function buildCumulusLayerData({ seed = 1, density = 0.5, bounds = 6000, altitude, typeOverrides, type = 'cumulus' } = {}) {
  const def = mergeCloudType(type, typeOverrides);
  const alt = altitude ?? (def.altitudeRange[0] + def.altitudeRange[1]) / 2;
  const d = clamp01(density);
  const count = Math.round(d * def.maxClusters);
  const rng = makeRng(seed);
  const clusters = [];
  for (let i = 0; i < count; i++) {
    const cx = (rng() * 2 - 1) * bounds;
    const cz = (rng() * 2 - 1) * bounds;
    const cy = alt + (rng() * 2 - 1) * (def.altitudeRange[1] - def.altitudeRange[0]) * 0.18;
    const crng = makeRng(mixSeed(seed, 'c' + i));
    const nPuffs = def.puffsPerCluster[0] + Math.floor(crng() * (def.puffsPerCluster[1] - def.puffsPerCluster[0] + 1));
    const baseR = def.clusterRadius[0] + crng() * (def.clusterRadius[1] - def.clusterRadius[0]);
    const puffs = [];
    for (let p = 0; p < nPuffs; p++) {
      const ang = crng() * Math.PI * 2;
      const rad = crng() * baseR * 0.7;
      puffs.push({
        dx: Math.cos(ang) * rad,
        dz: Math.sin(ang) * rad,
        dy: crng() * baseR * 0.35, // cumulus builds upward from a flatter base
        r: baseR * (0.45 + crng() * 0.55),
      });
    }
    clusters.push({ x: cx, y: cy, z: cz, puffs, seed: mixSeed(seed, 'c' + i) });
  }
  return {
    type, seed, density: d, altitude: alt, bounds, clusters,
    baseColor: def.baseColor, shadowColor: def.shadowColor, severe: !!def.severe,
  };
}

/**
 * Stratus: a flat hazy sheet described by a handful of large soft patches (used to drive a
 * procedural noise shader in mesh.js) rather than per-puff geometry. coverage 0..1.
 */
export function buildStratusLayerData({ seed = 1, density = 0.5, bounds = 6000, altitude, typeOverrides } = {}) {
  const def = mergeCloudType('stratus', typeOverrides);
  const alt = altitude ?? (def.altitudeRange[0] + def.altitudeRange[1]) / 2;
  const coverage = clamp01(density) * def.maxCoverage;
  const rng = makeRng(mixSeed(seed, 'stratus'));
  // A few noise-field offsets so different seeds visibly shift the pattern.
  const offsets = [[rng() * 1000, rng() * 1000], [rng() * 1000, rng() * 1000], [rng() * 1000, rng() * 1000]];
  return {
    type: 'stratus', seed, density: clamp01(density), coverage, altitude: alt, bounds, offsets,
    baseColor: def.baseColor,
  };
}

export function buildCloudLayerData(type, opts) {
  return type === 'stratus' ? buildStratusLayerData(opts) : buildCumulusLayerData({ ...opts, type });
}

/** Convenience wrapper: cumulonimbus (storm cells) reuses buildCumulusLayerData's puffy-cluster
 *  builder with the 'cumulonimbus' catalog entry (taller, fewer, much bigger, darker clusters). */
export function buildCumulonimbusLayerData(opts) {
  return buildCumulusLayerData({ ...opts, type: 'cumulonimbus' });
}
