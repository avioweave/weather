// Turns build.js's plain data into real three.js objects: instanced puff geometry for
// cumulus, a procedural noise shader (GLSL fbm, no texture) for the stratus sheet, a vertex
// gradient sky dome, and a simple ground plane.
import * as THREE from 'three';
import { CLOUD_TYPES } from './catalog.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _c = new THREE.Color();

/** Instanced puff-sphere geometry for a cumulus layer (real volumetric-looking geometry, not a sprite). */
export function buildCumulusMesh(data, { detail = 2 } = {}) {
  const def = CLOUD_TYPES.cumulus;
  const geo = new THREE.IcosahedronGeometry(1, detail); // smoother puff, still cheap to instance many times
  const mat = new THREE.MeshStandardMaterial({
    flatShading: false, roughness: 0.95, metalness: 0, transparent: true, opacity: 0.96,
    depthWrite: true,
  });
  let total = 0;
  for (const cl of data.clusters) total += cl.puffs.length;
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(total, 1));
  mesh.renderOrder = 1;
  let i = 0;
  const base = new THREE.Color(data.baseColor ?? def.baseColor);
  const shadow = new THREE.Color(data.shadowColor ?? def.shadowColor).lerp(base, 0.4); // keep puffs legibly bright, not grey rock
  for (const cl of data.clusters) {
    for (const pf of cl.puffs) {
      _p.set(cl.x + pf.dx, cl.y + pf.dy, cl.z + pf.dz);
      _s.set(pf.r, pf.r * 0.78, pf.r); // flatten slightly: round top, flatter base
      _q.identity();
      _m.compose(_p, _q, _s);
      mesh.setMatrixAt(i, _m);
      // Darker toward the base puffs (lower dy) for a cheap ambient-occlusion look.
      const t = Math.min(1, Math.max(0, pf.dy / (pf.r * 0.35 + 1e-6)));
      _c.copy(shadow).lerp(base, 0.35 + 0.65 * t);
      mesh.setColorAt(i, _c);
      i++;
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.userData = { type: data.type ?? 'cumulus', count: total, severe: !!data.severe };
  return mesh;
}

const STRATUS_VERT = `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
// Procedural fbm noise generated entirely in GLSL at render time — no image texture involved.
const STRATUS_FRAG = `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uCoverage;
  uniform vec3 uColor;
  uniform vec2 uOffsets[3];
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
  }
  float fbm(vec2 p) {
    float v = 0.0, amp = 0.5;
    for (int i = 0; i < 5; i++) { v += amp * noise(p); p *= 2.02; amp *= 0.55; }
    return v;
  }
  void main() {
    vec2 p = vUv * 18.0 + uOffsets[0] + vec2(uTime * 0.004, uTime * 0.002);
    float n = fbm(p) * 0.65 + fbm(p * 0.37 + uOffsets[1]) * 0.35;
    float edge = smoothstep(0.0, 0.08, 1.0 - length(vUv - 0.5) * 1.5);
    float a = smoothstep(1.0 - uCoverage - 0.18, 1.0 - uCoverage + 0.12, n) * edge;
    gl_FragColor = vec4(uColor, a * 0.92);
  }
`;

/** A large flat sheet driven by a procedural noise shader — real generated texture, not a static image. */
export function buildStratusMesh(data) {
  const def = CLOUD_TYPES.stratus;
  const size = data.bounds * 2;
  const geo = new THREE.PlaneGeometry(size, size, 1, 1);
  const mat = new THREE.ShaderMaterial({
    vertexShader: STRATUS_VERT,
    fragmentShader: STRATUS_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uCoverage: { value: data.coverage },
      uColor: { value: new THREE.Color(data.baseColor ?? def.baseColor) },
      uOffsets: { value: (data.offsets || [[0, 0], [0, 0], [0, 0]]).map(([x, y]) => new THREE.Vector2(x, y)) },
    },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = data.altitude;
  mesh.userData = { type: 'stratus', coverage: data.coverage };
  mesh.visible = data.coverage > 0.001;
  return mesh;
}

export function updateStratusTime(mesh, t) {
  if (mesh?.material?.uniforms?.uTime) mesh.material.uniforms.uTime.value = t;
}

const SKY_VERT = `varying vec3 vWorldPos; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWorldPos = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const SKY_FRAG = `
  varying vec3 vWorldPos;
  uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uSunColor; uniform vec3 uSunDir;
  void main() {
    float h = clamp(normalize(vWorldPos).y, -1.0, 1.0);
    vec3 col = mix(uHorizon, uTop, smoothstep(-0.02, 0.6, h));
    float sunAmt = pow(max(dot(normalize(vWorldPos), normalize(uSunDir)), 0.0), 64.0);
    col += uSunColor * sunAmt * 0.9;
    gl_FragColor = vec4(col, 1.0);
  }
`;

/** Gradient sky dome (top -> horizon) + a simple directional sun glow, driven by sky.js's colours.
 *  `radius`/`widthSegments`/`heightSegments` are configurable so a consumer whose world/camera far
 *  plane isn't tuned to this package's own demo (12000 units) can match their own scale/perf budget. */
export function buildSkyDome(sky, radius = 12000, { widthSegments = 24, heightSegments = 16 } = {}) {
  const geo = new THREE.SphereGeometry(radius, widthSegments, heightSegments);
  const mat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(sky.top[0], sky.top[1], sky.top[2]) },
      uHorizon: { value: new THREE.Color(sky.horizon[0], sky.horizon[1], sky.horizon[2]) },
      uSunColor: { value: new THREE.Color(sky.sunColor[0], sky.sunColor[1], sky.sunColor[2]) },
      uSunDir: { value: sunDirectionVector(sky) },
    },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -1;
  return mesh;
}

export function sunDirectionVector(sky) {
  const el = sky.elevation, az = sky.azimuth;
  const y = Math.sin(Math.max(el, -0.15) * Math.PI * 0.5 + 0); // keep a visible glow slightly below horizon too
  return new THREE.Vector3(Math.cos(az), Math.max(0.02, el), Math.sin(az)).normalize();
}

export function updateSkyDome(mesh, sky) {
  const u = mesh.material.uniforms;
  u.uTop.value.setRGB(sky.top[0], sky.top[1], sky.top[2]);
  u.uHorizon.value.setRGB(sky.horizon[0], sky.horizon[1], sky.horizon[2]);
  u.uSunColor.value.setRGB(sky.sunColor[0], sky.sunColor[1], sky.sunColor[2]);
  u.uSunDir.value.copy(sunDirectionVector(sky));
}

/** A simple flat ground plane out to the horizon, tinted to roughly match the sky's ambient level. */
export function buildGround(size = 24000, color = 0x3f5a3a) {
  const geo = new THREE.PlaneGeometry(size, size);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 1 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

/**
 * Tint a ground colour by the current sky's ambient level, so a flat ground plane dims toward
 * night and brightens by day without a consumer having to re-derive the blend themselves (this is
 * the exact tint math the demo used to inline). `base` is linear-ish RGB 0..1 at full daylight;
 * tunable via `night`/`dayMix` for a non-green ground (sand, snow, water) instead of the grass
 * default baked into buildGround's own colour.
 */
export function groundColorForSky(sky, { base = [0.36, 0.5, 0.31], night = [0.18, 0.28, 0.17], dayMix = 0.18 } = {}) {
  const amb = sky?.ambient ?? 1;
  return [
    night[0] + base[0] * dayMix + amb * (base[0] - night[0]),
    night[1] + base[1] * dayMix + amb * (base[1] - night[1]),
    night[2] + base[2] * dayMix + amb * (base[2] - night[2]),
  ].map((v) => Math.max(0, Math.min(1, v)));
}
