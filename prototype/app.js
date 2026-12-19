'use strict';
/* app.js: the clock, the scroll, the opening build and the debug dial. The drawing lives in world.js. */

const $ = (id) => document.getElementById(id);
const canvas = $('scene'), ctx = canvas.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const state = { live: true, speed: 1, hour: 12, doy: 0, dayNumber: 0, year: 2026, moonAuto: true, moon: 0.5, weather: 'clear', wind: 0.2, animate: !calm, flash: 0 };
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

/* ---------- layout: size the canvas, place the text plates, rebuild the scene ---------- */

function layout() {
  const cols = Math.ceil(document.documentElement.clientWidth / CW), hero = Math.ceil(window.innerHeight / CH);
  const plates = [...document.querySelectorAll('.entry')];
  let y = Math.ceil((window.innerHeight + 96) / CH) * CH;
  for (const el of plates) { el.style.top = y + 'px'; y += Math.ceil((el.offsetHeight + 104) / CH) * CH; }
  const rows = Math.ceil(y / CH) + Math.ceil(9 * Z), dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(16e6 / (cols * CW * rows * CH)));
  $('world').style.height = rows * CH + 'px';
  canvas.width = Math.round(cols * CW * dpr); canvas.height = Math.round(rows * CH * dpr);
  canvas.style.width = cols * CW + 'px'; canvas.style.height = rows * CH + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.font = FS + 'px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace'; ctx.textBaseline = 'alphabetic';
  build('rainier', cols, hero, rows);
  world.entries = plates.filter((el) => el.hasAttribute('data-marker')).map((el, i) => {
    const left = Math.floor(el.offsetLeft / CW), right = Math.ceil((el.offsetLeft + el.offsetWidth) / CW);
    let col = i % 2 ? right + 4 : left - 16;
    if (col + 13 > cols) col = left - 16;
    return col >= 1 ? { row: Math.round((el.offsetTop + Math.min(el.offsetHeight, 96)) / CH), col } : null;
  }).filter(Boolean);
  settle();
  F = new Grid(hero + Math.ceil(16 * Z), cols); F.cap = hero + Math.ceil(16 * Z);
  draw(true);
}

/* ---------- one frame ---------- */

function paint(env, a, b, dt) {
  const S = world.S, C = world.cols;
  F.r0 = a; F.rows = b - a; F.clear();
  for (let r = a; r < Math.min(b, world.H0); r++) {
    const o = (r - a) * C, s = r * C;
    F.ch.set(S.ch.subarray(s, s + C), o); F.tag.set(S.tag.subarray(s, s + C), o); F.bga.set(S.bga.subarray(s, s + C), o);
    F.col.set(S.col.subarray(s * 3, (s + C) * 3), o * 3); F.bgc.set(S.bgc.subarray(s * 3, (s + C) * 3), o * 3);
  }
  water(F, env, a, b);
  if (world.beach) strand(F, env, a, b);
  life(F, env, dt, pointer);
  mist(F, env, a, b);
  weather(F, env, a, b);
  ctx.fillStyle = '#03060e'; ctx.fillRect(0, a * CH, C * CW, (b - a) * CH);
  ctx.globalAlpha = reveal[0]; sky(ctx, env, a * CH, b * CH);
  masses(ctx, env, a * CH, b * CH, reveal); ctx.globalAlpha = 1;
  flush(ctx, F, reveal);
}

function draw(all) {
  const env = environment(state, T);
  world.env = env; compose(env);
  const r0 = all ? 0 : Math.max(0, Math.floor(window.scrollY / CH) - Math.ceil(6 * Z)), r1 = all ? world.rows : Math.min(world.rows, r0 + world.hero + Math.ceil(12 * Z));
  let dt = Math.min(0.2, T - lifeT); lifeT = T;
  for (let a = r0; a < r1; a += F.cap) { paint(env, a, Math.min(r1, a + F.cap), dt); dt = 0; }
  const hh = Math.floor(state.hour), mm = Math.floor((state.hour % 1) * 60), p = env.moon.phase;
  const season = env.winter > 0.5 ? 'winter' : env.spring > 0.5 ? 'spring' : env.autumn > 0.5 ? 'autumn' : 'summer';
  const moonName = p < 0.03 || p > 0.97 ? 'new moon' : p < 0.22 ? 'waxing crescent' : p < 0.28 ? 'first quarter' : p < 0.47 ? 'waxing gibbous' : p < 0.53 ? 'full moon' : p < 0.72 ? 'waning gibbous' : p < 0.78 ? 'last quarter' : 'waning crescent';
  $('now').textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} \u00b7 ${state.weather} \u00b7 ${season} \u00b7 ${moonName}`;
  syncDial(env);
}

let lastNow = performance.now(), lastDraw = 0;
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
  const due = now - lastDraw > (state.animate ? 83 : 20000);
  if (due || dirty) { draw(false); dirty = false; if (due) lastDraw = now; }
}

/* ---------- the opening build: the page assembles itself, back to front ---------- */

function showAll() { reveal.fill(1); revealAt.fill(-1); dirty = true; }

function playBuild() {                       // back to front, one layer at a time: sky, stars, sun and moon, each range, clouds, each hill (the nearest with its shore), trees, then the water and its reflections
  if (intro) return;
  window.scrollTo(0, 0);
  const label = $('label'), t0 = performance.now(), order = [[0], [TAG.STAR], [TAG.LIGHT]], gap = 220, n = world.shapes.length;
  for (let i = 0; i < n; i++) { if (i === world.far) order.push([TAG.CLOUD]); order.push(i === n - 1 ? [TAG.TIER + i, world.tagShore] : [TAG.TIER + i]); }
  order.push([world.tagTree], [TAG.WATER], [TAG.LIFE, TAG.WX, TAG.LAND]);
  label.classList.remove('shown'); label.getAnimations().forEach((x) => x.cancel());
  reveal.fill(0); revealAt.fill(-1); dirty = true;
  const finish = (quick) => {
    showAll(); label.classList.add('shown'); intro = null;
    if (!quick) label.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: 'ease' });
  };
  intro = {
    step(now) {
      const t = now - t0;
      order.forEach((tags, i) => { if (t >= i * gap) for (const tag of tags) if (reveal[tag] === 0 && revealAt[tag] < 0) revealAt[tag] = now; });
      if (t >= order.length * gap + 450) finish(false);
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
  if (state.moonAuto) $('d-moon').value = env.moon.phase;
  $('o-time').textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  $('o-day').textContent = `${MONTHS[date.getMonth()]} ${date.getDate()}`;
  $('o-moon').textContent = Math.round(env.moon.k * 100) + '%';
  $('o-wind').textContent = Math.round(state.wind * 100) + '%';
  $('d-live').checked = state.live; $('d-moonauto').checked = state.moonAuto; $('d-animate').checked = state.animate;
  $('d-speed').value = state.speed; $('d-weather').value = state.weather; $('d-wind').value = state.wind;
}
function wire() {
  const on = (id, ev, fn) => $(id).addEventListener(ev, (e) => { fn(e.target); dirty = true; });
  on('d-live', 'change', (el) => { state.live = el.checked; if (state.live) { state.speed = 1; clockNow(); } });
  on('d-time', 'input', (el) => { state.live = false; state.hour = +el.value % 24; });
  on('d-speed', 'change', (el) => { state.speed = +el.value; if (state.speed !== 1) state.live = false; });
  on('d-day', 'input', (el) => { state.live = false; setDate(+el.value); });
  on('d-moon', 'input', (el) => { state.moonAuto = false; state.moon = +el.value; });
  on('d-moonauto', 'change', (el) => { state.moonAuto = el.checked; });
  $('d-build-play').addEventListener('click', (e) => { e.stopPropagation(); playBuild(); });
  on('d-weather', 'change', (el) => { state.weather = el.value; });
  on('d-wind', 'input', (el) => { state.wind = +el.value; });
  on('d-animate', 'change', (el) => { state.animate = el.checked; });
  $('to-top').addEventListener('click', () => window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }));
  $('dial-toggle').addEventListener('click', () => { const shut = $('dial').classList.toggle('closed'); $('dial-toggle').textContent = shut ? 'show' : 'hide'; $('dial-toggle').setAttribute('aria-expanded', String(!shut)); });

  window.addEventListener('scroll', () => { dirty = true; }, { passive: true });
  let timer = 0; window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(layout, 150); });
  const skip = (e) => { if (intro && !e.target.closest('#dial')) intro.skip(); };
  for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) window.addEventListener(ev, skip, { passive: true });

  const spot = (e) => ({ c: e.clientX / CW, r: (e.clientY + window.scrollY) / CH });
  $('world').addEventListener('pointermove', (e) => {
    pointer = spot(e);
    if (pointer.r > world.H0 + 1 + world.beachMax && T - lastRipple > 0.3 && !e.target.closest('.entry')) { world.ripples.push({ ...pointer, t: T, life: 1.4 }); lastRipple = T; }
  });
  $('world').addEventListener('pointerleave', () => { pointer = null; });
  $('world').addEventListener('pointerdown', (e) => {
    const p = spot(e);
    if (p.r > world.H0 + 1 + world.beachMax && !e.target.closest('.entry')) { world.ripples.push({ ...p, t: T, life: 2.6 }); world.food = { ...p, t: T }; }
  });
}

/* ---------- start ---------- */

function start(saved) {
  if (saved && saved.dial) for (const k of Object.keys(state)) if (k in saved.dial) state[k] = saved.dial[k];   // a page left open keeps its dial settings, and only the ones that still exist
  if (state.live) clockNow(); else setDate(state.doy);
  setCell(5); wire(); layout();
  if (window.innerWidth < 760) { $('dial').classList.add('closed'); $('dial-toggle').textContent = 'show'; $('dial-toggle').setAttribute('aria-expanded', 'false'); }
  showAll(); $('label').classList.add('shown');
  if (!calm && !(saved && saved.dial)) playBuild();      // the page builds itself when it opens: not for people who ask for less motion, and not again when an open page is updated in place
  requestAnimationFrame(frame);
}

const hot = window.claude && window.claude.hot;
const boot = (data) => {
  const go = () => start(data || {});
  const ready = document.fonts && document.fonts.load ? Promise.race([document.fonts.load('13px "JetBrains Mono"'), wait(1500)]) : Promise.resolve();
  ready.then(go, go);
};
if (hot && hot.snapshot) hot.snapshot(() => ({ dial: { live: state.live, speed: state.speed, hour: state.hour, doy: state.doy, moonAuto: state.moonAuto, moon: state.moon, weather: state.weather, wind: state.wind, animate: state.animate } }));
if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || {});
window.proto = { state, world, set(o) { Object.assign(state, o); if (o.doy !== undefined) setDate(o.doy); dirty = true; }, skip() { if (intro) intro.skip(); } };
