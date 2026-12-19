# Redesign prototype: Mount Rainier at real time

A standalone prototype of the new one-page site. It is not wired into the SvelteKit app yet: nothing in `src/` uses it, and it is not part of the build.

A view of Mount Rainier over a still lake, drawn in text characters on a canvas. The sky follows the visitor's clock: the sun and moon cross it, the moon shows its real phase for the date, and day, dusk, night, the weather and the seasons change the scene. When the page opens it builds itself one layer at a time, back to front.

## Run it

Serve this folder with any static file server and open it, for example:

    npx serve prototype

Opening `index.html` straight from disk also works in most browsers.

## Files

- `index.html`: markup and styles. The scene canvas, the name label, the experience entries (placeholder content) and the debug dial.
- `world.js`: everything that is drawn. Settings worth tuning are in `LOOK` at the top; the scene is built in `SCENES.rainier`; each layer (sky, stars, moon, sun, clouds, land, water, shore, mist, weather) is its own function.
- `app.js`: the clock, the page layout, the frame loop, the opening build and the debug dial.
- `JetBrainsMono-*.woff2`: the typeface (SIL Open Font License).

## The debug dial

Top right of the page. It sets the time, date, moon phase, weather and wind, and replays the opening build. It is for testing and is meant to be removed before launch.

## Not done yet

- The experience section and the rest of the page content.
- Real weather for the visitor's location (set by hand on the dial for now).
- Porting into the SvelteKit app, and splitting `world.js` into modules.
