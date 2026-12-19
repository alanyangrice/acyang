<svelte:head>
	<title>Alan Yang</title>
	<link rel="icon" href="/favicon.png" />
	<link rel="preload" href="/JetBrainsMono-400.woff2" as="font" type="font/woff2" crossorigin="anonymous" />
	<link rel="stylesheet" href="/site.css" />
	<!-- The scene is plain JavaScript in static/: world.js draws it, trail.js holds the climb and the boats (edit the content there), app.js runs the clock, the camera and the cards -->
	<script src="/world.js" defer></script>
	<script src="/trail.js" defer></script>
	<script src="/app.js" defer></script>
</svelte:head>

<main id="world">
  <div id="stage">
    <canvas id="under" aria-hidden="true"></canvas>
    <!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
    <canvas id="scene" role="img" aria-label="Mount Rainier over a lake, drawn in text characters, following the time of day, the weather and the season. A footpath climbs the mountain from a cabin past five camps to a flag on the summit, and boats on the lake open the projects."></canvas>
    <canvas id="ghost" aria-hidden="true"></canvas>
    <p id="now"></p>
    <article id="card" class="plate fades" aria-live="polite">
      <p id="card-step"></p>
      <header>
        <!-- svelte-ignore a11y_missing_content (app.js fills the card in) -->
        <h2 id="card-title"></h2><span id="card-when"></span></header>
      <p id="card-role"></p>
      <p id="card-text"></p>
      <ul id="card-points"></ul>
      <ul id="card-tags"></ul>
      <div id="card-links"></div>
      <button id="card-toggle" class="quiet" type="button" aria-expanded="false" hidden>More</button>
      <div id="card-more" hidden><button id="card-next" class="quiet" type="button">Next project</button><button id="card-close" class="quiet" type="button">Back</button></div>
    </article>
    <p id="hint" class="fades">scroll to climb</p>
    <nav id="rail" aria-label="Stops on the climb"></nav>
    <aside id="label" class="plate fades" aria-label="Alan Yang">
  <h1>Alan Yang</h1>
  <p id="about">I build software, co-founded a startup that was acquired, and train models to beat me at checkers. Recent Rice graduate.</p>
  <div id="contact">
    <a href="mailto:acy3@rice.edu">email</a>
    <a href="https://github.com/alanyangrice" target="_blank" rel="noopener">github</a>
    <a href="https://www.linkedin.com/in/alan-c-yang/" target="_blank" rel="noopener">linkedin</a>
    <a href="https://x.com/AlanYang6783" target="_blank" rel="noopener">x</a>
  </div>
    </aside>
  </div>
</main>

<!-- The dial lets a visitor set the time, date, weather and wind. Its last rows (class dev) are for testing and stay hidden unless the address ends in ?debug -->
<aside id="dial" class="plate closed" aria-label="Scene controls: time, date, weather and wind">
  <header><span>dial</span><button class="quiet" id="dial-toggle" type="button" aria-expanded="false">show</button></header>
  <div class="body">
    <label>time <input type="range" id="d-time" min="0" max="24" step="0.05" value="12"><output id="o-time"></output></label>
    <label class="wide">speed <select id="d-speed"><option value="1">real time</option><option value="60">1 min per second</option><option value="600">10 min per second</option><option value="3600">1 hour per second</option></select></label>
    <label>date <input type="range" id="d-day" min="0" max="364" step="1" value="0"><output id="o-day"></output></label>
    <label class="wide">weather <select id="d-weather"><option>clear</option><option>cloudy</option><option>rain</option><option>storm</option><option>snow</option><option>fog</option></select></label>
    <label>wind <input type="range" id="d-wind" min="0" max="1" step="0.05" value="0.2"><output id="o-wind"></output></label>
    <div class="row"><button class="quiet" id="d-reset" type="button">Reset</button></div>
    <label class="wide dev" hidden>fast scroll <select id="d-catchup"><option value="hold">hold back: always sharp, camera trails</option><option value="under">underlay: low-detail picture fills in</option><option value="none">neither (as before)</option></select></label>
    <label class="wide dev" hidden>top speed <select id="d-cap"><option value="1">1 stop a second</option><option value="1.5">1.5 stops a second</option><option value="2">2 stops a second</option><option value="3">3 stops a second</option><option value="4">4 stops a second</option><option value="0">no cap</option></select></label>
    <label class="wide dev" hidden>climb <select id="d-transition"><option value="glide">glide: zooms as you scroll</option><option value="step">step: jumps, old view dissolves</option></select></label>
    <div class="row dev" hidden><button class="quiet" id="d-build-play" type="button">Play the build</button></div>
    <div class="row dev" hidden><label><input type="checkbox" id="d-animate" checked> animate</label></div>
  </div>
</aside>
