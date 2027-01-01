// Time-of-day sky colour + sun direction model. Pure data/math, no three.js dependency,
// so it is trivially unit-testable. hour is 0..24 (wraps).
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (edge0, edge1, x) => { const t = clamp01((x - edge0) / (edge1 - edge0)); return t * t * (3 - 2 * t); };
const lerpColor = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// RGB 0..1 palettes.
const NIGHT = { top: [0.015, 0.02, 0.05], horizon: [0.03, 0.04, 0.08], sun: [0.4, 0.45, 0.6], fog: [0.02, 0.03, 0.06] };
const DAWN = { top: [0.25, 0.3, 0.55], horizon: [0.95, 0.55, 0.35], sun: [1.0, 0.65, 0.35], fog: [0.75, 0.55, 0.5] };
const DAY = { top: [0.25, 0.55, 0.95], horizon: [0.75, 0.86, 0.98], sun: [1.0, 0.98, 0.92], fog: [0.75, 0.84, 0.95] };

/**
 * Seasonal day-length model: `dayOfYear` is 1..365 (wraps). day 172 ≈ the summer solstice (the
 * longest day), day 355 ≈ the winter solstice (the shortest day), days ~80/~263 ≈ the spring/fall
 * equinoxes (amplitude 0, 12h/12h — the same day length `skyForHour()` has always used). This is a
 * deliberately simple sinusoidal approximation (no real latitude/solar-declination astronomy) —
 * good enough to make "winter" and "summer" presets feel different (shorter/longer days,
 * lower/higher sun) without pretending to be a planetarium; see README Vision for the honest scope
 * line on this (real lat/lon solar geometry is a further, separate step this does not attempt).
 *
 *   seasonForDayOfYear(172) -> amplitude 1  (longest day: sunrise ~03:30, sunset ~20:30)
 *   seasonForDayOfYear(355) -> amplitude -1 (shortest day: sunrise ~08:30, sunset ~15:30)
 *   amplitude swings sunrise/sunset by up to ±2.5h on each end (±5h total day-length swing).
 */
export function seasonForDayOfYear(dayOfYear = 172) {
  const d = ((dayOfYear - 1) % 365 + 365) % 365 + 1;
  const amplitude = Math.cos(((d - 172) / 365) * 2 * Math.PI); // 1 at day172 (summer), -1 at day355 (winter)
  const swingH = 2.5 * amplitude;
  const sunriseHour = 6 - swingH;
  const sunsetHour = 18 + swingH;
  // 0 (deep winter) .. 1 (high summer): drives ground-tint/temperature defaults elsewhere.
  const warmth = clamp01(0.5 + 0.5 * amplitude);
  return { dayOfYear: d, amplitude, sunriseHour, sunsetHour, dayLengthHours: sunsetHour - sunriseHour, warmth };
}

/**
 * Sun elevation/azimuth + sky/fog colours for a given hour-of-day (0..24).
 * Rises ~6:00, sets ~18:00 by default (plain symmetric model — no lat/lon refinement; future
 * work). Pass `dayOfYear` (1..365) to shift sunrise/sunset per seasonForDayOfYear() above — this
 * is opt-in: omitting it (the default) keeps the exact original fixed-6/18 behaviour bit-for-bit,
 * so every pre-existing caller is unaffected.
 */
export function skyForHour(hour, { dayOfYear = null } = {}) {
  const season = dayOfYear == null ? null : seasonForDayOfYear(dayOfYear);
  const sunriseHour = season ? season.sunriseHour : 6;
  const sunsetHour = season ? season.sunsetHour : 18;
  const h = ((hour % 24) + 24) % 24;

  const dayLen = Math.max(0.01, Math.min(23.98, sunsetHour - sunriseHour));
  const nightLen = 24 - dayLen;
  const hh = ((h - sunriseHour) % 24 + 24) % 24; // hours since sunrise, wrapped 0..24
  let elevation, azimuth;
  if (hh <= dayLen) {
    const frac = hh / dayLen; // 0 at sunrise, 1 at sunset
    elevation = Math.sin(frac * Math.PI); // 0 -> 1 (solar noon) -> 0
    azimuth = frac * Math.PI; // 0 at sunrise (east) -> PI at sunset (west)
  } else {
    const frac = (hh - dayLen) / nightLen; // 0 at sunset, 1 at next sunrise
    elevation = -Math.sin(frac * Math.PI); // 0 -> -1 (solar midnight) -> 0
    azimuth = Math.PI + frac * Math.PI; // PI at sunset -> 2*PI at next sunrise
  }

  const isNight = elevation < -0.06;
  const dawnDuskFactor = 1 - smoothstep(0.08, 0.35, Math.abs(elevation)); // peaks right at the horizon
  const dayFactor = smoothstep(-0.06, 0.2, elevation);

  // Blend across the three key palettes: night -> dawn/dusk -> day.
  const top = dayFactor >= 1 ? DAY.top : lerpColor(lerpColor(NIGHT.top, DAWN.top, dawnDuskFactor), DAY.top, dayFactor);
  const horizon = dayFactor >= 1 ? DAY.horizon : lerpColor(lerpColor(NIGHT.horizon, DAWN.horizon, dawnDuskFactor), DAY.horizon, dayFactor);
  const sunColor = dayFactor >= 1 ? DAY.sun : lerpColor(lerpColor(NIGHT.sun, DAWN.sun, dawnDuskFactor), DAY.sun, dayFactor);
  const fogColor = dayFactor >= 1 ? DAY.fog : lerpColor(lerpColor(NIGHT.fog, DAWN.fog, dawnDuskFactor), DAY.fog, dayFactor);

  const sunIntensity = Math.max(0, elevation) * 2.4 + 0.05;
  const ambient = clamp01(0.08 + dayFactor * 0.55 + dawnDuskFactor * 0.1);

  return { hour: h, elevation, azimuth, isNight, dayFactor, top, horizon, sunColor, fogColor, sunIntensity, ambient, season };
}
