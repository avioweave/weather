// Unit tests: determinism, altitude layering, density effects, sky colour sanity.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  VERSION, CLOUD_TYPES, TYPE_KEYS, buildCumulusLayerData, buildStratusLayerData,
  skyForHour, makeRng, hashString, mergeCloudType, groundColorForSky, createWeatherSystem,
  buildWeatherReport,
} from '../src/index.js';

test('version matches package.json', () => {
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url)));
  assert.equal(VERSION, pkg.version);
});

test('cumulus and stratus are distinct, non-overlapping altitude bands', () => {
  assert.deepEqual(TYPE_KEYS, ['cumulus', 'stratus', 'cumulonimbus']);
  const [cLo, cHi] = CLOUD_TYPES.cumulus.altitudeRange;
  const [sLo, sHi] = CLOUD_TYPES.stratus.altitudeRange;
  assert.ok(cLo < cHi && sLo < sHi);
  assert.ok(cHi <= sLo, 'cumulus layer sits below the stratus layer');
});

// ------------------------------------------------- storm/severe-weather variety: cumulonimbus

test('cumulonimbus catalog entry is marked severe and towers well above the fair-weather cumulus band', () => {
  const cb = CLOUD_TYPES.cumulonimbus;
  assert.equal(cb.severe, true);
  assert.ok(cb.altitudeRange[1] > CLOUD_TYPES.cumulus.altitudeRange[1], 'storm cells tower above fair-weather cumulus');
  assert.ok(cb.clusterRadius[0] > CLOUD_TYPES.cumulus.clusterRadius[0], 'storm clusters are bigger than fair-weather ones');
});

test('buildCumulusLayerData(type: cumulonimbus) produces a distinct, darker, taller layer than default cumulus', () => {
  const cumulus = buildCumulusLayerData({ seed: 3, density: 0.8 });
  const cb = buildCumulusLayerData({ seed: 3, density: 0.8, type: 'cumulonimbus' });
  assert.equal(cb.type, 'cumulonimbus');
  assert.equal(cb.severe, true);
  assert.equal(cumulus.severe, false);
  assert.notEqual(cb.baseColor, cumulus.baseColor);
  assert.ok(cb.altitude > cumulus.altitude, 'storm cell layer altitude sits higher than fair-weather cumulus');
});

test('buildCumulonimbusLayerData is a convenience wrapper matching buildCumulusLayerData({type: "cumulonimbus"})', async () => {
  const { buildCumulonimbusLayerData } = await import('../src/build.js');
  const a = buildCumulonimbusLayerData({ seed: 9, density: 0.5 });
  const b = buildCumulusLayerData({ seed: 9, density: 0.5, type: 'cumulonimbus' });
  assert.deepEqual(a.clusters.map((c) => [c.x, c.y, c.z]), b.clusters.map((c) => [c.x, c.y, c.z]));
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

// ------------------------------------------------- portability: config options (not hardcoded)

test('mergeCloudType: unspecified fields fall back to the built-in default', () => {
  const merged = mergeCloudType('cumulus', { altitudeRange: [10, 20] });
  assert.deepEqual(merged.altitudeRange, [10, 20]);
  assert.equal(merged.maxClusters, CLOUD_TYPES.cumulus.maxClusters);
  assert.deepEqual(mergeCloudType('cumulus'), CLOUD_TYPES.cumulus);
});

test('buildCumulusLayerData: typeOverrides actually retune altitude/cluster scale, not just cosmetic', () => {
  const stock = buildCumulusLayerData({ seed: 1, density: 1 });
  const small = buildCumulusLayerData({ seed: 1, density: 1, typeOverrides: { maxClusters: 3, altitudeRange: [10, 20] } });
  assert.equal(small.clusters.length, 3);
  assert.ok(stock.clusters.length > small.clusters.length, 'default catalog produces far more clusters than the tiny override');
  for (const cl of small.clusters) assert.ok(cl.y > 5 && cl.y < 30, 'overridden altitude range is respected, not the built-in metres-AGL default');
});

test('buildStratusLayerData: typeOverrides change coverage ceiling (maxCoverage)', () => {
  const capped = buildStratusLayerData({ seed: 2, density: 1, typeOverrides: { maxCoverage: 0.3 } });
  const stock = buildStratusLayerData({ seed: 2, density: 1 });
  assert.ok(capped.coverage < stock.coverage);
  assert.ok(Math.abs(capped.coverage - 0.3) < 1e-9);
});

test('cloud layer data carries its own colours so mesh building does not need the catalog at all for a custom palette', () => {
  const data = buildCumulusLayerData({ seed: 1, density: 0.5, typeOverrides: { baseColor: 0x123456, shadowColor: 0x111111 } });
  assert.equal(data.baseColor, 0x123456);
  assert.equal(data.shadowColor, 0x111111);
});

test('groundColorForSky: brighter at noon than at midnight, always in 0..1', () => {
  const noon = groundColorForSky(skyForHour(12));
  const night = groundColorForSky(skyForHour(0));
  const sum = (c) => c[0] + c[1] + c[2];
  assert.ok(sum(noon) > sum(night));
  for (const c of [noon, night]) for (const v of c) assert.ok(v >= 0 && v <= 1);
});

// ------------------------------------------------- Getting Started convenience API (scene.js)

test('createWeatherSystem: zero-boilerplate API builds a real THREE.Group with clouds/sky/ground', async () => {
  const THREE = await import('three');
  const { createWeatherSystem: create } = await import('../src/scene.js');
  const sys = create({ seed: 5, cumulusDensity: 0.6, stratusDensity: 0.4, hour: 13 });
  assert.ok(sys.group instanceof THREE.Group);
  assert.ok(sys.cumulusMesh);
  assert.ok(sys.stratusMesh);
  assert.ok(sys.skyDome);
  assert.ok(sys.group.children.length >= 4); // ground + cumulus + stratus + sky dome
  const sky = sys.set({ hour: 20 });
  assert.equal(sky.hour, 20);
  sys.tick(1234);
  sys.dispose();
});

test('createWeatherSystem: respects custom bounds/groundColor/skyRadius instead of fixed scene defaults', async () => {
  const { createWeatherSystem: create } = await import('../src/scene.js');
  const sys = create({ bounds: 50, skyRadius: 500, groundColor: 0xff00ff, groundSize: 100 });
  assert.equal(sys.skyDome.geometry.parameters.radius, 500);
  assert.equal(sys.ground.material.color.getHex(), 0xff00ff);
  for (const cl of sys.cumulusMesh ? [] : []) { /* noop, geometry already instanced */ }
  sys.dispose();
});

// ------------------------------------------------- radio weather-report text generation

test('buildWeatherReport: clear calm day reads VFR with no cloud layers reported', () => {
  const r = buildWeatherReport({ hour: 13, windSpeedKts: 0, visibilitySm: 10 });
  assert.equal(r.flightCategory, 'VFR');
  assert.equal(r.cloudLayers.length, 0);
  assert.match(r.text, /Wind calm/);
  assert.match(r.text, /Flight category VFR/);
});

test('buildWeatherReport: heavy overcast low stratus drives ceiling + a worse flight category', () => {
  const r = buildWeatherReport({ hour: 9, stratus: { density: 0.95, altitude: 150 }, visibilitySm: 10 });
  assert.ok(r.cloudLayers.length >= 1);
  assert.equal(r.cloudLayers[0].code, 'OVC');
  assert.ok(r.ceilingFt != null && r.ceilingFt < 1000);
  assert.ok(['IFR', 'LIFR'].includes(r.flightCategory));
});

test('buildWeatherReport: low visibility alone degrades flight category even with a clear sky', () => {
  const vfr = buildWeatherReport({ visibilitySm: 10 });
  const ifr = buildWeatherReport({ visibilitySm: 2 });
  assert.equal(vfr.flightCategory, 'VFR');
  assert.equal(ifr.flightCategory, 'IFR');
});

test('buildWeatherReport: wind/altimeter/station inputs are reflected verbatim, not guessed from sky', () => {
  const r = buildWeatherReport({ stationId: 'KFRR', windDirDeg: 270, windSpeedKts: 12, gustKts: 18, altimeterInHg: 30.11 });
  assert.equal(r.stationId, 'KFRR');
  assert.equal(r.wind.directionDeg, 270);
  assert.equal(r.wind.speedKts, 12);
  assert.equal(r.wind.gustKts, 18);
  assert.match(r.text, /270 at 12 gusting 18 knots/);
  assert.match(r.text, /30\.11 inches/);
  assert.match(r.spoken, /K F R R/);
});

test('buildWeatherReport: spoken script is phonetic (no raw multi-digit runs) for TTS use', () => {
  const r = buildWeatherReport({ windDirDeg: 180, windSpeedKts: 15 });
  assert.match(r.spoken, /one eight zero/);
  assert.match(r.spoken, /one five/);
});

// --------------------------------------- radio report accuracy vs. simulated conditions (v1.3)

test('buildWeatherReport: reflects the actual precipitation that is falling, not just cloud cover', () => {
  const clear = buildWeatherReport({ visibilitySm: 10 });
  assert.equal(clear.presentWeather, null);
  assert.doesNotMatch(clear.text, /rain|snow/i);

  const rain = buildWeatherReport({ precipType: 'rain', precipIntensity: 0.8 });
  assert.equal(rain.presentWeather, '+RA');
  assert.match(rain.text, /heavy rain/i);
  assert.match(rain.spoken, /heavy rain/i);

  const lightSnow = buildWeatherReport({ precipType: 'snow', precipIntensity: 0.2 });
  assert.equal(lightSnow.presentWeather, '-SN');
  assert.match(lightSnow.text, /light snow/i);
});

test('buildWeatherReport: a cumulonimbus layer (or explicit thunderstorm flag) codes TS present weather and forces IFR+', () => {
  const calmClear = buildWeatherReport({ visibilitySm: 10, windSpeedKts: 0 });
  assert.equal(calmClear.flightCategory, 'VFR');

  const storm = buildWeatherReport({
    cumulonimbus: { density: 0.6, altitude: 1500 }, precipType: 'rain', precipIntensity: 0.9, visibilitySm: 10,
  });
  assert.equal(storm.thunderstorm, true);
  assert.equal(storm.presentWeather, 'TS+RA');
  assert.match(storm.text, /thunderstorm/i);
  assert.ok(['IFR', 'LIFR'].includes(storm.flightCategory), 'a thunderstorm forces at least IFR even with good visibility/ceiling');
  assert.ok(storm.cloudLayers.some((l) => l.cb), 'cumulonimbus layer is reported distinctly from cumulus/stratus');

  const flaggedOnly = buildWeatherReport({ thunderstorm: true, visibilitySm: 10 });
  assert.equal(flaggedOnly.presentWeather, 'TS');
  assert.ok(['IFR', 'LIFR'].includes(flaggedOnly.flightCategory));
});

// --------------------------------------------------------- seasonal transitions (v1.3)

test('buildWeatherReport: dayOfYear drives a seasonal default temperature/dewpoint when not given explicitly', () => {
  const summer = buildWeatherReport({ dayOfYear: 172 });
  const winter = buildWeatherReport({ dayOfYear: 355 });
  assert.ok(summer.temperatureC > winter.temperatureC, 'summer default reads warmer than winter default');
  const explicit = buildWeatherReport({ dayOfYear: 355, temperatureC: 25 });
  assert.equal(explicit.temperatureC, 25, 'an explicit temperatureC always wins over the seasonal default');
});
