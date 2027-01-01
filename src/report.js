// Radio weather-report text generation (AWOS/ASOS/ATIS-style automated broadcast) — one of the
// explicit "out of scope for v1" Vision items now built out as a real feature. Pure data/text, no
// three.js dependency, driven by the same `skyForHour()`/cloud-layer/precipitation state the
// sky/clouds/particles use, so a consumer gets a textual report that is actually consistent with
// what's rendered and falling on screen (see precipType/precipIntensity/cumulonimbus below — a
// past version of this report could say "Sky clear" while rain was visibly falling in the demo).
//
// This does NOT synthesize audio — reusing radio-chatter's voice pipeline for that is still a
// separate future pass (see README Vision) — but it produces both a plain-English line and an
// ICAO/METAR-style phonetic script ready to hand to any TTS layer.
import { skyForHour, seasonForDayOfYear } from './sky.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const PHONETIC_DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'niner'];

function spokenNumber(n, { pad = 0 } = {}) {
  const s = String(Math.round(n)).padStart(pad, '0');
  return s.split('').map((c) => (c === '-' ? 'minus' : PHONETIC_DIGITS[Number(c)] ?? c)).join(' ');
}

/** Sky-condition coding, loosely modelled on METAR okta bands (SKC/FEW/SCT/BKN/OVC). */
function cloudLayerFor(density, altitude, extra = {}) {
  const okta = clamp01(density) * 8;
  let code, label;
  if (okta < 0.5) return null; // not reported at all, matches real METAR SKC-by-omission style
  if (okta < 2) { code = 'FEW'; label = 'a few'; }
  else if (okta < 4) { code = 'SCT'; label = 'scattered'; }
  else if (okta < 7) { code = 'BKN'; label = 'broken'; }
  else { code = 'OVC'; label = 'overcast'; }
  return { code, label, altitudeFt: Math.round(altitude * 3.28084), okta, ...extra };
}

/** METAR-style present-weather group for precipitation: intensity prefix (- light, none =
 *  moderate, + heavy) + phenomenon code (RA rain, SN snow), e.g. "-RA", "SN", "+SN". Thunderstorm
 *  prefixes with TS (e.g. "TSRA") regardless of precip type/intensity, matching real METAR usage
 *  where TS is reported whether or not rain is currently falling from the storm cell. */
function presentWeatherFor(precipType, precipIntensity, thunderstorm) {
  const i = clamp01(precipIntensity ?? 0);
  let base = '';
  if (precipType === 'rain' && i > 0) base = (i < 0.35 ? '-RA' : i > 0.7 ? '+RA' : 'RA');
  else if (precipType === 'snow' && i > 0) base = (i < 0.35 ? '-SN' : i > 0.7 ? '+SN' : 'SN');
  if (thunderstorm) return base ? `TS${base}` : 'TS';
  return base || null;
}

const PRESENT_WEATHER_TEXT = {
  '-RA': 'light rain', 'RA': 'rain', '+RA': 'heavy rain',
  '-SN': 'light snow', 'SN': 'snow', '+SN': 'heavy snow',
  'TS': 'a thunderstorm', 'TSRA': 'a thunderstorm with rain', 'TS-RA': 'a thunderstorm with light rain', 'TS+RA': 'a thunderstorm with heavy rain',
  'TSSN': 'a thunderstorm with snow', 'TS-SN': 'a thunderstorm with light snow', 'TS+SN': 'a thunderstorm with heavy snow',
};
function presentWeatherText(code) {
  if (!code) return null;
  return PRESENT_WEATHER_TEXT[code] ?? code;
}
const PRESENT_WEATHER_SPOKEN = { ...PRESENT_WEATHER_TEXT, TS: 'thunderstorm' };

/** VFR/MVFR/IFR/LIFR flight category from ceiling (lowest BKN/OVC layer) + visibility, FAA bands.
 *  A thunderstorm (`TS...` present weather) always forces at least IFR: the FAA/AWOS convention is
 *  that convective activity (severe turbulence/wind-shear risk) downgrades the category even when
 *  ceiling and visibility alone would read VFR/MVFR. */
function flightCategory(ceilingFt, visibilitySm, thunderstorm) {
  let category;
  if (ceilingFt == null && visibilitySm >= 5) category = 'VFR';
  else if (ceilingFt != null && ceilingFt < 500) category = 'LIFR';
  else if (visibilitySm != null && visibilitySm < 1) category = 'LIFR';
  else if ((ceilingFt != null && ceilingFt < 1000) || (visibilitySm != null && visibilitySm < 3)) category = 'IFR';
  else if ((ceilingFt != null && ceilingFt < 3000) || (visibilitySm != null && visibilitySm < 5)) category = 'MVFR';
  else category = 'VFR';
  if (thunderstorm && (category === 'VFR' || category === 'MVFR')) category = 'IFR';
  return category;
}

/** Plain seasonal default for temperature/dewpoint when not supplied: a simple sinusoid between a
 *  cold-winter and warm-summer baseline, driven by seasonForDayOfYear()'s `warmth` (0 winter .. 1
 *  summer). This is a deliberately simple stand-in (no real climate data), same spirit as the
 *  report's existing "accepted as inputs, not simulated" note below — pass real values from your
 *  own sim/climate data for an accurate report; this only keeps `dayOfYear`-only calls plausible
 *  instead of reporting a fixed 15C/10C in the dead of a simulated winter. */
function seasonalDefaults(dayOfYear) {
  if (dayOfYear == null) return { temperatureC: 15, dewpointC: 10 };
  const { warmth } = seasonForDayOfYear(dayOfYear);
  return { temperatureC: Math.round(-5 + warmth * 25), dewpointC: Math.round(-8 + warmth * 20) };
}

/**
 * Build a structured + text radio weather report for the current simulated conditions.
 *
 * The sky/cloud model here only simulates light, cloud cover and (now) precipitation, not real
 * wind/pressure physics — temperature/dewpoint/altimeter are accepted as optional inputs (with
 * season-aware generic defaults, see `dayOfYear` below) rather than guessed from sky colour. Pass
 * real values from your own sim for a fully accurate report.
 *
 * @param {object} opts
 * @param {number} [opts.hour=12] - 0..24, used for skyForHour() and the "time" line.
 * @param {object} [opts.cumulus] - {density, altitude} in the same units as buildCumulusLayerData.
 * @param {object} [opts.stratus] - {density, altitude}.
 * @param {object} [opts.cumulonimbus] - {density, altitude} — a storm cell layer; also sets
 *   thunderstorm present weather (TS) and forces flight category to at least IFR, same as a real
 *   METAR. Pass `thunderstorm: true` directly if you aren't modelling cumulonimbus density but
 *   still want the report to reflect an active storm.
 * @param {boolean} [opts.thunderstorm=false] - force TS present weather / IFR+ category.
 * @param {'none'|'rain'|'snow'} [opts.precipType='none'] - matches createPrecipitation()'s type,
 *   so the report's present-weather line actually matches what's falling on screen.
 * @param {number} [opts.precipIntensity=0] - 0..1, matches createPrecipitation()'s intensity.
 * @param {string} [opts.stationId='KAVW'] - 4-letter station identifier for the report header.
 * @param {number} [opts.windDirDeg=0] - 0..360, 0 = calm.
 * @param {number} [opts.windSpeedKts=0]
 * @param {number} [opts.gustKts]
 * @param {number} [opts.visibilitySm=10] - statute miles.
 * @param {number} [opts.dayOfYear] - 1..365; when set (and temperatureC/dewpointC aren't given
 *   explicitly) drives a simple seasonal default temperature/dewpoint via seasonForDayOfYear().
 * @param {number} [opts.temperatureC] - defaults to a seasonal value if dayOfYear is set, else 15.
 * @param {number} [opts.dewpointC] - defaults to a seasonal value if dayOfYear is set, else 10.
 * @param {number} [opts.altimeterInHg=29.92]
 */
export function buildWeatherReport(opts = {}) {
  const seasonDefaults = seasonalDefaults(opts.dayOfYear);
  const {
    hour = 12, cumulus = null, stratus = null, cumulonimbus = null, thunderstorm = false,
    precipType = 'none', precipIntensity = 0,
    stationId = 'KAVW', windDirDeg = 0, windSpeedKts = 0, gustKts = null, visibilitySm = 10,
    temperatureC = seasonDefaults.temperatureC, dewpointC = seasonDefaults.dewpointC, altimeterInHg = 29.92,
  } = opts;
  const sky = skyForHour(hour, opts.dayOfYear != null ? { dayOfYear: opts.dayOfYear } : undefined);
  const isStorm = thunderstorm || !!cumulonimbus;
  const layers = [
    cumulus ? cloudLayerFor(cumulus.density ?? 0, cumulus.altitude ?? 0) : null,
    stratus ? cloudLayerFor(stratus.density ?? 0, stratus.altitude ?? 0) : null,
    cumulonimbus ? cloudLayerFor(cumulonimbus.density ?? 0, cumulonimbus.altitude ?? 0, { cb: true }) : null,
  ]
    .filter(Boolean)
    .sort((a, b) => a.altitudeFt - b.altitudeFt);
  const ceilingLayer = layers.find((l) => l.code === 'BKN' || l.code === 'OVC') || null;
  const category = flightCategory(ceilingLayer ? ceilingLayer.altitudeFt : null, visibilitySm, isStorm);

  const presentWeather = presentWeatherFor(precipType, precipIntensity, isStorm);

  const windText = windSpeedKts <= 0
    ? 'Wind calm'
    : `Wind ${String(Math.round(windDirDeg)).padStart(3, '0')} at ${Math.round(windSpeedKts)}${gustKts ? ` gusting ${Math.round(gustKts)}` : ''} knots`;
  const skyText = layers.length === 0
    ? 'Sky clear'
    : layers.map((l) => `${l.cb ? 'Cumulonimbus' : l.label} clouds at ${l.altitudeFt.toLocaleString()} feet`).join(', ');

  const text = [
    `${stationId} automated weather observation, ${sky.isNight ? 'night' : 'day'}.`,
    `${windText}.`,
    `Visibility ${visibilitySm} statute miles.`,
    presentWeather ? `${presentWeatherText(presentWeather)[0].toUpperCase()}${presentWeatherText(presentWeather).slice(1)}.` : null,
    `${skyText}.`,
    `Temperature ${Math.round(temperatureC)} Celsius, dewpoint ${Math.round(dewpointC)} Celsius.`,
    `Altimeter ${altimeterInHg.toFixed(2)} inches.`,
    `Flight category ${category}.`,
  ].filter(Boolean).join(' ');

  const spoken = [
    `${stationId.split('').join(' ')} automated weather observation.`,
    windSpeedKts <= 0 ? 'Wind calm.' : `Wind ${spokenNumber(windDirDeg, { pad: 3 })} at ${spokenNumber(windSpeedKts)} knots${gustKts ? `, gusting ${spokenNumber(gustKts)}` : ''}.`,
    `Visibility ${spokenNumber(visibilitySm)}.`,
    presentWeather ? `${PRESENT_WEATHER_SPOKEN[presentWeather] ?? presentWeather}.` : null,
    layers.length === 0 ? 'Sky clear.' : layers.map((l) => `${l.cb ? 'C B' : l.code} ${spokenNumber(l.altitudeFt / 100)}`).join(', ') + '.',
    `Temperature ${spokenNumber(temperatureC)}, dewpoint ${spokenNumber(dewpointC)}.`,
    `Altimeter ${spokenNumber(Math.round(altimeterInHg * 100))}.`,
  ].filter(Boolean).join(' ');

  return {
    stationId, hour: sky.hour, isNight: sky.isNight,
    wind: { directionDeg: windDirDeg, speedKts: windSpeedKts, gustKts },
    visibilitySm, temperatureC, dewpointC, altimeterInHg,
    presentWeather, thunderstorm: isStorm,
    cloudLayers: layers, ceilingFt: ceilingLayer ? ceilingLayer.altitudeFt : null,
    flightCategory: category,
    text, spoken,
  };
}
