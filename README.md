# AvioWeave Weather

<img src="icon.svg" width="72" height="72" alt="icon" align="right">


An in-world weather system: what you see, what you hear on the radio, and what it does to flight.

Part of the [AvioWeave](https://github.com/avioweave) family.

## Vision
- **Clouds, drawn by type and altitude, not just a sky texture:** cumulus, stratus, low valley/mountain fog that
  sits on ridgelines (as seen around Front Royal's mountains), layered rather than one flat cloud deck.
- **Map rendering:** a weather overlay for [Trace](https://github.com/avioweave/trace)-style maps and for Sim's
  own map view, driven by the same data the sky uses.
- **Radio broadcast:** AWOS/ASOS-style automated weather reports the player can tune in, generated from the same
  simulated conditions (reuses voice/audio work from [radio-chatter](https://github.com/avioweave/radio-chatter)).
- **Flight effects:** thermals and ridge lift/sink for gliders and paragliders near mountains and water, wind
  shear and gusts for powered aircraft, density altitude effects. Needs real aerodynamics research, not
  guesswork — this is a 'use your judgment but check sources' area, flagged for care before release.
