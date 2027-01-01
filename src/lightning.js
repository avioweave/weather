// Lightning flash timing for thunderstorms (cumulonimbus + heavy rain). Pure math, no three.js
// import, deterministic per seed — same pattern as wind.js/visibility.js: this module only
// produces a plain 0..1 brightness-multiplier descriptor; applying it to a real
// THREE.DirectionalLight/AmbientLight (or a post-process flash) is the consumer's job, same
// division of responsibility fogForSky() uses for fog colour/density.
import { makeRng, mixSeed } from './rng.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));

/**
 * createLightning({ seed, intensity }) — `intensity` (0..1, same scale as precipIntensity/
 * cumulonimbusDensity) controls how often strikes occur: at 0 there are none; at 1, roughly one
 * every 2-6 simulated seconds. Each strike is a short flash that ramps up near-instantly and
 * decays over ~120-220ms, optionally followed by a dimmer second flicker (real lightning often
 * double-flashes) so it reads as a flash, not a blink.
 */
export function createLightning({ seed = 1, intensity = 0 } = {}) {
  const rng = makeRng(mixSeed(seed, 'lightning'));
  const state = { intensity: clamp01(intensity), t: 0, nextStrikeAt: null, flashes: [] };

  function scheduleNext() {
    if (state.intensity <= 0) { state.nextStrikeAt = null; return; }
    // Mean gap shrinks from ~30s (barely-storming) to ~2s (severe) as intensity rises; exponential
    // draw so gaps vary realistically instead of ticking on a fixed metronome.
    const meanGapS = 30 - 28 * state.intensity;
    const u = Math.max(1e-6, rng());
    state.nextStrikeAt = state.t + -Math.log(u) * meanGapS;
  }

  function strike() {
    state.flashes.push({ age: 0, duration: 0.12 + rng() * 0.1, peak: 0.8 + rng() * 0.2 });
    if (rng() < 0.4) state.flashes.push({ age: -0.05 - rng() * 0.1, duration: 0.08 + rng() * 0.06, peak: 0.35 + rng() * 0.25 });
    scheduleNext();
  }

  function setIntensity(i) {
    state.intensity = clamp01(i);
    if (state.nextStrikeAt == null && state.intensity > 0) scheduleNext();
    if (state.intensity <= 0) state.nextStrikeAt = null;
  }

  /** Advance dt seconds; returns { flashStrength (0..1, 0 = no flash), struck (bool, true only on
   *  the frame a new strike begins) }. Apply flashStrength as e.g.
   *  `ambientLight.intensity = baseAmbient + flashStrength * 1.5`. */
  function update(dt) {
    state.t += dt;
    let struck = false;
    if (state.nextStrikeAt != null && state.t >= state.nextStrikeAt) { strike(); struck = true; }
    let flashStrength = 0;
    state.flashes = state.flashes.filter((f) => {
      f.age += dt;
      if (f.age < 0) return true; // delayed second flash, not yet started
      const t = f.age / f.duration;
      if (t >= 1) return false;
      // quick ramp up, slower decay — reads as a flash not a fade.
      const env = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
      flashStrength = Math.max(flashStrength, env * f.peak);
      return true;
    });
    return { flashStrength: clamp01(flashStrength), struck };
  }

  if (state.intensity > 0) scheduleNext();
  return { state, setIntensity, update };
}
