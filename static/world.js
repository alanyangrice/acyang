'use strict';
/* world.js: the picture. Every mark on screen is one character in a grid.
   Nothing here touches the page; app.js owns the clock, the scroll and the controls. */

let CW = 8, CH = 16, FS = 13, Z = 1, ZOOM = 1;   // one character cell in CSS pixels, the font size, the scale every feature is sized by, and how far the camera is zoomed in
const TAU = Math.PI * 2;
function setCell(w, zoom = 1) { CW = w; CH = w * 2; FS = w * 1.625; ZOOM = zoom; Z = 8 / w * zoom; AL = Math.max(0, Math.round(Math.log2(zoom))); AS = zoom / (1 << AL); }   // zoomed in, the same scene is laid out on a grid that many times larger
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const fract = (x) => x - Math.floor(x);
const h2 = (a, b, s = 0) => fract(Math.sin(a * 12.9898 + b * 78.233 + s * 37.719) * 43758.5453);
/* A random number for a cell that stays with the ground as the camera zooms. The numbers live on a lattice fixed to the scene, of about one cell's spacing
   at the present zoom (AS cells, at level AL); each time the zoom doubles the lattice is twice as fine, and every other point keeps the number it had.
   So a tuft of grass or a mark on the water holds its place while the camera moves in, with new ones appearing between, instead of the whole texture being dealt again. */
let AL = 0, AS = 1;
const anchored = (c, r, s = 0) => {
  let i = Math.floor(c / AS), j = Math.floor(r / AS), l = AL;
  if (AS > 1) {                             // where the lattice is a little coarser than the cells, two neighbours can land on one point: the second gets a number of its own, so nothing is seen doubled
    const dc = Math.floor((c - 1) / AS) === i, dr = Math.floor((r - 1) / AS) === j;
    if (dc || dr) return h2(i * 2 + (dc ? 1 : 0) + 104729, j * 2 + (dr ? 1 : 0), s + 0.37 + l);
  }
  while (l > 0 && !(i & 1) && !(j & 1)) { i >>= 1; j >>= 1; l--; }
  return h2(i + l * 7919, j, s);
};
const pick = (str, u) => str.charCodeAt(Math.min(str.length - 1, (u * str.length) | 0));
const css = (c, a = 1) => `rgba(${Math.round(clamp(c[0]) * 255)},${Math.round(clamp(c[1]) * 255)},${Math.round(clamp(c[2]) * 255)},${a})`;

function vnoise(x, y, s = 0) {            // smooth value noise
  const x0 = Math.floor(x), y0 = Math.floor(y);
  let fx = x - x0, fy = y - y0;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = h2(x0, y0, s), b = h2(x0 + 1, y0, s), c = h2(x0, y0 + 1, s), d = h2(x0 + 1, y0 + 1, s);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}

function rng(seed) {                      // small seeded generator, so a scene is the same on every visit
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Grid {                              // a block of character cells: glyph, colour, backing, layer
  constructor(rows, cols) {
    this.rows = rows; this.cols = cols; this.r0 = 0; this.c0 = 0;     // r0, c0: where this block sits in the whole scene
    const n = rows * cols;
    this.ch = new Uint16Array(n); this.col = new Float32Array(n * 3);
    this.bga = new Float32Array(n); this.bgc = new Float32Array(n * 3); this.tag = new Uint8Array(n);
  }
  clear() { this.ch.fill(0); this.bga.fill(0); this.tag.fill(0); }
  at(r, c) { r -= this.r0; c -= this.c0; return r < 0 || r >= this.rows || c < 0 || c >= this.cols ? -1 : r * this.cols + c; }
  put(r, c, ch, col, tag, k = 1) {
    const i = this.at(r, Math.floor(c)); if (i < 0) return;
    this.ch[i] = typeof ch === 'string' ? ch.charCodeAt(0) : ch; this.tag[i] = tag;
    this.col[i * 3] = col[0] * k; this.col[i * 3 + 1] = col[1] * k; this.col[i * 3 + 2] = col[2] * k;
  }
  back(r, c, col, a) {
    const i = this.at(r, Math.floor(c)); if (i < 0) return;
    this.bga[i] = a; this.bgc[i * 3] = col[0]; this.bgc[i * 3 + 1] = col[1]; this.bgc[i * 3 + 2] = col[2];
  }
}

const LOOK = {                            // the numbers worth tuning, in one place
  sun: 0.07,                              // radius of the sun, as a share of the screen height
  moon: 1,                                // the moon's radius as a share of the sun's: equal, as in the real sky
  arc: [0.84, 0.06],                      // how high the sun and moon stand at their peak, as a share of the sky: the yearly average, then what midsummer adds and midwinter takes away
  clouds: [                               // one drifting field per layer; a layer listed later is nearer, so it is drawn over the ones before it
    // from, to: the band it lives in, as a height above the horizon (0) up to the top of the sky (1). size: how big its clouds are.
    // flat: how much wider than tall. less: how much rarer than the base cover. speed: nearer layers drift faster.
    { name: 'high', from: 0.52, to: 1, size: 1, flat: 1, less: 0, speed: 1, seed: 21 },
    { name: 'low', from: 0.26, to: 0.66, size: 2.1, flat: 1.6, less: 0.03, speed: 1.6, seed: 41 },
  ],
};
const TAG = { STAR: 1, LIGHT: 2, CLOUD: 3, LAND: 4, WATER: 5, LIFE: 6, WX: 7, TIER: 8 };   // TIER + n is the nth mass of land, back to front; then whatever stands on the land; then the shore
const isLand = (tag) => tag === TAG.LAND || tag >= TAG.TIER;
const K = { FAR: 1, EDGE: 2, MID: 3, NEAR: 4, PINE: 5, LEAF: 6, TRUNK: 7, BACK: 8, BLOOM: 9 };
const HAZE = [0, 0.85, 0.6, 0.6, 0.25, 0.3, 0.3, 0.3, 0.95, 0.2];   // how much fog each kind of land takes, by its number in K
const WEATHER = {
  clear: { cover: 0.10, rain: 0, snow: 0, fog: 0, storm: 0 },
  cloudy: { cover: 0.62, rain: 0, snow: 0, fog: 0, storm: 0 },
  rain: { cover: 0.86, rain: 0.7, snow: 0, fog: 0.15, storm: 0 },
  storm: { cover: 1.0, rain: 1.0, snow: 0, fog: 0.1, storm: 1 },
  snow: { cover: 0.80, rain: 0, snow: 0.85, fog: 0.2, storm: 0 },
  fog: { cover: 0.45, rain: 0, snow: 0, fog: 0.9, storm: 0 },
  'cap cloud': { cover: 0.10, rain: 0, snow: 0, fog: 0, storm: 0, cap: 1 },   // a clear day with the lens of cloud that sits on the summit
};

const world = {
  scene: 'rainier', seed: 11, cols: 0, hero: 0, H0: 0, rows: 0,
  L: null, S: null, style: null,
  win: { c0: 0, r0: 0, cols: 0, rows: 0 },   // the part of the scene on screen, in cells. The whole scene is cols x hero cells; zoomed in, that is larger than the window
  shapes: [], stars: [], dust: [], flares: [], lilies: [], koi: [], ripples: [], reeds: [], lanterns: [], entries: [], food: null, bolt: null,
};

/* ---------- building the land (once per scene and window size) ---------- */

function setL(c, r, ch, kind, alb, o = {}) {
  const { H0, L, win } = world; c = Math.floor(c) - win.c0; r = Math.floor(r) - win.r0;
  if (c < 0 || c >= win.cols || r < 0 || r >= L.rows || r + win.r0 >= H0) return -1;      // land is only kept for the cells on screen
  const i = r * win.cols + c; c += win.c0; r += win.r0;
  if (ZOOM > 2.4 && (kind === K.PINE || kind === K.LEAF || kind === K.TRUNK)) {   // moving in, the camera goes through the trees: they thin out a cell at a time and the ground they stood on stays
    const left = 1 - smooth(2.4, 4, ZOOM);
    if (anchored(c, r, 98) >= left) return -1;
  }
  L.ch[i] = typeof ch === 'string' ? ch.charCodeAt(0) : ch; L.kind[i] = kind;
  L.alb[i * 3] = alb[0]; L.alb[i * 3 + 1] = alb[1]; L.alb[i * 3 + 2] = alb[2];
  L.face[i] = o.face || 0; L.hash[i] = (anchored(c, r, 50) * 255) | 0; L.den[i] = (anchored(c, r, 54) * 255) | 0;
  L.rel[i] = o.rel === undefined ? 0 : o.rel; L.fade[i] = o.fade === undefined ? 1 : o.fade; L.layer[i] = world.shapes.length;
  if (o.bg) { L.bgalb[i * 3] = o.bg[0]; L.bgalb[i * 3 + 1] = o.bg[1]; L.bgalb[i * 3 + 2] = o.bg[2]; L.bga[i] = o.bga === undefined ? 1 : o.bga; }
  else L.bga[i] = 0;
  return i;
}

function outline(top, alb, side) {        // trace a skyline with ' - _ / \
  const C = world.cols;
  for (let c = 0; c < C; c++) {
    const sl = (top[Math.min(C - 1, c + 1)] - top[Math.max(0, c - 1)]) / 2, fr = top[c] - Math.floor(top[c]);
    const ch = sl < -0.75 ? '/' : sl > 0.75 ? '\\' : fr < 0.34 ? "'" : fr < 0.67 ? '-' : '_';
    setL(c, Math.floor(top[c]), ch, K.EDGE, alb, { face: side ? side[c] : 0 });
  }
}

function peaks(style, o = {}) {           // a range of overlapping triangles, each lit from one side. Options make a second, farther range
  const { seed = 10, grain = 4, every = 20, lo = 0.19, hi = 0.4, kind = K.FAR, edge = style.edge, tone = style.mass, haze = 1 } = o;
  const { cols: C, hero: R, H0, win } = world, rand = rng(world.seed + seed);
  const far = new Float32Array(C), side = new Int8Array(C), crest = new Float32Array(C), top = new Float32Array(C);
  const n = Math.max(3, Math.round(C / (every * Z)));
  for (let i = 0; i < n; i++) {
    const at = ((i + 0.15 + 0.7 * rand()) / n) * C, hgt = R * (lo + (hi - lo) * rand()), wid = hgt * (1.9 + 0.8 * rand());
    for (let c = 0; c < C; c++) {
      const tri = hgt * (1 - Math.abs(c - at) / wid);
      if (tri > far[c]) { far[c] = tri; side[c] = c > at ? 1 : -1; crest[c] = hgt; }
    }
  }
  for (let c = 0; c < C; c++) {
    far[c] = Math.max(far[c] + Z * (1.1 * vnoise(c / (5 * Z), 2, grain) - 0.3), 1.2 * Z);
    top[c] = H0 - far[c];
    if (c < win.c0 || c >= win.c0 + win.cols) continue;
    for (let r = Math.max(Math.floor(top[c]), win.r0); r < Math.min(H0, win.r0 + win.rows); r++) {
      const face = 0.5 + 0.5 * side[c] + 0.3 * (vnoise(c / (4 * Z), r / (2 * Z), grain + 4) - 0.5) > 0.5 ? 1 : -1;
      const snowAt = 0.42 * (crest[c] || 3 * Z) * (0.6 + 0.8 * vnoise(c / (3 * Z), r / (1.5 * Z), grain + 10));
      setL(c, r, ' ', kind, style.rock, { face, rel: style.snow ? (r - top[c]) / snowAt : 99, fade: clamp((H0 - r) / (6 * Z)) });
    }
  }
  outline(top, edge, side);
  mass(top, tone, haze);
  return top;
}

function volcano(style, o = {}) {         // one great peak: steep near the top, flaring wide at the foot, ice above a snowline, ribs of rock showing through the ice
  const { at = 0.6, high = 0.37, wide = 1.8, snowline = 0.56 } = o, { cols: C, hero: R, H0, win } = world, base = snowline + 0.585;   // snowline: how far up the peak the ice starts in summer
  const H = R * high, cx = at * C, w = H * wide * 2, top = new Float32Array(C), side = new Int8Array(C), rag = new Float32Array(C);
  for (let c = 0; c < C; c++) {
    const x = (c - cx) / w, ax = Math.abs(x);
    let h = ax < 1 ? Math.min(Math.pow(1 - ax, 1.3), 0.85 + 0.035 * Math.cos(x * 44)) / 0.885 : 0;   // curved flanks under a broad summit with three low crowns, not a point
    h = Math.max(h, 0.66 - 4 * Math.abs(x - 0.38));                                            // a sharp satellite peak on one shoulder
    h += 0.022 * (vnoise(c / (3 * Z), 2, 118) - 0.5);
    top[c] = H0 - Math.max(H * h, 1.2 * Z); side[c] = x > 0 ? 1 : -1;
    rag[c] = 0.2 * (vnoise(c / (4 * Z), 7, 120) - 0.5);                                        // the ice reaches lower in some gullies than in others
    if (c < win.c0 || c >= win.c0 + win.cols) continue;
    for (let r = Math.max(Math.floor(top[c]), win.r0); r < Math.min(H0, win.r0 + win.rows); r++) {
      const e = (H0 - r) / H, dx = (c - cx) / 2, dy = r - (H0 - H), far = Math.hypot(dx, dy) / H, ang = Math.atan2(dx, dy + 0.01);
      const g = vnoise(ang * 7, far * 2.2, 122), rise = vnoise((ang + 0.05) * 7, far * 2.2, 122) - vnoise((ang - 0.05) * 7, far * 2.2, 122);   // ridges and gullies fan out from the summit
      const rib = far > 0.1 && g > 0.64;                                                         // the crests of the ridges are bare rock
      const nx = clamp(0.75 * clamp(x / 0.22, -1, 1) - 4 * rise + 0.25 * (vnoise(c / (5 * Z), r / (3 * Z), 123) - 0.5), -1, 1);   // which way this bit of slope faces: -1 left, 1 right
      const cell = setL(c, r, ' ', K.FAR, style.rock, { face: Math.round(nx * 100), rel: (base - e + rag[c] + 0.3 * (vnoise(c / (1.3 * Z), r / (5 * Z), 121) - 0.5)) / 1.3 + (rib ? 1 : 0), fade: clamp((H0 - r) / (6 * Z)) });   // rel: fingers of snow run below the snowline, and rock shows above it
      if (cell >= 0) world.L.relief[cell] = Math.round(255 * clamp((g - 0.25) / 0.5));   // 0 in the bottom of a gully, 255 on a crest
    }
  }
  world.axis = cx; world.summit = { c: cx, r: Math.min(...top) }; world.peak = { cx, H, w };   // peak: where the summit stands, its height and its half-width, in cells
  outline(top, style.edge, side);
  mass(top, style.mass, 1); world.shapes[world.shapes.length - 1].great = true;
  world.ice = { top, alb: [1.14, 1.1, 1.04], haze: 0.6, mirrorOnly: false, peak: Math.min(...top), ice: { H, rag, base } };
  world.shapes.push(world.ice);   // the ice is its own solid shape, down to this season's snowline
  return top;
}

function mass(top, alb, haze, mirrorOnly) {   // remember a skyline, to fill it as a solid shape under the characters
  world.shapes.push({ top, alb, haze, mirrorOnly: !!mirrorOnly, peak: Math.min(...top) });
}

function ridge(u, seed, freqs, amps) {    // rolling ground from folded sines
  const rand = rng(seed); let out = 0, sum = 0;
  for (let i = 0; i < freqs.length; i++) { out += amps[i] * (1 - Math.abs(Math.sin(Math.PI * (freqs[i] * u + rand())))); sum += amps[i]; }
  return out / sum;
}

function hills(seed, freqs, hmax, hmin, kind, alb, solid, haze, shape) {
  const { cols: C, H0, win } = world, raw = new Float32Array(C), top = new Float32Array(C);
  for (let c = 0; c < C; c++) raw[c] = (hmin * Z + hmax * Math.pow(ridge(c / C, seed, freqs, [1, 0.45, 0.2]), 1.6)) * (shape ? shape(c / C) : 1);
  for (let c = 0; c < C; c++) {
    let s = 0; const w = Math.round(2 * Z); for (let k = -w; k <= w; k++) s += raw[clamp(c + k, 0, C - 1)];
    top[c] = H0 - Math.max(s / (2 * w + 1), 0.01);
  }
  if (kind === K.NEAR && world.overlay && world.overlay.terraces) for (const { c, half, ramp } of world.overlay.terraces()) {   // level ground wherever something is built on this bank, easing back into the slope on each side
    const level = top[clamp(Math.round(c), 0, C - 1)];
    for (let k = Math.max(0, Math.floor(c - half - ramp)); k <= Math.min(C - 1, Math.ceil(c + half + ramp)); k++) top[k] = mix(top[k], level, 1 - smooth(half, half + ramp, Math.abs(k - c)));
  }
  for (let c = win.c0; c < Math.min(C, win.c0 + win.cols); c++)
    for (let r = Math.max(Math.floor(top[c]), win.r0); r < Math.min(H0, win.r0 + win.rows); r++) setL(c, r, pick(kind === K.MID ? ';:=:;+' : '.,:.', h2(c, r, seed + 3)), kind, alb);
  outline(top, mul3(alb, 1.7));
  mass(top, solid, haze);
  world.shapes[world.shapes.length - 1].snow = kind === K.NEAR ? 0.85 : 0.3;   // how much of this ground a winter covers: open ground almost all, forest only a dusting
  return top;
}

function pine(c0, base, hgt, o = {}) {    // boughs in tiers that widen downward, on a short trunk
  const alb = o.alb || [0.10, 0.36, 0.27], bg = o.bg || [0.05, 0.16, 0.12];
  const stem = hgt >= 11 ? 2 : hgt >= 6 ? 1 : 0, body = hgt - stem, tier = Math.max(2, Math.round(body / 4)), grow = Math.max(1, tier - 2);
  for (let k = 0; k < body; k++) {
    const r = base - hgt + 1 + k, half = o.slim ? Math.ceil(k / 3) : body <= 6 ? (k + 1) >> 1 : Math.floor(k / tier) * grow + (k % tier);
    for (let dc = -half; dc <= half; dc++) {
      const edge = Math.abs(dc) === half && k > 0;
      setL(c0 + dc, r, k === 0 ? '^' : dc === 0 ? '|' : dc < 0 ? '/' : '\\', K.PINE, alb, { face: k === 0 ? 1 : edge ? Math.sign(dc) : 0, rel: k / hgt, bg });
    }
  }
  for (let k = 0; k < stem; k++) setL(c0, base - k, '|', K.TRUNK, [0.36, 0.26, 0.18], { bg: [0.1, 0.08, 0.06] });
}

function leafy(c0, base, ry, id) {        // a round tree: a few overlapping lumps of crown on a trunk, coloured by the season
  const rx = Math.round(ry * 1.5), cy = base - 2 - ry;
  for (let k = 0; k < 3; k++) setL(c0, base - k, '|', K.TRUNK, [0.36, 0.26, 0.18], { bg: [0.1, 0.08, 0.06] });
  const lumps = [[0, 0, 1, 1], [-0.55, 0.3, 0.62, 0.62], [0.55, 0.22, 0.6, 0.66], [0.12, -0.5, 0.6, 0.55]];
  for (let dy = -ry - 1; dy <= ry; dy++) for (let dx = -rx - 2; dx <= rx + 2; dx++) {
    const rough = 0.9 + 0.18 * anchored(c0 + dx, cy + dy, 62);
    if (!lumps.some(([lx, ly, sx, sy]) => ((dx - lx * rx) / (sx * rx + 0.3)) ** 2 + ((dy - ly * ry) / (sy * ry + 0.3)) ** 2 < rough)) continue;
    setL(c0 + dx, cy + dy, pick('&&%&@', anchored(c0 + dx, cy + dy, 61)), K.LEAF, [0.2, 0.55, 0.25],
      { face: dx > rx * 0.3 ? 1 : dx < -rx * 0.3 ? -1 : 0, rel: id, fade: clamp(0.5 - dy / (2 * ry)), bg: [0.1, 0.3, 0.14], bga: 1.92 });
  }
}

function forest(top, o) {                 // plant a wood along a ridge. o.where(u) says how thick it is at u (0 left edge, 1 right edge), from 0 open ground to 1
  const { cols: C, H0, win } = world, rand = rng(world.seed + o.seed), trees = [], Z0 = Z / ZOOM, reach = 14 * Z, B = Math.round(C / ZOOM);   // B: how many columns wide the scene is unzoomed
  for (let b = 1; b < B - 1; b += 1 + Math.floor(rand() * 2 * o.gap * Z0)) {            // placed on the unzoomed scene, so every tree stands on the same spot at every zoom.
    const c = Math.min(C - 1, Math.round(b * C / B));                                   // Nothing here may depend on the zoom: one tree deciding differently would shift every number dealt after it, and the whole wood with it
    if (rand() > o.where(b / B)) continue;
    const size = rand(), down = Math.round(Math.floor(rand() * (o.depth || 0) * Z0) * ZOOM);          // a tree standing lower on the bank is nearer, so a little larger
    const tree = { c, b, far: (top[c] + down) / ZOOM, base: Math.min(H0 - 2, Math.floor(top[c]) + down), h: Math.round(mix(o.small, o.tall, size * size) * Z * (1 + 0.1 * down / Z)), leaf: rand() < (o.leafy || 0), id: rand() };
    if (c > win.c0 - reach && c < win.c0 + win.cols + reach && !(world.overlay && world.overlay.clearing(c))) trees.push(tree);                         // only the ones that can reach the screen are drawn
  }
  trees.sort((p, q) => Math.abs(p.far - q.far) > 0.26 ? p.far - q.far : p.b - q.b);     // far ones first, so the near ones stand in front; trees level with each other keep one order at every zoom
  for (const t of trees) if (t.leaf) leafy(t.c, t.base, Math.max(2, Math.round(Math.min(t.h * 0.3, (o.crown || 9) * Z))), t.id); else pine(t.c, t.base, t.h, o);
}

const TEX = {                             // what a surface is made of when every cell is filled
  forest: (c, r, u) => ((c + (r % 2)) % 2 === 0 ? (u < 0.78 ? 94 : 65) : u < 0.4 ? 39 : u < 0.72 ? 34 : 42),
  haze: (c, r, u) => pick(';:=:;+', u),
  grass: (c, r, u) => pick('",\'.|v"', u),
};

const SCENES = {
  rainier: {
    name: 'Mount Rainier',
    style: { snow: true, ice: true, rock: [0.5, 0.53, 0.64], white: [1, 1, 1], edge: [0.86, 0.9, 1], mass: [0.23, 0.26, 0.36], ramps: ['#%#*%', '=+;=:', '+=;+', ':;:.'], tex: { mid: 'forest', near: 'grass' } },
    far: 4,                                 // two distant ranges, then the rock and its ice, all stand behind the clouds
    beach: { point: [1.4, 2], stones: [0.2, 0.25] },   // grass almost to the water, as at Reflection Lakes
    mirror: { scale: 0.62, strength: 1 },   // a small, still lake: the whole peak fits in its reflection
    build() {
      const { cols: C, hero: R, H0 } = world, rand = rng(world.seed + 5);
      peaks(this.style, { seed: 77, grain: 71, every: 15, lo: 0.1, hi: 0.2, kind: K.BACK, edge: [0.62, 0.69, 0.88], tone: [0.4, 0.47, 0.66], haze: 3 });      // lower ranges far behind, so the great peak does not stand in an empty sky: the farthest, palest one...
      peaks(this.style, { seed: 78, grain: 74, every: 11, lo: 0.09, hi: 0.22, kind: K.BACK, edge: [0.6, 0.66, 0.84], tone: [0.33, 0.39, 0.56], haze: 2 });   // ...and a nearer, more jagged one
      const at = mix(0.46, 0.62, smooth(1.3, 2.4, C / R)), d = at - 0.62;   // on a wide screen the peak stands right of centre; on an upright one (a phone) it comes in to the middle, so the climb and its names are not crowded against the right edge
      volcano(this.style, { at, high: 0.4, snowline: 0.6 });
      const crest = (top, alb) => { for (let c = 0; c < C; c++) if (anchored(c, 0, 91) < 0.7) setL(c, Math.floor(top[c]) - 1, pick('^"^\'^', anchored(c, 0, 92)), K.PINE, alb, { rel: 0.9 }); };
      crest(hills(81, [0.7, 1.7, 3.9], 0.13 * R, 2.2, K.MID, [0.3, 0.46, 0.44], [0.17, 0.28, 0.3], 0.7, (u) => 0.5 + 0.8 * Math.pow(Math.abs(u - 0.58 - d) * 2, 1.2)), [0.14, 0.32, 0.3]);    // forested ridges that frame the foot of the peak: a far one...
      crest(hills(82, [1.1, 2.6, 5.3], 0.12 * R, 1.6, K.MID, [0.26, 0.44, 0.34], [0.1, 0.22, 0.17], 0.3, (u) => 0.3 + 1.05 * Math.pow(Math.abs(u - 0.5) * 2, 1.5)), [0.1, 0.3, 0.24]);   // ...and a nearer, darker one
      const meadow = hills(83, [2.1, 4.7, 9.3], 0.035 * R, 1.8, K.NEAR, [0.36, 0.52, 0.3], [0.11, 0.2, 0.12], 0.1);
      for (let c = world.win.c0; c < Math.min(C, world.win.c0 + world.win.cols); c++) for (let r = Math.max(Math.floor(meadow[c]) + 1, world.win.r0); r < H0; r++)   // wildflowers through the meadow, thicker in drifts
        if (anchored(c, r, 111) < 0.05 + 0.2 * smooth(0.5, 0.75, vnoise(c / (9 * Z), r / (2 * Z), 112))) setL(c, r, '*', K.BLOOM, [0.36, 0.52, 0.3], { rel: anchored(c, r, 113) });
      forest(meadow, { seed: 91, gap: 1.6, small: 4, tall: 9.5, depth: 1.2, slim: true, leafy: 0.24, crown: 2.2, alb: [0.09, 0.31, 0.27], bg: [0.04, 0.14, 0.12],     // subalpine firs in clumps, the view of the peak left open
        where: (u) => (vnoise(u * 9, 3, 92) > 0.55 ? 0.8 : 0.05) * (u > 0.42 + d && u < 0.74 + d ? 0.25 : 1) });
    },
  },
};

function build(scene, cols, hero, rows, win) {   // cols x hero: the size of the whole scene in cells. win: the part of it on screen (left out, that is all of it)
  const H0 = Math.round(hero * 0.62);
  win = win || { c0: 0, r0: 0, cols, rows: Math.ceil(hero) };
  const landRows = clamp(H0 - win.r0, 1, win.rows), n = landRows * win.cols;
  Object.assign(world, { scene, cols, hero, rows, H0, win, style: SCENES[scene].style, far: SCENES[scene].far, mirror: SCENES[scene].mirror });
  world.L = {
    n, rows: landRows, ch: new Uint16Array(n), kind: new Uint8Array(n), face: new Int8Array(n), hash: new Uint8Array(n), den: new Uint8Array(n),
    rel: new Float32Array(n), fade: new Float32Array(n).fill(1), layer: new Uint8Array(n).fill(255), relief: new Uint8Array(n).fill(128), alb: new Float32Array(n * 3), bga: new Float32Array(n), bgalb: new Float32Array(n * 3),
  };
  world.shapes = [];
  world.beach = null; world.bank = null; world.beachMax = 0; world.axis = null; world.ice = null; world.summit = null; world.peak = null;
  if (SCENES[scene].beach) {                // per column, in rows below the horizon line: where the grass stops (bank) and where the water starts (beach)
    world.beach = new Float32Array(cols); world.bank = new Float32Array(cols);
    for (let c = 0; c < cols; c++) {
      const u = c / cols, shore = SCENES[scene].beach, point = shore.point[0] * (1 - smooth(0.03, 0.4, u)) + shore.point[1] * smooth(0.7, 0.99, u);   // the far bank runs level; on each side a point of land comes toward you, so its waterline sits lower
      world.beach[c] = Z * (0.9 + point + 0.18 * vnoise(c / (3 * Z), 9, 96));
      world.bank[c] = world.beach[c] - Z * (shore.stones[0] + shore.stones[1] * vnoise(c / (8 * Z), 3, 99));          // a narrow strip of stones follows the waterline
      world.beachMax = Math.max(world.beachMax, world.beach[c]);
    }
  }
  world.S = new Grid(landRows, win.cols); world.S.r0 = win.r0; world.S.c0 = win.c0;
  SCENES[scene].build();
  world.tagTree = TAG.TIER + world.shapes.length; world.tagShore = world.tagTree + 1;
  const rand = rng(world.seed + 40);
  world.stars = Array.from({ length: Math.round(cols * H0 * 0.075 / Math.pow(Z, 1.3)) }, () => ({
    c: (rand() * cols) | 0, r: (rand() * (H0 - 1)) | 0, ch: pick("......'`:\u00b7\u00b7\u00b7\u00b7+*", rand()),
    b: Math.pow(0.25 + 0.75 * rand(), 2), k: 1 + ((rand() * 3) | 0), ph: rand() * TAU, warm: rand() < 0.14,
  }));
  world.flares = Array.from({ length: 4 }, (_, i) => ({ c: Math.floor((0.05 + 0.85 * rand()) * cols), r: 2 + Math.floor(rand() * H0 * 0.5), i }));
  world.dust = [];
  for (let r = win.r0; r < Math.min(H0, win.r0 + win.rows); r++) for (let c = win.c0; c < win.c0 + win.cols; c++) {
    const band = Math.exp(-(((r - (-3 + (H0 + 4) * (c / cols) / 0.82)) / (4.2 * Z)) ** 2)) * (0.35 + 0.65 * vnoise(c / (7 * Z), r / (3 * Z), 3));
    if (h2(c, r, 5) < band * 0.5 / Z) world.dust.push({ c, r, ch: h2(c, r, 6) < 0.72 ? 46 : h2(c, r, 7) < 0.5 ? 58 : 0xb7, b: 0.42 + 0.6 * band });
  }
}

function settle() {                       // things that live in the lower water: lilies, koi, reeds
  const { cols: C, hero, rows } = world, rand = rng(world.seed + 60);
  world.lilies = []; world.koi = []; world.reeds = []; world.ripples = []; world.lanterns = [];
  if (rows - hero < 14 * Z) return;       // nothing lives in the lower water unless the page runs on below the first screen
  for (let k = 0, n = Math.max(2, Math.round((rows - hero) / (9 * Z))); k < n; k++) {
    const c0 = rand() * C, r0 = hero + 2 + rand() * (rows - hero - 14);
    for (let i = 0, m = 3 + ((rand() * 6) | 0); i < m; i++)
      world.lilies.push({ c: Math.floor(c0 + (rand() - 0.5) * 16 * Z), r: Math.floor(r0 + (rand() - 0.5) * 4 * Z), ch: pick('oO0@o', rand()), flower: rand() < 0.22 });
  }
  for (let i = 0, n = Math.max(4, Math.round(C / (22 * Z))); i < n; i++)
    world.koi.push({ x: rand() * C, y: hero - 4 + rand() * (rows - hero - 6), a: rand() * TAU, sp: (4 + rand() * 4) * Z, id: i, white: rand() < 0.35 });
  for (let i = 0, n = Math.max(5, Math.round((rows - hero) / (6 * Z))); i < n; i++)
    world.lanterns.push({ c: 4 + rand() * (C - 10), r: hero + rand() * (rows - hero - 12), ph: rand() * TAU });
  for (let i = 0, n = Math.round(C * 0.55); i < n; i++)
    world.reeds.push({ c: Math.floor(rand() * C), h: Math.round((3 + rand() * 8) * Z), ph: rand() * TAU, amp: 0.4 + rand() });
}

/* ---------- the hour, the season and the weather, as numbers the layers can use ---------- */

function environment(st, t, wt = t * st.wind) {   // wt: how far the wind has blown so far (the wind setting added up over time), so that changing the wind changes how fast things move from here on and does not shift them
  const { cols: C, H0 } = world, h = st.hour, wx = WEATHER[st.weather] || WEATHER.clear;
  const sf = Math.cos(TAU * (st.doy - 172) / 365);               // +1 at midsummer, -1 at midwinter
  const rise = 6.5 - 1.4 * sf, set = 18.5 + 1.4 * sf, peak = LOOK.arc[0] + LOOK.arc[1] * sf;       // the sun and the moon share one arc
  const sun = {};
  if (h >= rise && h <= set) { const f = (h - rise) / (set - rise); sun.x = (0.08 + 0.84 * f) * C; sun.elev = Math.sin(Math.PI * f) * peak; }
  else { const f = ((h - set + 24) % 24) / (24 - (set - rise)); sun.x = (f < 0.5 ? 0.92 : 0.08) * C; sun.elev = -Math.sin(Math.PI * f) * 0.8; }
  sun.y = H0 - sun.elev * H0 * 0.92;
  const phase = st.moonAuto ? fract((st.dayNumber + h / 24) / 29.53059) : st.moon;
  const mf = ((h - ((rise + phase * 24 + 0.4) % 24) + 24) % 24) / 12.4;   // how far the moon is along its arc (past 1 it is down): it trails the sun by an amount set by its phase
  const moon = { phase, k: (1 - Math.cos(TAU * phase)) / 2, up: mf < 1, x: (0.08 + 0.84 * mf) * C, elev: mf < 1 ? Math.sin(Math.PI * mf) * peak : -1 };
  moon.y = H0 - moon.elev * H0 * 0.92;

  const d = smooth(-0.10, 0.16, sun.elev), tw = Math.exp(-((sun.elev / 0.14) ** 2));
  const cover = wx.cover < 0.2 ? wx.cover + 0.16 * d : wx.cover, grey = wx.cover < 0.2 ? 0 : cover * (wx.rain ? 0.85 : 0.6), flash = st.flash || 0;
  const veil = (1 - smooth(0.6, 0.8, cover)) * (1 - wx.fog * 0.7);      // how much of the sun or moon gets through
  const m = moon.k * smooth(0, 0.2, moon.elev) * (1 - d) * (1 - cover * 0.7) * veil;
  const mo = st.doy / 365 * 12;
  const winter = clamp(smooth(10.6, 11.4, mo) + 1 - smooth(2, 3, mo));
  const spring = smooth(2, 3, mo) * (1 - smooth(4.8, 5.6, mo)), autumn = smooth(8.3, 9.2, mo) * (1 - smooth(10.6, 11.4, mo));

  const dull = (c, k) => { const l = (c[0] + c[1] + c[2]) / 3; return mix3(c, [l * 0.86, l * 0.9, l * 0.98], k); };
  let skyTop = mix3([0.012, 0.02, 0.055], [0.13, 0.32, 0.62], d), skyHor = mix3([0.04, 0.09, 0.175], [0.5, 0.7, 0.9], d);
  skyTop = dull(mix3(skyTop, [0.2, 0.16, 0.36], tw * 0.6), grey); skyHor = dull(mix3(skyHor, [0.96, 0.52, 0.3], tw * 0.85 * (1 - cover * 0.6)), grey);
  skyTop = mul3(skyTop, 1 - 0.45 * grey * d + 0.4 * flash); skyHor = mul3(skyHor, 1 - 0.4 * grey * d + 0.4 * flash);
  skyTop = [skyTop[0] + m * 0.01, skyTop[1] + m * 0.015, skyTop[2] + m * 0.03];
  const glowAtNight = cover * (1 - d) * 0.6; skyTop = mix3(skyTop, [0.045, 0.055, 0.085], glowAtNight); skyHor = mix3(skyHor, [0.075, 0.09, 0.13], glowAtNight);

  let amb = mix3(mul3([0.34, 0.42, 0.6], 0.78 + 0.5 * m + 0.3 * cover), [0.74, 0.84, 1.0], d);
  amb = mul3(mix3(amb, [0.9, 0.62, 0.56], tw * 0.35), 1 - 0.25 * grey * d + 1.6 * flash);
  let key = [0, 0, 0], keyX = C / 2, light = 0;
  if (sun.elev > -0.04) { light = smooth(-0.04, 0.12, sun.elev) * (1 - cover * 0.8); key = mul3(mix3([1, 0.6, 0.36], [1, 0.97, 0.9], smooth(0, 0.3, sun.elev)), light); keyX = sun.x; }
  else if (moon.up) { light = m * (1 - smooth(-0.14, -0.04, sun.elev)); key = mul3([0.55, 0.66, 0.9], light); keyX = moon.x; }   // moonlight comes up gradually as the sun's goes, so the lit side never jumps

  const waterTop = mix3(mix3(mul3(skyHor, 0.55), [0.03, 0.07, 0.14], 0.25), [0.12, 0.32, 0.56], d * 0.45 * (1 - grey));
  const waterBot = dull(mix3([0.008, 0.018, 0.042], [0.03, 0.13, 0.27], d), grey);
  return {
    t, wt, h, d, tw, sun, moon, m, cover, veil,  flash, wind: st.wind, rain: wx.rain, snowing: wx.snow, fog: wx.fog, storm: wx.storm,
    cap: Math.max(wx.cap || 0, wx.cover < 0.7 ? smooth(0.6, 0.85, st.wind) : 0),                  // the cap cloud: when asked for, or whenever a strong wind blows under a mostly open sky
    mist: smooth(-1.3, -0.3, h - rise) * (1 - smooth(1.2, 2.8, h - rise)) * (0.55 + 0.45 * clamp(spring + autumn + 0.5 * winter)) * (1 - wx.rain) * (1 - wx.snow) * (1 - 0.8 * st.wind),   // morning mist: from before sunrise until it burns off, thickest in the cool seasons, gone in wind or rain
    winter, spring, autumn, summer: clamp(1 - winter - spring - autumn),
    snow: 0.45 + 1.45 * winter + 0.9 * wx.snow, snowCover: clamp(winter * 0.75 + wx.snow * 0.6),
    skyTop, skyHor, amb, key, keyX, light,
    groundTop: waterTop, groundBot: waterBot,
    mark: mix3(mix3([0.24, 0.36, 0.62], [0.8, 0.9, 1.0], d), [1, 0.75, 0.6], tw * 0.35),
    starVis: Math.pow(1 - d, 3) * (1 - cover * 0.95) * (1 - 0.4 * m) * (1 - wx.fog * 0.7),
    winLit: (1 - d) * (h > 17 || h < 1 ? 0.62 : h < 5 ? 0.18 : 0.4),
    cloud: mul3(mix3(mix3(mul3([0.22, 0.27, 0.4], 0.8 + 0.8 * m), [1, 1, 1], d), [1, 0.62, 0.48], tw * 0.55 * (1 - grey)), (1 - 0.42 * grey * (0.4 + 0.6 * d)) * (1 + flash)),
  };
}

/* ---------- the layers, drawn back to front ---------- */

function sky(ctx, env, y0, y1) {          // the backdrop: one gradient for the air, one for the ground, and the glow of whatever is up
  const { cols: C, H0, rows } = world, w = C * CW, hp = H0 * CH;
  const air = ctx.createLinearGradient(0, 0, 0, hp);
  air.addColorStop(0, css(env.skyTop)); air.addColorStop(0.6, css(mix3(env.skyTop, env.skyHor, 0.42))); air.addColorStop(1, css(env.skyHor));
  const sea = ctx.createLinearGradient(0, hp, 0, Math.max(hp + 1, Math.min(rows * CH, hp + 60 * Z * CH)));
  sea.addColorStop(0, css(env.groundTop)); sea.addColorStop(1, css(env.groundBot));
  ctx.fillStyle = air; ctx.fillRect(0, y0, w, Math.max(0, Math.min(y1, hp) - y0));
  ctx.fillStyle = sea; ctx.fillRect(0, Math.max(y0, hp), w, Math.max(0, y1 - Math.max(y0, hp)));
  if (y0 >= hp) return;
  ctx.save(); ctx.beginPath(); ctx.rect(0, y0, w, hp - y0); ctx.clip(); ctx.globalCompositeOperation = 'lighter';
  for (const [body, tint, power, reach] of [[env.sun, mix3([1, 0.55, 0.3], [1, 0.95, 0.8], env.d), smooth(-0.12, 0.1, env.sun.elev) * (1 - env.cover * 0.6) * env.veil, 30], [env.moon, [0.95, 0.9, 0.8], env.m, 16]]) {
    if (power < 0.01) continue;
    const g = ctx.createRadialGradient(body.x * CW, body.y * CH, 0, body.x * CW, body.y * CH, reach * Z * CH);
    g.addColorStop(0, css(tint, 0.34 * power)); g.addColorStop(0.3, css(tint, 0.12 * power)); g.addColorStop(1, css(tint, 0));
    ctx.fillStyle = g; ctx.fillRect(0, y0, w, hp - y0);
  }
  ctx.restore();
}

function tones(env) {                     // the colour of each solid mass at this hour
  const k = 0.2 + 0.62 * env.d, f = 0.22 * env.d, fine = smooth(3, 6, ZOOM);
  const grass = mix3(mix3([0.33, 0.45, 0.24], [0.5, 0.38, 0.2], env.autumn * 0.8), [0.84, 0.88, 0.98], env.snowCover * 0.85);
  world.meadow = [grass[0] * (env.amb[0] * k + env.key[0] * f), grass[1] * (env.amb[1] * k + env.key[1] * f), grass[2] * (env.amb[2] * k + env.key[2] * f)];   // the low slopes of the peak, seen from close by
  for (const s of world.shapes) {
    const a = s.ice ? 0.5 + 0.32 * env.d : k;                    // ice keeps some light after dark, where everything else goes to silhouette
    const lit = [s.alb[0] * (env.amb[0] * a + env.key[0] * f), s.alb[1] * (env.amb[1] * a + env.key[1] * f), s.alb[2] * (env.amb[2] * a + env.key[2] * f)];
    const laid = s.snow ? env.snowCover * s.snow : 0;   // snow on the ground is greyer and bluer than the ice of a peak, so the two never merge
    const ground = laid ? mix3(lit, [0.78 * (env.amb[0] * k + env.key[0] * f), 0.83 * (env.amb[1] * k + env.key[1] * f), 0.95 * (env.amb[2] * k + env.key[2] * f)], laid) : lit;
    s.col = mix3(ground, env.skyHor, clamp(s.haze * clamp(0.2 * env.d + 0.75 * env.fog), 0, 0.9));
    if (s.great && fine > 0) {             // from a camp the haze of distance is gone and the rock shows its own colour
      const rock = [0.5 * (env.amb[0] * k + env.key[0] * f), 0.46 * (env.amb[1] * k + env.key[1] * f), 0.43 * (env.amb[2] * k + env.key[2] * f)];
      s.col = mix3(s.col, mix3(rock, env.skyHor, 0.75 * env.fog), 0.8 * fine);
    }
  }
}

function masses(ctx, env, y0, y1, rv) {   // solid ground under the characters, and its double in the water. rv: how far each layer has appeared (0 to 1)
  const { cols: C, H0, shapes } = world, w = C * CW, hp = H0 * CH;
  const deep = world.mirror.scale, still = world.mirror.strength, y = (v, flip) => (flip ? hp + (hp - v) * deep : v);
  const a = Math.max(0, world.win.c0 - 2), b = Math.min(C - 1, world.win.c0 + world.win.cols + 2), xa = a ? a * CW : 0, xb = b < C - 1 ? (b + 1) * CW : w;   // only the columns on screen
  const trace = (s, flip) => {
    const top = s.top; ctx.beginPath();
    if (s.ice) {                            // the ice: from the skyline down to this season's snowline
      const line = (c) => Math.max(top[c] * CH, hp - clamp(s.ice.base - 1.3 * env.snow + s.ice.rag[c]) * s.ice.H * CH);
      ctx.moveTo((a + 0.5) * CW, y(top[a] * CH, flip));
      for (let c = a + 1; c <= b; c++) ctx.lineTo((c + 0.5) * CW, y(top[c] * CH, flip));
      for (let c = b; c >= a; c--) ctx.lineTo((c + 0.5) * CW, y(line(c), flip));
    } else {
      ctx.moveTo(xa, hp); ctx.lineTo(xa, y(top[a] * CH, flip));
      for (let c = a; c <= b; c++) ctx.lineTo((c + 0.5) * CW, y(top[c] * CH, flip));
      ctx.lineTo(xb, y(top[b] * CH, flip)); ctx.lineTo(xb, hp);
    }
    ctx.closePath();
  };
  ctx.save(); ctx.beginPath(); ctx.rect(0, y0, w, y1 - y0); ctx.clip();
  const seen = (tag) => (rv ? rv[tag] : 1);
  for (const [i, s] of shapes.entries()) {
    if (s.mirrorOnly) continue;
    ctx.globalAlpha = seen(TAG.TIER + i);
    const g = ctx.createLinearGradient(0, s.peak * CH, 0, hp), fine = s.great ? smooth(3, 6, ZOOM) : 0;
    g.addColorStop(0, css(s.col));
    if (fine > 0) { g.addColorStop(0.58, css(s.col)); g.addColorStop(0.76, css(mix3(s.col, world.meadow, fine))); }   // close up, rock gives way to meadow on the low slopes
    g.addColorStop(1, css(mix3(mix3(s.col, env.skyHor, clamp(0.45 * s.haze, 0, 0.92)), world.meadow, fine)));
    ctx.fillStyle = g; trace(s, false); ctx.fill();
  }
  for (const [i, s] of shapes.entries()) {     // each shape again, upside down in the water
    ctx.globalAlpha = Math.min(seen(TAG.TIER + i), seen(TAG.WATER));
    const g = ctx.createLinearGradient(0, hp, 0, hp + (H0 - s.peak) * CH * deep + 10), dim = mix3(s.col, env.groundTop, mix(0.4, 0.24, still));
    g.addColorStop(0, css(dim, mix(0.85, 0.95, still))); g.addColorStop(1, css(dim, mix(0.1, 0.5, still)));
    ctx.fillStyle = g; trace(s, true); ctx.fill();
  }
  if (world.beach) {                        // the shore lies over the top of the water: grass, then a strip of stones down to the waterline
    ctx.globalAlpha = seen(world.tagShore);
    const edge = (line) => { ctx.beginPath(); ctx.moveTo(xa, hp - 1); ctx.lineTo(xa, hp + line[a] * CH); for (let c = a; c <= b; c++) ctx.lineTo((c + 0.5) * CW, hp + line[c] * CH); ctx.lineTo(xb, hp + line[b] * CH); ctx.lineTo(xb, hp - 1); ctx.closePath(); };
    const g = ctx.createLinearGradient(0, hp, 0, hp + world.beachMax * CH);
    g.addColorStop(0, css(beachTone(env, false))); g.addColorStop(1, css(beachTone(env, true)));
    ctx.fillStyle = g; edge(world.beach); ctx.fill();
    ctx.fillStyle = css(shapes[shapes.length - 1].col); edge(world.bank); ctx.fill();
  }
  ctx.restore();
}

function field(S, env) {                  // the sky as a weave of characters; near the sun or moon it thins so their glow shows through
  const { cols: C, H0, hero } = world, ramp = ' .:-~=+*#%@';
  const sunPow = smooth(-0.12, 0.1, env.sun.elev) * env.veil, sunTint = mix3([1, 0.55, 0.3], [1, 0.95, 0.8], env.d);
  const halo = (body, reach, power, c, r) => {          // the same falloff the colour glow uses
    const q = Math.hypot((c - body.x) / 2, r - body.y) / (reach * Z);
    return power * (q < 0.3 ? mix(0.34, 0.12, q / 0.3) : q < 1 ? mix(0.12, 0, (q - 0.3) / 0.7) : 0);
  };
  for (let r = Math.max(0, S.r0); r < Math.min(H0, S.r0 + S.rows); r++) {
    const base = mix3(env.skyTop, env.skyHor, Math.pow(r / H0, 1.6)), lum = base[0] * 0.3 + base[1] * 0.5 + base[2] * 0.2;
    for (let c = S.c0; c < S.c0 + S.cols; c++) {
      const streak = vnoise(c / (22 * Z), r / (2.5 * Z), 33) - 0.5;      // long horizontal currents, so the weave is not uniform
      const a1 = halo(env.sun, 30, sunPow * (1 - env.cover * 0.6), c, r), a2 = halo(env.moon, 16, env.m, c, r), near = clamp((a1 + a2) / 0.14);
      const under = [base[0] + sunTint[0] * a1 + 0.95 * a2, base[1] + sunTint[1] * a1 + 0.9 * a2, base[2] + sunTint[2] * a1 + 0.8 * a2];
      const v = clamp((lum - 0.06) / 0.42) + (h2(c, r, 80) - 0.5) * 0.16 + streak * 0.3, idx = Math.floor(Math.sqrt(clamp(v)) * 7);
      if (h2(c, r, 81) < near * 0.85) { if (h2(c, r, 82) < 0.16) S.put(r, c, h2(c, r, 83) < 0.6 ? '.' : ':', mix3(under, [1, 1, 1], 0.35), TAG.STAR); continue; }
      if (idx > 0) S.put(r, c, ramp[Math.min(10, idx)], mix3(under, [1, 1, 1], 0.07 + 0.16 * clamp(v)), TAG.STAR);
    }
  }
}

function stars(S, env) {                  // each star twinkles on its own clock, and all of them fade with daylight
  const v = env.starVis, H0 = world.H0;
  if (v < 0.02) return;
  for (const p of world.dust) S.put(p.r, p.c, p.ch, [0.4, 0.47, 0.78], TAG.STAR, p.b * v * v);
  for (const s of world.stars) {
    const b = s.b * (0.62 + 0.38 * Math.sin(TAU * s.k * env.t * 0.25 + s.ph)) * (1 - 0.55 * (s.r / H0) ** 2);
    S.put(s.r, s.c, s.ch, s.warm ? [1, 0.86, 0.7] : [0.78, 0.87, 1], TAG.STAR, (0.25 + 0.95 * b) * v);
  }
  for (const f of world.flares) {
    const b = (0.75 + 0.25 * Math.sin(env.t * (1 + f.i % 2) + f.i)) * v;
    S.put(f.r, f.c, '*', [0.95, 0.97, 1], TAG.STAR, b);
    for (const [dc, dr, g] of [[-1, 0, '-'], [1, 0, '-'], [0, -1, '|'], [0, 1, '|']]) S.put(f.r + dr, f.c + dc, g, [0.55, 0.65, 0.9], TAG.STAR, 0.6 * b);
  }
  const k = (env.t % 19) * 12 - 20;        // a shooting star, about three times a minute
  for (let j = 0; j < 9 && k >= 0 && k < 11; j++) {
    const q = k - j * 0.7;
    if (q >= 0) S.put((3 + q * 0.8) * Z, world.cols * (0.36 - q * 0.011), j === 0 ? '*' : j < 4 ? '-' : '.', [1, 0.96, 0.85], TAG.STAR, (1 - j / 9.5) * v);
  }
}

function moon(S, env) {                   // a sphere lit from wherever the sun is, shaded with a ramp of characters
  const { moon: mn, d } = env, rad = world.hero * LOOK.sun * LOOK.moon, ramp = '.:;=+*o0#%@@';
  const seen = mix(1, 0.8 * smooth(0.42, 0.6, mn.k), smooth(0.15, 0.7, d));   // at night always. By day only a moon at least half lit, and faintly: a thin crescent beside the sun is really there, but daylight drowns it out
  if (!mn.up || mn.elev < -0.12 || seen < 0.04 || env.veil < 0.12) return;
  const lx = Math.sin(TAU * mn.phase), lz = -Math.cos(TAU * mn.phase);
  for (let r = Math.floor(mn.y - rad * 2.8); r <= mn.y + rad * 2.8; r++) for (let c = Math.floor(mn.x - rad * 5.6); c <= mn.x + rad * 5.6; c++) {
    const dx = (c - mn.x) / 2, dy = r - mn.y, dist = Math.hypot(dx, dy);
    if (dist < rad) {
      const nz = Math.sqrt(1 - (dist / rad) ** 2);
      const raw = clamp(lx * dx / rad + lz * nz), lit = (raw > 0.03 ? 0.3 + 0.7 * Math.sqrt(raw) : 0) * (0.72 + 0.28 * vnoise(c / (4.5 * Z), r / (2.2 * Z), 9));
      if (lit > 0.03) {
        if (seen < 1 && h2(c, r, 19) > seen * 1.15) continue;
        const face = mix3([1, 0.95, 0.8], mul3(env.skyHor, 1.25), Math.max(d * 0.6, 1 - env.veil));
        S.put(r, c, ramp[Math.min(11, 4 + ((lit * 8) | 0))], face, TAG.LIGHT, mix(0.22 + 0.82 * lit, 0.85 + 0.2 * lit, d));
        S.back(r, c, mix3(mul3(face, 0.2 + 0.5 * lit), mix3(env.skyTop, [1, 1, 1], 0.45 + 0.3 * lit), d), 1 + mix(0.8, 0.42, d) * env.veil * seen);
      }
      else if (seen > 0.6) S.put(r, c, ' ', [0, 0, 0], TAG.LIGHT);
    } else if (dist < rad * 2.7 && h2(c, r, 12) < 0.42 * env.m * (1 - (dist - rad) / (1.7 * rad)) ** 2)
      S.put(r, c, h2(c, r, 13) < 0.6 ? '.' : ':', [0.8, 0.8, 0.86], TAG.LIGHT, 0.75 * (1 - (dist - rad) / (1.7 * rad)));
  }
}

function sun(S, env) {                    // a dense disc inside a thin halo; it reddens near the horizon
  const { sun: sn } = env, rad = world.hero * LOOK.sun;
  if (sn.elev < -0.1 || env.veil < 0.12) return;
  const tint = mix3(mix3([1, 0.5, 0.25], [1, 0.95, 0.66], smooth(0, 0.35, sn.elev)), mul3(env.skyHor, 1.3), (1 - env.veil) * 0.8);
  for (let r = Math.floor(sn.y - rad * 2.5); r <= sn.y + rad * 2.5; r++) for (let c = Math.floor(sn.x - rad * 5); c <= sn.x + rad * 5; c++) {
    const dx = (c - sn.x) / 2, dy = r - sn.y, dist = Math.hypot(dx, dy);
    if (dist < rad) { S.put(r, c, pick('@@#%@', h2(c, r, 15)), tint, TAG.LIGHT, 1.08 - 0.12 * (dist / rad)); S.back(r, c, mul3(tint, 0.92 - 0.16 * (dist / rad)), 1 + 0.92 * env.veil); }
    else if (dist < rad * 2.4 && h2(c, r, 16) < 0.5 * (1 - (dist - rad) / (1.4 * rad)) ** 2)
      S.put(r, c, h2(c, r, 17) < 0.5 ? '.' : h2(c, r, 18) < 0.5 ? ':' : '*', tint, TAG.LIGHT, 0.95 * (1 - (dist - rad) / (1.4 * rad)));
  }
}

function clouds(S, env) {                 // drifting noise above a threshold; more cover lowers the threshold. One pass per layer in LOOK.clouds
  const { cols: C, H0 } = world, overcast = smooth(0.5, 0.9, env.cover), edge = H0 * 0.09;
  if (env.cover < 0.03) return;
  for (const ly of LOOK.clouds) {
    const thr = 0.74 - env.cover * 0.36 + ly.less * (1 - overcast), drift = (0.03 * env.t + 0.08 * env.wt) * ly.speed;
    const bottom = H0 * (1 - mix(ly.from, 0.03, overcast)), top = H0 * (1 - mix(ly.to, 1, overcast));   // under a full overcast every layer fills the sky
    const fx = 0.042 / ly.size, fy = 0.2 * ly.flat / ly.size;
    for (let r = Math.max(1, Math.floor(top), S.r0); r < Math.min(H0 - 2, bottom, S.r0 + S.rows); r++) for (let c = S.c0; c < S.c0 + S.cols; c++) {
      const u = c / Z * fx + drift + r / Z * fy * 0.45, v = r / Z * fy + 7 - c / Z * fx * 0.14;       // the field is sheared, so its grid never lines up with the rows and columns
      const fine = 0.34 * vnoise(u * 2.6, v * 2.25, ly.seed + 1), n = 0.66 * vnoise(u, v, ly.seed) + fine;
      if (n <= thr - 0.03) continue;
      const puff = vnoise(u * 7, v * 5.5, ly.seed + 2), lump = clamp((puff - 0.3) / 0.45), full = n + 0.06 * (puff - 0.5);   // billows inside the cloud: bright heads, grey folds, and a lumpy edge
      if (full <= thr) continue;
      const band = clamp((bottom - r) / edge) * (top <= 0 ? 1 : clamp((r - top) / edge));     // a layer thins out toward the edges of its band
      const below = 0.66 * vnoise(u + fy * 0.45 / Z, v + fy / Z, ly.seed) + fine;                      // the same cloud one row down: where it runs out, this row is the shaded underside
      const j = S.at(r, c), near = ZOOM > 1.3 && j >= 0 && isLand(S.tag[j]) ? 1 - 0.85 * smooth(1.3, 2.2, ZOOM) : 1;   // closer in, the camera is past the cloud that lay in front of the peak
      const den = clamp((full - thr) / 0.2) * band * near, under = mix(0.78, 1, clamp((below - thr) / 0.1));
      if (den <= 0 || (den < 0.3 && h2(c, r, 23) > den * 3.3)) continue;
      const tone = mul3(env.cloud, mix(0.5, 0.92, env.d) * under * mix(0.72, 1.06, lump));
      const cover = () => {                  // a cloud over the sun or moon tints the disc; anywhere else it is its own soft shape
        if (S.bga[j] > 1) S.back(r, c, mix3([S.bgc[j * 3], S.bgc[j * 3 + 1], S.bgc[j * 3 + 2]], tone, clamp(den * 1.15)), S.bga[j]);
        else S.back(r, c, tone, den * mix(0.26, 0.5, env.d));
      };
      if (den > 0.3) {                       // a cloud must be denser than the weave of the sky around it, or it reads as a hole
        S.put(r, c, ' :=+#%@@'[1 + Math.min(6, ((0.4 * den + 0.6 * lump) * 6.99) | 0)], env.cloud, TAG.CLOUD, (0.75 + 0.25 * den) * under * mix(0.76, 1.08, lump));
        cover();
      }
    }
  }
}

function capCloud(S, env) {               // the smooth lens of cloud that forms over the summit in a strong wind. It holds its place while the air moves through it
  const top = world.summit; if (!top || env.cap < 0.03) return;
  const lenses = [[0, 0.6, 25, 2.7], [1.5, -3.1, 15, 1.9], [-1, -5.5, 8, 1.2]];      // a stack of three: each is its offset from the summit in columns and rows, then its half-width and half-height
  const breathe = 1 + 0.04 * Math.sin(env.t * 0.25), close = smooth(1.3, 2.2, ZOOM), fine = smooth(3, 6, ZOOM);
  for (const [ox, oy, hw, hh] of lenses) {
    const cx = top.c + ox * Z, cy = top.r + oy * Z, rx = hw * Z * breathe * (0.6 + 0.4 * env.cap), ry = hh * Z;
    for (let r = Math.floor(cy - ry); r <= cy + ry * 0.6; r++) for (let c = Math.floor(cx - rx); c <= cx + rx; c++) {
      const dx = (c - cx) / rx, dy = (r - cy) / (r < cy ? ry : ry * 0.6), q = dx * dx + dy * dy, j = S.at(r, c);   // flatter underneath than on top
      if (q >= 1 || j < 0) continue;
      const thin = (isLand(S.tag[j]) ? 1 - 0.85 * close : 1) * (1 - 0.7 * fine);     // closer in, the camera is inside the cap: it thins to a veil, and thins most in front of the peak
      const den = clamp((1 - q) * 2.4) * env.cap * thin, lift = clamp(0.5 - 0.5 * dy);
      if (den < 0.25 && h2(c, r, 151) > den * 4) continue;
      const tone = mul3(env.cloud, mix(0.5, 0.92, env.d) * mix(0.7, 1.05, lift));
      S.put(r, c, '~=-='[(r + Math.floor(c / (7 * Z))) % 4], env.cloud, TAG.CLOUD, (0.78 + 0.26 * lift) * (0.75 + 0.25 * den));   // long smooth strokes, not billows
      if (S.bga[j] > 1) S.back(r, c, mix3([S.bgc[j * 3], S.bgc[j * 3 + 1], S.bgc[j * 3 + 2]], tone, clamp(den * 1.15)), S.bga[j]);
      else S.back(r, c, tone, den * mix(0.3, 0.55, env.d));
    }
  }
}

function land(S, env, near) {             // light the land for this hour, season and weather: the far range first, the rest after the clouds
  const { cols: C, L, style } = world, { amb, key, snowCover } = env;
  const shade = (a, i, k, f) => [a[0] * (amb[0] * k + key[0] * f), a[1] * (amb[1] * k + key[1] * f), a[2] * (amb[2] * k + key[2] * f)];
  const close = smooth(1.3, 2.2, ZOOM), fine = smooth(3, 6, ZOOM);   // 0 from far off, 1 once the camera is close enough for the detail, and then for the finest of it
  const lean = world.axis === null ? 0 : clamp((env.keyX - world.axis) / (C * 0.2), -1, 1) * clamp(env.light * 2.5);   // which side of the great peak the light is on, and how strongly: -1 to 1
  for (let i = 0; i < L.n; i++) {
    let kind = L.kind[i]; if (!kind || (L.layer[i] >= world.far) !== near) continue;
    if (kind === K.BLOOM && !(env.spring + env.summer + env.autumn > 0.5 && snowCover < 0.3)) kind = K.NEAR;   // under snow a flower is just meadow
    const c = i % world.win.cols + world.win.c0, r = ((i / world.win.cols) | 0) + world.win.r0, u = L.hash[i] / 255, dn = L.den[i] / 255;
    const alb = [L.alb[i * 3], L.alb[i * 3 + 1], L.alb[i * 3 + 2]];
    const toward = L.face[i] === 0 ? 0.5 : L.face[i] * Math.sign(env.keyX - c) > 0 ? 1 : 0.1;
    let ch = L.ch[i], col, deep = null, leafBack = null, veil = 0, back = null;      // deep: how far a filler glyph sits below (+) or above (-) the tone of its mass
    const solid = world.shapes[L.layer[i]], tag = TAG.TIER + Math.min(L.layer[i], world.shapes.length);
    let mc = solid ? solid.col : null, meadow = 0;
    if (kind === K.FAR && style.ice) {         // the great peak. w is how lit a cell is, 0 to 1: its slope against the side the light is on, plus its place in the relief,
      const white = L.rel[i] < env.snow, fade = 0.5 + 0.5 * L.fade[i], turn = Math.sign(L.face[i]) || 1;   // which never goes away, so the peak keeps its shape with the light overhead or gone
      const w = clamp(0.5 + 0.75 * (L.face[i] / 100) * lean + 0.45 * (L.relief[i] / 255 - 0.5));
      if (fine > 0 && !white) { meadow = fine * (1 - smooth(0.24, 0.42, (world.H0 - r) / (world.H0 - world.summit.r))); if (meadow > 0) mc = mix3(mc, world.meadow, meadow); }
      ch = dn < 0.9 * (0.6 + 0.4 * fade) ? pick(style.ramps[white ? 0 : 1], u) : 32;
      if (ch === 32) {
        const run = (c * turn + r * 2) / Z + 5 * vnoise(c / (9 * Z), r / (6 * Z), 31), crease = !white && ((run % 5) + 5) % 5 < 1.2;
        deep = crease ? 0.3 : white ? -0.25 : 0.14; ch = crease ? (turn > 0 ? 92 : 47) : pick(white ? ".':," : '.:,;', u);
      }
      col = mul3(shade(white ? style.white : style.rock, i, white ? mix(0.66, 0.9, w) : mix(0.5, 0.72, w), white ? mix(0.06, 1, w) : mix(0.06, 0.4, w)), 0.72 + 0.28 * fade);
      if (white && w < 0.5) veil = 0.42 * smooth(0, 1, 1 - 2 * w);       // how much blue shade lies over this cell of ice
      if (close > 0 && white) {            // closer in, the ice shows its crevasses: thin curved cracks, lying in fields
        if (vnoise(c / (16 * Z), r / (9 * Z), 162) > 0.5 && fract((r / Z + 1.7 * vnoise(c / (6 * Z), r / (3 * Z), 161)) * 1.25) < 1.25 / Z && u < 0.4 + 0.6 * close) {
          ch = pick('~-~_', u); col = mul3(shade([0.5, 0.62, 0.86], i, 0.8, 0.2), 0.72 + 0.28 * fade);
        } else if (fine > 0) {             // and from a camp: wind-packed ripples in the snow, and hollows a shade bluer
          const rip = fract(r / (0.42 * Z) + 1.6 * vnoise(c / (1.1 * Z), r / (0.5 * Z), 181));
          if (rip < 0.14 * fine) { ch = pick('~-~-_', u); col = mul3(shade([0.62, 0.72, 0.92], i, 0.85, 0.3), 0.72 + 0.28 * fade); deep = null; }
          else if (vnoise(c / (0.5 * Z), r / (0.22 * Z), 183) > 0.68) back = [mix3(world.ice.col, [0.6, 0.7, 0.95], 0.22), 0.6 * fine];
        }
      } else if (meadow > 0.5) {           // low on the peak, close up: grass and heather, a flower here and there
        const bloom = env.spring + env.summer > 0.5 && env.snowCover < 0.3 && anchored(c, r, 44) < 0.014;
        ch = bloom ? 42 : pick(',"\'.v;,', u); deep = bloom ? null : 0.26 * (dn - 0.5);
        if (bloom) col = shade(u < 0.4 ? [0.7, 0.58, 1] : u < 0.7 ? [1, 0.5, 0.42] : [1, 0.9, 0.45], i, 0.95, 0.5);
        else if (vnoise(c / (0.5 * Z), r / (0.2 * Z), 185) > 0.7) back = [mix3(mc, [0, 0, 0], 0.14), 0.7 * fine];   // darker clumps of heather
      } else if (close > 0) {              // and the bare rock shows what it is made of: darker bands of crag and paler runs of scree, both lying down the fall line, and old snow in the gullies
        const along = (c * turn + 2 * r) / Z, across = (c * turn - 2 * r) / Z, below = L.rel[i] - env.snow;
        const grit = 0.1 * (u - 0.5) + (fine > 0 ? 0.36 * fine * (vnoise(c / (0.3 * Z), r / (0.16 * Z), 177) - 0.5) : 0);    // from a camp the bands break up into blocks and boulders
        const crag = vnoise(across / 1.3, along / 10, 171) + grit, scree = vnoise(across / 1.6 + 40, along / 15, 175) + grit;
        if (below < 0.14 && L.relief[i] < 120 && vnoise(across / 1.1 + 80, along / 7, 173) + grit > 0.6 + 2.5 * below) {
          back = [world.ice.col, 0.92 * close]; ch = pick(".:'.", u); col = mul3(world.ice.col, 0.84); deep = null;
        } else if (crag > 0.63) {
          back = [mix3(mc, [0, 0, 0], 0.16 + 0.5 * Math.min(0.2, crag - 0.63)), 0.7 * close]; ch = pick('#%&#@%', u); col = mix3(mc, w > 0.5 ? [1, 1, 1] : [0, 0, 0], 0.1); deep = null;
        } else if (scree > 0.66) {
          back = [mix3(mc, [1, 1, 1], 0.09), 0.7 * close]; ch = pick('.,:`.', u); col = mix3(mc, [1, 1, 1], 0.26); deep = null;
        } else if (fine > 0 && vnoise(c / (0.14 * Z), r / (0.075 * Z), 179) > 0.76) {      // loose stones lying on the open slope
          back = [mix3(mc, u < 0.5 ? [0, 0, 0] : [1, 1, 1], 0.14), 0.8 * fine]; ch = pick('o0O', u); col = mix3(mc, [0, 0, 0], 0.3); deep = null;
        }
      }
    } else if (kind === K.FAR) {
      const lit = toward > 0.5 && env.light > 0.05, white = L.rel[i] < env.snow, fade = 0.5 + 0.5 * L.fade[i];
      ch = dn < (lit ? 0.93 : 0.84) * (0.6 + 0.4 * fade) ? pick(style.ramps[(lit ? 0 : 2) + (white ? 0 : 1)], u) : 32;
      if (ch === 32) {          // creases that run down the slope, so a face reads as rock and not as a flat tone
        const run = (c * L.face[i] + r * 2) / Z + 5 * vnoise(c / (9 * Z), r / (6 * Z), 31), crease = !(style.ice && white) && ((run % 5) + 5) % 5 < 1.2;
        deep = crease ? 0.3 : white ? -0.25 : 0.14; ch = crease ? (L.face[i] > 0 ? 92 : 47) : pick(white ? ".':," : '.:,;', u);
      }
      col = mul3(shade(white ? style.white : style.rock, i, white ? (lit ? 0.9 : 0.66) : (lit ? 0.72 : 0.5), lit ? (white ? 1 : 0.4) : 0.06), 0.72 + 0.28 * fade);
    } else if (kind === K.BLOOM) {             // meadow flowers: purple spikes, red and yellow heads, a few white
      const id = L.rel[i];
      if (env.autumn > 0.5) { ch = id < 0.6 ? 34 : 42; col = shade(id < 0.5 ? [0.92, 0.26, 0.16] : id < 0.8 ? [0.96, 0.5, 0.16] : [0.95, 0.78, 0.25], i, 0.9, 0.45); }   // in autumn the low shrubs turn red and orange
      else { ch = id < 0.4 ? 33 : id < 0.9 ? 42 : 34; col = shade(id < 0.4 ? [0.66, 0.54, 1] : id < 0.65 ? [1, 0.42, 0.36] : id < 0.9 ? [1, 0.88, 0.4] : [1, 1, 1], i, 0.95, 0.5); }
    } else if (kind === K.BACK) {              // the farther range: the same rock and snow, seen through more air
      const lit = toward > 0.5 && env.light > 0.05, white = L.rel[i] < env.snow * 0.85;
      const run = (c * L.face[i] + r * 2) / Z + 5 * vnoise(c / (9 * Z), r / (6 * Z), 131), crease = !white && ((run % 6) + 6) % 6 < 1;
      ch = white ? (dn < 0.8 ? pick(lit ? '#%*#%' : '=+;=', u) : 46) : crease ? (L.face[i] > 0 ? 92 : 47) : dn < 0.4 ? pick('.:,', u) : 32;
      col = mix3(shade(white ? style.white : style.rock, i, lit ? 0.8 : 0.6, lit ? 0.5 : 0.05), env.skyHor, 0.45 * env.d);
      deep = white ? (lit ? -0.7 : -0.36) : crease ? 0.16 : lit ? -0.08 : 0.08;
    } else if (kind === K.MID || kind === K.NEAR) {
      const g = mix3(mix3(alb, [alb[0] * 1.5, alb[1] * 0.95, alb[2] * 0.6], env.autumn * 0.7), [0.86, 0.9, 1], snowCover * (kind === K.MID ? 0.75 : 0.9));
      ch = TEX[style.tex[kind === K.MID ? 'mid' : 'near']](c, r, u);
      col = mul3(shade(g, i, kind === K.MID ? 0.62 : 0.8, 0.3), ch === 94 || ch === 65 || ch === 126 ? 1.15 : 0.62 + 0.5 * dn);
      if (kind === K.NEAR && snowCover > 0.3 && dn < 0.3) col = shade([0.32, 0.38, 0.3], i, 0.8, 0.3);   // tufts of grass still stand out of the snow
    } else if (kind === K.PINE) {
      col = shade(snowCover > 0.3 && (L.rel[i] < 0.2 || (toward > 0.5 && u < snowCover)) ? [0.92, 0.95, 1] : alb, i, 0.8, toward * 0.8);
    } else if (kind === K.LEAF) {
      const id = L.rel[i], fall = id < 0.34 ? [0.95, 0.5, 0.15] : id < 0.67 ? [0.85, 0.25, 0.15] : [0.95, 0.75, 0.2];
      let leaf = mix3(mix3([0.16, 0.44, 0.22], [0.42, 0.7, 0.38], env.spring), fall, env.autumn);
      if (env.spring > 0.4 && dn > 0.86) { leaf = [1, 0.72, 0.82]; ch = 42; }
      if (env.winter > 0.5) { ch = pick('/\\|Y-\'/\\', u); leaf = mix3([0.46, 0.37, 0.3], [0.92, 0.95, 1], dn < snowCover * 0.8 ? 1 : 0); leafBack = [0.2, 0.17, 0.16]; }
      else leafBack = mul3(leaf, 0.62);
      const up = 0.74 + 0.42 * L.fade[i];                    // a crown is lighter on top and darker underneath
      leafBack = mul3(leafBack, up); col = mul3(shade(leaf, i, 0.85, toward * 0.7), up);
    } else {
      col = shade(snowCover > 0.3 && kind === K.EDGE && u < snowCover ? [0.9, 0.93, 1] : alb, i, 0.85, kind === K.EDGE ? toward : toward * 0.6);
    }
    const fogK = env.fog * HAZE[kind];
    if (ch <= 32) { ch = pick(':;:,', u); if (deep === null) deep = 0.16; }                  // every cell carries a character
    if (deep !== null) col = mc ? mix3(mc, deep < 0 ? [1, 1, 1] : [0, 0, 0], Math.abs(deep)) : mul3(col, 0.6);
    S.put(r, c, ch, mix3(col, env.skyHor, fogK), tag);
    if (L.bga[i] > 0) S.back(r, c, mix3(shade(leafBack || [L.bgalb[i * 3], L.bgalb[i * 3 + 1], L.bgalb[i * 3 + 2]], i, 0.2 + 0.62 * env.d, 0.22 * env.d), env.skyHor, fogK), L.bga[i]);
    else { const j = S.at(r, c); if (j >= 0) S.bga[j] = 0; }
    const shadow = veil > 0.03 ? [world.ice.col[0] * 0.7, world.ice.col[1] * 0.77, world.ice.col[2] * 0.93] : null;   // the side of the ice that faces away from the light
    if (back) S.back(r, c, mix3(shadow ? mix3(back[0], shadow, 0.55 * veil / 0.42) : back[0], env.skyHor, fogK), back[1]);   // detail in the shade keeps its shape and takes the shade's tint
    else if (shadow) S.back(r, c, shadow, fine > 0.5 ? Math.min(0.9, veil * 1.7) : 1 + veil);   // from far off the shade is soft; close up it is laid cell by cell, so it never smears over the detail beside it
  }
}

function water(F, env, r0, r1) {          // slow marks that drift, the sky upside down, and the path of light toward you
  const { cols: C, H0, hero, S } = world, t = env.t, zone = hero - H0, tick = Math.floor(t * 4);
  const lights = [[env.sun, smooth(-0.05, 0.12, env.sun.elev) * (1 - env.cover * 0.8) * env.veil, mix3([1, 0.6, 0.35], [1, 0.95, 0.8], env.d)], [env.moon, env.m, [1, 0.92, 0.72]]];
  for (let r = Math.max(r0, H0); r < r1; r++) {
    const d = r - H0, dn = Math.min(1, d / zone), sr = H0 - 1 - Math.floor(d / world.mirror.scale);
    const wob = Math.round(1.6 * Z * Math.sin(r * 1.3 / Z + t * 3.1) * (0.25 + dn)), p1 = anchored(0, r, 301) * TAU, p2 = anchored(0, r, 302) * TAU;
    for (let c = F.c0; c < F.c0 + F.cols; c++) {
      const j = sr >= 0 ? S.at(sr, clamp(c + wob, 0, C - 1)) : -1, mirrored = j >= 0 && isLand(S.tag[j]);
      const v = 0.5 + 0.5 * Math.sin(c / Z * (1.05 - 0.55 * dn) + p1 - 2.6 * t - 3 * env.wt) * Math.sin(c / Z * (0.31 - 0.12 * dn) + p2 + t * 1.3);
      const thr = 0.69 + 0.07 * dn + (mirrored ? 0.1 : 0);
      let ch = v > thr + 0.1 ? 126 : v > thr ? 45 : v > thr - 0.08 && anchored(c, r, 2) < 0.5 ? 46 : 0;
      let col = mul3(env.mark, (0.4 + 0.75 * v) * (1 - 0.45 * Math.min(1, d / (zone * 2.5))) * (mirrored ? 0.55 : 1));
      if (j >= 0 && S.ch[j] > 32 && anchored(c, r, 8) < 0.5 - 0.3 * dn) {          // bright things leave a trace
        const k = 0.55 - 0.25 * dn, m3 = Math.max(S.col[j * 3], S.col[j * 3 + 1], S.col[j * 3 + 2]);
        if (m3 > 0.42) { ch = anchored(c, r, 9) < 0.5 ? 45 : 61; col = [S.col[j * 3] * k, S.col[j * 3 + 1] * k, S.col[j * 3 + 2] * k]; }
      }
      for (const [body, power, tint] of lights) {
        if (power < 0.02) continue;
        const g = Math.exp(-(((c - body.x - wob * 1.5) / Math.min(C * 0.2, 1.4 * Z + d * 1.2)) ** 2)) * power * clamp(1.5 - d / (zone * 2.2));
        if (h2(c, r, 31 + tick) > 1 - 0.66 * g) { ch = h2(c, r, 5 + tick) > 0.45 ? 126 : h2(c, r, 6 + tick) > 0.5 ? 61 : 45; col = mul3(tint, 0.4 + 0.6 * h2(c, r, 77 + tick)); }
      }
      if (env.rain && h2(c, r, Math.floor(t * 9)) < env.rain * 0.035) { ch = h2(c, r, 4) < 0.5 ? 111 : 46; col = mul3(env.mark, 1.1); }
      if (!ch) {                           // every cell of water carries a mark, toned against the colour beneath it
        ch = v > 0.56 ? 126 : v > 0.4 ? 45 : 46;
        const deep = mix3(env.groundTop, env.groundBot, clamp(d / (60 * Z)));
        col = mix3(deep, v > 0.56 ? [1, 1, 1] : [0, 0, 0], v > 0.56 ? 0.1 + 0.16 * v : mirrored ? 0.3 : 0.16);
      }
      if (ch) F.put(r, c, ch, col, TAG.WATER);
    }
  }
}

function beachTone(env, wet) {             // pale dry stones below the grass, darker wet ones at the water; paler still under snow
  const k = (wet ? 0.62 : 1) * (0.18 + 0.57 * env.d), f = (wet ? 0.62 : 1) * (0.14 + 0.36 * env.d), alb = mix3([0.72, 0.7, 0.64], [0.9, 0.93, 1], env.snowCover * 0.55);
  return [alb[0] * (env.amb[0] * k + env.key[0] * f), alb[1] * (env.amb[1] * k + env.key[1] * f), alb[2] * (env.amb[2] * k + env.key[2] * f)];
}

function strand(F, env, r0, r1) {         // the shore in characters: the last of the grass, a strip of stones, a dark wet line at the water, a rock here and there
  const { cols: C, H0, beach, bank, shapes, tagShore: tag } = world, dry = beachTone(env, false), wet = beachTone(env, true), turf = shapes[shapes.length - 1].col;
  for (let r = Math.max(r0, H0); r < Math.min(r1, H0 + Math.ceil(world.beachMax) + 2); r++) for (let c = F.c0; c < F.c0 + F.cols; c++) {
    const k = r - H0, j = F.at(r, c), u = anchored(c, r, 97); if (j < 0) continue;
    if (k === Math.floor(beach[c]) && vnoise(c / (2.6 * Z), 5, 101) > 0.83) {                   // a few low, dark rocks sit on the waterline
      F.put(r, c, pick("'`.", u), mix3(dry, [1, 1, 1], 0.15), tag); F.back(r, c, mul3(dry, 0.36 + 0.1 * u), 1); continue;
    }
    if (k >= beach[c]) continue;
    F.bga[j] = 0;
    if (k + 0.5 < bank[c]) { F.put(r, c, TEX.grass(c, r, u), env.snowCover > 0.3 && u < 0.3 ? mix3(turf, [0.1, 0.16, 0.1], 0.55) : mix3(turf, [1, 1, 1], 0.1 + 0.2 * u), tag); continue; }
    if (k + 1 >= beach[c]) F.put(r, c, pick('_-_.', u), mul3(wet, 0.6), tag);
    else F.put(r, c, pick('.o:,.o\'', u), mix3(mix3(dry, wet, clamp((k - bank[c]) / (beach[c] - bank[c]))), u < 0.5 ? [1, 1, 1] : [0, 0, 0], 0.12 + 0.16 * anchored(c, r, 98)), tag);
  }
}

const BOAT = ['        *', '   o    |', ' __|\\___|___', ' \\#########/'];

function life(F, env, dt, pointer) {      // boats and lanterns, lilies, koi, ripples, reeds, gulls
  const { cols: C, H0, hero, rows } = world, t = env.t, night = 1 - env.d;
  const lit = (a, k = 0.8, f = 0.5) => [a[0] * (env.amb[0] * k + env.key[0] * f), a[1] * (env.amb[1] * k + env.key[1] * f), a[2] * (env.amb[2] * k + env.key[2] * f)];
  const marker = (row, col, seed) => {
    for (let dr = -3; dr <= 0; dr++) for (let dc = 0; dc < 14; dc++) { const j = F.at(row + dr, col + dc); if (j >= 0) F.ch[j] = 0; }
    const sprite = BOAT, flick = 0.82 + 0.18 * Math.sin(t * 7.9 + seed) * Math.sin(t * 3.1 + seed * 2);
    sprite.forEach((line, k) => [...line].forEach((g, dc) => {
      if (g === ' ') return;
      const r = row - sprite.length + 1 + k;
      if (g === '*') F.put(r, col + dc, night > 0.35 ? '*' : 'o', night > 0.35 ? [1, 0.7, 0.32] : lit([0.7, 0.66, 0.6]), TAG.LIFE, night > 0.35 ? flick : 1);
      else F.put(r, col + dc, g, mix3([0.62, 0.56, 0.5], [0.2, 0.12, 0.07], env.d), TAG.LIFE);
    }));
    if (night > 0.35) for (let dr = 1; dr < 5; dr++) for (let dc = -dr; dc <= dr; dc++)
      if (h2(dc, dr, seed + Math.floor(t * 3)) < 0.5 / dr + 0.12) F.put(row + dr, col + 8 + dc, h2(dc, dr, 91) < 0.5 ? '~' : '-', [1, 0.66, 0.3], TAG.LIFE, (0.85 - 0.15 * dr) * night);
  };

  for (const p of world.lilies) {
    const pad = mix3(mix3([0.2, 0.5, 0.26], [0.5, 0.4, 0.2], env.autumn), [0.5, 0.55, 0.6], env.winter);
    if (p.flower && env.winter < 0.5 && env.autumn < 0.5) F.put(p.r, p.c, '*', lit([1, 0.7, 0.85], 0.9, 0.4), TAG.LIFE);
    else F.put(p.r, p.c, p.ch, lit(pad), TAG.LIFE);
  }
  for (const q of world.lanterns) {       // paper lanterns that drift a little; lit only after dark
    const c0 = Math.round(q.c + 2 * Math.sin(t * 0.13 + q.ph)), glow = night > 0.35 ? 0.8 + 0.2 * Math.sin(t * 5 + q.ph * 3) : 0;
    F.put(q.r, c0 - 1, '(', lit([0.8, 0.7, 0.6]), TAG.LIFE); F.put(q.r, c0 + 1, ')', lit([0.8, 0.7, 0.6]), TAG.LIFE);
    F.put(q.r, c0, glow ? '*' : 'o', glow ? [1, 0.7, 0.32] : lit([0.9, 0.85, 0.75]), TAG.LIFE, glow || 1);
    if (glow) for (let dr = 1; dr < 4; dr++) if (h2(dr, q.ph, Math.floor(t * 3)) < 0.6) F.put(q.r + dr, c0 + Math.round((h2(dr, q.ph, 2 + Math.floor(t * 3)) - 0.5) * 2 * dr), '~', [1, 0.66, 0.3], TAG.LIFE, 0.7 - 0.15 * dr);
  }
  for (const k of world.koi) {            // koi wander, and turn toward food or the cursor
    const goal = world.food && t - world.food.t < 9 ? world.food : pointer && pointer.r > H0 + 2 ? pointer : null;
    let turn = (vnoise(t * 0.35, k.id * 7.3, 2) - 0.5) * 1.6;
    if (goal && Math.hypot((goal.c - k.x) / 2, goal.r - k.y) < 34 * Z && Math.hypot((goal.c - k.x) / 2, goal.r - k.y) > 1.5) {
      let da = Math.atan2((goal.r - k.y) * 2, goal.c - k.x) - k.a; da = Math.atan2(Math.sin(da), Math.cos(da)); turn += clamp(da, -1, 1) * 2.4;
    }
    if (k.x < 3) turn += Math.cos(k.a) < 0 ? 3 : 0; if (k.x > C - 9) turn += Math.cos(k.a) > 0 ? 3 : 0;
    if (k.y < hero - 6 && Math.sin(k.a) < 0) turn += 3 * Math.sign(Math.cos(k.a) || 1); if (k.y > rows - 5 && Math.sin(k.a) > 0) turn -= 3 * Math.sign(Math.cos(k.a) || 1);
    k.a += turn * dt; k.x += Math.cos(k.a) * k.sp * dt; k.y += Math.sin(k.a) * k.sp * 0.4 * dt;
    k.x = clamp(k.x, 0, C - 7); k.y = clamp(k.y, H0 + 3, rows - 2);
    const body = Math.cos(k.a) >= 0 ? "><(('>" : "<'))><";
    [...body].forEach((g, i) => F.put(k.y, k.x + i, g, mix3(lit((i + k.id) % 3 === 0 || k.white ? [1, 0.95, 0.9] : [1, 0.5, 0.16], 0.75, 0.3), env.groundBot, 0.25), TAG.LIFE));
  }
  world.ripples = world.ripples.filter((p) => t - p.t < p.life);
  for (const p of world.ripples) for (let ring = 0; ring < (p.life > 2 ? 2 : 1); ring++) {
    const age = t - p.t - ring * 0.45, R = age * 7 * Z; if (age <= 0) continue;
    for (let a = 0, n = Math.max(10, R * 5); a < n; a++) {
      const ca = Math.cos(a / n * TAU), sa = Math.sin(a / n * TAU);
      F.put(p.r + R * 0.3 * sa, p.c + R * ca, Math.abs(ca) > 0.85 ? (ca > 0 ? ')' : '(') : '~', mul3(env.mark, 1.3), TAG.LIFE, clamp(1.2 - age / p.life));
    }
  }
  for (const q of world.reeds) {          // reeds on the near bank, leaning with the wind
    const lean = (1.6 * Math.sin(0.7 * t + env.wt + q.ph) + 2.5 * env.wind) * q.amp * Z; let prev = q.c;
    for (let k = 0; k < q.h; k++) {
      const cc = Math.round(q.c + lean * (k / q.h) ** 2);
      F.put(rows - 1 - k, cc, k === q.h - 1 ? 'i' : cc === prev ? '|' : cc > prev ? '/' : '\\', lit(mix3([0.2, 0.5, 0.3], [0.7, 0.62, 0.36], env.autumn + env.winter)), TAG.LIFE, 0.6 + 0.4 * k / q.h);
      prev = cc;
    }
  }
  if (env.d > 0.4 && !env.rain && !env.snowing) for (let i = 0; i < 6; i++) {   // a few birds by day
    const bc = (t * (1.6 + i * 0.3) * Z + i * 31 * Z + 9 * Math.sin(i * 5)) % (C + 12) - 6, br = 5 + (i * 3.7) % (H0 * 0.42) + Math.sin(t * 0.5 + i) * 1.2, up = Math.sin(t * 5 + i * 2) > 0;
    F.put(br, bc, up ? 'v' : '-', [0.1, 0.12, 0.18], TAG.LIFE); F.put(br, bc + 1, up ? ' ' : 'v', [0.1, 0.12, 0.18], TAG.LIFE); F.put(br, bc + 2, up ? 'v' : '-', [0.1, 0.12, 0.18], TAG.LIFE);
  }
}

function mist(F, env, r0, r1) {           // morning mist: a low band lying on the water around sunrise, drifting and thinning until it burns off
  if (env.mist < 0.03) return;
  const { cols: C, H0, beach } = world, t = env.t, deep = 9 * Z, tone = mix3(mul3(env.cloud, mix(0.55, 0.95, env.d)), env.skyHor, 0.35);
  for (let r = Math.max(r0, H0); r < Math.min(r1, H0 + Math.ceil(world.beachMax + deep)); r++) for (let c = F.c0; c < F.c0 + F.cols; c++) {
    const k = r - H0 - beach[c] + 1;                                                     // rows below this column's waterline
    if (k < 0 || k > deep) continue;
    const n = 0.7 * vnoise(c / (26 * Z) + t * 0.012, r / (2.4 * Z), 140) + 0.3 * vnoise(c / (8 * Z) - t * 0.03, r / (1.3 * Z), 141);
    const a = env.mist * smooth(0.34, 0.7, n) * clamp(k / (1.2 * Z)) * (1 - smooth(0.35, 1, k / deep));
    if (a < 0.06) continue;
    F.back(r, c, tone, 1 + 0.62 * a);
    if (a > 0.3 && h2(c, r, 142) < a) F.put(r, c, pick('~-~.', h2(c, r, 143)), mix3(tone, [1, 1, 1], 0.25), TAG.WX);
  }
}

function weather(F, env, r0, r1) {        // rain, snow, mist and lightning, in front of everything
  const { cols: C, H0 } = world, t = env.t, span = r1 - r0 + 6, slant = env.wind * 1.4;
  if (env.fog > 0.05) for (let r = Math.max(r0, H0 - 9); r < Math.min(r1, H0 + 7); r++) for (let c = F.c0; c < F.c0 + F.cols; c++)
    if (vnoise(c * 0.045 - 0.03 * (t + env.wt), r * 0.55, 3) > 0.66 - env.fog * 0.22 && h2(c, r, 44) < 0.7)
      F.put(r, c, pick('-.~:-', h2(c, r, 45)), mul3(env.skyHor, 1.2), TAG.WX);
  for (let i = 0, n = env.rain * C * span * 0.03; i < n; i++) {
    const y = (h2(i, 3) * span + t * (22 + 10 * h2(i, 2))) % span, c = Math.floor(h2(i, 1) * (C + span * slant) - y * slant), r = r0 + Math.floor(y) - 3;
    const g = slant > 0.5 ? '/' : '|', col = mix3([0.45, 0.55, 0.75], [0.85, 0.9, 1], env.d);
    F.put(r, c, g, col, TAG.WX, 0.75); F.put(r - 1, c + Math.round(slant), g, col, TAG.WX, 0.45);
  }
  for (let i = 0, n = env.snowing * C * span * 0.028; i < n; i++) {
    const y = (h2(i, 3) * span + t * (2.2 + 1.8 * h2(i, 2))) % span;
    F.put(r0 + Math.floor(y) - 3, Math.floor(h2(i, 1) * (C + 20) - 10 + Math.sin(t * 0.8 + i) * 1.5 - y * env.wind * 0.8), pick("*.+\u00b7*.'", h2(i, 4)), mix3([0.7, 0.76, 0.9], [1, 1, 1], env.d), TAG.WX, 0.7 + 0.3 * h2(i, 5));
  }
  if (world.bolt && env.flash > 0.05) {
    let c = world.bolt.c;
    for (let r = 2; r < H0 - 1; r++) { const s = h2(r, world.bolt.id, 6) < 0.33 ? -1 : h2(r, world.bolt.id, 7) < 0.5 ? 1 : 0; F.put(r, c, s < 0 ? '/' : s > 0 ? '\\' : '|', [0.95, 0.95, 1], TAG.WX); c += s; }
  }
}

/* ---------- putting a frame on the canvas ---------- */

const INK = new Array(32768);
const GLYPH = []; for (let i = 0; i < 256; i++) GLYPH[i] = String.fromCharCode(i);

function compose(env) {                   // sky and land for this instant, kept so the water can mirror them
  const S = world.S; S.clear();
  tones(env);
  field(S, env);
  stars(S, env); moon(S, env); sun(S, env);          // furthest back, after the sky itself
  land(S, env, false);                               // the far range hides whatever is behind it
  clouds(S, env);                                    // clouds pass in front of the far range
  capCloud(S, env);
  if (world.overlay) world.overlay.path(S, env);     // a route drawn on the peak (see trail.js): over the cloud so it always reads, under the nearer hills so it comes out of the trees
  land(S, env, true);                                // hills, trees and buildings stand in front of the clouds
}

function flushBack(ctx, F, reveal, a, b) {   // the blocks of colour behind the characters, for rows a to b of a block of cells (so a full drawing can be spread over several frames)
  const { cols: C, r0, c0 } = F;
  for (let r = a; r < b; r++) for (let c = 0; c < C; c++) {
    const i = r * C + c, raw = F.bga[i]; if (raw <= 0) continue;
    const soft = raw > 1 || F.tag[i] === TAG.CLOUD, al = raw > 1 ? raw - 1 : raw;
    const p = reveal[F.tag[i] || TAG.LAND]; if (p < 1 && h2(c + c0, r + r0, 90) >= p) continue;
    ctx.fillStyle = css([F.bgc[i * 3], F.bgc[i * 3 + 1], F.bgc[i * 3 + 2]], al);
    if (soft) { ctx.beginPath(); ctx.ellipse((c + c0 + 0.5) * CW, (r + r0 + 0.5) * CH, CW * 1.25, CH * 0.8, 0, 0, TAU); ctx.fill(); }   // clouds are soft, everything else is square
    else ctx.fillRect((c + c0) * CW, (r + r0) * CH, CW, CH);
  }
}
function flushText(ctx, F, reveal, a, b) {   // the characters themselves, for rows a to b
  const { cols: C, r0, c0 } = F; let last = -1;
  for (let r = a; r < b; r++) for (let c = 0; c < C; c++) {
    const i = r * C + c, ch = F.ch[i]; if (ch <= 32) continue;
    const p = reveal[F.tag[i]]; if (p < 1 && h2(c + c0, r + r0, 90 + F.tag[i]) >= p) continue;
    const key = (Math.min(31, (clamp(F.col[i * 3]) * 31.99) | 0) << 10) | (Math.min(31, (clamp(F.col[i * 3 + 1]) * 31.99) | 0) << 5) | Math.min(31, (clamp(F.col[i * 3 + 2]) * 31.99) | 0);
    if (key !== last) { ctx.fillStyle = INK[key] || (INK[key] = `rgb(${((key >> 10) * 8.226) | 0},${(((key >> 5) & 31) * 8.226) | 0},${((key & 31) * 8.226) | 0})`); last = key; }
    ctx.fillText(GLYPH[ch], (c + c0) * CW, (r + r0) * CH + CH * 0.75);
  }
}
