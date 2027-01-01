// Type declarations for @avioweave/weather. Hand-written (the package itself is
// plain JS, not TS-built) — kept in sync with src/*.js's own JSDoc; see PORTABILITY-ROADMAP.md.
import type * as THREE from 'three';

export const VERSION: string;

// ---- catalog.js -----------------------------------------------------------
export interface CloudTypeDef {
  label: string;
  puffy: boolean;
  altitudeRange: [number, number];
  baseColor: number;
  shadowColor?: number;
  maxClusters?: number;
  puffsPerCluster?: [number, number];
  clusterRadius?: [number, number];
  maxCoverage?: number;
  severe?: boolean;
}
export const CLOUD_TYPES: { cumulus: CloudTypeDef; stratus: CloudTypeDef; cumulonimbus: CloudTypeDef };
export const TYPE_KEYS: string[];
export function normalizeType(t: string): 'cumulus' | 'stratus' | 'cumulonimbus';
export function mergeCloudType(type: string, overrides?: Partial<CloudTypeDef>): CloudTypeDef;

// ---- build.js ---------------------------------------------------------------
export interface CloudLayerOptions {
  seed?: number | string;
  density?: number;
  bounds?: number;
  altitude?: number;
  typeOverrides?: Partial<CloudTypeDef>;
  type?: 'cumulus' | 'cumulonimbus';
}
export interface CumulusPuff { dx: number; dy: number; dz: number; r: number; }
export interface CumulusCluster { x: number; y: number; z: number; puffs: CumulusPuff[]; seed: number; }
export interface CumulusLayerData {
  type: 'cumulus' | 'cumulonimbus'; seed: number | string; density: number; altitude: number; bounds: number;
  clusters: CumulusCluster[]; baseColor: number; shadowColor: number; severe: boolean;
}
export interface StratusLayerData {
  type: 'stratus'; seed: number | string; density: number; coverage: number; altitude: number;
  bounds: number; offsets: [number, number][]; baseColor: number;
}
export function buildCumulusLayerData(opts?: CloudLayerOptions): CumulusLayerData;
export function buildStratusLayerData(opts?: Omit<CloudLayerOptions, 'type'>): StratusLayerData;
export function buildCloudLayerData(type: 'cumulus' | 'stratus' | 'cumulonimbus', opts?: CloudLayerOptions): CumulusLayerData | StratusLayerData;
export function buildCumulonimbusLayerData(opts?: Omit<CloudLayerOptions, 'type'>): CumulusLayerData;

// ---- sky.js -------------------------------------------------------------
export interface SeasonState {
  dayOfYear: number; amplitude: number; sunriseHour: number; sunsetHour: number;
  dayLengthHours: number; warmth: number;
}
export function seasonForDayOfYear(dayOfYear?: number): SeasonState;
export interface SkyState {
  hour: number; elevation: number; azimuth: number; isNight: boolean; dayFactor: number;
  top: [number, number, number]; horizon: [number, number, number]; sunColor: [number, number, number];
  fogColor: [number, number, number]; sunIntensity: number; ambient: number; season: SeasonState | null;
}
export function skyForHour(hour: number, opts?: { dayOfYear?: number | null }): SkyState;

// ---- mesh.js ---------------------------------------------------------------
export function buildCumulusMesh(data: CumulusLayerData, opts?: { detail?: number }): THREE.InstancedMesh;
export function buildStratusMesh(data: StratusLayerData): THREE.Mesh;
export function updateStratusTime(mesh: THREE.Mesh, elapsedMs: number): void;
export function buildSkyDome(sky: SkyState, radius?: number, opts?: { widthSegments?: number; heightSegments?: number }): THREE.Mesh;
export function updateSkyDome(mesh: THREE.Mesh, sky: SkyState): void;
export function sunDirectionVector(sky: SkyState): THREE.Vector3;
export function buildGround(size?: number, color?: number): THREE.Mesh;
export function groundColorForSky(
  sky: SkyState,
  opts?: { base?: [number, number, number]; night?: [number, number, number]; dayMix?: number },
): [number, number, number];

// ---- rng.js -------------------------------------------------------------
export function hashString(s: string): number;
export function makeRng(seed: number | string): () => number;
export function mixSeed(seed: number | string, salt: string | number): number;

// ---- wind.js --------------------------------------------------------------
export interface WindVector { x: number; z: number; speedMs: number; }
export function windVector(speedKt: number, headingDeg: number): WindVector;
export interface WindOptions { speedKt?: number; headingDeg?: number; gustKt?: number; seed?: number; }
export interface Wind {
  state: Required<WindOptions>;
  set(opts?: Partial<WindOptions>): void;
  update(dt: number): WindVector & { effectiveKt: number };
}
export function createWind(opts?: WindOptions): Wind;
export function metarWind(opts: { speedKt: number; headingDeg: number; gustKt?: number }): string;

// ---- precipitation.js -------------------------------------------------------
export interface PrecipitationOptions { bounds?: number; height?: number; }
export interface Precipitation {
  group: THREE.Group;
  state: { type: 'none' | 'rain' | 'snow'; intensity: number; bounds: number; height: number };
  setType(type: 'none' | 'rain' | 'snow'): void;
  setIntensity(intensity: number): void;
  setWind(x: number, z: number): void;
  update(dt: number): void;
  dispose(): void;
}
export function createPrecipitation(opts?: PrecipitationOptions): Precipitation;

// ---- visibility.js ----------------------------------------------------------
export function visibilityToFogDensity(visibilitySm: number): number;
export const VISIBILITY_PRESETS: { clear: number; haze: number; mist: number; fog: number; 'dense-fog': number; 'zero-zero': number };
export interface FogDescriptor { near: number; far: number; density: number; color: [number, number, number]; }
export function visibilityToFogRange(visibilitySm: number, opts?: { nearFactor?: number }): { near: number; far: number };
export function fogForSky(sky: SkyState, visibilitySm?: number): FogDescriptor;

// ---- lighting.js --------------------------------------------------------------
export function createSkyLights(): { sunLight: THREE.DirectionalLight; ambientLight: THREE.AmbientLight };
export function applySkyLighting(
  sky: SkyState,
  opts?: { sunLight?: THREE.DirectionalLight; ambientLight?: THREE.AmbientLight; distance?: number },
): void;

// ---- lightning.js -----------------------------------------------------------
export interface LightningOptions { seed?: number | string; intensity?: number; }
export interface LightningFlash { flashStrength: number; struck: boolean; }
export interface Lightning {
  state: { intensity: number; t: number };
  setIntensity(intensity: number): void;
  update(dt: number): LightningFlash;
}
export function createLightning(opts?: LightningOptions): Lightning;

// ---- scene.js (Getting Started convenience API) ---------------------------
export interface WeatherSystemOptions {
  hour?: number;
  dayOfYear?: number | null;
  seed?: number | string;
  cumulusDensity?: number;
  stratusDensity?: number;
  cumulonimbusDensity?: number;
  bounds?: number;
  skyRadius?: number;
  groundSize?: number;
  groundColor?: number | null;
  cumulusTypeOverrides?: Partial<CloudTypeDef>;
  stratusTypeOverrides?: Partial<CloudTypeDef>;
  cumulonimbusTypeOverrides?: Partial<CloudTypeDef>;
  lights?: boolean;
  precipType?: 'none' | 'rain' | 'snow';
  precipIntensity?: number;
  windSpeedKt?: number;
  windHeadingDeg?: number;
  windGustKt?: number;
  visibilitySm?: number;
  lightningIntensity?: number;
}
export interface WeatherSystem {
  group: THREE.Group;
  ground: THREE.Mesh;
  precipGroup: THREE.Group;
  readonly cumulusMesh: THREE.InstancedMesh | null;
  readonly stratusMesh: THREE.Mesh | null;
  readonly cumulonimbusMesh: THREE.InstancedMesh | null;
  readonly skyDome: THREE.Mesh | null;
  readonly sunLight: THREE.DirectionalLight | null;
  readonly ambientLight: THREE.AmbientLight | null;
  set(partial?: Partial<WeatherSystemOptions>): SkyState;
  tick(elapsedMs: number, camera?: THREE.Object3D): void;
  wind(): Required<WindOptions>;
  fog(): FogDescriptor;
  sky(): SkyState;
  lightning: { state: { intensity: number; t: number } };
  dispose(): void;
}
export function createWeatherSystem(options?: WeatherSystemOptions): WeatherSystem;

// ---- report.js (radio weather-report text generation) ---------------------
export interface WeatherReportOptions {
  hour?: number;
  dayOfYear?: number;
  cumulus?: { density: number; altitude: number } | null;
  stratus?: { density: number; altitude: number } | null;
  cumulonimbus?: { density: number; altitude: number } | null;
  thunderstorm?: boolean;
  precipType?: 'none' | 'rain' | 'snow';
  precipIntensity?: number;
  stationId?: string;
  windDirDeg?: number;
  windSpeedKts?: number;
  gustKts?: number | null;
  visibilitySm?: number;
  temperatureC?: number;
  dewpointC?: number;
  altimeterInHg?: number;
}
export interface CloudLayerReport { code: 'FEW' | 'SCT' | 'BKN' | 'OVC'; label: string; altitudeFt: number; okta: number; cb?: boolean; }
export interface WeatherReport {
  stationId: string; hour: number; isNight: boolean;
  wind: { directionDeg: number; speedKts: number; gustKts: number | null };
  visibilitySm: number; temperatureC: number; dewpointC: number; altimeterInHg: number;
  presentWeather: string | null; thunderstorm: boolean;
  cloudLayers: CloudLayerReport[]; ceilingFt: number | null;
  flightCategory: 'VFR' | 'MVFR' | 'IFR' | 'LIFR';
  text: string; spoken: string;
}
export function buildWeatherReport(opts?: WeatherReportOptions): WeatherReport;
