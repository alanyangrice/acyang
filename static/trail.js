'use strict';
/* trail.js: the climb. The stops on the mountain, the footpath between them, what stands at each stop, and where the camera goes.

   TO ADD A STOP: add one object to STOPS, in order from the bottom of the mountain to the top. Nothing else changes:
   the path, the camera stops, the scroll length, the card and the dots at the side are all made from this list.

     kind          what stands there. Each has its own outline and colour, so no two stops look alike from across the lake:
                   'cottage' a log cabin · 'camp' yellow ridge tents and a fire · 'dome' a blue dome tent, pennants, a laptop on a table
                   'station' a red research hut, a mast, crates · 'expedition' a green wall tent, a flag, a painted sign
                   'hut' a pale stone climbers' hut under an orange roof, a ladder, ropes · 'observatory' a white building with a dome, a dish, a rack of lights
                   'tower' an indigo glass tower still being built, a crane, a pallet of glass
                   'flag' the summit flag on its cairn
     x, e          where it sits on the drawn mountain: x across (0 = under the summit, -1 and 1 = the foot on each side),
                   e up (0 = the lake, 1 = the summit). Keep x between about -0.12 and 0.12 so it is on screen on a phone.
     on            optional: 'meadow' stands it on the green bank at the foot of the mountain, at x, in place of a height e
     zoom          how far the camera goes in (1 = the whole view, 9 = standing in the camp)
     name          the name on the mountain and the title of the card
     when, role    the dates, and the line under the title
     text          optional: a sentence or two
     points        optional: a list of short lines, shown as bullets. The card grows to fit however many there are
     tags          optional: a row of small labels (languages, tools)
     links         optional: links shown at the foot of the card, each { label, href } */

const STOPS = [
  { kind: 'cottage', x: -0.085, on: 'meadow', zoom: 9,
    name: 'Rice University', when: 'Aug 2023 to Dec 2026', role: 'B.A. in Computer Science and Statistics', text: 'Minors in data science and in financial computation and modeling.' },
  // Left out for now. To bring one back, uncomment it and space the experiences evenly again:
  // their e values run from the cabin up to the flag, and x alternates left and right of the route.
  // { kind: 'dome', x: -0.05, e: 0.34, zoom: 9,
  //   name: 'RiceApps', when: 'Oct 2023 to Apr 2024', role: 'Software Engineer Intern',
  //   text: 'Built a ticketing app for Rice Dance Theatre on MongoDB, Express, React and Node, with QR code check-ins, seat selection and reservations. Added JWT sign-in with separate admin and attendee access.' },
  { kind: 'station', x: -0.05, e: 0.36, zoom: 9,
    name: 'Waterland Lab', when: 'May 2024 to May 2025', role: 'Undergraduate Research Intern, Baylor College of Medicine',
    text: 'Co-authored a paper in Nucleic Acids Research on how epigenetic variation changes over time. Automated sequencing pipelines on Linux clusters at 2TB+ scale.' },
  { kind: 'expedition', x: 0.05, e: 0.52, zoom: 9,
    name: 'BreakIn', when: 'Apr 2025 to Dec 2025', role: 'Co-Founder',
    text: 'Grew a recruiting platform to $100k ARR and 2,000+ users, building its billing, its semantic search over 100k+ banker profiles and its security. Acquired by RecruitU.' },
  { kind: 'hut', x: -0.045, e: 0.68, zoom: 9,
    name: 'RecruitU', when: 'Jan 2026 to May 2026', role: 'Software Engineer Intern',
    text: 'Built a Go tool that checks a Python-to-Go API migration endpoint by endpoint, cutting QA from 15 minutes to seconds. Moved search to Elasticsearch, cutting its cost by over 80%.' },
  { kind: 'observatory', x: 0.03, e: 0.84, zoom: 9,
    name: 'AWS', when: 'Jun 2026 to Aug 2026', role: 'Software Development Engineer Intern',
    text: 'Built a code review agent to find gaps in integration test coverage and write the missing tests. In production it reviewed 100+ code reviews and wrote 20+ tests a week.' },
  // { kind: 'tower', x: -0.025, e: 0.83, zoom: 9,
  //   name: 'Stripe', when: 'Incoming', role: 'Software Engineer',
  //   text: 'Joining Stripe as a software engineer.' },
  { kind: 'flag', x: 0, e: 1, zoom: 9,
    name: 'Get in touch', when: '', role: 'That is the climb so far.', text: 'If something here caught your eye, reach out. I am always glad to talk.',
    links: [{ label: 'email', href: 'mailto:acy3@rice.edu' }, { label: 'github', href: 'https://github.com/alanyangrice' }, { label: 'linkedin', href: 'https://www.linkedin.com/in/alan-c-yang/' }, { label: 'x', href: 'https://x.com/AlanYang6783' }] },
];

/* TO ADD A PROJECT: add one object to PROJECTS. Each is a boat on the lake. They are not scroll stops: from the whole view, clicking a boat (or "projects" under the name)
   takes the camera down to the water and opens that boat's card.

     kind          the boat: 'sail', 'canoe', 'trawler', 'rowboat' or 'raft'. Each has its own outline and colour
     name          the title of the card. label (optional) is a shorter name to write on the water
     text, points, tags, links   the rest of the card, as for a stop */

const PROJECTS = [
  { kind: 'sail', name: 'Checkers RL', label: 'Checkers RL', text: 'A checkers agent trained by self-play with PPO and AlphaZero-style search. Batched GPU inference made self-play 16.5x faster. You can play against it.', links: [{ label: 'play it', href: 'https://www.checkers-rl.com' }] },
  { kind: 'canoe', name: 'Tiny GPT', text: 'A small GPT, built from scratch.', links: [{ label: 'code', href: 'https://github.com/alanyangrice/tiny-gpt' }] },
  { kind: 'trawler', name: 'Attention head ablation', label: 'Head ablation', text: 'Removes each of the 448 attention heads in Qwen3-1.7B, one at a time, to find which ones drive refusal and sycophancy, with a hierarchical Bayesian model. Removing just five heads raised unsafe responses from 8% to 39%.', links: [{ label: 'code', href: 'https://github.com/alanyangrice/stat425-head-ablation' }] },
  { kind: 'rowboat', name: 'Novel translator', text: 'Translates novels with LLMs, scoring each translation against human references and saving recurring errors as reusable rules and glossary terms.', links: [{ label: 'code', href: 'https://github.com/alanyangrice/ln-translator' }] },
  { kind: 'raft', name: 'Crypto websocket', text: 'A websocket feed of crypto market data.', links: [{ label: 'code', href: 'https://github.com/alanyangrice/crypto-websocket' }] },
];

const TRAIL = {
  bend: 0.014,                             // how far the switchbacks swing to each side, in the same units as x
  turns: 0.06,                             // one switchback for every this much height
  dirt: [0.8, 0.73, 0.62],                 // the path where it crosses bare rock: paler than the rock, like trodden dust
  track: [0.52, 0.6, 0.8],                 // and where it crosses snow: a line of bootprints in shade
  text: [0.96, 0.94, 0.88],
  tents: [[1, 0.8, 0.42], [0.42, 0.72, 0.78], [0.93, 0.45, 0.33]],   // main tent, second tent, the pack by the door
  wood: [0.5, 0.35, 0.24], roof: [0.27, 0.21, 0.22], stone: [0.5, 0.5, 0.54],
};

const Trail = {
  stops: STOPS,
  climber: true,                           // a small figure stands on the summit cairn, one hand on the flagpole, when the view is close enough to make him out
  quiet: false,                            // true while the low-detail underlay is drawn: no names, which would be seen blown up to several times their size
  grow: null,                              // while the page builds itself: (k) => how far item k has appeared, 0 to 1. Item 0 is the boats, item i + 1 is stop i. null: everything is there
  projects: PROJECTS,
  pick: -1,                                // the project whose card is open, or -1
  hover: -1,                               // the boat under the pointer, or -1
  named: false,                            // write every boat's name on the water (the camera is down at the lake)
  look: { sheet: false, line: false, u0: 0.44, u1: 0.7 },   // how the boats are laid out for this screen: see keys()
  lakeKey: null,                           // where the camera goes for the boats
  active: -1,                              // the stop the camera is at, or -1
  hits: [],                                // where each stop and its name are on screen, in cells, so they can be clicked

  at(x, e) {                               // a place on the mountain, as a cell of the scene at its present zoom
    const { peak, H0, summit } = world;
    return { c: peak.cx + x * peak.w, r: H0 - e * (H0 - summit.r) };
  },
  crest(c) {                               // the row where the green bank at the foot of the mountain meets what is behind it, at this column
    const bank = world.shapes[world.shapes.length - 1];
    return Math.floor(bank.top[clamp(Math.round(c), 0, world.cols - 1)]);
  },
  spot(s) {                                // where a stop stands, as a cell of the scene at its present zoom
    if (s.kind === 'flag' && world.ice) {    // the flag stands on the skyline itself, at the very top of the summit
      const top = world.ice.top, mid = Math.round(world.peak.cx + s.x * world.peak.w), reach = Math.round(world.peak.w * 0.05);
      let c = clamp(mid, 0, world.cols - 1);                                         // the highest point of the middle crown, which the lie of the rock puts a little off the mountain's centre line
      for (let k = Math.max(0, mid - reach); k <= Math.min(world.cols - 1, mid + reach); k++) if (top[k] < top[c] - 1e-6) c = k;
      return { c, r: Math.floor(top[c]) + 1 };
    }
    if (s.on !== 'meadow') return this.at(s.x, s.e);
    const c = world.peak.cx + s.x * world.peak.w;
    return { c, r: this.crest(c) };
  },
  height(s) { return s.on === 'meadow' ? (world.H0 - this.spot(s).r) / (world.H0 - world.summit.r) : s.e; },   // how far up the mountain a stop is, 0 to 1
  card(key) {                              // what the card says at a camera stop, or null where there is no card
    if (key.stop < 0) {                    // the whole view: a card only while a boat is picked
      const p = PROJECTS[this.pick];
      return p ? { id: 'p' + this.pick, step: `Project ${this.pick + 1} of ${PROJECTS.length}`, title: p.name, when: '', role: '', text: p.text, points: p.points, tags: p.tags, links: p.links, project: true } : null;
    }
    const s = STOPS[key.stop];
    return { id: 's' + key.stop, step: this.stepLine(key.stop), title: s.name, when: s.when, role: s.role, text: s.text, points: s.points, tags: s.tags, links: s.links };
  },
  terraces() {                             // where the green bank must be level, because something stands on it: the middle column, the half-width that is flat, and the run-out on each side
    return STOPS.filter((s) => s.on === 'meadow').map((s) => ({ c: world.peak.cx + s.x * world.peak.w, half: 2.2 * Z, ramp: 3 * Z }));
  },
  berth(i) {                               // where a boat lies, as a cell of the scene at its present zoom, and how near it is (0 far, 1 near)
    const n = PROJECTS.length, { cols, hero, H0, beach } = world, { line, u0, u1, deck } = this.look, at = (u) => clamp(Math.round(u * cols), 0, cols - 1);
    if (line) {                            // a narrow screen: one line across, in the strip of water between the shore and the name
      const u = n === 1 ? 0.5 : u0 + (u1 - u0) * i / (n - 1);
      const shore = H0 + beach[at(u)], room = (deck || 1e9) - shore / ZOOM;         // rows of open water between the shore and the top of the name card, at full view
      const off = clamp(room * 0.5, 1.6, 3.4), alt = room > 6 ? 0.9 : 0.4;        // on a short screen the boats lie closer in to the shore, so the name card does not cover them
      return { c: u * cols, r: shore + (off + (i % 2) * alt) * ZOOM, depth: 0 };
    }
    const far = Math.ceil(n / 2), row = i < far ? 0 : 1, j = row ? i - far : i, m = row ? n - far : far;   // otherwise two lines, to the right of the name
    const u = m === 1 ? (u0 + u1) / 2 : mix(u0, u1, (j + (row ? 0.5 : 0)) / (far - 1 || 1));
    return { c: u * cols, r: H0 + beach[at(u)] + (hero - H0) * (row ? 0.56 : 0.24), depth: row };
  },
  stepLine(i) {                            // the small line over a card's title
    const camps = STOPS.filter((s) => s.kind !== 'cottage' && s.kind !== 'flag'), n = camps.indexOf(STOPS[i]);
    return STOPS[i].kind === 'cottage' ? 'Education' : STOPS[i].kind === 'flag' ? 'Summit' : `Experience ${n + 1} of ${camps.length}`;
  },

  clearing(c) {                            // is this column one the wood should leave open, so a stop low on the mountain is not hidden behind a tree from across the lake?
    return STOPS.some((s) => s.on === 'meadow' && c - this.spot(s).c > -10 * Z && c - this.spot(s).c < 17 * Z);
  },

  route() {                                // the whole path as a list of points [column, row, distance walked], fine enough that no cell is skipped
    const legs = STOPS.map((s) => ({ x: s.x, e: this.height(s) })), out = [];
    let far = 0, last = null;
    for (let i = 0; i + 1 < legs.length; i++) {
      const a = legs[i], b = legs[i + 1], turns = Math.max(1, Math.round(Math.abs(b.e - a.e) / TRAIL.turns));
      const pa = this.at(a.x, a.e), pb = this.at(b.x, b.e), n = Math.ceil((Math.abs(pb.r - pa.r) + Math.abs(pb.c - pa.c) + turns * 4 * TRAIL.bend * world.peak.w) * 1.5);
      for (let k = i ? 1 : 0; k <= n; k++) {
        const s = k / n, saw = Math.abs(((s * turns + 0.25) % 1) * 4 - 2) - 1;        // a zigzag from -1 to 1, starting and ending on the line
        const x = mix(a.x, b.x, s) + TRAIL.bend * saw * Math.sin(Math.PI * s) ** 0.5, e = mix(a.e, b.e, s), p = this.at(x, e);
        if (last) far += Math.hypot((p.c - last.c) / 2, p.r - last.r);
        out.push([p.c, p.r, far]); last = p;
      }
    }
    return out;
  },

  path(S, env) {                           // the footpath: trodden dust across the rock, a line of bootprints across the snow. Thin from far off, a real path close up
    if (!world.peak) return;
    const pts = this.route(), { L, win } = world, light = 0.45 + 0.55 * env.d;
    const wide = Math.max(1, Math.round(ZOOM / 3)), far = ZOOM < 1.6;
    let was = -1;
    for (const [c, r, walked] of pts) {
      const rr = Math.floor(r), cc = Math.floor(c), cell = rr * 100000 + cc;
      if (cell === was) continue; was = cell;
      if (far && walked % 2 > 1.25) continue;                                      // from across the lake it is a dotted line
      const i = rr - win.r0 >= 0 && rr - win.r0 < L.rows && cc - win.c0 >= 0 && cc - win.c0 < win.cols ? (rr - win.r0) * win.cols + cc - win.c0 : -1;
      const snow = i >= 0 && L.kind[i] === K.FAR && L.rel[i] < env.snow, tone = mul3(snow ? TRAIL.track : TRAIL.dirt, light * (snow ? 1 : 0.92));
      for (let j = 0; j < wide; j++) {
        const u = h2(cc + j, rr, 61);
        if (wide > 1 && (j === 0 || j === wide - 1) && u < 0.3) continue;            // ragged edges
        S.put(rr, cc + j, far ? (snow ? ':' : '.') : pick(snow ? '.:,.' : '.,-.', u), mul3(tone, far ? 1 : 0.82), TAG.LIFE);
        S.back(rr, cc + j, tone, far ? 0.55 : 0.6);
      }
    }
    if (env.d < 0.35) {                    // after dark, a few climbers' headlamps work their way up
      const total = pts[pts.length - 1][2], night = 1 - env.d / 0.35;
      for (let k = 0; k < 4; k++) {
        const want = (((env.t / 500 + k * 0.23 + 0.05 * Math.sin(k * 9)) % 1) + 1) % 1 * total, p = pts.find((q) => q[2] >= want);
        if (!p) continue;
        S.put(Math.floor(p[1]), p[0], '*', [1, 0.86, 0.55], TAG.LIFE, night * (0.8 + 0.2 * Math.sin(env.t * 3 + k * 2)));
        S.back(Math.floor(p[1]), p[0], [1, 0.7, 0.3], 1.35 * night);
      }
    }
  },

  marks(F, env) {                          // what stands at each stop, and the summit flag, in front of everything: weather never hides them. All of it grows with the zoom
    if (!world.peak) return;
    this.hits = [];
    const fleet = () => this.fleet(F, env, { px, lit, write, night, dark });
    const night = clamp((0.45 - env.d) / 0.2), dark = [0.03, 0.04, 0.07], t = env.t;
    const sun = mix3([0.52, 0.58, 0.76], [1, 1, 1], smooth(0.05, 0.6, env.d)), lit = (a, k = 1) => [a[0] * sun[0] * k, a[1] * sun[1] * k, a[2] * sun[2] * k];
    let gate = 1;                                                                    // how much of the thing being drawn has appeared yet (see grow): below 1, only that share of its cells is laid down
    const gated = (g, draw) => {                                                     // draw one stop, or the boats, part-way in: the same cells every frame, more of them as g rises
      if (g >= 1) return draw();
      gate = g;
      F.put = function (r, c, ...rest) { if (h2(Math.floor(c), r, 77) < g) Grid.prototype.put.call(this, r, c, ...rest); };
      F.back = function (r, c, ...rest) { if (h2(Math.floor(c), r, 77) < g) Grid.prototype.back.call(this, r, c, ...rest); };
      try { draw(); } finally { gate = 1; delete F.put; delete F.back; }
    };
    const px = (r, c, col, a = 0.96, g = 0, gcol = col) => {                         // one cell of a drawing: a block of colour, and a character on it if given
      const at = F.at(r, c); if (at < 0 || (gate < 1 && h2(Math.floor(c), r, 77) >= gate)) return;
      F.ch[at] = 0; F.tag[at] = TAG.LIFE; F.back(r, c, col, a);                     // (its own layer, so a cloud behind it never softens its edges)
      if (g) F.put(r, c, g, gcol, TAG.LIFE);
    };
    const write = (text, c, r, col) => { if (!this.quiet) [...text].forEach((g, j) => { F.put(r, c + j, g === ' ' ? 0 : g, col, TAG.LIFE); F.back(r, c + j, dark, 0.78); }); };
    const ground = (c, r) => {                                                       // what the mountain is made of at this spot, and its colour as drawn
      const { L, win } = world, i = r - win.r0 >= 0 && r - win.r0 < L.rows && c - win.c0 >= 0 && c - win.c0 < win.cols ? (r - win.r0) * win.cols + c - win.c0 : -1;
      const snow = i >= 0 && L.kind[i] === K.FAR && L.rel[i] < env.snow, low = (world.H0 - r) / (world.H0 - world.summit.r) < 0.33;
      return snow ? mul3(world.ice.col, 0.9) : low ? mix3(world.meadow, [0.5, 0.42, 0.3], 0.25) : mix3(world.shapes.find((s) => s.great).col, [0.6, 0.57, 0.55], 0.35);
    };
    const ledge = (c, r, half, rows) => {                                            // the ground a camp or a cabin stands on, levelled out of the slope: it spreads as it goes down, and darkens
      const tone = ground(c, r);
      for (let k = 0; k < rows; k++) for (let j = -half - k * 4; j <= half + k * 4; j++) {
        if (Math.abs(j) > half + k * 4 - 4 && h2(c + j, r + k, 5) < 0.55) continue;
        px(r + 1 + k, c + j, mul3(tone, 1.06 - 0.16 * k), 0.92, pick('._,-.', h2(c + j, r + k, 6)), mul3(tone, 0.78));
      }
    };
    const fir = (c, r, h, tiers = 7, a = 1) => {                                            // a small subalpine fir: narrow tiers on a short trunk. The number of tiers is the tree's own, so it keeps its outline as the view moves in
      const trunk = Math.max(1, Math.round(h * 0.12)), green = lit([0.1, 0.24, 0.19]);
      for (let i = 0; i < trunk; i++) px(r - i, c, lit([0.25, 0.17, 0.12]), 0.97 * a);
      for (let i = 0; i < h - trunk; i++) {
        const tier = 1 - (i * tiers / (h - trunk) % 1) / 1.5, half = Math.max(0, Math.round((i + 1) * 0.42 * tier));
        for (let j = -half; j <= half; j++) px(r - h + 1 + i, c + j, mul3(green, j < 0 ? 1.2 : 0.85), 0.96 * a, a < 1 ? 0 : pick('^A/\\*', anchored(c + j, r - i, 9)), mul3(green, 1.7));
      }
    };
    const tent = (c, r, h, tone, glow) => {                                          // a ridge tent h rows tall, its foot centred on (c, r): a lit face and a shaded one, and a door that glows after dark
      const from = h - Math.ceil(h * 0.5);
      for (let i = 0; i < h; i++) for (let j = -i - 1; j <= i; j++) {
        const rr = r - h + 1 + i, door = h >= 3 && i >= from && Math.abs(j + 0.5) < (i - from + 1) * 0.55;
        const face = lit(tone, (j < 0 ? 0.95 : 0.66) - 0.3 * night);
        if (door) px(rr, c + j, mix3(dark, [1, 0.8, 0.45], glow), 0.96);
        else px(rr, c + j, face, 0.96, j === -i - 1 ? '/' : j === i ? '\\' : j === -1 || j === 0 ? (h >= 6 ? '|' : 0) : i === h - 1 ? '_' : 0, lit(tone, 1.25));
      }
      if (h < 3 && glow > 0) { px(r, c - 1, mix3(lit(tone), [1, 0.8, 0.45], glow), 0.96); px(r, c, mix3(lit(tone), [1, 0.8, 0.45], glow), 0.96); }   // from across the lake, a lit tent is a warm point
      if (h >= 7) for (let k = 1; k <= Math.round(h * 0.3); k++) {                     // guy lines pegged out to each side
        F.put(r - Math.round(h * 0.3) + k, c - h - k * 2 + 1, '/', lit([0.85, 0.85, 0.8]), TAG.LIFE); F.put(r - Math.round(h * 0.3) + k, c + h + k * 2 - 2, '\\', lit([0.85, 0.85, 0.8]), TAG.LIFE);
      }
    };
    const smoke = (c, r, n, seed) => {                                               // smoke, leaning with the wind
      for (let k = 0; k < n; k++) {
        const cc = c + Math.round(k * (0.4 + 2.2 * env.wind) + (1 + k * 0.12) * Math.sin(t * 0.9 + k * 0.55 + seed)), fadeK = 1 - k / n;
        if (h2(k, Math.floor(t * 2 + k * 0.3), seed) < 0.25) continue;
        F.put(r - k, cc, pick(".:'\"", h2(k, seed, 3)), lit([0.8, 0.8, 0.84], 0.5 + 0.5 * fadeK), TAG.LIFE);
        if (k > 2 && n > 6) F.put(r - k, cc + 1, '.', lit([0.8, 0.8, 0.84], 0.6 * fadeK), TAG.LIFE);
      }
    };
    const fire = (c, r, h, seed) => {                                                // logs, and flames that never hold still
      const half = Math.max(1, Math.round(h * 0.22)), tall = Math.max(2, Math.round(h * 0.42));
      for (let j = -half - 1; j <= half + 1; j++) px(r, c + j, lit([0.3, 0.2, 0.14], 1.2), 0.96, '=', [0.16, 0.1, 0.07]);
      for (let j = -half; j <= half; j++) {
        const top = tall * (1 - Math.abs(j) / (half + 0.6)) * (0.62 + 0.38 * Math.sin(t * 9 + j * 1.9 + seed) * Math.sin(t * 5.3 + j * 0.7));
        for (let k = 1; k <= Math.max(1, Math.round(top)); k++) {
          const f = k / (tall + 0.5);
          px(r - k, c + j, mix3([1, 0.92, 0.55], [0.95, 0.3, 0.1], f), 0.95, k >= Math.round(top) ? '^' : '*', mix3([1, 1, 0.8], [1, 0.6, 0.2], f));
        }
      }
      if (night > 0) for (let j = -half * 5; j <= half * 5; j++) { const at = F.at(r + 1, c + j); if (at >= 0) F.back(r + 1, c + j, [1, 0.62, 0.28], 0.55 * night * (1 - Math.abs(j) / (half * 5 + 1))); }   // firelight on the ground
      smoke(c, r - tall - 1, Math.round(h * 1.1), seed);
    };
    const camp = (c, r, h, seed) => {
      const glow = night * (0.85 + 0.15 * Math.sin(t * 5 + seed));
      if (h >= 5) ledge(c, r, Math.round(h * 3.1), Math.max(1, Math.round(h / 5)));
      if (h >= 6) tent(c - Math.round(h * 2.1), r, Math.round(h * 0.62), TRAIL.tents[1], glow * 0.6);
      tent(c, r, h, TRAIL.tents[0], glow);
      if (h >= 5) fire(c + Math.round(h * 1.9), r, h, seed);
      if (h >= 8) {                                                                  // a pack and an ice axe left by the door
        const pc = c + h + 2;
        for (let i = 0; i < Math.round(h * 0.22); i++) for (let j = 0; j < Math.round(h * 0.3); j++) px(r - i, pc + j, lit(TRAIL.tents[2], j > 0 ? 0.7 : 0.9), 0.96);
        for (let i = 0; i < Math.round(h * 0.34); i++) F.put(r - i, pc + Math.round(h * 0.3) + 1, i === Math.round(h * 0.34) - 1 ? 'T' : '|', lit([0.85, 0.85, 0.88]), TAG.LIFE);
      }
    };
    const dome = (c, r, h, seed) => {                                                // a dome tent in panels, a line of pennants strung from it, and a camp table with a laptop open on it
      const half = Math.max(2, Math.round(h * 1.5)), tall = Math.max(2, Math.round(h * 0.85)), glow = night * (0.85 + 0.15 * Math.sin(t * 5 + seed));
      const blue = [0.3, 0.52, 0.88], pale = [0.86, 0.9, 0.96];
      if (h >= 5) ledge(c, r, Math.round(h * 3.1), Math.max(1, Math.round(h / 5)));
      for (let i = 0; i < tall; i++) {
        const y = (tall - i - 0.5) / tall, reach = Math.max(1, Math.round(half * Math.sqrt(1 - y * y)));
        for (let j = -reach; j <= reach; j++) {
          const u = j / (reach + 0.01), panel = Math.floor((Math.asin(clamp(u, -1, 1)) / Math.PI + 0.5) * 5.999), seam = h >= 6 && Math.abs(((Math.asin(clamp(u, -1, 1)) / Math.PI + 0.5) * 6) % 1 - 0.5) > 0.44;
          const door = h >= 3 && Math.abs(j) < half * 0.26 * Math.sqrt(Math.max(0, 1 - (y / 0.6) ** 2)) + 0.5 && y < 0.6;
          if (door) px(r - tall + 1 + i, c + j, mix3(dark, [1, 0.8, 0.45], glow), 0.96);
          else px(r - tall + 1 + i, c + j, lit(panel % 2 ? pale : blue, (0.72 + 0.28 * (1 - Math.abs(u))) * (1 - 0.25 * night)), 0.96, h < 6 ? 0 : seam ? (u < 0 ? '/' : '\\') : j === -reach ? '(' : j === reach ? ')' : 0, lit([0.2, 0.3, 0.5]));
        }
      }
      if (h < 3 && glow > 0) px(r, c, mix3(lit(blue), [1, 0.8, 0.45], glow), 0.96);
      if (h >= 5) {                                                                  // the pennants: a line from the top of the dome to a pole, sagging in the middle and lifting in the wind
        const x0 = c + 2, x1 = c + Math.round(h * 3), y0 = r - tall, y1 = r - Math.round(h * 0.9), sag = h * 0.28, n = x1 - x0;
        for (let i = 0; i <= Math.round(h * 0.9); i++) F.put(r - i, x1, '|', lit([0.82, 0.8, 0.76]), TAG.LIFE);
        for (let k = 0; k <= n; k++) {
          const s = k / n, rr = Math.round(mix(y0, y1, s) + sag * Math.sin(Math.PI * s) + 0.4 * Math.sin(t * 2.2 + k * 0.5) * env.wind * 3);
          if (k % 3 === 1) { const tone = [[0.93, 0.3, 0.25], [1, 0.82, 0.3], [0.3, 0.7, 0.5], [0.95, 0.55, 0.2]][(k / 3 | 0) % 4]; px(rr, x0 + k, lit(tone), 0.95, 'v', lit(tone, 0.6)); if (h >= 9) px(rr + 1, x0 + k, lit(tone, 0.9), 0.95, 'v', lit(tone, 0.6)); }
          else F.put(rr, x0 + k, '-', lit([0.85, 0.85, 0.85]), TAG.LIFE);
        }
        const tc = c - Math.round(h * 2.3), tw = Math.max(2, Math.round(h * 0.55)), th = Math.max(1, Math.round(h * 0.3));   // the table, and the laptop on it
        for (let j = -tw; j <= tw; j++) px(r - th, tc + j, lit(TRAIL.wood, 1.15), 0.96, '=', lit(TRAIL.wood, 0.6));
        for (let i = 0; i < th; i++) { F.put(r - i, tc - tw + 1, '|', lit(TRAIL.wood, 1.1), TAG.LIFE); F.put(r - i, tc + tw - 1, '|', lit(TRAIL.wood, 1.1), TAG.LIFE); }
        const lw = Math.max(1, Math.round(h * 0.2)), lh = Math.max(1, Math.round(h * 0.2)), screen = mix3([0.55, 0.85, 1], [1, 1, 1], 0.3 + 0.2 * Math.sin(t * 1.3 + seed));
        for (let i = 1; i <= lh; i++) for (let j = -lw; j <= lw; j++) px(r - th - i, tc + j, i === lh && h < 8 ? lit([0.3, 0.32, 0.36]) : mul3(screen, 0.75 + 0.25 * night), 0.97, h >= 8 && (i + j + Math.floor(t * 2)) % 3 === 0 ? '-' : 0, [0.15, 0.3, 0.45]);
        if (night > 0) for (let j = -tw * 2; j <= tw * 2; j++) { const at = F.at(r + 1, tc + j); if (at >= 0) F.back(r + 1, tc + j, [0.5, 0.75, 1], 0.35 * night * (1 - Math.abs(j) / (tw * 2 + 1))); }   // screen light on the ground
      }
    };
    const station = (c, r, h, seed) => {                                             // a research hut with a rounded roof and a porthole, a mast with a light on top, and a stack of sample crates
      const half = Math.max(2, Math.round(h * 1.3)), tall = Math.max(2, Math.round(h * 0.8)), arch = Math.max(1, Math.round(tall * 0.45)), red = [0.84, 0.3, 0.2];
      if (h >= 5) ledge(c, r, Math.round(h * 3.1), Math.max(1, Math.round(h / 5)));
      for (let i = 0; i < tall; i++) {
        const y = i < arch ? (arch - i - 0.5) / arch : 0, reach = Math.max(1, Math.round(half * Math.sqrt(1 - 0.75 * y * y))), band = h >= 5 && i === arch + Math.round((tall - arch) * 0.35);
        for (let j = -reach; j <= reach; j++) px(r - tall + 1 + i, c + j, lit(band ? [0.92, 0.92, 0.9] : red, (j < 0 ? 1 : 0.8) * (1 - 0.2 * night)), 0.97, h >= 6 ? (Math.abs(j) === reach ? '|' : i < arch ? '~' : band ? '=' : (j % 4 === 0 ? ':' : 0)) : 0, lit(band ? [0.6, 0.6, 0.6] : red, 0.6));
      }
      const dw = Math.max(1, Math.round(h * 0.18)), dh = Math.max(1, Math.round(tall * 0.5)), dc = c - Math.round(half * 0.45);
      for (let i = 0; i < dh; i++) for (let j = 0; j < dw; j++) px(r - i, dc + j, lit([0.3, 0.33, 0.38]), 0.98, h >= 8 && i === (dh >> 1) && j === dw - 1 ? 'o' : 0, [0.9, 0.9, 0.9]);
      const pr = Math.max(0, Math.round(h * 0.13)), pc = c + Math.round(half * 0.35), prow = r - Math.round(tall * 0.42), pane = mix3(lit([0.55, 0.75, 0.9]), [1, 0.82, 0.45], night);
      for (let i = -pr; i <= pr; i++) for (let j = -pr * 2; j <= pr * 2; j++) if (pr === 0 || (i / (pr + 0.3)) ** 2 + (j / (pr * 2 + 0.6)) ** 2 <= 1) px(prow + i, pc + j, pane, 0.98);
      if (h < 3 && night > 0) px(r, c + 1, mix3(lit(red), [1, 0.82, 0.45], night), 0.98);
      if (night > 0 && h >= 3) for (let j = -half; j <= half; j++) { const at = F.at(r + 1, pc + j); if (at >= 0) F.back(r + 1, pc + j, [0.95, 0.66, 0.3], 0.45 * night * (1 - Math.abs(j) / (half + 1))); }
      if (h >= 4) {                                                                  // the mast: guyed, with crossbars and a light that blinks after dark
        const mc = c - Math.round(h * 2.2), mh = Math.round(h * 1.8), on = night > 0 && Math.sin(t * 2.4 + seed) > 0;
        for (let i = 0; i < mh; i++) F.put(r - i, mc, i % Math.max(2, Math.round(h * 0.4)) === Math.max(1, Math.round(h * 0.2)) ? '+' : '|', lit([0.82, 0.84, 0.88]), TAG.LIFE);
        for (const bar of [0.55, 0.8]) for (let j = -Math.max(1, Math.round(h * 0.2)); j <= Math.max(1, Math.round(h * 0.2)); j++) if (j) F.put(r - Math.round(mh * bar), mc + j, '-', lit([0.82, 0.84, 0.88]), TAG.LIFE);
        px(r - mh, mc, on ? [1, 0.25, 0.2] : lit([0.6, 0.2, 0.18]), on ? 1.6 : 0.95, '*', on ? [1, 0.8, 0.7] : lit([0.8, 0.3, 0.25]));
        if (h >= 7) for (let k = 1; k <= Math.round(mh * 0.5); k++) { F.put(r - Math.round(mh * 0.5) + k, mc - k * 2, '/', lit([0.7, 0.72, 0.76]), TAG.LIFE); F.put(r - Math.round(mh * 0.5) + k, mc + k * 2, '\\', lit([0.7, 0.72, 0.76]), TAG.LIFE); }
      }
      if (h >= 5) {                                                                  // sample crates, stacked
        const bw = Math.max(2, Math.round(h * 0.34)), bh = Math.max(1, Math.round(h * 0.22)), bc = c + Math.round(h * 1.9);
        for (const [dx, dy, tone] of [[0, 0, [0.3, 0.5, 0.72]], [bw + 1, 0, [0.72, 0.74, 0.78]], [Math.round(bw * 0.5), bh, [0.95, 0.7, 0.25]]])
          for (let i = 0; i < bh; i++) for (let j = 0; j < bw; j++) px(r - dy - i, bc + dx + j, lit(tone, i === bh - 1 ? 1.1 : 0.9), 0.97, h >= 8 && i === (bh >> 1) && j === (bw >> 1) ? 'x' : 0, lit(tone, 0.5));
      }
    };
    const expedition = (c, r, h, seed) => {                                          // a green wall tent, big enough to stand in, with your own flag flying beside it and a hand-painted sign out front
      const half = Math.max(3, Math.round(h * 1.6)), wall = Math.max(1, Math.round(h * 0.34)), roof = Math.max(1, Math.round(h * 0.5)), green = [0.28, 0.56, 0.33], glow = night * (0.85 + 0.15 * Math.sin(t * 5 + seed));
      if (h >= 5) ledge(c, r, Math.round(h * 3.1), Math.max(1, Math.round(h / 5)));
      for (let i = 0; i < wall + roof; i++) {
        const k = i - wall, reach = k < 0 ? half : Math.max(1, Math.round(half * (1 - 0.82 * (k + 1) / roof)));
        for (let j = -reach; j <= reach; j++) {
          const door = h >= 3 && i < Math.round((wall + roof) * 0.62) && Math.abs(j) <= Math.max(0, Math.round(h * 0.2) - Math.round(i * 0.3));
          px(r - i, c + j, door ? mix3(dark, [1, 0.8, 0.45], glow) : lit(green, (k < 0 ? 0.8 : 1) * (j < 0 ? 1 : 0.84) * (1 - 0.25 * night)), 0.96, door || h < 6 ? 0 : Math.abs(j) === reach ? (j < 0 ? '/' : '\\') : k === -1 ? '-' : j % 5 === 0 ? '|' : 0, lit(green, 1.5));
        }
      }
      if (h < 3 && glow > 0) px(r, c, mix3(lit(green), [1, 0.8, 0.45], glow), 0.96);
      if (h >= 4) {                                                                  // the flag: orange, on its own pole
        const pc = c - Math.round(h * 2.3), ph = Math.round(h * 1.5), fl = Math.max(1, Math.round(h * 0.4));
        for (let i = 0; i < ph; i++) F.put(r - i, pc, '|', lit([0.85, 0.84, 0.8]), TAG.LIFE);
        for (let i = 0; i < fl; i++) for (let j = 1; j <= Math.max(1, Math.round(h * 0.55 + 0.6 * Math.sin(t * 3.5 + i))); j++) px(r - ph + 1 + i, pc + j, lit([0.98, 0.6, 0.18], 1 - 0.15 * ((i + j) % 2)), 0.95);
      }
      if (h >= 6) {                                                                  // the sign: a board on two posts
        const sc = c + Math.round(h * 2.1), sw = Math.max(2, Math.round(h * 0.4)), sh = Math.max(1, Math.round(h * 0.25)), up = Math.max(1, Math.round(h * 0.2));
        for (let i = 0; i < up; i++) { F.put(r - i, sc - sw + 1, '|', lit(TRAIL.wood, 1.2), TAG.LIFE); F.put(r - i, sc + sw - 1, '|', lit(TRAIL.wood, 1.2), TAG.LIFE); }
        for (let i = 0; i < sh; i++) for (let j = -sw; j <= sw; j++) px(r - up - i, sc + j, lit([0.85, 0.74, 0.55]), 0.97, h >= 8 && i === (sh >> 1) && Math.abs(j) < sw - 1 ? pick('~-=~', h2(j, seed, 2)) : 0, lit([0.3, 0.2, 0.12]));
      }
    };
    const hut = (c, r, h, seed) => {                                                 // a climbers' hut of pale stacked stone under a flat orange roof, a dark wooden door, a ladder against the wall and ropes coiled on the ground
      const half = Math.max(2, Math.round(h * 1.25)), tall = Math.max(1, Math.round(h * 0.6)), stone = [0.8, 0.76, 0.68], orange = [0.95, 0.5, 0.15];
      const wall = (k) => mix3(lit(stone, k), [0.66, 0.54, 0.4], 0.5 * night);       // pale stone by day; after dark the walls catch the lamplight, so the hut does not sink into the rock behind it
      if (h >= 5) ledge(c, r, Math.round(h * 3.1), Math.max(1, Math.round(h / 5)));
      for (let i = 0; i < tall; i++) for (let j = -half; j <= half; j++)
        px(r - i, c + j, wall(0.8 + 0.25 * h2((c + j + (i % 2) * 2) >> 2, i, seed)), 0.97, h >= 6 ? ((j + (i % 2) * 2) % 4 === 0 ? '|' : '_') : 0, lit(stone, 0.5));
      for (let k = 0; k < Math.max(1, Math.round(h * 0.14)); k++) for (let j = -half - Math.max(1, Math.round(h * 0.15)); j <= half + Math.max(1, Math.round(h * 0.15)); j++) px(r - tall - k, c + j, lit(orange, 0.92 - 0.12 * (j > 0)), 0.97, h >= 6 ? '=' : 0, lit(orange, 0.55));
      const dw = Math.max(1, Math.round(h * 0.2)), dh = Math.max(1, Math.round(tall * 0.75)), dc = c - Math.round(half * 0.4);
      for (let i = 0; i < dh; i++) for (let j = 0; j < dw; j++) px(r - i, dc + j, lit([0.36, 0.24, 0.16], 1 - 0.2 * night), 0.98, h >= 8 && i === (dh >> 1) && j === dw - 1 ? 'o' : 0, [0.3, 0.2, 0.1]);
      const ww = Math.max(1, Math.round(h * 0.22)), wh = Math.max(1, Math.round(tall * 0.35)), wc = c + Math.round(half * 0.4), pane = mix3(lit([0.5, 0.68, 0.84]), [1, 0.82, 0.45], night);
      if (h >= 3) for (let i = 0; i < wh; i++) for (let j = 0; j < ww; j++) px(r - Math.round(tall * 0.4) - i, wc + j, pane, 0.98);
      else if (night > 0) px(r, c + 1, mix3(wall(1), [1, 0.82, 0.45], night), 0.98);
      if (night > 0 && h >= 3) for (let j = -half; j <= half; j++) { const at = F.at(r + 1, wc + j); if (at >= 0) F.back(r + 1, wc + j, [0.95, 0.66, 0.3], 0.4 * night * (1 - Math.abs(j) / (half + 1))); }
      if (h >= 5) {
        const lc = c + half + 2;                                                     // the ladder
        for (let i = 0; i < tall + 1; i++) { F.put(r - i, lc, '|', lit([0.8, 0.66, 0.42]), TAG.LIFE); F.put(r - i, lc + 2, '|', lit([0.8, 0.66, 0.42]), TAG.LIFE); F.put(r - i, lc + 1, i % 2 ? '=' : '-', lit([0.8, 0.66, 0.42]), TAG.LIFE); }
        const rc = c - half - Math.round(h * 0.7), rw = Math.max(1, Math.round(h * 0.28)), rh = Math.max(1, Math.round(h * 0.16));   // the ropes
        for (const [dx, tone] of [[0, orange], [rw * 2 + 2, [0.3, 0.6, 0.85]]]) for (let i = 0; i < rh; i++) for (let j = -rw; j <= rw; j++) px(r - i, rc - dx + j, lit(tone, 0.85 + 0.15 * ((i + j) % 2)), 0.96, '@', lit(tone, 0.55));
      }
    };
    const observatory = (c, r, h, seed) => {                                         // a low white building with a dome that has a slit of teal light, a dish pointed at the sky, and a rack of small lights that never stop blinking
      const half = Math.max(3, Math.round(h * 1.3)), base = Math.max(1, Math.round(h * 0.3)), rad = Math.max(1, Math.round(h * 0.75)), cup = Math.max(1, Math.round(h * 0.5)), teal = [0.2, 0.78, 0.75], beam = [0.45, 1, 0.95];
      const far = h < 5, white = far ? [0.74, 0.78, 0.84] : [0.92, 0.94, 0.96];     // from across the lake the walls are a shade greyer, so they stand out from the snow
      const body = (k) => mix3(lit(white, k), [0.16, 0.2, 0.3], 0.3 * night);       // after dark the walls are moonlit grey, a shade darker than the snow, and the teal lights stand out on them
      if (h >= 5) ledge(c, r, Math.round(h * 3.1), Math.max(1, Math.round(h / 5)));
      for (let i = 0; i < base; i++) for (let j = -half; j <= half; j++) {
        const lamp = i === base - 1 && !far;                                       // a band of teal under the dome, close up
        px(r - i, c + j, lamp ? mix3(lit(teal), beam, night) : body(j < 0 ? 1 : 0.84), 0.97, h >= 6 && j % 6 === 0 ? '|' : 0, lit([0.55, 0.6, 0.66]));
      }
      for (let i = 0; i < cup; i++) {
        const y = (i + 0.5) / cup, reach = Math.max(1, Math.round(rad * Math.sqrt(1 - y * y)));
        for (let j = -reach; j <= reach; j++) {
          const slit = Math.abs(j) <= Math.max(0, Math.round(h * 0.09));           // the slit in the dome: from far off, one teal light on the roof
          px(r - base - i, c + j, slit ? mix3(lit(teal, far ? 1 : 0.7), beam, night) : body(0.8 + 0.2 * (1 - Math.abs(j) / (reach + 0.01))), 0.97, h >= 6 && !slit ? (Math.abs(j) === reach ? (j < 0 ? '(' : ')') : i === 0 ? '_' : 0) : 0, lit([0.5, 0.56, 0.62]));
        }
      }
      if (h >= 5) {
        const dc = c + Math.round(h * 2.1), dr = Math.max(1, Math.round(h * 0.3));     // the dish, tilted back on its stand
        for (let i = 0; i < Math.max(1, Math.round(h * 0.3)); i++) F.put(r - i, dc, '|', lit([0.75, 0.77, 0.8]), TAG.LIFE);
        for (let i = -dr; i <= dr; i++) for (let j = 0; j <= Math.round((1 - (i / (dr + 0.4)) ** 2) * dr * 1.3); j++) px(r - Math.round(h * 0.3) - dr + i, dc + j - 1 + Math.round(i * 0.5), lit([0.62, 0.66, 0.72], j === 0 ? 0.75 : 1), 0.96, j === 0 ? '(' : 0, lit([0.3, 0.34, 0.4]));
        const kc = c - Math.round(h * 2.2), kw = Math.max(1, Math.round(h * 0.28)), kh = Math.max(2, Math.round(h * 0.5));   // the rack
        for (let i = 0; i < kh; i++) for (let j = -kw; j <= kw; j++) {
          const lamp = Math.abs(j) < kw && i % 2 === 1, onNow = lamp && h2(j, i, Math.floor(t * 3 + j * 0.7 + i)) < 0.6;
          px(r - i, kc + j, onNow ? (h2(j, i, 7) < 0.7 ? [0.3, 1, 0.6] : [1, 0.75, 0.25]) : lit([0.16, 0.18, 0.22], 1.3), onNow ? 1.25 : 0.97, lamp ? '.' : 0, [0.05, 0.08, 0.1]);
        }
      }
    };
    const tower = (c, r, h, seed) => {                                               // an office tower of indigo glass, its top floors still bare steel, and the yellow crane that is finishing it, a red light on the mast
      const half = Math.max(2, Math.round(h * 0.8)), tall = Math.max(3, Math.round(h * 1.25)), bare = h >= 5 ? Math.max(1, Math.round(tall * 0.22)) : 0;
      const fl = Math.max(2, Math.round(h * 0.22)), bw = Math.max(2, Math.round(h * 0.25));   // rows to a floor, columns to a window
      const glass = [0.42, 0.4, 0.98], pale = [0.72, 0.74, 1], steel = mix3([0.26, 0.28, 0.36], [0.8, 0.82, 0.9], night), yellow = [0.98, 0.76, 0.2];
      if (h >= 5) ledge(c, r, Math.round(h * 3.1), Math.max(1, Math.round(h / 5)));
      for (let i = 0; i < tall - bare; i++) for (let j = -half; j <= half; j++) {
        const floor = Math.floor(i / fl), bay = Math.floor((j + half) / bw), sill = h >= 6 && i % fl === fl - 1;
        const lamp = night > 0 && !sill && h2(bay, floor, seed) < 0.4;                // the windows someone has left on after dark
        const tone = lamp ? mix3(lit(glass), [1, 0.84, 0.5], 0.9 * night) : lit((bay + floor) % 2 ? glass : mix3(glass, pale, 0.4), (j < 0 ? 1 : 0.82) * (1 - 0.25 * night));
        px(r - i, c + j, tone, lamp ? 1.1 : 0.97, h >= 6 ? (sill ? '_' : (j + half) % bw === 0 ? '|' : 0) : 0, lit([0.2, 0.2, 0.55]));
      }
      for (let i = tall - bare; i < tall; i++) for (let j = -half; j <= half; j++) {  // the floors not yet glazed: columns and slabs with the sky showing through
        const slab = i % fl === fl - 1 || i === tall - 1, col = (j + half) % bw === 0 || j === half;
        if (slab || col) F.put(r - i, c + j, slab ? '=' : '|', steel, TAG.LIFE);
      }
      if (night > 0 && h >= 3) for (let j = -half * 2; j <= half * 2; j++) { const at = F.at(r + 1, c + j); if (at >= 0) F.back(r + 1, c + j, [0.6, 0.58, 1], 0.35 * night * (1 - Math.abs(j) / (half * 2 + 1))); }
      if (h >= 5) {
        const mc = c + half + Math.max(2, Math.round(h * 0.7)), top = Math.round(h * 1.75), reach = Math.round(h * 1.9), tail = Math.round(h * 0.6);   // the crane: a mast, a jib out over the roof, a short counter jib with its weight
        for (let i = 0; i < top; i++) px(r - i, mc, lit(yellow, i % 2 ? 1 : 0.86), 0.97, h >= 8 ? 'X' : 0, lit(yellow, 0.5));
        for (let j = -reach; j <= tail; j++) px(r - top, mc + j, lit(yellow, j === 0 ? 1.1 : (j & 1) ? 1 : 0.86), 0.97, h >= 8 ? (j % 3 ? '=' : 'V') : 0, lit(yellow, 0.5));
        for (let k = 1; k <= Math.max(1, Math.round(h * 0.25)); k++) { F.put(r - top - k, mc - k * 2, '/', lit(yellow, 0.9), TAG.LIFE); F.put(r - top - k, mc + k, '\\', lit(yellow, 0.9), TAG.LIFE); }
        for (let i = 0; i < Math.max(1, Math.round(h * 0.2)); i++) for (let j = 0; j < Math.max(1, Math.round(h * 0.25)); j++) px(r - top + 1 + i, mc + tail - j, lit([0.4, 0.42, 0.48]), 0.97);
        const hc = mc - Math.round(reach * (0.62 + 0.22 * Math.sin(t * 0.25 + seed))), drop = Math.max(2, Math.round(h * (0.3 + 0.08 * Math.sin(t * 0.4 + seed))));   // the trolley runs slowly in and out, the hook under it
        for (let i = 1; i <= drop; i++) F.put(r - top + i, hc, i === drop ? 'J' : '|', steel, TAG.LIFE);
        const on = Math.sin(t * 3 + seed) > 0;
        px(r - top - Math.max(1, Math.round(h * 0.25)) - 1, mc, on ? [1, 0.28, 0.22] : lit([0.45, 0.12, 0.1]), on ? 1.25 : 0.97);
        const pc = c - half - Math.round(h * 1.3), pw = Math.max(2, Math.round(h * 0.45));   // glass panels stacked on a pallet, waiting to go up
        for (let j = 0; j < pw; j++) px(r, pc + j, lit(TRAIL.wood, 1.1), 0.96, '=', lit(TRAIL.wood, 0.6));
        for (let i = 1; i <= Math.max(1, Math.round(h * 0.3)); i++) for (let j = 0; j < pw - 1; j++) px(r - i, pc + j, lit(mix3(glass, pale, 0.5), 0.9 + 0.1 * (j % 2)), 0.96, j % 2 ? '|' : 0, lit([0.2, 0.2, 0.55]));
      }
    };
    const cottage = (c, r, h, seed) => {                                             // a log cabin on the grass: walls, a steep roof with a chimney, a door, two windows that light the ground after dark
      const half = Math.max(2, Math.round(h * 1.5)), wall = Math.max(1, Math.round(h * 0.5)), pitch = Math.max(2, Math.round(h * 0.55)), eave = Math.max(1, Math.round(h * 0.16)), winter = env.snowCover > 0.3;
      const win = Math.round(half * 0.58), warm = (j) => night * clamp(1 - Math.min(Math.abs(j - win), Math.abs(j + win)) / (half * 0.55));   // how much window light reaches a column
      if (h >= 3) for (const [off, tall] of [[-2.6, 1.9], [-3.5, 1.3], [2.7, 1.5]]) { const fc = c + Math.round(h * off); fir(fc, this.crest(fc), Math.round(h * tall), Math.round(tall * 5.5), clamp((h - 2) / 3)); }   // a few firs around the clearing, each standing on the bank. From across the lake they are left out; moving in, they come up gradually
      for (let i = 0; i < wall; i++) for (let j = -half; j <= half; j++)
        px(r - i, c + j, mix3(lit(TRAIL.wood, 1 - 0.18 * (i % 2)), [0.8, 0.52, 0.26], 0.4 * warm(j)), 0.97, h >= 6 ? (Math.abs(j) === half ? '#' : '=') : 0, lit(TRAIL.wood, 0.62));
      for (let k = 0; k < pitch; k++) {
        const reach = Math.max(1, Math.round((half + eave) * (1 - 0.72 * k / Math.max(1, pitch - 1))));
        for (let j = -reach; j <= reach; j++) px(r - wall - k, c + j, winter && (h >= 6 ? k >= pitch - Math.max(1, pitch >> 1) || Math.abs(j) > reach - 2 : k === pitch - 1) ? lit([0.9, 0.93, 1]) : lit(TRAIL.roof, 1.1 + 0.3 * (k / pitch)), 0.97, h >= 6 ? (j === -reach ? '/' : j === reach ? '\\' : '-') : 0, lit(TRAIL.roof, 1.8));
      }
      const flue = c + Math.round(half * 0.45), fw = Math.max(1, Math.round(h * 0.16)), cap = r - wall - pitch - Math.max(1, Math.round(h * 0.3)) + 1;
      for (let rr = cap; rr <= r - wall - Math.round(pitch * 0.55); rr++) for (let j = 0; j < fw; j++) px(rr, flue + j, lit(TRAIL.stone, 0.9), 0.97, h >= 6 ? '#' : 0, lit(TRAIL.stone, 0.55));   // the chimney runs down into the roof
      if (h >= 3) smoke(flue, cap - 1, Math.round(h * 1.2), seed);
      const dw = Math.max(1, Math.round(h * 0.2)), dh = Math.max(1, Math.round(wall * 0.78));
      for (let i = 0; i < dh; i++) for (let j = 0; j < dw; j++) px(r - i, c - (dw >> 1) + j, lit([0.26, 0.16, 0.1]), 0.98, h >= 8 && i === (dh >> 1) && j === dw - 1 ? 'o' : 0, [0.9, 0.75, 0.4]);
      const ww = Math.max(1, Math.round(h * 0.26)), wh = Math.max(1, Math.round(wall * 0.42)), pane = mix3(lit([0.55, 0.7, 0.86]), [1, 0.8, 0.42], night);
      if (h >= 3) for (const side of [-1, 1]) {
        const wc = c + side * win - (ww >> 1), wr = r - Math.round(wall * 0.3);
        for (let i = 0; i < wh; i++) for (let j = 0; j < ww; j++) px(wr - i, wc + j, pane, 0.98, h >= 8 && (j === (ww >> 1) || (wh > 2 && i === (wh >> 1))) ? '+' : 0, mix3(lit(TRAIL.wood, 0.7), [0.6, 0.4, 0.2], night));
      } else if (night > 0) { px(r, c - 2, mix3(lit(TRAIL.wood), [1, 0.8, 0.42], night), 0.98); px(r, c + 2, mix3(lit(TRAIL.wood), [1, 0.8, 0.42], night), 0.98); }   // from across the lake, two lit windows
      if (night > 0 && h >= 3) for (let k = 1; k <= Math.max(1, Math.round(h * 0.35)); k++) for (let j = -half - k * 2; j <= half + k * 2; j++) {   // window light lying on the grass in front
        const at = F.at(r + k, c + j), amount = 0.5 * warm(j * (1 - 0.1 * k)) * (1 - (k - 1) / Math.max(1, Math.round(h * 0.35)));
        if (at >= 0 && amount > 0.03) F.back(r + k, c + j, [0.95, 0.66, 0.3], amount);
      }
    };
    const flag = (c, r, h, seed) => {                                                // the summit: a flag that moves in the wind, on a cairn of stones
      const pole = Math.max(2, Math.round(h * 1.4)), cloth = Math.max(1, Math.round(h * 0.6)), red = mix3([0.9, 0.24, 0.18], [0.55, 0.2, 0.2], night);
      if (h >= 5) for (let k = 0; k < Math.round(h * 0.3); k++) for (let j = -(k + 1) * 2; j <= (k + 1) * 2; j++) {
        if (h2(c + j, k, seed) < 0.18) continue;
        px(r - Math.round(h * 0.3) + 1 + k, c + j, lit(TRAIL.stone, 0.75 + 0.5 * h2(c + (j >> 1), k, 4)), 0.96, pick('o0O#', h2(c + j, k, 8)), lit(TRAIL.stone, 0.5));
      }
      for (let i = 0; i < pole; i++) px(r - i, c, lit([0.92, 0.9, 0.86], 1 - 0.3 * night), 0.9, '|', lit([0.6, 0.6, 0.62]));
      for (let i = 0; i < cloth; i++) {
        const wave = cloth > 2 ? 0.8 * Math.sin(t * 4 + i * 0.9) + (1 + 3 * env.wind) * 0.4 : 0;
        const len = Math.max(1, Math.round((cloth / 2 - Math.abs(i + 0.5 - cloth / 2)) * 2.6 + 1 + wave));
        for (let j = 1; j <= len; j++) px(r - pole + 1 + i, c + j, mul3(red, 1 - 0.18 * ((j + Math.floor(t * 3)) % 4 === 0)), 0.95);
        if (cloth === 1) F.put(r - pole + 1, c + 1, '>', [1, 0.5, 0.4], TAG.LIFE);
      }
      if (Trail.climber && h >= 5) {                                                 // a climber on the cairn with one hand on the flagpole: Alan at the top. Only from close by: he fades out as the view pulls back
        const a = 0.97 * clamp((h - 4) / 4), tall = Math.max(2, Math.round(h * 0.72)), wide = Math.max(2, Math.round(h * 0.28)), legs = Math.max(1, Math.round(tall * 0.4)), head = Math.max(1, Math.round(tall * 0.2)), body = tall - legs - head;
        const gap = Math.max(2, Math.round(h * 0.2)), x0 = c - gap - wide, R = Math.round(h * 0.3), off = gap + (wide >> 1) + 1;                     // off: how far left of the pole the climber's middle is
        const base = off <= R * 2 ? r - R + Math.max(0, Math.ceil(off / 2) - 1) : r;                                                              // standing on the stones where they are that wide, else on the snow
        const jacket = [0.98, 0.78, 0.22], skin = [0.93, 0.74, 0.6], dark = [0.2, 0.22, 0.3];
        for (let i = 0; i < legs; i++) for (let j = 0; j < wide; j++) if (wide < 3 || j !== (wide >> 1) || i >= legs - 1 || wide % 2 === 0) px(base - i, x0 + j, lit(i === 0 ? [0.14, 0.14, 0.18] : dark, j < wide / 2 ? 1 : 0.82), a);
        for (let i = 0; i < body; i++) for (let j = 0; j < wide; j++) px(base - legs - i, x0 + j, lit(jacket, j < wide / 2 ? 1 : 0.84), a, h >= 8 && j === (wide >> 1) && i < body - 1 ? '|' : 0, lit(jacket, 0.6));
        const hw = Math.max(1, Math.round(wide * 0.6)), hx = x0 + ((wide - hw) >> 1), sh = base - legs - body + 1;
        for (let i = 0; i < head; i++) for (let j = 0; j < hw; j++) px(base - legs - body - i, hx + j, lit(i === head - 1 && head > 1 ? [0.75, 0.2, 0.2] : skin), a);   // a red hat
        for (let k = 1; k <= gap; k++) px(sh - Math.round(k / gap), x0 + wide - 1 + k, lit(k === gap ? skin : jacket, 0.86), a);                   // the near arm reaches across, and the hand closes on the pole
        px(sh - 1, c, lit(skin, 0.9), a);
        const reach = Math.max(2, Math.round(tall * 0.34)), lift = Math.sin(t * 2.2 + seed) > 0.6 ? 1 : 0;                                         // the other arm is up, and now and then it waves
        for (let k = 1; k <= reach; k++) px(sh - k + 1 - (k > 1 ? lift : 0), x0 - k, lit(k === reach ? skin : jacket), a);
      }
    };

    const grown = (k) => this.grow ? this.grow(k) : 1;
    if (grown(0) > 0) gated(grown(0), fleet);
    STOPS.forEach((s, i) => {
      if (grown(i + 1) <= 0) return;
      gated(grown(i + 1), () => {
      const p = this.spot(s), c = Math.round(p.c), r = Math.round(p.r), on = this.active === i || this.active < 0, h = Math.max(2, Math.round(1.6 * ZOOM));
      ({ cottage, camp, dome, station, expedition, hut, observatory, tower, flag })[s.kind](c, s.kind === 'flag' ? r - 1 : r, h, 3 + i * 2.3);
      const label = s.name.toUpperCase(), reach = s.kind === 'flag' ? 4 : Math.round(h * 1.5) + (s.kind === 'cottage' ? 3 : 1);
      const under = h >= 5, lr = under ? r + 2 + Math.max(1, Math.round(h / 5)) : r;                               // close up, the name sits under the camp like a sign
      const lc = under ? c - (label.length >> 1) : c + reach + 1 + label.length < F.c0 + F.cols - 1 ? c + reach + 1 : c - reach - 1 - label.length;
      write(label, lc, lr, mul3(TRAIL.text, under || on ? 1 : 0.7));
      this.hits.push({ i, c0: Math.min(c - reach, lc) - 1, c1: Math.max(c + reach, lc + label.length) + 1, r0: r - Math.round(h * 1.5) - 1, r1: lr + 1.5 });
      });
    });
  },

  fleet(F, env, { px, lit, write, night, dark }) {      // the projects: a boat each, lying on the lake. From across the water they are small and unnamed; at the lake each has its name over its mast, clear of the cards along the bottom
    const t = env.t, span = { c0: 1e9, c1: -1e9, r: 1e9 }, names = [], order = PROJECTS.map((p, i) => i).sort((a, b) => this.berth(a).depth - this.berth(b).depth);
    for (const i of order) {
      const p = PROJECTS[i], at = this.berth(i), k = ZOOM * (this.look.line ? 0.9 : 1.5 + 0.5 * at.depth), seed = 5 + i * 3.1;   // nearer boats are larger; in one line all are small, to fit
      const c = Math.round(at.c + 1.2 * ZOOM * Math.sin(t * 0.17 + seed)), wr = Math.round(at.r), half = Math.max(2, Math.round(3.5 * k)), hh = Math.max(1, Math.round(0.85 * k)), drawn = [];
      let top = hh, lampAt = null;
      const put = (dr, dc, col, g = 0, gcol = col) => { px(wr - dr, c + dc, col, 0.97, g, gcol); drawn.push([dr, dc, col]); if (dr + 1 > top) top = dr + 1; };
      const hull = (len, tall, tone, rise) => {                                      // a hull: full length along the gunwale, cut in at each end toward the keel; rise turns the ends up
        for (let dr = 0; dr < tall; dr++) for (let dc = -len + (tall - 1 - dr) * 2; dc <= len - (tall - 1 - dr) * 2; dc++) put(dr, dc, lit(tone, (dr === tall - 1 ? 1.1 : 0.85) * (dc < 0 ? 1 : 0.86)), k >= 1.6 && dr === tall - 1 ? '=' : 0, lit(tone, 0.55));
        if (rise) for (const end of [-len, len]) put(tall, end, lit(tone, 1.1));
      };
      const mast = (dc, tall) => { for (let dr = hh; dr < hh + tall; dr++) put(dr, dc, lit([0.5, 0.4, 0.3]), k >= 1.6 ? '|' : 0, lit([0.75, 0.65, 0.5])); lampAt = [hh + tall, dc]; };
      if (p.kind === 'sail') {                                                       // a red sloop: white mainsail, a smaller jib
        hull(half, hh, [0.82, 0.25, 0.2]); const tall = Math.max(2, Math.round(3.2 * k)); mast(0, tall);
        for (let i2 = 0; i2 < tall - 1; i2++) { for (let dc = 1; dc <= Math.max(1, Math.round((1 - i2 / tall) * half * 0.95)); dc++) put(hh + i2, dc, lit([0.96, 0.95, 0.9], 1 - 0.05 * dc / half)); for (let dc = 1; dc <= Math.round((1 - i2 / (tall * 0.8)) * half * 0.5); dc++) put(hh + i2, -dc, lit([0.86, 0.88, 0.92])); }
      } else if (p.kind === 'canoe') {                                               // a long green canoe with a pack amidships and a paddle
        hull(Math.round(half * 1.25), Math.max(1, Math.round(0.5 * k)), [0.25, 0.55, 0.35], true); top = Math.max(1, Math.round(0.5 * k)) + 1;
        const ph = Math.max(1, Math.round(0.6 * k)); for (let dr = 0; dr < ph; dr++) for (let dc = -1; dc <= Math.round(0.5 * k); dc++) put(Math.max(1, Math.round(0.5 * k)) + dr, dc, lit([0.95, 0.6, 0.2], 1 - 0.15 * dr));
        if (k >= 1.5) for (let j = 0; j < Math.round(1.5 * k); j++) put(Math.max(1, Math.round(0.5 * k)) + j, Math.round(half * 0.6) + j, lit([0.8, 0.68, 0.45]), '/', lit([0.5, 0.4, 0.25]));
        lampAt = [top + 1, -Math.round(half * 0.9)];
      } else if (p.kind === 'trawler') {                                             // an orange fishing boat: a white wheelhouse, a mast with a light, a boom
        hull(half, hh + (k >= 1.5 ? 1 : 0), [0.95, 0.55, 0.15]); const hb = hh + (k >= 1.5 ? 1 : 0), cw = Math.max(1, Math.round(1.3 * k)), ch = Math.max(1, Math.round(1.2 * k));
        for (let dr = 0; dr < ch; dr++) for (let dc = -cw; dc <= cw; dc++) put(hb + dr, dc - Math.round(half * 0.25), dr === ch - 1 - (ch > 2 ? 1 : 0) && Math.abs(dc) < cw ? mix3(lit([0.5, 0.7, 0.86]), [1, 0.82, 0.45], night) : lit([0.94, 0.94, 0.92], dc < 0 ? 1 : 0.86));
        const tall = Math.max(2, Math.round(2.6 * k)); for (let dr = hb; dr < hb + tall; dr++) put(dr, Math.round(half * 0.45), lit([0.4, 0.4, 0.44]), k >= 1.6 ? '|' : 0, lit([0.7, 0.7, 0.74]));
        if (k >= 1.5) for (let j = 1; j <= Math.round(1.6 * k); j++) put(hb + tall - 1 - Math.round(j * 0.6), Math.round(half * 0.45) + j, lit([0.4, 0.4, 0.44]), '\\', lit([0.7, 0.7, 0.74]));
        lampAt = [hb + tall, Math.round(half * 0.45)];
      } else if (p.kind === 'rowboat') {                                             // a small blue rowboat, oars out
        const len = Math.max(2, Math.round(half * 0.7)); hull(len, hh, [0.25, 0.5, 0.85]); put(hh, 0, lit([0.8, 0.7, 0.5]));
        if (k >= 1.3) for (const side of [-1, 1]) for (let j = 1; j <= Math.round(1.6 * k); j++) { const rr = wr - hh + 1 + Math.round(j * 0.5), cc = c + side * (Math.round(len * 0.3) + j * 2); F.put(rr, cc, side < 0 ? '/' : '\\', lit([0.85, 0.75, 0.55]), TAG.LIFE); }
        lampAt = [hh + 1, len - 1];
      } else {                                                                       // a raft of logs with a crate and a yellow flag on a pole
        for (let dc = -half; dc <= half; dc++) put(0, dc, lit([0.72, 0.56, 0.36], 0.85 + 0.25 * h2(dc >> 1, 3, seed)), k >= 1.6 ? '=' : 0, lit([0.4, 0.3, 0.2]));
        const bw = Math.max(1, Math.round(0.8 * k)); for (let dr = 1; dr <= Math.max(1, Math.round(0.7 * k)); dr++) for (let dc = 0; dc < bw * 2; dc++) put(dr, dc - half + 2, lit([0.55, 0.42, 0.3], 1 - 0.15 * (dc % 2)));
        const tall = Math.max(2, Math.round(2.4 * k)), pc = Math.round(half * 0.4); for (let dr = 1; dr <= tall; dr++) put(dr, pc, lit([0.5, 0.4, 0.3]), k >= 1.6 ? '|' : 0, lit([0.75, 0.65, 0.5]));
        for (let dr = tall - Math.max(0, Math.round(0.7 * k) - 1); dr <= tall; dr++) for (let dc = 1; dc <= Math.max(1, Math.round(1.3 * k + 0.6 * Math.sin(t * 3 + dr))); dc++) put(dr, pc + dc, lit([1, 0.84, 0.3]));
        lampAt = [tall + 1, pc];
      }
      for (const [dr, dc, col] of drawn) {                                           // the boat again, upside down in the water, broken by the ripples
        const rr = wr + 1 + Math.floor(dr * 0.7), cc = c + dc + Math.round(0.6 * Math.sin(rr * 1.3 + t * 2.5));
        if (h2(cc, rr, 31 + Math.floor(t * 2)) < 0.62 && F.at(rr, cc) >= 0) F.back(rr, cc, mix3(col, env.groundTop, 0.5), 0.62);
      }
      if (night > 0 && lampAt) {                                                     // after dark each boat carries a lantern: it lights the boat nearest it, and its light lies on the water
        for (const [dr, dc, col] of drawn) { const near = clamp(1 - Math.hypot((dc - lampAt[1]) / 2, dr - lampAt[0]) / (top * 0.9 + 3)); if (near > 0.05) px(wr - dr, c + dc, mix3(col, [Math.min(1, col[0] * 2 + 0.25), Math.min(1, col[1] * 1.7 + 0.16), col[2] * 1.2 + 0.04], 0.75 * night * near), 0.97); }
        px(wr - lampAt[0], c + lampAt[1], [1, 0.82, 0.42], 1 + 0.6 * night, '*', [1, 0.95, 0.75]);
        for (let j = 1; j <= Math.round(top * 0.7) + 3; j++) if (h2(j, Math.floor(t * 3), seed) < 0.6) F.put(wr + j, c + lampAt[1] + Math.round((h2(j, 2, Math.floor(t * 3) + i) - 0.5) * 2 * (1 + j * 0.3)), '~', [1, 0.7, 0.32], TAG.LIFE, night * (0.9 - 0.08 * j));
      }
      const label = (p.label || p.name).toUpperCase(), lr = wr - top - 2, named = this.named || this.pick === i || this.hover === i;
      const lc = clamp(c - (label.length >> 1), F.c0 + 1, F.c0 + F.cols - label.length - 1);
      if (named) { write(label, lc, lr, mul3(TRAIL.text, this.pick === i || this.pick < 0 ? 1 : 0.7)); names.push([lr, lc, lc + label.length]); }   // a boat shows its name while the pointer is on it, its card is open, or the camera is down at the lake
      this.hits.push({ boat: i, c0: c - half - 3, c1: c + half + 3, r0: wr - top - 3, r1: wr + 2.5 });
      span.c0 = Math.min(span.c0, c - half); span.c1 = Math.max(span.c1, c + half); span.r = Math.min(span.r, wr - top);
    }
    const word = 'PROJECTS', wc = Math.round((span.c0 + span.c1) / 2) - (word.length >> 1), wr0 = Math.round(span.r) - (this.named ? 5 : 3);   // (a row above where the tallest boat's name goes, so a name never lands on it; higher when every boat has its name showing)   // one word over the fleet, to say what the boats are; clicking it goes down to them
    write(word, wc, wr0, TRAIL.text);
    this.hits.push({ boat: Math.max(0, this.pick), title: true, c0: wc - 2, c1: wc + word.length + 2, r0: wr0 - 1.5, r1: wr0 + 1.5 });
  },

  keys(view) {                             // where the camera rests, in scroll order: the whole view, each stop, then the whole view again. view: the screen (see app.js)
    const { cols, hero } = world, w = view.w, sheet = view.sheet, whole = { z: 1, u: 0.5, v: 0.5, fx: 0.5, fy: 0.5, stop: -1 };
    const fit = sheet ? clamp((w - 60) / 560, 0.55, 1) : 1;                          // a narrow screen cannot go in as far, or the camp would not fit across it
    const stops = STOPS.map((s, i) => ({
      z: s.zoom * fit, stop: i, name: s.name,
      u: this.spot(s).c / cols, v: this.spot(s).r / hero,                          // the stop, as a fraction of the scene
      fx: sheet ? 0.5 : Math.min(0.72, 0.5 + 220 / w), fy: sheet ? 0.42 : 0.6,     // and where on the screen it should come to rest: clear of the card, which is a panel down the left or a sheet along the bottom
    }));
    // the boats: to the right of the name when there is room for them there, otherwise in one line above it
    const line = w < 780, u0 = line ? 0.2 : Math.max(0.44, 470 / w), u1 = line ? 0.8 : Math.min(1 - 80 / w, u0 + 0.21);
    this.look = { sheet, line, u0, u1, deck: view.deck };
    const f0 = sheet ? 0.08 : Math.min(0.5, 470 / w), z = clamp((0.92 - f0) / (u1 - u0 + 0.14), 1.3, sheet ? 2.6 : 2.2), row = this.berth(0).r / hero;   // (the lake is at the foot of the scene, so going in further is what lifts the boats clear of a sheet along the bottom)   // down at the lake, the boats fill the part of the screen the card leaves free
    this.lakeKey = { z, u: u0 - 0.07, v: row, fx: f0, fy: sheet ? 0.2 : 0.4, stop: -1 };
    if (line) this.lakeKey = { z: clamp(0.62 / Math.max(0.05, 1 - row), 1.3, 2.6), u: 0.5, v: row, fx: 0.5, fy: 0.36, stop: -1 };   // a narrow screen: go in far enough to lift the boats over the card, which leaves the line of them wider than the screen, so the camera looks at one boat at a time
    this.lakeU = (pick) => !line ? this.lakeKey.u : PROJECTS.length < 2 ? 0.5 : u0 + (u1 - u0) * clamp(pick, 0, PROJECTS.length - 1) / (PROJECTS.length - 1);   // where along the shore the camera looks for a given boat
    return [{ ...whole, name: 'The lake' }, ...stops, { ...whole, name: 'The whole mountain', last: true }];
  },
};
world.overlay = Trail;
