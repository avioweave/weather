// Precipitation: real GPU particle systems (THREE.Points) for rain (elongated streak sprites, fast
// fall) and snow (soft round flakes, slower fall with a side sway), both drawn procedurally (canvas
// textures generated at runtime, no image downloads) and driven by wind.js's drift vector.
import * as THREE from 'three';

const MAX_PARTICLES = 6000;

function rainStreakCanvas(w = 8, h = 64) {
  if (typeof document === 'undefined') return null; // no DOM (e.g. a plain `node --test` env): skip the texture
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(210,230,255,0)');
  g.addColorStop(0.5, 'rgba(210,230,255,0.85)');
  g.addColorStop(1, 'rgba(210,230,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(w * 0.35, 0, w * 0.3, h);
  return c;
}

function snowFlakeCanvas(size = 32) {
  if (typeof document === 'undefined') return null; // no DOM: skip the texture, geometry/material still build fine
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.6)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2); ctx.fill();
  return c;
}

function makeSystem(texCanvas, { size, color = 0xffffff } = {}) {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(MAX_PARTICLES * 3);
  const seeds = new Float32Array(MAX_PARTICLES);
  for (let i = 0; i < MAX_PARTICLES; i++) seeds[i] = Math.random();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.setDrawRange(0, 0);
  const tex = texCanvas ? new THREE.CanvasTexture(texCanvas) : null;
  const mat = new THREE.PointsMaterial({ map: tex, size, sizeAttenuation: true, transparent: true, depthWrite: false, color });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, geo, positions, seeds, mat };
}

/**
 * Creates a precipitation emitter. `type` is 'none' | 'rain' | 'snow'. `bounds` is the box half-
 * extent (world units) particles live inside, matching the same `bounds` option used for cloud
 * scatter elsewhere in this package, so it fits the same scene without a second scale to tune.
 * `height` is how far above the ground particles spawn/fall before recycling to the top.
 */
export function createPrecipitation({ bounds = 6000, height = 2500 } = {}) {
  const rain = makeSystem(rainStreakCanvas(8, 64), { size: bounds * 0.006, color: 0xcfe0ff });
  const snow = makeSystem(snowFlakeCanvas(32), { size: bounds * 0.0026, color: 0xffffff });
  const group = new THREE.Group();
  group.add(rain.points, snow.points);

  const state = { type: 'none', intensity: 0, bounds, height, wind: { x: 0, z: 0 }, t: 0 };

  function respawn(sys, i) {
    sys.positions[i * 3] = (Math.random() * 2 - 1) * state.bounds;
    sys.positions[i * 3 + 1] = Math.random() * state.height;
    sys.positions[i * 3 + 2] = (Math.random() * 2 - 1) * state.bounds;
  }

  function activeSystem() { return state.type === 'snow' ? snow : rain; }
  function idleSystem() { return state.type === 'snow' ? rain : snow; }

  function setType(type) {
    state.type = type;
    apply();
  }
  function setIntensity(intensity) {
    state.intensity = Math.max(0, Math.min(1, intensity));
    apply();
  }
  function apply() {
    const count = state.type === 'none' ? 0 : Math.round(state.intensity * MAX_PARTICLES);
    const active = activeSystem(), idle = idleSystem();
    for (let i = 0; i < count; i++) respawn(active, i);
    active.geo.setDrawRange(0, count);
    idle.geo.setDrawRange(0, 0);
    active.mat.opacity = 0.35 + state.intensity * 0.5;
  }
  function setWind(x, z) { state.wind.x = x; state.wind.z = z; }

  /** Advance dt seconds: falls, drifts with wind, snow sways, recycles to the top when it hits the ground. */
  function update(dt) {
    if (state.type === 'none') return;
    state.t += dt;
    const sys = activeSystem();
    const n = sys.geo.drawRange.count;
    const fallSpeed = state.type === 'snow' ? 3 : 24;
    const sway = state.type === 'snow' ? 0.15 : 0;
    for (let i = 0; i < n; i++) {
      const idx = i * 3;
      sys.positions[idx + 1] -= fallSpeed * dt;
      sys.positions[idx] += state.wind.x * dt + (sway ? Math.sin(state.t * 1.3 + sys.seeds[i] * 50) * sway : 0);
      sys.positions[idx + 2] += state.wind.z * dt;
      if (sys.positions[idx + 1] < 0) {
        sys.positions[idx + 1] = state.height;
        sys.positions[idx] = (Math.random() * 2 - 1) * state.bounds;
        sys.positions[idx + 2] = (Math.random() * 2 - 1) * state.bounds;
      }
    }
    sys.geo.attributes.position.needsUpdate = true;
  }

  function dispose() {
    rain.geo.dispose(); rain.mat.dispose(); rain.mat.map?.dispose();
    snow.geo.dispose(); snow.mat.dispose(); snow.mat.map?.dispose();
  }

  return { group, state, setType, setIntensity, setWind, update, dispose };
}
