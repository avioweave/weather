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
 * Sun elevation/azimuth + sky/fog colours for a given hour-of-day (0..24).
 * Rises ~6:00, sets ~18:00 (plain symmetric model — no lat/lon/date refinement; future work).
 */
export function skyForHour(hour) {
  const h = ((hour % 24) + 24) % 24;
  const elevation = Math.sin(((h - 6) / 12) * Math.PI); // -1 at midnight-ish, +1 at noon
  const azimuth = ((h - 6) / 12) * Math.PI; // 0 at sunrise (east), PI at sunset (west)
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

  return { hour: h, elevation, azimuth, isNight, dayFactor, top, horizon, sunColor, fogColor, sunIntensity, ambient };
}
