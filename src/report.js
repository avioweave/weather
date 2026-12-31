// Radio weather-report text generation (AWOS/ASOS/ATIS-style automated broadcast) — one of the
// explicit "out of scope for v1" Vision items now built out as a real feature. Pure data/text, no
// three.js dependency, driven by the same `skyForHour()`/cloud-layer state the sky/clouds use, so
// a consumer gets a textual report that is actually consistent with what's rendered.
//
// This does NOT synthesize audio — reusing radio-chatter's voice pipeline for that is still a
// separate future pass (see README Vision) — but it produces both a plain-English line and an
// ICAO/METAR-style phonetic script ready to hand to any TTS layer.
import { skyForHour } from './sky.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const PHONETIC_DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'niner'];

function spokenNumber(n, { pad = 0 } = {}) {
  const s = String(Math.round(n)).padStart(pad, '0');
  return s.split('').map((c) => (c === '-' ? 'minus' : PHONETIC_DIGITS[Number(c)] ?? c)).join(' ');
}

/** Sky-condition coding, loosely modelled on METAR okta bands (SKC/FEW/SCT/BKN/OVC). */
function cloudLayerFor(density, altitude) {
  const okta = clamp01(density) * 8;
  let code, label;
  if (okta < 0.5) return null; // not reported at all, matches real METAR SKC-by-omission style
  if (okta < 2) { code = 'FEW'; label = 'a few'; }
  else if (okta < 4) { code = 'SCT'; label = 'scattered'; }
  else if (okta < 7) { code = 'BKN'; label = 'broken'; }
  else { code = 'OVC'; label = 'overcast'; }
  return { code, label, altitudeFt: Math.round(altitude * 3.28084), okta };
}

/** VFR/MVFR/IFR/LIFR flight category from ceiling (lowest BKN/OVC layer) + visibility, FAA bands. */
function flightCategory(ceilingFt, visibilitySm) {
  if (ceilingFt == null && visibilitySm >= 5) return 'VFR';
  if (ceilingFt != null && ceilingFt < 500) return 'LIFR';
  if (visibilitySm != null && visibilitySm < 1) return 'LIFR';
  if ((ceilingFt != null && ceilingFt < 1000) || (visibilitySm != null && visibilitySm < 3)) return 'IFR';
  if ((ceilingFt != null && ceilingFt < 3000) || (visibilitySm != null && visibilitySm < 5)) return 'MVFR';
  return 'VFR';
}

/**
 * Build a structured + text radio weather report for the current simulated conditions.
 *
 * The sky/cloud model here only simulates light and cloud cover, not temperature/wind/pressure —
 * those are real atmospheric quantities this package doesn't model, so they're accepted as
 * optional inputs with plain generic defaults (a calm, standard-pressure day) rather than guessed
 * from sky colour. Pass real values from your own sim for an accurate report.
 *
 * @param {object} opts
 * @param {number} [opts.hour=12] - 0..24, used for skyForHour() and the "time" line.
 * @param {object} [opts.cumulus] - {density, altitude} in the same units as buildCumulusLayerData.
 * @param {object} [opts.stratus] - {density, altitude}.
 * @param {string} [opts.stationId='KAVW'] - 4-letter station identifier for the report header.
 * @param {number} [opts.windDirDeg=0] - 0..360, 0 = calm.
 * @param {number} [opts.windSpeedKts=0]
 * @param {number} [opts.gustKts]
 * @param {number} [opts.visibilitySm=10] - statute miles.
 * @param {number} [opts.temperatureC=15]
 * @param {number} [opts.dewpointC=10]
 * @param {number} [opts.altimeterInHg=29.92]
 */
export function buildWeatherReport(opts = {}) {
  const {
    hour = 12, cumulus = null, stratus = null, stationId = 'KAVW',
    windDirDeg = 0, windSpeedKts = 0, gustKts = null, visibilitySm = 10,
    temperatureC = 15, dewpointC = 10, altimeterInHg = 29.92,
  } = opts;
  const sky = skyForHour(hour);
  const layers = [cumulus, stratus]
    .map((c) => (c ? cloudLayerFor(c.density ?? 0, c.altitude ?? 0) : null))
    .filter(Boolean)
    .sort((a, b) => a.altitudeFt - b.altitudeFt);
  const ceilingLayer = layers.find((l) => l.code === 'BKN' || l.code === 'OVC') || null;
  const category = flightCategory(ceilingLayer ? ceilingLayer.altitudeFt : null, visibilitySm);

  const windText = windSpeedKts <= 0
    ? 'Wind calm'
    : `Wind ${String(Math.round(windDirDeg)).padStart(3, '0')} at ${Math.round(windSpeedKts)}${gustKts ? ` gusting ${Math.round(gustKts)}` : ''} knots`;
  const skyText = layers.length === 0
    ? (sky.isNight ? 'Sky clear' : 'Sky clear')
    : layers.map((l) => `${l.label} clouds at ${l.altitudeFt.toLocaleString()} feet`).join(', ');

  const text = [
    `${stationId} automated weather observation, ${sky.isNight ? 'night' : 'day'}.`,
    `${windText}.`,
    `Visibility ${visibilitySm} statute miles.`,
    `${skyText}.`,
    `Temperature ${Math.round(temperatureC)} Celsius, dewpoint ${Math.round(dewpointC)} Celsius.`,
    `Altimeter ${altimeterInHg.toFixed(2)} inches.`,
    `Flight category ${category}.`,
  ].join(' ');

  const spoken = [
    `${stationId.split('').join(' ')} automated weather observation.`,
    windSpeedKts <= 0 ? 'Wind calm.' : `Wind ${spokenNumber(windDirDeg, { pad: 3 })} at ${spokenNumber(windSpeedKts)} knots${gustKts ? `, gusting ${spokenNumber(gustKts)}` : ''}.`,
    `Visibility ${spokenNumber(visibilitySm)}.`,
    layers.length === 0 ? 'Sky clear.' : layers.map((l) => `${l.code} ${spokenNumber(l.altitudeFt / 100)}`).join(', ') + '.',
    `Temperature ${spokenNumber(temperatureC)}, dewpoint ${spokenNumber(dewpointC)}.`,
    `Altimeter ${spokenNumber(Math.round(altimeterInHg * 100))}.`,
  ].join(' ');

  return {
    stationId, hour: sky.hour, isNight: sky.isNight,
    wind: { directionDeg: windDirDeg, speedKts: windSpeedKts, gustKts },
    visibilitySm, temperatureC, dewpointC, altimeterInHg,
    cloudLayers: layers, ceilingFt: ceilingLayer ? ceilingLayer.altitudeFt : null,
    flightCategory: category,
    text, spoken,
  };
}
