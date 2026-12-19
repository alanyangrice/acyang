'use strict';
/* app.js: the clock, the camera that the scroll drives, the opening build and the debug dial. The drawing lives in world.js, the climb in trail.js. */

const $ = (id) => document.getElementById(id);
const canvas = $('scene'), ctx = canvas.getContext('2d', { alpha: false }), ghost = $('ghost'), gctx = ghost.getContext('2d');
const lowCv = $('under'), uctx = lowCv.getContext('2d', { alpha: false });
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const state = { live: true, speed: 1, hour: 12, doy: 0, dayNumber: 0, year: 2026, moonAuto: true, moon: 0.5, weather: 'clear', wind: 0.2, animate: !calm, flash: 0, transition: 'glide', catchup: 'hold', cap: 3 };
const reveal = new Float32Array(24), revealAt = new Float64Array(24).fill(-1);   // one entry per layer: how far it has appeared, and when it started
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);        // a known new moon, to count phases from
let F = null, T = 0, lifeT = 0, pointer = null, dirty = true, intro = null, nextBolt = 3, flashAt = -9, lastRipple = 0;

/* ---------- time ---------- */

function setDate(doy) { state.doy = doy; state.dayNumber = (Date.UTC(state.year, 0, 1) - NEW_MOON) / 864e5 + doy; }
function clockNow() {
  const n = new Date();
  state.year = n.getFullYear(); state.hour = n.getHours() + n.getMinutes() / 60 + n.getSeconds() / 3600;
  setDate(Math.floor((n - new Date(n.getFullYear(), 0, 1)) / 864e5));
}
function advance(hours) {
  state.hour += hours;
  while (state.hour >= 24) { state.hour -= 24; setDate((state.doy + 1) % 365); }
}

/* ---------- the camera ----------
   The scene is laid out as large as the zoom asks (zoom 3: three screens wide and tall) and the screen is a window onto it.
   cam says where the window should be. The canvas holds the last finished drawing; every frame it is slid and scaled to follow
   the camera, which costs nothing. A new drawing is made off screen a few milliseconds at a time, so the page never stalls,
   and is swapped in when it is whole. */

const CELL = 5, OVER = 0.12;                // the width of a character cell in pixels; how far the canvas reaches past each edge of the screen
const view = { cols: 0, rows: 0, mc: 0, mr: 0, pad: 0, dpr: 1, w: 0, h: 0, uz: 2, sheet: false };   // the screen in cells, the canvas's border in cells, and whether cards are a sheet along the bottom
const back = document.createElement('canvas'), bctx = back.getContext('2d', { alpha: false });   // where a drawing is made before it is shown
let keys = [], cam = { z: 1, left: 0, top: 0 }, shown = null, built = null, underlay = null;   // camera stops; where the camera is now; what the canvas holds; what the scene is laid out for
let lastMove = -1e9, lastFull = -1e9, cost = 60, span = 180, stepAt = 0, fade = null, fadeDue = false, frozen = false, closing = false, lastP = -1, job = null;
let lakeNow = 0, lakeTo = 0, lakeAt = 0, lakeU = 0.5;    // the side trip down to the lake: how far the camera has gone (0 to 1), where it is headed, and the scroll position it left from

function windowOf(k) {                      // a camera stop as a window: its zoom, and its top-left corner as a fraction of the scene
  const span = 1 / k.z;
  return { z: k.z, left: clamp(k.u - k.fx * span, 0, 1 - span), top: clamp(k.v - k.fy * span, 0, 1 - span) };
}
function between(a, b, t) {                 // part of the way from one window to another, zooming about a fixed point so the move is one straight push in
  const wa = 1 / a.z, wb = 1 / b.z, w = wa * Math.pow(wb / wa, t), f = Math.abs(wb - wa) < 1e-6 ? t : (w - wa) / (wb - wa);
  return { z: 1 / w, left: mix(a.left, b.left, f), top: mix(a.top, b.top, f) };
}
function progress() { return clamp(window.scrollY / Math.max(1, view.h), 0, keys.length - 1); }   // how far down the page, in screens: 0 at the first camera stop, 1 at the second
function nearest() { return Math.round(progress()); }
function stepped() { return (state.transition === 'step' || calm) && lakeNow === 0 && lakeTo === 0; }
function wanted(p = seen()) {               // where the camera should be: where it has got to along the climb, and from there however far down to the lake it has gone
  const i = Math.min(keys.length - 2, Math.floor(p));
  const base = state.transition === 'step' || calm ? windowOf(keys[nearest()]) : between(windowOf(keys[i]), windowOf(keys[i + 1]), smooth(0.18, 0.82, p - i));   // it rests a little at each stop
  return lakeNow > 0 ? between(base, windowOf({ ...Trail.lakeKey, u: lakeU }), smooth(0, 1, lakeNow)) : base;
}
function lake(open, pick) {                 // go down to the boats, or come back up
  lakeTo = open ? 1 : 0; lakeAt = progress();
  Trail.pick = open ? pick : -1;
  if (open && (lakeNow === 0 || calm)) lakeU = Trail.lakeU(pick);   // on a narrow screen the camera goes down to the boat that was picked
  if (calm) lakeNow = lakeTo;
  cards(true);
}

function layout() {
  const w = document.documentElement.clientWidth, tall = $('stage').clientHeight || window.innerHeight;   // the stage is as tall as the screen gets: on a phone, that is with the browser's toolbar slid away
  const probe = document.createElement('div'); probe.style.cssText = 'position:absolute;visibility:hidden;width:0;height:var(--under)'; $('stage').appendChild(probe);
  const strip = Math.min(probe.clientHeight, tall >> 1), h = tall - strip; probe.remove();   // the scene is framed for the screen with the toolbar showing (h), and carries on below that as water for the strip the toolbar uncovers
  setCell(CELL, 1);
  view.cols = Math.ceil(w / CW); view.rows = Math.ceil(h / CH); view.w = w; view.h = tall; view.pad = Math.ceil(strip / CH); view.sheet = w < 1100;
  view.mc = Math.ceil(view.cols * OVER); view.mr = Math.max(Math.ceil(view.rows * OVER), view.pad);
  view.deck = $('label').offsetTop / CH;                              // the row the name card's top edge is on: the boats keep clear of it on a narrow screen
  const pw = (view.cols + 2 * view.mc) * CW, ph = (view.rows + 2 * view.mr) * CH;
  view.dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(9e6 / (pw * ph)));
  for (const el of [canvas, ghost, back]) { el.width = Math.round(pw * view.dpr); el.height = Math.round(ph * view.dpr); }
  for (const el of [canvas, ghost]) { el.style.width = pw + 'px'; el.style.height = ph + 'px'; }
  ghost.style.transform = `translate(${-view.mc * CW}px, ${-view.mr * CH}px)`; ghost.style.display = 'none'; fade = null; fadeDue = false; job = null; built = null;
  view.uz = clamp(Math.round(Math.sqrt(4e6 / (w * tall)) * 2) / 2, 1.5, 3);   // the underlay: the whole scene at two or three times the full view's detail, one screen pixel to a pixel, so it stays a few megabytes
  lowCv.width = Math.round(view.cols * view.uz) * CW; lowCv.height = (Math.round(view.rows * view.uz) + Math.ceil(view.pad * view.uz)) * CH;
  lowCv.style.width = lowCv.width + 'px'; lowCv.style.height = lowCv.height + 'px'; lowCv.style.visibility = 'hidden'; underlay = null; canvas.style.clipPath = 'none';
  build('rainier', view.cols, view.rows, view.rows);                  // once at full view, to learn where the mountain stands
  keys = Trail.keys(view);
  $('world').style.height = keys.length * tall + 'px';
  rail();
  settle(); cam = wanted(); stepAt = nearest();
  full(false); place(); cards();
}

function begin(wide, at = cam) {            // start a drawing for where the camera is now (or for 'at', a little ahead of it). wide: also the canvas's border, for while the camera moves
  const z = at.z, C = Math.round(view.cols * z), R = Math.round(view.rows * z);
  const c0 = clamp(Math.round(at.left * C), 0, C - view.cols), r0 = clamp(Math.round(at.top * R), 0, R - view.rows);
  const mc = wide ? view.mc : 0, mr = wide ? view.mr : 0;
  const a = Math.max(0, c0 - mc), b = Math.min(C, c0 + view.cols + mc), t = Math.max(0, r0 - mr), u = Math.min(R + view.pad, r0 + view.rows + Math.max(mr, view.pad));   // (view.pad: the rows under the framed view that a phone's toolbar uncovers; past the foot of the scene they are more water)
  const H0 = Math.round(R * 0.62);
  const from = u > H0 ? clamp(Math.floor(H0 - (u - H0) / SCENES.rainier.mirror.scale) - 2, 0, t) : t;   // the water mirrors land higher than the screen shows, so that land is worked out too
  const same = !!shown && shown.z === z && shown.c0 === c0 && shown.r0 === r0;   // the same view again: whatever is already drawn in the canvas's border still belongs there
  job = { z, C, R, c0, r0, a, b, t, u, from, wide, same, at: 0, row: 0, t0: performance.now(), spent: 0, ctx: bctx, cv: back, dpr: view.dpr, ox: c0 - view.mc, oy: r0 - view.mr };
}
function beginUnder() {                     // start the low-detail drawing of the whole scene that lies under the sharp one
  const z = view.uz, C = Math.round(view.cols * z), R = Math.round(view.rows * z);
  job = { under: true, sig: lightNow(), z, C, R, c0: 0, r0: 0, a: 0, b: C, t: 0, u: R + Math.ceil(view.pad * z), from: 0, wide: false, same: true, at: 0, row: 0, t0: performance.now(), spent: 0, ctx: uctx, cv: lowCv, dpr: 1, ox: 0, oy: 0 };
}
function lightNow() { return [state.weather, state.doy, Math.floor(state.hour * 4), state.moonAuto, Math.round(state.moon * 20)].join('|'); }   // when this changes the underlay is out of date

const STEPS = [                             // one drawing, in pieces small enough to fit between two frames
  (j) => {                                  // lay the scene out, if the camera has moved since it was last laid out
    if (!built || built.z !== j.z || built.a !== j.a || built.b !== j.b || built.from !== j.from || built.u !== j.u) {
      setCell(CELL, j.z);
      build('rainier', j.C, j.R, j.R, { c0: j.a, r0: j.from, cols: j.b - j.a, rows: j.u - j.from });
      F = new Grid(j.u - j.t, j.b - j.a); F.r0 = j.t; F.c0 = j.a;
      built = { z: j.z, a: j.a, b: j.b, from: j.from, u: j.u };
    }
    j.env = environment(state, T); world.env = j.env;
  },
  (j) => { const S = world.S; S.clear(); tones(j.env); field(S, j.env); stars(S, j.env); moon(S, j.env); sun(S, j.env); },   // the sky and what is in it
  (j) => { j.bare = !!intro && !j.under && reveal.every((v, i) => i <= TAG.LIGHT || v === 0); if (!j.bare) land(world.S, j.env, false); },   // the far ranges and the peak. (bare: the opening build has only reached the sky, so nothing below it is worked out yet)
  (j) => { if (j.bare) return; clouds(world.S, j.env); capCloud(world.S, j.env); Trail.path(world.S, j.env); },
  (j) => { if (!j.bare) land(world.S, j.env, true); },                                                                                 // the nearer hills and the trees
  (j) => {                                  // sky and land copied onto the screen's rows, then the water under them
    const S = world.S; F.clear();
    for (let r = F.r0; r < Math.min(F.r0 + F.rows, S.r0 + S.rows); r++) {
      const o = (r - F.r0) * F.cols, s = (r - S.r0) * S.cols, n = F.cols;
      F.ch.set(S.ch.subarray(s, s + n), o); F.tag.set(S.tag.subarray(s, s + n), o); F.bga.set(S.bga.subarray(s, s + n), o);
      F.col.set(S.col.subarray(s * 3, (s + n) * 3), o * 3); F.bgc.set(S.bgc.subarray(s * 3, (s + n) * 3), o * 3);
    }
    if (j.bare) return;
    water(F, j.env, F.r0, F.r0 + F.rows);
    if (world.beach) strand(F, j.env, F.r0, F.r0 + F.rows);
  },
  (j) => {                                  // whatever moves, the weather, and the climb in front of it all
    if (j.bare) return;
    const dt = j.under ? 0 : Math.min(0.2, T - lifeT); if (!j.under) lifeT = T;
    life(F, j.env, dt, pointer); mist(F, j.env, F.r0, F.r0 + F.rows); weather(F, j.env, F.r0, F.r0 + F.rows);
    const hits = Trail.hits;
    Trail.named = !j.under && lakeNow > 0.5; Trail.quiet = !!j.under;
    Trail.marks(F, j.env);
    Trail.quiet = false; if (j.under) Trail.hits = hits;       // what can be clicked is where the sharp drawing put it
  },
  (j) => {                                  // onto the hidden canvas: the backdrop and the solid shapes
    const a = F.r0, b = F.r0 + F.rows, bctx = j.ctx;
    bctx.setTransform(j.dpr, 0, 0, j.dpr, 0, 0);
    bctx.globalAlpha = 1; bctx.fillStyle = '#03060e';
    if (!j.same) bctx.fillRect(0, 0, j.cv.width, j.cv.height);
    bctx.translate(-j.ox * CW, -j.oy * CH);                                         // from here on, positions are in the scene's own pixels
    bctx.fillRect(F.c0 * CW, a * CH, F.cols * CW, F.rows * CH);
    bctx.font = FS + 'px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace'; bctx.textBaseline = 'alphabetic';
    bctx.save(); bctx.beginPath(); bctx.rect(F.c0 * CW, a * CH, F.cols * CW, F.rows * CH); bctx.clip();
    bctx.globalAlpha = reveal[0]; sky(bctx, j.env, a * CH, b * CH);
    masses(bctx, j.env, a * CH, b * CH, reveal); bctx.globalAlpha = 1;
    bctx.restore();
  },
  (j) => { const to = Math.min(F.rows, j.row + 10); flushBack(j.ctx, F, reveal, j.row, to); j.row = to; if (to < F.rows) return true; j.row = 0; },   // the blocks of colour, ten rows at a time
  (j) => { if (j.under) return; const to = Math.min(F.rows, j.row + 10); flushText(j.ctx, F, reveal, j.row, to); j.row = to; if (to < F.rows) return true; },   // (the underlay is colour only: its characters would be seen several times too large)             // the characters, ten rows at a time
  (j) => {                                  // show it
    if (j.under) { underlay = { z: j.z, sig: j.sig, at: performance.now() }; lowCv.style.visibility = 'visible'; place(); return; }
    span = mix(span, performance.now() - j.t0, 0.4);
    const made = { z: j.z, c0: j.c0, r0: j.r0, wide: j.wide || (j.same && shown.wide), exact: !j.wide };
    if (holds() && shown && !covers(reach(made), cam) && covers(reach(shown), cam)) { missed = true; return; }   // the camera has ridden past what this drawing holds, and the one on screen still fills the view: keep that one
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.drawImage(back, 0, 0);
    shown = made;
    canvas.style.clipPath = shown.wide ? 'none' : `inset(${view.mr * CH}px ${view.mc * CW}px ${Math.max(0, view.mr - view.pad) * CH}px ${view.mc * CW}px)`;   // a drawing without its border shows only what it holds, so the underlay is seen past its edge instead of a blank border
    place();
    if (fadeDue) { fadeDue = false; fade = { t0: performance.now(), done: 0 }; }
    const hh = Math.floor(state.hour), mm = Math.floor((state.hour % 1) * 60), day = new Date(state.year, 0, 1 + state.doy);
    $('now').textContent = `${MONTHS[day.getMonth()]} ${day.getDate()} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    syncDial(j.env);
  },
];
function work(ms) {                         // carry the drawing on for about this many milliseconds; true once it is on screen
  const t0 = performance.now();
  while (job) {
    const again = STEPS[job.at](job);
    if (!again) job.at++;
    if (job.at >= STEPS.length) { if (!job.under) { lastFull = performance.now(); cost = mix(cost, job.spent + lastFull - t0, 0.5); } job = null; return true; }
    if (performance.now() - t0 >= ms) { job.spent += performance.now() - t0; return false; }
  }
  return true;
}
function full(wide) { begin(wide); work(1e9); }   // a whole drawing at once: only when the page is first laid out or a setting is changed by hand

function place() {                          // slide and scale the canvas so what it holds sits where the camera is now
  const s = cam.z / shown.z, C = view.cols * cam.z, R = view.rows * cam.z;
  const c0 = clamp(cam.left * C, 0, C - view.cols), r0 = clamp(cam.top * R, 0, R - view.rows);
  const x = ((shown.c0 - view.mc) * s - c0) * CW, y = ((shown.r0 - view.mr) * s - r0) * CH;
  canvas.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${s.toFixed(5)})`;
  if (underlay) lowCv.style.transform = `translate(${(-c0 * CW).toFixed(2)}px, ${(-r0 * CH).toFixed(2)}px) scale(${(cam.z / underlay.z).toFixed(5)})`;
}

/* Keeping up with a fast scroll. A drawing takes several frames, and a quick scroll can carry the camera past what the last one holds.
   The camera has its own place along the climb, 'ride', which follows the scroll; the cards and the dots go by where the camera is, not where the scroll is.
   The cap (state.cap, in stops a second): ride follows no faster than that, so a hard flick becomes a steady ride up the mountain.
   Holding back (state.catchup 'hold'): ride is not let past what the sharp drawing on screen holds, and each new drawing is made as far ahead as it can be,
   so the view is always sharp and trails the scroll a little. The underlay ('hold' and 'under'): the whole scene in low detail lies beneath, and shows
   wherever the sharp drawing does not reach: all the time in 'under', and in 'hold' only on the way down to the lake, which the scroll does not drive. */
const wantsUnder = () => state.catchup !== 'none', holds = () => state.catchup === 'hold' && !stepped() && lakeNow === 0 && lakeTo === 0;
function corner(w) { const C = view.cols * w.z, R = view.rows * w.z; return { c0: clamp(w.left * C, 0, C - view.cols), r0: clamp(w.top * R, 0, R - view.rows) }; }
function reach(d) {                         // what a drawing holds, in its own cells; an edge of the scene counts as going on for ever, since the camera cannot pass it
  const C = Math.round(view.cols * d.z), R = Math.round(view.rows * d.z), mc = d.wide ? view.mc : 0, mr = d.wide ? view.mr : 0;
  return { z: d.z, l: d.c0 - mc <= 0 ? -1e9 : d.c0 - mc, r: d.c0 + view.cols + mc >= C ? 1e9 : d.c0 + view.cols + mc, t: d.r0 - mr <= 0 ? -1e9 : d.r0 - mr, b: d.r0 + view.rows + mr >= R ? 1e9 : d.r0 + view.rows + mr };
}
function covers(g, w, e = 0.75) {           // does that drawing fill the screen for a camera at w? e: how many cells short it may fall (negative: how many it must have to spare)
  const k = g.z / w.z, p = corner(w), l = p.c0 * k, t = p.r0 * k;
  return l >= g.l - e && l + view.cols * k <= g.r + e && t >= g.t - e && t + view.rows * k <= g.b + e;
}
function viewAt(q) { const n = keys.length - 1; return wanted(q >= n ? q - n : q); }   // the camera for a place along the climb (the last stop is the first again)
function reachable(ok) { if (ok(1)) return 1; let lo = 0, hi = 1; for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; } return lo; }   // how far along, 0 to 1, a test still passes
const apart = (a, b) => Math.abs(a.z - b.z) > 1e-4 || Math.abs(a.left - b.left) > 1e-5 || Math.abs(a.top - b.top) > 1e-5;
let missed = false, ride = 0, laps = 0;                     // where the camera is along the climb, in stops; how many times round the scroll has got ahead of it
function seen() { return stepped() ? progress() : clamp(ride, 0, keys.length - 1); }
function settle() { ride = progress(); laps = 0; }   // put the camera where the scroll is, at once

function follow(now, dt) {                  // each frame: move the camera to where the scroll is, and decide whether a new drawing is needed
  let p = progress();
  if (p >= keys.length - 1 - 1e-3) {         // the end of the page is the same view as its start, so reaching it puts the scroll back at the top: the climb goes round and round,
    window.scrollTo(0, 0); p = 0; laps++;   // the page never grows, and there is nothing above the top to scroll back into
    if (stepAt === keys.length - 1) stepAt = 0;
    if (lakeTo) lakeAt = 0;
  }
  if (p !== lastP) { lastP = p; cards(); }
  if (lakeTo && Math.abs(p - lakeAt) > 0.03) lake(false);                             // scrolling away from the lake comes back up
  if (lakeNow !== lakeTo) lakeNow = clamp(lakeNow + (lakeTo > lakeNow ? 1 : -1) * dt / 0.9);
  if (lakeTo && Trail.pick >= 0) { const to = Trail.lakeU(Trail.pick); lakeU = calm || Math.abs(to - lakeU) < 2e-4 ? to : lakeU + (to - lakeU) * (1 - Math.exp(-dt / 0.22)); }   // and slides along the shore to the next one
  const n = keys.length - 1, goal = laps * n + p, was = ride;                        // the camera's own place along the climb follows the scroll, no faster than the cap
  let next = stepped() || !(state.cap > 0) || Math.abs(goal - ride) < 2e-4 ? goal : ride + clamp((goal - ride) * 9, -state.cap, state.cap) * dt;
  if (holds() && shown && next !== ride) { const g = reach(shown), d = next - ride; next = ride + d * reachable((m) => covers(g, viewAt(ride + d * m))); }   // no further than the drawing on screen reaches
  ride = next;
  if (ride >= n && laps > 0) { ride -= n; laps--; }
  if (ride !== was) cards();
  if (stepped()) {
    const k = nearest();
    if (k !== stepAt) {                     // a new stop: keep a picture of the old view on top, draw the new one underneath, and let the old one dissolve once the new one is ready
      stepAt = k;
      if (!calm) { gctx.setTransform(1, 0, 0, 1, 0, 0); gctx.clearRect(0, 0, ghost.width, ghost.height); gctx.drawImage(canvas, 0, 0); ghost.style.display = 'block'; fade = null; fadeDue = true; }
      cam = windowOf(keys[k]); job = null; begin(false); cards();
    }
    if (fade) dissolve(now);
    if (!job && !frozen && (dirty || now - lastFull > (state.animate ? 83 : 20000))) { begin(false); dirty = false; }
    return;
  }
  const want = wanted();
  if (apart(want, cam)) { closing = want.z > cam.z + 1e-4; cam = want; lastMove = now; place(); }
  if (job || frozen) return;
  if (holds() && Math.abs(goal - ride) > 1e-3) {                                      // behind the scroll: the next drawing is for as far ahead as it can be and still cover where the camera will be when it lands
    const lead = (state.cap > 0 ? state.cap : 6) * clamp(span / 1000, 0.05, 0.5) * 1.15, d1 = clamp(goal - ride, -lead, lead), g = reach(shown);
    const r1 = ride + d1 * reachable((m) => covers(g, viewAt(ride + d1 * m))), at1 = viewAt(r1), d2 = clamp(goal - r1, -1, 1);   // r1: where the camera will have got to by the time this drawing is ready
    const far = reachable((m) => { const w = viewAt(r1 + d2 * m), p = corner(w); return covers(reach({ z: w.z, c0: Math.round(p.c0), r0: Math.round(p.r0), wide: true }), at1, -2); });   // (with two cells to spare, so rounding cannot leave it short)
    lastMove = now; begin(true, missed ? cam : viewAt(r1 + d2 * far)); missed = false; return;                 // after a drawing that fell short, one for exactly where the camera is, which cannot
  }
  const still = now - lastMove > 160, s = cam.z / shown.z, C = view.cols * cam.z, R = view.rows * cam.z;
  const c0 = clamp(cam.left * C, 0, C - view.cols), r0 = clamp(cam.top * R, 0, R - view.rows);
  const off = Math.abs(s - 1) > 0.002 || Math.abs(c0 - shown.c0) > 0.6 || Math.abs(r0 - shown.r0) > 0.6;
  if (!still) { if (off) begin(!closing); return; }     // moving: one drawing after another, each for where the camera is by then. Moving in, the new view lies inside the old one, so the border is not needed
  if (off || !shown.wide) begin(true);                  // at rest: one drawing with the border filled, ready for the next move...
  else if (wantsUnder() && !intro && now - lastMove > 500 && (!underlay || underlay.sig !== lightNow() || now - underlay.at > 90000)) beginUnder();   // ...then, now and again, the underlay
  else if (!shown.exact || dirty || now - lastFull > (state.animate ? 83 : 20000)) { begin(false); dirty = false; }   // ...then exact ones, to keep the clouds and the water moving
}

function dissolve(now) {                    // the old view goes a cell at a time, in no order, the same way the page first builds
  const p = clamp((now - fade.t0) / 700), w = CW * view.dpr, h = CH * view.dpr, cols = view.cols + 2 * view.mc, rows = view.rows + 2 * view.mr;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const k = h2(c, r, 77); if (k >= fade.done && k < p) gctx.clearRect(c * w, r * h, w, h); }
  fade.done = p;
  if (p >= 1) { ghost.style.display = 'none'; fade = null; }
}

/* ---------- what is written over the scene: the name, one card, the dots at the side ---------- */

let cardFor = '?', introDone = false;
function cards(force) {
  const p = seen(), k = Math.round(p), key = keys[k], near = state.transition === 'step' || calm ? true : Math.abs(p - k) < 0.3;
  if ((!near || key.stop >= 0) && Trail.pick >= 0) { Trail.pick = -1; lakeTo = 0; dirty = true; }      // a project's card closes as soon as the climb starts
  const say = near ? Trail.card(key) : null, id = say ? say.id : '';
  Trail.active = near ? key.stop : -1;
  if (id !== cardFor || force) {
    cardFor = id;
    if (say) {
      $('card-step').textContent = say.step; $('card-title').textContent = say.title; $('card-when').textContent = say.when; $('card-role').textContent = say.role; $('card-text').textContent = say.text || '';
      for (const [id, list] of [['card-points', say.points], ['card-tags', say.tags]]) { const el = $(id); el.textContent = ''; for (const item of list || []) { const li = document.createElement('li'); li.textContent = item; el.appendChild(li); } }
      $('card').classList.remove('open'); $('card-toggle').textContent = 'More'; $('card-toggle').setAttribute('aria-expanded', 'false');
      $('card-toggle').hidden = !((say.points || []).length || (say.tags || []).length);     // on a narrow screen the sentence and the links always show; "More" is for the rest
      const links = $('card-links'); links.textContent = '';
      for (const l of say.links || []) { const el = document.createElement('a'); el.textContent = l.label; el.href = l.href; if (!l.href.startsWith('mailto:')) { el.target = '_blank'; el.rel = 'noopener'; } links.appendChild(el); }
      $('card-more').hidden = !say.project;
    }
    $('card').classList.toggle('shown', !!say);
    dirty = true;
  }
  $('label').classList.toggle('shown', introDone && near && !say);
  $('hint').classList.toggle('shown', introDone && p < 0.06 && !say);
  document.querySelectorAll('#rail button').forEach((el, i) => el.setAttribute('aria-current', i === k % (keys.length - 1) ? 'step' : 'false'));   // the last stop is the first one again
}
function rail() {                           // one dot for each camera stop; made from the list, so a new stop gets its own
  const el = $('rail'); el.textContent = '';
  keys.slice(0, -1).forEach((key, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.title = key.name; b.setAttribute('aria-label', key.name);
    b.addEventListener('click', () => window.scrollTo({ top: i * view.h, behavior: calm ? 'auto' : 'smooth' }));
    el.appendChild(b);
  });
}

/* ---------- one frame ---------- */

let lastNow = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - lastNow) / 1000); lastNow = now;
  if (state.live && state.speed === 1) clockNow(); else advance(dt * state.speed / 3600);
  if (state.animate) T += dt;
  if (WEATHER[state.weather].storm && state.animate && !calm && T > nextBolt) {
    world.bolt = { c: Math.floor((0.1 + 0.8 * Math.random()) * world.cols), id: Math.floor(Math.random() * 999) };
    flashAt = T; nextBolt = T + 4 + Math.random() * 7;
  }
  const since = T - flashAt; state.flash = since < 0.4 ? (since < 0.08 || (since > 0.16 && since < 0.26) ? 1 : 0.25) : 0;
  for (let i = 0; i < reveal.length; i++) if (revealAt[i] >= 0) { reveal[i] = clamp((now - revealAt[i]) / 420); dirty = true; if (reveal[i] >= 1) revealAt[i] = -1; }
  if (intro) intro.step(now);
  follow(now, dt);
  if (job) work(intro ? 40 : now - lastMove < 160 ? 6 : 9);   // a little of the next drawing: less while the camera is moving, so the scroll stays smooth. The opening build has the page to itself, so there a drawing is finished in the frame it starts in and the layers come in smoothly
}

/* ---------- the opening build: the page assembles itself, back to front ---------- */

function showAll() { reveal.fill(1); revealAt.fill(-1); dirty = true; }

function playBuild() {                       // one layer at a time: sky, stars, sun and moon, the great peak together with the ranges behind it, clouds, each hill (the nearest with its shore), trees, then the water and its reflections, and last the boats and the stops, one by one up the mountain
  if (intro) return;
  window.scrollTo(0, 0);
  let t0 = -1; const armed = performance.now(), order = [[0], [TAG.STAR], [TAG.LIGHT]], gap = 220, n = world.shapes.length;   // t0: when the build starts counting. Not before the first, empty drawing is on screen: a page that has just opened is at its slowest, and that would eat the first layers
  const g = world.shapes.findIndex((s) => s.great), back = g > 0 && g < world.far ? world.far : 0;      // the great peak and the distant ranges behind it go up together, so no range is seen to arrive and then be covered over, or to turn up late behind the peak
  if (back) order.push([...Array(back).keys()].map((i) => TAG.TIER + i));
  for (let i = back; i < n; i++) { if (i === world.far) order.push([TAG.CLOUD]); order.push(i === n - 1 ? [TAG.TIER + i, world.tagShore] : [TAG.TIER + i]); }
  order.push([world.tagTree], [TAG.WATER], [TAG.LIFE, TAG.WX, TAG.LAND]);
  introDone = false; cards();
  underlay = null; lowCv.style.visibility = 'hidden';
  reveal.fill(0); revealAt.fill(-1); dirty = true;
  const items = Trail.stops.length + 1, pace = 130, grow = 260, from = (order.length - 1) * gap + 250;   // then what stands on the scene, from the bottom up and quickly: the boats, the cabin, each experience, the flag
  let since = 0;
  Trail.grow = (k) => clamp((since - from - k * pace) / grow);
  const finish = (quick) => {
    Trail.grow = null; showAll(); intro = null; introDone = true; cards();
  };
  intro = {
    step(now) {
      if (t0 < 0) { if (lastFull <= armed && now - armed < 600) return; t0 = now; }
      const t = now - t0;
      order.forEach((tags, i) => { if (t >= i * gap) for (const tag of tags) if (reveal[tag] === 0 && revealAt[tag] < 0) revealAt[tag] = now; });
      since = t; if (t >= from) dirty = true;
      if (t >= from + items * pace + grow + 200) finish(false);
    },
    skip() { finish(true); },
  };
}

/* ---------- the debug dial ---------- */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function syncDial(env) {
  const hh = Math.floor(state.hour), mm = Math.floor((state.hour % 1) * 60), date = new Date(state.year, 0, 1 + state.doy);
  if (document.activeElement !== $('d-time')) $('d-time').value = state.hour;
  if (document.activeElement !== $('d-day')) $('d-day').value = state.doy;
  $('o-time').textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  $('o-day').textContent = `${MONTHS[date.getMonth()]} ${date.getDate()}`;
  $('o-wind').textContent = Math.round(state.wind * 100) + '%';
  $('d-animate').checked = state.animate;
  $('d-speed').value = state.speed; $('d-weather').value = state.weather; $('d-wind').value = state.wind; $('d-transition').value = state.transition; $('d-catchup').value = state.catchup; $('d-cap').value = String(state.cap);
}
function wire() {
  const on = (id, ev, fn) => $(id).addEventListener(ev, (e) => { fn(e.target); dirty = true; });
  $('d-reset').addEventListener('click', (e) => { e.stopPropagation(); state.live = true; state.speed = 1; state.weather = 'clear'; state.wind = 0.2; clockNow(); dirty = true; });   // back to the visitor's own clock and a clear day
  on('d-time', 'input', (el) => { state.live = false; state.hour = +el.value % 24; });
  on('d-speed', 'change', (el) => { state.speed = +el.value; if (state.speed !== 1) state.live = false; });
  on('d-day', 'input', (el) => { state.live = false; setDate(+el.value); });
  $('d-build-play').addEventListener('click', (e) => { e.stopPropagation(); playBuild(); });
  on('d-weather', 'change', (el) => { state.weather = el.value; });
  on('d-wind', 'input', (el) => { state.wind = +el.value; });
  on('d-animate', 'change', (el) => { state.animate = el.checked; });
  const under = (e) => {                   // the stop or the boat drawn under the pointer, if the view is at rest
    if (e.target !== canvas || !shown || Math.abs(cam.z / shown.z - 1) > 0.01) return null;
    const c = shown.c0 + e.clientX / CW, r = shown.r0 + e.clientY / CH;
    return Trail.hits.find((b) => (b.boat !== undefined || b.i !== Trail.active) && c >= b.c0 && c <= b.c1 && r >= b.r0 && r <= b.r1) || null;
  };
  const go = (k) => window.scrollTo({ top: k * view.h, behavior: calm ? 'auto' : 'smooth' });
  $('stage').addEventListener('pointermove', (e) => {
    const hit = under(e), boat = hit && hit.boat !== undefined && !hit.title ? hit.boat : -1;
    canvas.style.cursor = hit ? 'pointer' : '';
    if (boat !== Trail.hover) { Trail.hover = boat; dirty = true; }
  });
  $('stage').addEventListener('click', (e) => {   // click a stop on the mountain to go there; click a boat to open its project
    const hit = under(e); if (!hit) return;
    if (hit.boat === undefined) return go(hit.i + 1);
    if (keys[Math.round(seen())].stop < 0) lake(true, hit.boat);        // a boat: go down to the lake and open its project
  });
  $('card-next').addEventListener('click', () => { Trail.pick = (Trail.pick + 1) % Trail.projects.length; cards(true); });
  $('card-close').addEventListener('click', () => lake(false));
  $('card-toggle').addEventListener('click', () => { const open = $('card').classList.toggle('open'); $('card-toggle').textContent = open ? 'Less' : 'More'; $('card-toggle').setAttribute('aria-expanded', String(open)); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && lakeTo) lake(false); });
  on('d-catchup', 'change', (el) => { state.catchup = el.value; if (!wantsUnder()) { underlay = null; lowCv.style.visibility = 'hidden'; } dirty = true; });
  on('d-cap', 'change', (el) => { state.cap = +el.value; });
  on('d-transition', 'change', (el) => { state.transition = el.value; settle(); stepAt = nearest(); cam = wanted(); job = null; full(false); place(); cards(); });
  $('dial-toggle').addEventListener('click', () => { const shut = $('dial').classList.toggle('closed'); $('dial-toggle').textContent = shut ? 'show' : 'hide'; $('dial-toggle').setAttribute('aria-expanded', String(!shut)); });

  let timer = 0; window.addEventListener('resize', () => {     // (a phone's toolbar sliding in or out also fires this, but changes neither of these, so the scene is not rebuilt for it)
    clearTimeout(timer); timer = setTimeout(() => { if (document.documentElement.clientWidth !== view.w || $('stage').clientHeight !== view.h) layout(); }, 150);
  });
  const skip = (e) => { if (intro && !e.target.closest('#dial')) intro.skip(); };
  for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) window.addEventListener(ev, skip, { passive: true });

  const spot = (e) => ({ c: shown.c0 + e.clientX / CW, r: shown.r0 + e.clientY / CH });
  $('world').addEventListener('pointermove', (e) => {
    pointer = spot(e);
    if (pointer.r > world.H0 + 1 + world.beachMax && T - lastRipple > 0.3 && !e.target.closest('.plate')) { world.ripples.push({ ...pointer, t: T, life: 1.4 }); lastRipple = T; }
  });
  $('world').addEventListener('pointerleave', () => { pointer = null; });
  $('world').addEventListener('pointerdown', (e) => {
    const p = spot(e);
    if (p.r > world.H0 + 1 + world.beachMax && !e.target.closest('.plate')) { world.ripples.push({ ...p, t: T, life: 2.6 }); world.food = { ...p, t: T }; }
  });
}

/* ---------- start ---------- */

function start(saved) {
  if (saved && saved.dial) for (const k of Object.keys(state)) if (k in saved.dial) state[k] = saved.dial[k];   // a page left open keeps its dial settings, and only the ones that still exist
  if (state.live) clockNow(); else setDate(state.doy);
  wire(); layout();
  if (new URLSearchParams(location.search).has('debug')) document.querySelectorAll('#dial .dev').forEach((el) => { el.hidden = false; });   // the testing rows of the dial: hidden on the live site unless the address ends in ?debug
  showAll(); introDone = true; cards();
  if (!calm && !(saved && saved.dial)) playBuild();      // the page builds itself when it opens: not for people who ask for less motion, and not again when an open page is updated in place
  requestAnimationFrame(frame);
}

const hot = window.claude && window.claude.hot;
const boot = (data) => {
  const go = () => start(data || {});
  const ready = document.fonts && document.fonts.load ? Promise.race([document.fonts.load('13px "JetBrains Mono"'), wait(1500)]) : Promise.resolve();
  ready.then(go, go);
};
if (hot && hot.snapshot) hot.snapshot(() => ({ dial: { live: state.live, speed: state.speed, hour: state.hour, doy: state.doy, moonAuto: state.moonAuto, moon: state.moon, weather: state.weather, wind: state.wind, animate: state.animate, transition: state.transition } }));
if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || {});
window.proto = {                          // for testing by hand or by script
  state, world, view,
  set(o) { Object.assign(state, o); if (o.doy !== undefined) setDate(o.doy); if (o.transition) { settle(); stepAt = nearest(); cam = wanted(); job = null; full(false); place(); cards(); } dirty = true; },
  skip() { if (intro) intro.skip(); },
  look(k) { cam = { z: k.z, left: k.left, top: k.top }; job = null; full(!!k.wide); place(); },
  lake(open, pick = 0) { lake(open, pick); },   // put the camera anywhere, whatever the scroll says (until the next scroll)
  freeze(on) { frozen = on; },
  get cam() { return cam; }, get shown() { return shown; }, get underlay() { return underlay; }, get behind() { return laps * (keys.length - 1) + progress() - ride; }, get ride() { return ride; }, get laps() { return laps; }, get busy() { return job ? (job.under ? 'underlay' : 'drawing') : '-'; }, get covered() { return !shown || covers(reach(shown), cam); }, wanted, get cost() { return cost; }, get keys() { return keys; },
};
