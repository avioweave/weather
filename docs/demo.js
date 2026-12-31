// AvioWeave Weather demo. window.demo exposes a small API for the headless browser test.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import {
  VERSION, buildCumulusLayerData, buildStratusLayerData, buildCumulusMesh, buildStratusMesh,
  updateStratusTime, buildSkyDome, updateSkyDome, buildGround, skyForHour, groundColorForSky,
  buildWeatherReport, createPrecipitation, createWind, fogForSky,
} from './src/index.js';

const $ = (id) => document.getElementById(id);
const canvas = $('scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
} catch (e) { $('scene').hidden = true; document.querySelector('.nogl').hidden = false; throw e; }
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 1, 30000);
camera.position.set(0, 350, 4200);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 950, -2000);
controls.enableDamping = false;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 200;
controls.maxDistance = 18000;

const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(2000, 2000, 1000);
scene.add(sun);
const ambient = new THREE.AmbientLight(0xffffff, 0.85);
scene.add(ambient);

let skyDome = null;
let ground = buildGround();
scene.add(ground);

let cumulusMesh = null;
let stratusMesh = null;

// Rain/snow precipitation and wind-driven drift — dogfooding the library's own modules rather
// than re-implementing a demo-only particle system.
const precip = createPrecipitation({ bounds: 6000, height: 3000 });
scene.add(precip.group);
const wind = createWind({});

const state = {
  hour: 14, seed: 7,
  cumulusOn: true, cumulusDensity: 0.5,
  stratusOn: true, stratusDensity: 0.3,
  bounds: 6000,
  precipType: 'none', precipIntensity: 0.6,
  windSpeedKt: 12, windHeadingDeg: 270, windGustKt: 0,
  visibilitySm: 10,
};

function rebuildClouds() {
  if (cumulusMesh) { scene.remove(cumulusMesh); cumulusMesh.geometry.dispose(); cumulusMesh.material.dispose(); cumulusMesh = null; }
  if (stratusMesh) { scene.remove(stratusMesh); stratusMesh.geometry.dispose(); stratusMesh.material.dispose(); stratusMesh = null; }
  const cumulusData = buildCumulusLayerData({ seed: state.seed, density: state.cumulusOn ? state.cumulusDensity : 0, bounds: state.bounds });
  cumulusMesh = buildCumulusMesh(cumulusData);
  cumulusMesh.visible = state.cumulusOn && state.cumulusDensity > 0;
  scene.add(cumulusMesh);
  const stratusData = buildStratusLayerData({ seed: state.seed, density: state.stratusOn ? state.stratusDensity : 0, bounds: state.bounds });
  stratusMesh = buildStratusMesh(stratusData);
  scene.add(stratusMesh);
  return { cumulusData, stratusData };
}

function applySky() {
  const sky = skyForHour(state.hour);
  if (!skyDome) { skyDome = buildSkyDome(sky); scene.add(skyDome); } else updateSkyDome(skyDome, sky);
  const fog = fogForSky(sky, state.visibilitySm);
  scene.fog = new THREE.Fog(new THREE.Color(fog.color[0], fog.color[1], fog.color[2]), fog.near, fog.far);
  sun.color.copy(new THREE.Color(sky.sunColor[0], sky.sunColor[1], sky.sunColor[2]));
  sun.intensity = sky.sunIntensity;
  const az = sky.azimuth, el = Math.max(sky.elevation, 0.05);
  sun.position.set(Math.cos(az) * 4000, el * 4000 + 200, Math.sin(az) * 4000);
  ambient.intensity = 0.25 + sky.ambient * 0.6;
  // Dogfooding the library's own groundColorForSky() instead of hand-rolling the same blend here.
  const [gr, gg, gb] = groundColorForSky(sky);
  ground.material.color.setRGB(gr, gg, gb);
  return sky;
}

function applyPrecip() {
  precip.setType(state.precipType);
  precip.setIntensity(state.precipType === 'none' ? 0 : state.precipIntensity);
}

function render() {
  renderer.render(scene, camera);
}

function syncOut() {
  $('hourOut').textContent = state.hour.toFixed(1) + 'h';
  $('cumulusOut').textContent = Math.round(state.cumulusDensity * 100) + '%';
  $('stratusOut').textContent = Math.round(state.stratusDensity * 100) + '%';
  $('boundsOut').textContent = state.bounds.toLocaleString() + ' u';
  $('precipIntensityOut').textContent = Math.round(state.precipIntensity * 100) + '%';
  $('windSpeedOut').textContent = state.windSpeedKt + ' kt';
  $('windHeadingOut').textContent = state.windHeadingDeg + '\u00b0';
  $('windGustOut').textContent = state.windGustKt + ' kt';
  $('visibilityOut').textContent = state.visibilitySm + ' sm';
  const sky = skyForHour(state.hour);
  $('specOut').textContent = JSON.stringify({
    hour: state.hour, isNight: sky.isNight, elevation: Number(sky.elevation.toFixed(2)),
    cumulus: { on: state.cumulusOn, density: state.cumulusDensity },
    stratus: { on: state.stratusOn, density: state.stratusDensity },
    precip: { type: state.precipType, intensity: state.precipIntensity },
    wind: { speedKt: state.windSpeedKt, headingDeg: state.windHeadingDeg, gustKt: state.windGustKt },
    visibilitySm: state.visibilitySm,
    seed: state.seed, bounds: state.bounds,
  }, null, 1);
  // Radio weather-report text generation, driven by the same state the sky/clouds/wind/visibility use.
  const report = buildWeatherReport({
    hour: state.hour,
    cumulus: state.cumulusOn ? { density: state.cumulusDensity, altitude: 900 } : null,
    stratus: state.stratusOn ? { density: state.stratusDensity, altitude: 2200 } : null,
    windDirDeg: state.windHeadingDeg, windSpeedKts: state.windSpeedKt, gustKts: state.windGustKt || null,
    visibilitySm: state.visibilitySm,
  });
  $('reportOut').textContent = report.text + '\n\n' + report.spoken;
}

function update() {
  applySky();
  rebuildClouds();
  applyPrecip();
  syncOut();
  render();
}

function resize() {
  const r = canvas.getBoundingClientRect();
  camera.aspect = r.width / r.height;
  camera.updateProjectionMatrix();
  renderer.setSize(r.width, r.height, false);
  render();
}
new ResizeObserver(resize).observe(canvas);

// ------------------------------------------------------------------ UI wiring
$('hour').addEventListener('input', (e) => { state.hour = Number(e.target.value); applySky(); syncOut(); render(); });
$('cumulusOn').addEventListener('change', (e) => { state.cumulusOn = e.target.checked; update(); });
$('stratusOn').addEventListener('change', (e) => { state.stratusOn = e.target.checked; update(); });
$('cumulusDensity').addEventListener('input', (e) => { state.cumulusDensity = Number(e.target.value); update(); });
$('stratusDensity').addEventListener('input', (e) => { state.stratusDensity = Number(e.target.value); update(); });
$('seed').addEventListener('input', (e) => { state.seed = Number(e.target.value) || 0; update(); });
$('randomize').addEventListener('click', () => { state.seed = Math.floor(Math.random() * 100000); $('seed').value = state.seed; update(); });
$('bounds').addEventListener('input', (e) => { state.bounds = Number(e.target.value); update(); });
$('precipType').addEventListener('change', (e) => { state.precipType = e.target.value; applyPrecip(); syncOut(); });
$('precipIntensity').addEventListener('input', (e) => { state.precipIntensity = Number(e.target.value); applyPrecip(); syncOut(); });
$('windSpeed').addEventListener('input', (e) => { state.windSpeedKt = Number(e.target.value); wind.set({ speedKt: state.windSpeedKt }); syncOut(); });
$('windHeading').addEventListener('input', (e) => { state.windHeadingDeg = Number(e.target.value); wind.set({ headingDeg: state.windHeadingDeg }); syncOut(); });
$('windGust').addEventListener('input', (e) => { state.windGustKt = Number(e.target.value); wind.set({ gustKt: state.windGustKt }); syncOut(); });
$('visibility').addEventListener('input', (e) => { state.visibilitySm = Number(e.target.value); applySky(); syncOut(); });
document.querySelectorAll('[data-hour]').forEach((b) => b.addEventListener('click', () => { state.hour = Number(b.dataset.hour); $('hour').value = state.hour; applySky(); syncOut(); render(); }));

$('presetClear').addEventListener('click', () => setState({ cumulusOn: true, cumulusDensity: 0, stratusOn: false, stratusDensity: 0 }));
$('presetFair').addEventListener('click', () => setState({ cumulusOn: true, cumulusDensity: 0.5, stratusOn: false, stratusDensity: 0 }));
$('presetOvercast').addEventListener('click', () => setState({ cumulusOn: false, cumulusDensity: 0, stratusOn: true, stratusDensity: 0.9 }));
$('presetMixed').addEventListener('click', () => setState({ cumulusOn: true, cumulusDensity: 0.4, stratusOn: true, stratusDensity: 0.5 }));

function setState(partial) {
  Object.assign(state, partial);
  if ('hour' in partial) $('hour').value = state.hour;
  $('cumulusOn').checked = state.cumulusOn;
  $('stratusOn').checked = state.stratusOn;
  $('cumulusDensity').value = state.cumulusDensity;
  $('stratusDensity').value = state.stratusDensity;
  $('seed').value = state.seed;
  if ('bounds' in partial) $('bounds').value = state.bounds;
  if ('precipType' in partial) $('precipType').value = state.precipType;
  if ('precipIntensity' in partial) $('precipIntensity').value = state.precipIntensity;
  if ('windSpeedKt' in partial) { $('windSpeed').value = state.windSpeedKt; wind.set({ speedKt: state.windSpeedKt }); }
  if ('windHeadingDeg' in partial) { $('windHeading').value = state.windHeadingDeg; wind.set({ headingDeg: state.windHeadingDeg }); }
  if ('windGustKt' in partial) { $('windGust').value = state.windGustKt; wind.set({ gustKt: state.windGustKt }); }
  if ('visibilitySm' in partial) $('visibility').value = state.visibilitySm;
  update();
}

// --------------------------------------------------- animation + test hooks
let paused = false;
let clock = new THREE.Clock();
let lastElapsedMs = null;
function tick() {
  if (!paused) {
    const t = clock.getElapsedTime() * 1000;
    const dt = lastElapsedMs == null ? 0 : Math.max(0, Math.min(0.25, (t - lastElapsedMs) / 1000));
    lastElapsedMs = t;
    if (stratusMesh) updateStratusTime(stratusMesh, t);
    if (dt > 0) {
      const w = wind.update(dt);
      if (cumulusMesh) { cumulusMesh.position.x += w.x * dt; cumulusMesh.position.z += w.z * dt; }
      if (stratusMesh) { stratusMesh.position.x += w.x * dt; stratusMesh.position.z += w.z * dt; }
      precip.setWind(w.x, w.z);
      precip.update(dt);
    }
    precip.group.position.set(camera.position.x, 0, camera.position.z);
    render();
  }
  requestAnimationFrame(tick);
}

window.demo = {
  VERSION,
  renderer, scene, camera,
  set: (partial) => setState(partial),
  info: () => ({ state: { ...state }, sky: skyForHour(state.hour) }),
  pause: () => { paused = true; },
  resume: () => { paused = false; },
  /** Advance the demo's own frame loop by `seconds` of simulated time without real wall-clock waits. */
  advance: (seconds, dtStep = 1 / 30) => {
    const n = Math.max(1, Math.round(seconds / dtStep));
    for (let i = 0; i < n; i++) {
      const w = wind.update(dtStep);
      if (cumulusMesh) { cumulusMesh.position.x += w.x * dtStep; cumulusMesh.position.z += w.z * dtStep; }
      if (stratusMesh) { stratusMesh.position.x += w.x * dtStep; stratusMesh.position.z += w.z * dtStep; }
      precip.setWind(w.x, w.z);
      precip.update(dtStep);
    }
    precip.group.position.set(camera.position.x, 0, camera.position.z);
    render();
  },
  render,
  gpu: () => {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  },
  precip, wind,
};

resize();
update();
requestAnimationFrame(tick);
