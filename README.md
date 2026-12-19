# acyang.xyz

Alan Yang's personal site. One page: Mount Rainier over a still lake, drawn in text characters on a canvas. The sky follows the visitor's clock, the moon shows its real phase for the date, and the weather and the seasons change the scene. Scrolling climbs the mountain, where each stop is an experience. The boats on the lake are projects.

## Where things are

- `src/routes/+page.svelte`: the page's markup, including the name, intro sentence and links.
- `static/trail.js`: the content. `STOPS` is the climb (education, each experience, the summit) and `PROJECTS` is the boats. To add or change one, edit its entry there.
- `static/world.js`: everything that is drawn. Settings worth tuning are in `LOOK` at the top.
- `static/app.js`: the clock, the camera the scroll drives, the cards, the opening build and the debug dial.
- `static/site.css`: the styles.
- `static/JetBrainsMono-*.woff2`: the typeface (SIL Open Font License).

The scene is plain JavaScript loaded by the page, so SvelteKit only builds the HTML around it.

## Run it

    npm install
    npm run dev

## The dial

The panel at the top right lets a visitor set the time, how fast it runs, the date, the weather and the wind, and reset them to their own clock. Add `?debug` to the address for extra rows used in testing: how the camera keeps up with a fast scroll, its top speed, the glide or step climb, and replaying the opening build.

## Deploy

Pushing to `main` builds the site and publishes it to GitHub Pages (`.github/workflows/deploy-pages.yml`).

## Not done yet

- Real weather for the visitor's location (set by hand on the dial for now).
- Converting the scene scripts to TypeScript modules.
