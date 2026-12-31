# Credits

- **three.js** (MIT, © 2010–2024 three.js authors) — vendored for the demo in `docs/vendor/`
  (`three.module.min.js` r170, `OrbitControls.js`); licence in `docs/vendor/three-LICENSE`. The
  library itself only peer-depends on `three`.
- **Clouds and sky:** no textures or image assets are used anywhere. Cumulus puffs are real
  instanced three.js geometry (`IcosahedronGeometry`, scaled/coloured per instance); the stratus
  sheet and the sky dome are painted at render time by hand-written GLSL (value noise / fbm for
  stratus, a vertical gradient + sun glow for the sky) in [`src/mesh.js`](../src/mesh.js).
- **Precipitation:** rain/snow particles (`src/precipitation.js`) use `<canvas>`-drawn textures
  generated at runtime (a soft streak for rain, a soft round flake for snow) — no image downloads.
- Nothing here is a static texture or downloaded image, so there is nothing else to credit.
- No brand logos or trademarks are drawn.
