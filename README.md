# Eamonn Drones

A browser drone sound bed: layered drone voices, any number of chord pads, plus looping textures (wind, crackle, rain, chimes, breath swell), built on the Web Audio API with no framework or build step.

## Run it

ES modules need a server, so open it through one:

```sh
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Where to customise

| File | What it holds |
| --- | --- |
| `js/config.js` | Every parameter, loop type, preset and audio tuning value. The UI is generated from it. |
| `css/style.css` | Theme tokens at the top: every colour is an `oklch()` of one hue `--h`, with `light-dark()` pairs for light and dark mode. |
| `js/audio/engine.js` | AudioContext, master chain (warmth, reverb, limiter, analyser). |
| `js/audio/voice.js` | One drone voice: two detuned oscillators, filter, LFO. |
| `js/audio/pads.js` | One chord pad. The engine runs a shared tempo clock so every pad stays in time. Sounds, chords and progressions come from `config.js`. |
| `js/audio/layers.js` | Loop layer classes. Register new ones in `LAYER_ENGINES`. |
| `js/visualizer.js` | The hearth window canvas. |
| `js/main.js` | State, persistence and rendering glue. |

Add a loop type by adding an entry to `LAYER_TYPES` in `config.js` (and a class in `layers.js` if the sound is new).

Add a pad sound, chord or progression by adding an entry to `PAD_SOUNDS`, `CHORDS` or `PROGRESSIONS` in `config.js`. Colour themes are hues in `HUES`; the whole palette in `style.css` is derived from one `--h` value.
