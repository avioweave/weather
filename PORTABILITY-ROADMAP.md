# Weather: becoming a standalone, portable package

## Why this matters
Weather already has real, working v1 content (instanced cumulus, a GLSL stratus shader, a
`skyForHour(hour)` time-of-day system, a live UI). The gap isn't content, it's **portability**:
right now it's built and demoed as part of the Warren County sim's specific context. Other
three.js developers searching for "add a sky/weather system to my game" are exactly this
package's addressable audience, but only if it's genuinely drop-in — not tied to this org's
specific county, terrain format, or demo scaffolding.

## What to do
1. **Audit every assumption that leaks sim-specific context** — hardcoded camera defaults tuned to
   one scene, coordinate assumptions that only make sense for Warren County's geography, any import
   of county-sim-specific terrain/building modules. Each of these should become a constructor
   option with a sane generic default, not be removed outright (don't break the existing demo).
2. **Publish a real "Getting Started" section** above the existing "v1 scope" content: a 5-10 line
   code sample showing someone with a bare three.js `Scene` + `Camera` getting clouds and a sky
   dome with zero other AvioWeave repos installed. If the current API requires other AvioWeave
   packages to run at all, that's a real dependency to document explicitly, not hide.
3. **Expand to the "out of scope for v1" list already in the README** as real next features, now
   that the portability pass is done: map overlay rendering, radio weather-report text generation,
   and flight-performance effects (the "what it does to flight" half of the tagline that v1
   explicitly deferred).
4. **Ship `.d.ts` types** if this repo is plain JS today — check first; if it's already TS-built,
   skip this and just verify the declarations are actually exported correctly.
5. **Tag a real semver release on npm** once the portability pass lands, so other devs can depend
   on a stable version instead of tracking `main`.

## What to look at first (don't start from scratch)
- `weather/src/` — the existing cumulus/stratus/sky-dome code is the real asset here; this is a
  refactor-for-portability + feature-expansion pass, not a rewrite.
- `weather/README.md`'s own "Vision" section below "v1 scope" — it already states the long-term
  plan; use it as the spec for step 3 above instead of inventing new scope.

## Repos to rework once this ships
- **`avioweave/sim`** (and the Warren County county-sim consumer, if it's a separate checkout) —
  once weather is genuinely portable, confirm the sim is consuming the public API rather than
  reaching into weather's internals; fix if it's the latter.
- **`avioweave/surfaces`** — the terrain/grass/river repo has its own lighting/time-of-day
  concerns reported by Lewis (z-fighting, blending) — check whether surfaces should consume
  weather's `skyForHour()` for consistent lighting instead of maintaining its own, once weather's
  public API is stable.
- **`avioweave/carnival`**, **`avioweave/parks`** — any outdoor demo that currently hardcodes a
  flat daytime sky could optionally adopt weather's sky dome for a cheap visual upgrade, worth a
  note but not a required migration.

## Done means
- A fresh clone, zero other AvioWeave packages installed, can run the Getting Started snippet and
  see clouds + sky with no errors.
- Real test coverage for the new config options (not just the existing cloud-generation tests).
- Live demo re-verified after the refactor (same visual quality, now configurable).
- Push to `main`, no PR. Commit as Lewis Moten with
  `Co-authored-by: Claude Sonnet 5 <noreply@anthropic.com>`.
