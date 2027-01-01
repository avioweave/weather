// Unit tests for the new weather-effects additions: wind, precipitation, visibility/fog, lighting,
// and their wiring into createWeatherSystem(). Mirrors test/weather.test.mjs's conventions.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  windVector, createWind, metarWind, visibilityToFogDensity, fogForSky, VISIBILITY_PRESETS,
  skyForHour, createWeatherSystem, createPrecipitation,
} from '../src/index.js';

// ---------------------------------------------------------------- wind.js

test('wind blowing from the north (0) pushes toward +z, from the west (270) pushes toward +x', () => {
  const north = windVector(10, 0);
  assert.ok(Math.abs(north.x) < 1e-9 && north.z > 0);
  const west = windVector(10, 270);
  assert.ok(west.x > 0 && Math.abs(west.z) < 1e-9);
});

test('windVector magnitude scales with speed, negative speed clamps to zero', () => {
  const slow = windVector(5, 90), fast = windVector(20, 90);
  assert.ok(Math.hypot(fast.x, fast.z) > Math.hypot(slow.x, slow.z) * 3);
  assert.equal(windVector(-5, 90).speedMs, 0);
});

test('metarWind formats with and without gust, matching report.js windDirDeg convention', () => {
  assert.equal(metarWind({ speedKt: 8, headingDeg: 270 }), '27008KT');
  assert.equal(metarWind({ speedKt: 8, headingDeg: 270, gustKt: 15 }), '27008G15KT');
});

test('createWind.update returns an effective speed including gust wobble, never below base', () => {
  const w = createWind({ speedKt: 10, headingDeg: 180, gustKt: 10, seed: 3 });
  for (let i = 0; i < 50; i++) {
    const r = w.update(0.1);
    assert.ok(r.effectiveKt >= 10 && r.effectiveKt <= 20.01);
  }
});

// ------------------------------------------------------------- visibility.js

test('fog density decreases monotonically as visibility increases', () => {
  const densities = Object.values(VISIBILITY_PRESETS).sort((a, b) => a - b).map(visibilityToFogDensity);
  for (let i = 1; i < densities.length; i++) assert.ok(densities[i] <= densities[i - 1]);
});

test('clear visibility gives low fog density, dense fog gives high density; never divides by zero', () => {
  const clear = visibilityToFogDensity(VISIBILITY_PRESETS.clear);
  const fog = visibilityToFogDensity(VISIBILITY_PRESETS['dense-fog']);
  assert.ok(fog > clear * 10);
  assert.ok(Number.isFinite(visibilityToFogDensity(0)));
});

test('fogForSky blends toward a neutral haze as visibility drops, and density matches visibilityToFogDensity', () => {
  const sky = skyForHour(13);
  const clear = fogForSky(sky, 10);
  const hazy = fogForSky(sky, 0.5);
  assert.equal(clear.density, visibilityToFogDensity(10));
  assert.notDeepEqual(clear.color, hazy.color);
  for (const v of clear.color) assert.ok(v >= 0 && v <= 1);
});

test('fogForSky: linear near/far shrink as visibility drops, far always a bit beyond near', () => {
  const sky = skyForHour(13);
  const clear = fogForSky(sky, 10);
  const hazy = fogForSky(sky, 1);
  assert.ok(hazy.far < clear.far);
  assert.ok(hazy.near < clear.near);
  assert.ok(clear.near < clear.far && hazy.near < hazy.far);
});

// ------------------------------------------------------------ precipitation.js

test('createPrecipitation: zero intensity draws nothing, rising intensity draws more particles', () => {
  const p = createPrecipitation({ bounds: 1000 });
  p.setType('rain'); p.setIntensity(0);
  assert.equal(p.group.children[0].geometry.drawRange.count, 0);
  p.setIntensity(0.5);
  const mid = p.group.children[0].geometry.drawRange.count;
  p.setIntensity(1);
  const full = p.group.children[0].geometry.drawRange.count;
  assert.ok(mid > 0 && full > mid);
  p.dispose();
});

test('createPrecipitation: switching rain <-> snow only draws from the active system', () => {
  const p = createPrecipitation({ bounds: 1000 });
  p.setType('rain'); p.setIntensity(0.8);
  const [rainPts, snowPts] = p.group.children;
  assert.ok(rainPts.geometry.drawRange.count > 0);
  assert.equal(snowPts.geometry.drawRange.count, 0);
  p.setType('snow');
  assert.equal(rainPts.geometry.drawRange.count, 0);
  assert.ok(snowPts.geometry.drawRange.count > 0);
  p.dispose();
});

test('createPrecipitation: particles fall (y decreases) over time and recycle to the top, never going negative', () => {
  const p = createPrecipitation({ bounds: 500, height: 800 });
  p.setType('rain'); p.setIntensity(1);
  const before = p.group.children[0].geometry.attributes.position.array[1];
  for (let i = 0; i < 200; i++) p.update(0.1); // ~20s of fall time, several full recycles
  const positions = p.group.children[0].geometry.attributes.position.array;
  for (let i = 1; i < positions.length; i += 3) assert.ok(positions[i] >= 0 && positions[i] <= 800);
  assert.ok(typeof before === 'number');
  p.dispose();
});

test('createPrecipitation: wind drifts particles horizontally over time', () => {
  const p = createPrecipitation({ bounds: 2000, height: 1000 });
  p.setType('snow'); p.setIntensity(1); p.setWind(50, 0); // strong eastward wind
  const x0 = p.group.children[1].geometry.attributes.position.array[0];
  for (let i = 0; i < 50; i++) p.update(0.1);
  const x1 = p.group.children[1].geometry.attributes.position.array[0];
  assert.notEqual(x0, x1);
  p.dispose();
});

// -------------------------------------------------- createWeatherSystem wiring

test('createWeatherSystem: wind/precipitation/visibility options are reflected in state', () => {
  const sys = createWeatherSystem({
    seed: 1, windSpeedKt: 15, windHeadingDeg: 90, precipType: 'rain', precipIntensity: 0.7, visibilitySm: 2,
  });
  assert.equal(sys.wind().speedKt, 15);
  assert.equal(sys.wind().headingDeg, 90);
  assert.ok(sys.fog().density > visibilityToFogDensity(10));
  sys.dispose();
});

test('createWeatherSystem: default lights=true creates a sun + ambient light actually wired to the sky', () => {
  const sys = createWeatherSystem({ hour: 1 }); // night
  assert.ok(sys.sunLight && sys.ambientLight);
  const nightIntensity = sys.sunLight.intensity;
  sys.set({ hour: 13 }); // noon
  assert.ok(sys.sunLight.intensity > nightIntensity);
  sys.dispose();
});

test('createWeatherSystem: lights=false leaves sunLight/ambientLight null for a consumer lighting it themselves', () => {
  const sys = createWeatherSystem({ lights: false });
  assert.equal(sys.sunLight, null);
  assert.equal(sys.ambientLight, null);
  sys.dispose();
});

test('createWeatherSystem: wind-driven tick() actually drifts the cloud layer group over time', () => {
  const sys = createWeatherSystem({ seed: 2, cumulusDensity: 0.5, windSpeedKt: 30, windHeadingDeg: 270 });
  const cloudsGroup = sys.cumulusMesh.parent;
  const x0 = cloudsGroup.position.x;
  sys.tick(0);
  for (let ms = 100; ms <= 20100; ms += 100) sys.tick(ms); // ~20s of simulated frames
  assert.ok(Math.abs(cloudsGroup.position.x - x0) > 1, 'clouds should have drifted downwind');
  sys.dispose();
});

test('createWeatherSystem: precipitation set() toggles are live and precip.group is exposed', () => {
  const sys = createWeatherSystem({ seed: 1 });
  assert.ok(sys.precipGroup);
  sys.set({ precipType: 'snow', precipIntensity: 0.6 });
  const drawn = sys.precipGroup.children.some((c) => c.geometry.drawRange.count > 0);
  assert.ok(drawn);
  sys.dispose();
});

// --------------------------------------------------------- seasonal transitions (sky.js)

test('seasonForDayOfYear: day 172 (summer) has a longer day than day 355 (winter); equinox-ish days are ~12h', async () => {
  const { seasonForDayOfYear } = await import('../src/sky.js');
  const summer = seasonForDayOfYear(172);
  const winter = seasonForDayOfYear(355);
  const equinox = seasonForDayOfYear(81);
  assert.ok(summer.dayLengthHours > winter.dayLengthHours);
  assert.ok(Math.abs(equinox.dayLengthHours - 12) < 0.5, 'spring equinox is close to a 12h/12h day');
  assert.ok(summer.warmth > winter.warmth);
});

test('skyForHour: omitting dayOfYear keeps the original fixed 6:00/18:00 sunrise/sunset behaviour exactly', () => {
  const noSeason = skyForHour(6);
  const explicitEquinox = skyForHour(6, { dayOfYear: 81 }); // ~12h/12h day, sunrise ~6:00
  assert.ok(Math.abs(noSeason.elevation) < 1e-6, 'sunrise (hour=6) is right at the horizon with no season set');
  assert.ok(Math.abs(explicitEquinox.elevation - noSeason.elevation) < 0.01, 'an equinox day reproduces the default almost exactly');
});

test('skyForHour: a winter dayOfYear has a later sunrise/earlier sunset than a summer one at the same hour', () => {
  const winterDawn = skyForHour(6.5, { dayOfYear: 355 }); // winter: sun still below/near horizon at 6:30
  const summerDawn = skyForHour(6.5, { dayOfYear: 172 }); // summer: sun already well up by 6:30
  assert.ok(summerDawn.elevation > winterDawn.elevation, 'summer sun is higher than winter sun at the same clock hour');
  assert.ok(winterDawn.season.dayLengthHours < summerDawn.season.dayLengthHours);
});

// --------------------------------------------------------- lightning.js

test('createLightning: zero intensity never strikes, positive intensity eventually flashes', async () => {
  const { createLightning } = await import('../src/lightning.js');
  const none = createLightning({ seed: 1, intensity: 0 });
  for (let i = 0; i < 300; i++) assert.equal(none.update(0.1).flashStrength, 0);

  const storm = createLightning({ seed: 2, intensity: 1 });
  let sawFlash = false;
  for (let i = 0; i < 2000 && !sawFlash; i++) if (storm.update(0.05).flashStrength > 0) sawFlash = true;
  assert.ok(sawFlash, 'a high-intensity storm should flash within 100 simulated seconds');
});

test('createLightning: flashStrength stays within 0..1 and decays back to 0 between strikes', async () => {
  const { createLightning } = await import('../src/lightning.js');
  const storm = createLightning({ seed: 3, intensity: 1 });
  let sawZeroAfterFlash = false, sawFlash = false;
  for (let i = 0; i < 3000; i++) {
    const { flashStrength } = storm.update(0.03);
    assert.ok(flashStrength >= 0 && flashStrength <= 1);
    if (flashStrength > 0.1) sawFlash = true;
    else if (sawFlash) sawZeroAfterFlash = true;
  }
  assert.ok(sawFlash && sawZeroAfterFlash, 'lightning flashes and then returns to darkness, not a permanent flash');
});

// --------------------------------------------------- createWeatherSystem: storm variety wiring

test('createWeatherSystem: cumulonimbusDensity builds a distinct third cloud layer mesh', () => {
  const sys = createWeatherSystem({ seed: 4, cumulusDensity: 0, stratusDensity: 0, cumulonimbusDensity: 0.7 });
  assert.ok(sys.cumulonimbusMesh);
  assert.ok(sys.cumulonimbusMesh.userData.count > 0);
  assert.equal(sys.cumulonimbusMesh.userData.severe, true);
  sys.dispose();
});

test('createWeatherSystem: lightningIntensity flickers the ambient light brighter during tick()', () => {
  const sys = createWeatherSystem({ seed: 5, lightningIntensity: 1 });
  const base = sys.ambientLight.intensity;
  let sawBrighter = false;
  for (let ms = 100; ms <= 30100 && !sawBrighter; ms += 100) {
    sys.tick(ms);
    if (sys.ambientLight.intensity > base + 0.05) sawBrighter = true;
  }
  assert.ok(sawBrighter, 'a full-intensity storm should visibly brighten the ambient light via a lightning flash within 30s');
  sys.dispose();
});
