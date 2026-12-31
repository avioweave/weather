// Cloud type catalog: altitude bands and look parameters. v1 scope is cumulus + stratus;
// more types (cirrus, fog/valley stratus hugging ridgelines) are future work, see README Vision.
export const CLOUD_TYPES = {
  cumulus: {
    label: 'Cumulus',
    puffy: true,
    altitudeRange: [500, 1400],   // metres AGL — fair-weather heap clouds, lower layer
    baseColor: 0xffffff,
    shadowColor: 0x8d96ab,
    maxClusters: 140,
    puffsPerCluster: [4, 8],
    clusterRadius: [60, 160],
  },
  stratus: {
    label: 'Stratus',
    puffy: false,
    altitudeRange: [1800, 2600], // metres AGL — flat overcast sheet, above the cumulus layer
    baseColor: 0xe6ebf0,
    shadowColor: 0xb7bfc9,
    maxCoverage: 1,
  },
};

export const TYPE_KEYS = Object.keys(CLOUD_TYPES);

export function normalizeType(t) {
  const k = String(t || '').toLowerCase();
  return TYPE_KEYS.includes(k) ? k : TYPE_KEYS[0];
}
