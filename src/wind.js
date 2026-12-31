// Wind model: a simple constant/gust vector used to drift clouds and precipitation. Pure math, no
// three.js import, so it's directly unit-testable headless. Heading follows aviation convention:
// degrees the wind blows FROM, measured clockwise from true north (a "270 at 12" wind blows from
// the west at 12 knots, pushing things toward the east) — matches buildWeatherReport()'s windDirDeg.
const KT_TO_MS = 0.514444;

/** World-space (x = east, z = south, three.js's -z-is-north convention) vector the wind pushes toward. */
export function windVector(speedKt, headingDeg) {
  const fromRad = ((headingDeg % 360) + 360) % 360 * Math.PI / 180;
  const towardRad = fromRad + Math.PI; // wind blows FROM headingDeg, so it pushes TOWARD +180 from that
  const speedMs = Math.max(0, speedKt) * KT_TO_MS;
  return { x: Math.sin(towardRad) * speedMs, z: -Math.cos(towardRad) * speedMs, speedMs };
}

/** A small, deterministic gust envelope so wind isn't perfectly constant. */
export function createWind({ speedKt = 8, headingDeg = 270, gustKt = 0, seed = 1 } = {}) {
  let t = 0;
  const state = { speedKt, headingDeg, gustKt, seed };
  return {
    state,
    set(opts = {}) { Object.assign(state, opts); },
    /** Advance the gust clock by dt seconds and return the current drift vector (m/s) + effective knots. */
    update(dt) {
      t += dt;
      const gust = state.gustKt * (0.5 + 0.5 * Math.sin(t * 0.37 + state.seed) * Math.sin(t * 0.11 + state.seed * 2));
      const vec = windVector(state.speedKt + Math.max(0, gust), state.headingDeg);
      return { ...vec, effectiveKt: state.speedKt + Math.max(0, gust) };
    },
  };
}

/** Format like a METAR wind group, e.g. "27008KT" or "27008G15KT" (matches report.js's windDirDeg convention). */
export function metarWind({ speedKt, headingDeg, gustKt = 0 }) {
  const hdg = String(Math.round(headingDeg / 10) * 10 % 360).padStart(3, '0');
  const spd = String(Math.round(speedKt)).padStart(2, '0');
  const g = gustKt > 0 ? `G${String(Math.round(gustKt)).padStart(2, '0')}` : '';
  return `${hdg}${spd}${g}KT`;
}
