// Unit tests: determinism, altitude layering, density effects, sky colour sanity.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  VERSION, CLOUD_TYPES, TYPE_KEYS, buildCumulusLayerData, buildStratusLayerData,
  skyForHour, makeRng, hashString,
} from '../src/index.js';

test('version matches package.json', () => {
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url)));
  assert.equal(VERSION, pkg.version);
});

test('cumulus and stratus are distinct, non-overlapping altitude bands', () => {
  assert.deepEqual(TYPE_KEYS, ['cumulus', 'stratus']);
  const [cLo, cHi] = CLOUD_TYPES.cumulus.altitudeRange;
  const [sLo, sHi] = CLOUD_TYPES.stratus.altitudeRange;
  assert.ok(cLo < cHi && sLo < sHi);
  assert.ok(cHi <= sLo, 'cumulus layer sits below the stratus layer');
});

test('cumulus layer is deterministic for a given seed, differs for another seed', () => {
  const a = buildCumulusLayerData({ seed: 42, density: 0.5 });
  const b = buildCumulusLayerData({ seed: 42, density: 0.5 });
  const c = buildCumulusLayerData({ seed: 43, density: 0.5 });
  assert.equal(a.clusters.length, b.clusters.length);
  assert.deepEqual(a.clusters.map((c2) => [c2.x, c2.y, c2.z]), b.clusters.map((c2) => [c2.x, c2.y, c2.z]));
  assert.notDeepEqual(a.clusters.map((c2) => c2.x), c.clusters.map((c2) => c2.x));
});

test('cumulus cluster count rises with density, zero density = zero clusters', () => {
  const zero = buildCumulusLayerData({ seed: 1, density: 0 });
  const low = buildCumulusLayerData({ seed: 1, density: 0.2 });
  const high = buildCumulusLayerData({ seed: 1, density: 0.9 });
  assert.equal(zero.clusters.length, 0);
  assert.ok(low.clusters.length < high.clusters.length);
});

test('cumulus geometry data is finite and has positive puff radii', () => {
  const data = buildCumulusLayerData({ seed: 7, density: 0.8 });
  assert.ok(data.clusters.length > 0);
  for (const cl of data.clusters) {
    assert.ok(Number.isFinite(cl.x) && Number.isFinite(cl.y) && Number.isFinite(cl.z));
    assert.ok(cl.puffs.length > 0);
    for (const p of cl.puffs) {
      assert.ok(p.r > 0);
      assert.ok(Number.isFinite(p.dx) && Number.isFinite(p.dy) && Number.isFinite(p.dz));
    }
  }
});

test('stratus coverage tracks density 0..1 and is deterministic per seed', () => {
  const zero = buildStratusLayerData({ seed: 5, density: 0 });
  const full = buildStratusLayerData({ seed: 5, density: 1 });
  assert.equal(zero.coverage, 0);
  assert.ok(full.coverage > zero.coverage);
  const a = buildStratusLayerData({ seed: 9, density: 0.5 });
  const b = buildStratusLayerData({ seed: 9, density: 0.5 });
  assert.deepEqual(a.offsets, b.offsets);
  const c = buildStratusLayerData({ seed: 10, density: 0.5 });
  assert.notDeepEqual(a.offsets, c.offsets);
});

test('sky: noon is brighter/bluer than midnight, dawn sits between', () => {
  const night = skyForHour(0);
  const noon = skyForHour(12);
  const dawn = skyForHour(6.5);
  assert.ok(noon.ambient > night.ambient);
  assert.ok(noon.elevation > night.elevation);
  assert.ok(noon.top[2] > night.top[2], 'noon sky is bluer than midnight');
  assert.ok(night.isNight === true);
  assert.ok(noon.isNight === false);
  assert.ok(dawn.elevation > night.elevation && dawn.elevation < noon.elevation);
});

test('sky colours and sun intensity are always finite and in sane ranges', () => {
  for (let h = 0; h < 24; h += 0.73) {
    const s = skyForHour(h);
    for (const c of [s.top, s.horizon, s.sunColor, s.fogColor]) {
      for (const v of c) assert.ok(Number.isFinite(v) && v >= -0.001 && v <= 1.5);
    }
    assert.ok(Number.isFinite(s.sunIntensity) && s.sunIntensity >= 0);
    assert.ok(s.ambient >= 0 && s.ambient <= 1);
  }
});

test('rng is deterministic for a given seed and well distributed over many draws', () => {
  const r1 = makeRng(123); const r2 = makeRng(123);
  const seq1 = Array.from({ length: 20 }, () => r1());
  const seq2 = Array.from({ length: 20 }, () => r2());
  assert.deepEqual(seq1, seq2);
  const r3 = makeRng('seed-string');
  const vals = Array.from({ length: 2000 }, () => r3());
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  assert.ok(mean > 0.42 && mean < 0.58, `rng mean ${mean} should be roughly centred`);
  for (const v of vals) assert.ok(v >= 0 && v < 1);
});

test('hashString is stable for the same string', () => {
  assert.equal(hashString('weather'), hashString('weather'));
  assert.notEqual(hashString('weather'), hashString('Weather'));
});
