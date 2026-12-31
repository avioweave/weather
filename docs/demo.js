// AvioWeave Weather demo. window.demo exposes a small API for the headless browser test.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import {
  VERSION, buildCumulusLayerData, buildStratusLayerData, buildCumulusMesh, buildStratusMesh,
  updateStratusTime, buildSkyDome, updateSkyDome, buildGround, skyForHour, groundColorForSky,
  buildWeatherReport,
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

const state = {
  hour: 14, seed: 7,
  cumulusOn: true, cumulusDensity: 0.5,
  stratusOn: true, stratusDensity: 0.3,
  bounds: 6000,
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
  const sc = (c) => new THREE.Color(c[0], c[1], c[2]);
  scene.fog = new THREE.Fog(sc(sky.fogColor).getHex(), 3000, 17000);
  sun.color.copy(sc(sky.sunColor));
  sun.intensity = sky.sunIntensity;
  const az = sky.azimuth, el = Math.max(sky.elevation, 0.05);
  sun.position.set(Math.cos(az) * 4000, el * 4000 + 200, Math.sin(az) * 4000);
  ambient.intensity = 0.25 + sky.ambient * 0.6;
  // Dogfooding the library's own groundColorForSky() instead of hand-rolling the same blend here.
  const [gr, gg, gb] = groundColorForSky(sky);
  ground.material.color.setRGB(gr, gg, gb);
  return sky;
}

function render() {
  renderer.render(scene, camera);
}

function syncOut() {
  $('hourOut').textContent = state.hour.toFixed(1) + 'h';
  $('cumulusOut').textContent = Math.round(state.cumulusDensity * 100) + '%';
  $('stratusOut').textContent = Math.round(state.stratusDensity * 100) + '%';
  $('boundsOut').textContent = state.bounds.toLocaleString() + ' u';
  const sky = skyForHour(state.hour);
  $('specOut').textContent = JSON.stringify({
    hour: state.hour, isNight: sky.isNight, elevation: Number(sky.elevation.toFixed(2)),
    cumulus: { on: state.cumulusOn, density: state.cumulusDensity },
    stratus: { on: state.stratusOn, density: state.stratusDensity },
    seed: state.seed, bounds: state.bounds,
  }, null, 1);
  // Radio weather-report text generation, driven by the same state the sky/clouds use.
  const report = buildWeatherReport({
    hour: state.hour,
    cumulus: state.cumulusOn ? { density: state.cumulusDensity, altitude: 900 } : null,
    stratus: state.stratusOn ? { density: state.stratusDensity, altitude: 2200 } : null,
  });
  $('reportOut').textContent = report.text + '\n\n' + report.spoken;
}

function update() {
  applySky();
  rebuildClouds();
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
  update();
}

// --------------------------------------------------- animation + test hooks
let paused = false;
let clock = new THREE.Clock();
function tick() {
  if (!paused) {
    const t = clock.getElapsedTime() * 1000;
    if (stratusMesh) updateStratusTime(stratusMesh, t);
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
  render,
  gpu: () => {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  },
};

resize();
update();
requestAnimationFrame(tick);
