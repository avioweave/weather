// Type declarations for @lewismoten/avioweave-weather. Hand-written (the package itself is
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
}
export const CLOUD_TYPES: { cumulus: CloudTypeDef; stratus: CloudTypeDef };
export const TYPE_KEYS: string[];
export function normalizeType(t: string): 'cumulus' | 'stratus';
export function mergeCloudType(type: string, overrides?: Partial<CloudTypeDef>): CloudTypeDef;

// ---- build.js ---------------------------------------------------------------
export interface CloudLayerOptions {
  seed?: number | string;
  density?: number;
  bounds?: number;
  altitude?: number;
  typeOverrides?: Partial<CloudTypeDef>;
}
export interface CumulusPuff { dx: number; dy: number; dz: number; r: number; }
export interface CumulusCluster { x: number; y: number; z: number; puffs: CumulusPuff[]; seed: number; }
export interface CumulusLayerData {
  type: 'cumulus'; seed: number | string; density: number; altitude: number; bounds: number;
  clusters: CumulusCluster[]; baseColor: number; shadowColor: number;
}
export interface StratusLayerData {
  type: 'stratus'; seed: number | string; density: number; coverage: number; altitude: number;
  bounds: number; offsets: [number, number][]; baseColor: number;
}
export function buildCumulusLayerData(opts?: CloudLayerOptions): CumulusLayerData;
export function buildStratusLayerData(opts?: CloudLayerOptions): StratusLayerData;
export function buildCloudLayerData(type: 'cumulus' | 'stratus', opts?: CloudLayerOptions): CumulusLayerData | StratusLayerData;

// ---- sky.js -------------------------------------------------------------
export interface SkyState {
  hour: number; elevation: number; azimuth: number; isNight: boolean; dayFactor: number;
  top: [number, number, number]; horizon: [number, number, number]; sunColor: [number, number, number];
  fogColor: [number, number, number]; sunIntensity: number; ambient: number;
}
export function skyForHour(hour: number): SkyState;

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

// ---- scene.js (Getting Started convenience API) ---------------------------
export interface WeatherSystemOptions {
  hour?: number;
  seed?: number | string;
  cumulusDensity?: number;
  stratusDensity?: number;
  bounds?: number;
  skyRadius?: number;
  groundSize?: number;
  groundColor?: number | null;
  cumulusTypeOverrides?: Partial<CloudTypeDef>;
  stratusTypeOverrides?: Partial<CloudTypeDef>;
}
export interface WeatherSystem {
  group: THREE.Group;
  ground: THREE.Mesh;
  readonly cumulusMesh: THREE.InstancedMesh | null;
  readonly stratusMesh: THREE.Mesh | null;
  readonly skyDome: THREE.Mesh | null;
  set(partial?: Partial<WeatherSystemOptions>): SkyState;
  tick(elapsedMs: number): void;
  sky(): SkyState;
  dispose(): void;
}
export function createWeatherSystem(options?: WeatherSystemOptions): WeatherSystem;

// ---- report.js (radio weather-report text generation) ---------------------
export interface WeatherReportOptions {
  hour?: number;
  cumulus?: { density: number; altitude: number } | null;
  stratus?: { density: number; altitude: number } | null;
  stationId?: string;
  windDirDeg?: number;
  windSpeedKts?: number;
  gustKts?: number | null;
  visibilitySm?: number;
  temperatureC?: number;
  dewpointC?: number;
  altimeterInHg?: number;
}
export interface CloudLayerReport { code: 'FEW' | 'SCT' | 'BKN' | 'OVC'; label: string; altitudeFt: number; okta: number; }
export interface WeatherReport {
  stationId: string; hour: number; isNight: boolean;
  wind: { directionDeg: number; speedKts: number; gustKts: number | null };
  visibilitySm: number; temperatureC: number; dewpointC: number; altimeterInHg: number;
  cloudLayers: CloudLayerReport[]; ceilingFt: number | null;
  flightCategory: 'VFR' | 'MVFR' | 'IFR' | 'LIFR';
  text: string; spoken: string;
}
export function buildWeatherReport(opts?: WeatherReportOptions): WeatherReport;
