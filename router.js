/* Neural Gateway, running on this page.
   The math is the router's own (app/core/scoring.py and router.py):
   1. drop every model that another one matches or beats on all five measures
      (Pareto, with a margin of 0.02, and 0.003 on cost)
   2. put seven factors on a scale from 0 to 1 across the models that are left,
      and add them into one utility; the highest one is picked
   3. repeat the choice 1,500 times with quality drawn from each model's Beta
      distribution (Thompson sampling), to see how often the pick holds up;
      under 55% it asks for a person
   The six models and their numbers are examples.
   What you see is that math: each hill is what past results say about one model
   (a Beta distribution), and each grain of light is one of the 1,500 draws. It
   lands on the model that won it, at the point of the hill that was drawn. */
(() => {
"use strict";
const $ = id => document.getElementById(id);
const still = Flow.still;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;

/* ─── THE MATH ─────────────────────────────────────────────── */
const WEIGHTS = {
  quality:  { quality: .36, spread: .16, cost: .10, speed: .08, reliability: .14, safety: .10, health: .06 },   /* quality_first */
  balanced: { quality: .30, spread: .10, cost: .30, speed: .10, reliability: .10, safety: .05, health: .05 },   /* balanced */
  budget:   { quality: .30, spread: .05, cost: .45, speed: .10, reliability: .05, safety: .03, health: .02 },   /* budget_first */
  latency:  { quality: .20, spread: .10, cost: .10, speed: .30, reliability: .10, safety: .08, health: .12 }    /* latency_first */
};
const MODELS = [
  { name: "Large",     note: "the best, and costly",        quality: .88, cost: .87, speed: .32, reliability: .95, safety: .96, health: .87 },
  { name: "Old large", note: "last year's best",            quality: .82, cost: .99, speed: .23, reliability: .93, safety: .84, health: .76 },
  { name: "Medium",    note: "nearly as good, much cheaper", quality: .86, cost: .49, speed: .64, reliability: .93, safety: .82, health: .89 },
  { name: "Fast",      note: "the quickest to answer",      quality: .78, cost: .38, speed: .84, reliability: .93, safety: .76, health: .93 },
  { name: "Small",     note: "decent and very cheap",       quality: .72, cost: .06, speed: .73, reliability: .92, safety: .74, health: .90 },
  { name: "Tiny",      note: "the cheapest",                quality: .66, cost: .03, speed: .78, reliability: .89, safety: .61, health: .89 }
];
/* outcomes only move part of a quality score, so its doubt is that part of theirs:
   0.76 squared, times 0.13 squared (the model overall) plus 0.24 squared (this kind of task) */
const BELIEF_SHARE = 0.76 ** 2 * (0.13 ** 2 + 0.24 ** 2);
const DRAWS = 1500, SURE = 0.55, LANES = MODELS.length;
/* a share in whole percent, never rounded up to the line that it stays under */
const percent = p => p < SURE ? Math.min(Math.round(100 * p), 100 * SURE - 1 | 0) : Math.round(100 * p);

const normal = () => { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); };
const gamma = k => {
  if (k < 1) return gamma(k + 1) * Math.pow(Math.random(), 1 / k);
  const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const x = normal(), v = (1 + c * x) ** 3;
    if (v > 0 && Math.log(1 - Math.random()) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
  }
};
const beta = (a, b) => { const x = gamma(a); return x / (x + gamma(b)); };

function score(profile, n) {
  const w = WEIGHTS[profile];
  const all = MODELS.map(m => ({ ...m, spread: Math.sqrt(m.quality * (1 - m.quality) / (n + 1)) }));
  const eps = [.02, .003, .02, .02, .02], axes = all.map(m => [m.quality, -m.cost, m.speed, m.reliability, m.health]);
  all.forEach((m, j) => {
    const by = axes.findIndex((v, i) => i !== j && v.every((x, k) => x - axes[j][k] >= -eps[k]) && v.some((x, k) => x - axes[j][k] > eps[k]));
    m.out = by >= 0; m.by = m.out ? all[by].name : "";
  });
  /* 0 to 1 across the models that are left; a gap under 0.05 (0.01 for cost) is not stretched */
  const scaled = key => {
    const v = all.filter(m => !m.out).map(m => m[key]), lo = Math.min(...v), span = Math.max(Math.max(...v) - lo, key === "cost" ? .01 : .05);
    return Object.assign(m => clamp((m[key] - lo) / span), { span });
  };
  const s = Object.fromEntries(Object.keys(w).map(k => [k, scaled(k)]));
  all.forEach(m => {
    m.span = s.quality.span;
    m.utility = w.quality * s.quality(m) - w.spread * s.spread(m) - w.cost * s.cost(m) + w.speed * s.speed(m)
      + w.reliability * s.reliability(m) + w.safety * s.safety(m) + w.health * s.health(m);
  });
  return all;
}

/* who wins each draw, and the quality that was drawn for the winner */
function simulate(models, profile, n, times = DRAWS) {
  const w = WEIGHTS[profile], jitter = () => clamp(0.01 * normal(), -0.2, 0.2), draws = [];
  for (let i = 0; i < times; i++) {
    let top = -Infinity, lane = 0, at = 0;
    models.forEach((m, k) => {
      if (m.out) return;
      const k2 = (n + 1) / BELIEF_SHARE - 1, q = beta(m.quality * k2, (1 - m.quality) * k2);
      const u = m.utility + w.quality * (q - m.quality) / m.span - w.cost * jitter() + w.reliability * jitter() + w.health * jitter();
      if (u > top) { top = u; lane = k; at = q; }
    });
    draws.push([lane, at]);
  }
  return draws;
}
if (typeof module !== "undefined") { module.exports = { score, simulate, MODELS, WEIGHTS }; return; }

/* ─── THE TERRAIN ──────────────────────────────────────────────
   x runs over quality, 0.35 to 1. Each model has its own lane from
   back to front. The same few lines place the labels and the metal. */
const stage = $("arena"), tags = $("arena-tags"); let canvas = $("arena-view");
/* on a phone: 60 frames a second while the lights fall, 30 once they have landed */
const lite = matchMedia("(max-width: 800px), (hover: none) and (pointer: coarse)").matches;
if (!stage) return;
const LOW = 0.35, D = 1.12, SIDE = 1, laneZ = i => ((i + 0.5) / LANES * 2 - 1) * D;
const toX = q => (Math.max(q, LOW) - LOW) / (1 - LOW) * 2 - 1;
const lgamma = z => { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let x = z, t = z + 5.5, s = 1.000000000190015; t -= (z + 0.5) * Math.log(t); for (const k of c) s += k / ++x; return -t + Math.log(2.5066282746310005 * s / z); };
/* a - 1, b - 1, log of the peak, and the height: the square root of the true peak density */
const hill = (q, n) => {
  const a = q * n, b = (1 - q) * n, x = clamp((a - 1) / Math.max(a + b - 2, 1e-6), 0.02, 0.9995), top = (a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x);
  return [a - 1, b - 1, top, 0.185 * Math.sqrt(Math.exp(top + lgamma(a + b) - lgamma(a) - lgamma(b)))];
};
/* A draw moves a score only a little, because past results are just one part of it. The light shows
   where on the hill that draw came from: the point with the same share of the hill to its left. */
const source = (m, n) => {
  const L = hill(m.quality, n), cells = 240, at = k => LOW + (0.9995 - LOW) * k / cells, sum = [0];
  for (let k = 0; k < cells; k++) { const q = at(k + 0.5); sum.push(sum[k] + Math.exp(L[0] * Math.log(q) + L[1] * Math.log(1 - q) - L[2])); }
  const sd = Math.sqrt(BELIEF_SHARE * m.quality * (1 - m.quality) / (n + 1));
  return drawn => {
    const z = (drawn - m.quality) / sd, part = sum[cells] / (1 + Math.exp(-0.07056 * z * z * z - 1.5976 * z)), k = clamp(sum.findIndex(v => v >= part), 1, cells);
    return at(k - 1 + (part - sum[k - 1]) / (sum[k] - sum[k - 1] || 1));
  };
};
const rise = (L, x) => { const q = Math.min(LOW + (1 - LOW) * (x + 1) / 2, 0.9995); return L[3] * Math.exp(L[0] * Math.log(q) + L[1] * Math.log(1 - q) - L[2]); };

const cam = { yaw: 0, pitch: 0.7, dist: 5.2, F: 600, x: 0, y: 0, W: 0, H: 0 };
const project = (x, y, z) => {
  const c = Math.cos(cam.yaw), s = Math.sin(cam.yaw), C = Math.cos(cam.pitch), S = Math.sin(cam.pitch);
  const x1 = x * c + z * s, z1 = z * c - x * s, y2 = y * C - z1 * S, w = cam.dist - (y * S + z1 * C);
  return [cam.x + cam.F * x1 / w, cam.y - cam.F * y2 / w, w];
};
const beside = matchMedia("(min-width: 1021px)"); /* the controls lie over the left of the stage */
function frame() {
  const W = cam.W = canvas.clientWidth, H = cam.H = canvas.clientHeight, wide = cam.wide = beside.matches;
  cam.base = wide ? 0.5 : 0.7;
  const S = Math.sin(cam.base), C = Math.cos(cam.base), front = cam.dist - D * C;
  const side = wide ? 400 : 0, room = W - side;
  cam.F = Math.min((room - (wide ? 150 : 82)) / 2 * front, H * (wide ? 0.8 : 0.84) / ((D * S * 2 + 0.95 * C) / cam.dist * 1.02));
  cam.x = side + room / 2 - (wide ? 6 : 20);
  cam.y = H * (wide ? 0.6 : 0.56);
}

/* ─── WHAT IS ON SCREEN, EASED ─────────────────────────────── */
let profile = "balanced", models = [], draws = [], best = 0;
const now = { n: 40, alive: MODELS.map(() => 1), glow: MODELS.map(() => 0), share: MODELS.map(() => 0), lift: 0 };
const want = { n: 40, alive: MODELS.map(() => 1), glow: MODELS.map(() => 0) };
let hills = MODELS.map(m => hill(m.quality, 40)), clock = 0, began = -99, landed = 0, wins = MODELS.map(() => 0), settled = true;
const RAIN = 0.75, FALL = 0.55, LENGTH = 2.5;
const shape = () => { hills = MODELS.map((m, i) => { const L = hill(m.quality, now.n); L[3] = Math.max(L[3] * now.lift * mix(0.0, 1 + 0.12 * now.glow[i], now.alive[i]), 0); return L; }); };

/* ─── POLISHED METAL (WebGL2) ──────────────────────────────── */
const SHARED = `#version 300 es
precision highp float;
uniform vec4 uL[6]; uniform vec2 uS[6]; uniform vec4 uCam; uniform vec4 uView; uniform float uTime;
const float D = ${D.toFixed(3)}; const vec3 INK = vec3(.93, .96, 1.);
float hill(int i, float x) { float q = min(.35 + .325 * (x + 1.), .9995); vec4 l = uL[i]; return l.w * exp(l.x * log(q) + l.y * log(1. - q) - l.z); }
float fin(float v) { v = clamp(v, -1., 1.); return pow(max(cos(v * 1.5708), 0.), 1.9); }
float ground(vec2 p) {
  float f = (p.y / D + 1.) * 3. - .5, h = 0.; int i = int(floor(f));
  for (int k = i; k <= i + 1; k++) if (k >= 0 && k < 6) { float v = (f - float(k)) * 2.; h += hill(k, p.x) * fin(v) - .05 * (1. - uS[k].x) * fin(v); }
  return h;
}
vec3 turn(vec3 p) {
  float c = cos(uCam.x), s = sin(uCam.x), C = cos(uCam.y), S = sin(uCam.y);
  vec3 q = vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
  return vec3(q.x, q.y * C - q.z * S, q.y * S + q.z * C);
}
/* uCam: yaw, pitch, distance, focal length. uView: centre, size */
vec4 lens(vec3 q) {
  float w = uCam.z - q.z; vec2 px = uView.xy + uCam.w * vec2(q.x, -q.y) / w;
  return vec4((px / uView.zw * vec2(2., -2.) + vec2(-1., 1.)) * w, 1.6 * w - 5.4, w);
}
float studio(vec3 r) {
  float box = smoothstep(.6, .76, r.y) * smoothstep(.99, .86, r.y) * smoothstep(.62, .2, abs(r.x + .1)) * 1.1;
  float bar = smoothstep(.055, .012, abs(r.y - .42 - .14 * r.x)) * smoothstep(1., .5, abs(r.x)) * .95;
  float left = smoothstep(.13, .03, abs(r.x + .72 - .2 * r.y)) * smoothstep(-.5, .1, r.y) * 1.15;
  float right = smoothstep(.2, .05, abs(r.x - .64)) * smoothstep(-.2, .2, r.y) * smoothstep(.85, .4, r.y) * .7;
  return .014 + .09 * smoothstep(-.3, 1., r.y) * (1. - .5 * abs(r.x)) + box + bar + left + right;
}
`;
const SHEET_VS = SHARED + `
in vec4 a; out vec3 vN, vP, vO; out float vF, vWall;
void main() {
  vec2 p = a.xy; float e = .006, h = ground(p);
  vec3 n = normalize(vec3(ground(p - vec2(e, 0.)) - ground(p + vec2(e, 0.)), 2. * e, ground(p - vec2(0., e)) - ground(p + vec2(0., e))));
  if (a.w > .5) n = a.w < 1.5 ? vec3(0., 0., 1.) : a.w < 2.5 ? vec3(1., 0., 0.) : vec3(-1., 0., 0.);
  vec3 o = vec3(p.x, h - a.z * (h + .2), p.y); vec3 q = turn(o);
  vO = o; vN = turn(n); vP = q; vF = (p.y / D + 1.) * 3. - .5; vWall = a.w > .5 ? 1. - a.z : -1.;
  gl_Position = lens(q);
}`;
const SHEET_FS = SHARED + `
in vec3 vN, vP, vO; in float vF, vWall; uniform float uSweep, uQ; uniform vec2 uLook; out vec4 o;
float rule(float x, float w) { return (1. - smoothstep(.4, 1.5, abs(fract(x + .5) - .5) / w)) * smoothstep(.5, .12, w * uQ) * uQ; }
void main() {
  vec3 v = normalize(vec3(0., 0., uCam.z) - vP), n = normalize(vN); vec3 r = reflect(-v, n);
  r.xz = mat2(cos(uLook.x), -sin(uLook.x), sin(uLook.x), cos(uLook.x)) * r.xz; r.y += uLook.y;
  int k = int(clamp(floor(vF + .5), 0., 5.)); float lane = abs(fract(vF + .5) - .5), glow = uS[k].y, alive = uS[k].x;
  float fres = pow(1. - max(dot(n, v), 0.), 4.);
  if (vWall > -.5) {
    float c = .035 + .3 * pow(vWall, 5.) + .16 * studio(normalize(r + vP * vec3(.5, .2, .2))) * vWall;
    c += glow * .4 * vWall * vWall * smoothstep(.0, .06, vO.y + .2);
    o = vec4(INK * c, 1.); return;
  }
  float steep = smoothstep(.0, .5, 1. - abs(n.y * cos(uCam.y) + n.z * sin(uCam.y)));
  float c = studio(normalize(r + vP * vec3(.34, .2, .16))) * (.8 + .5 * fres) + .16 * fres;
  /* two strip lights stand beside the block, so the slopes facing you carry long highlights */
  c += steep * (.95 * smoothstep(.16, .02, abs(r.x + .52 - .1 * r.y)) * smoothstep(-.95, -.1, r.y) + .5 * smoothstep(.1, .01, abs(r.x - .6 + .1 * r.y)) + .13 * smoothstep(-1., .4, r.y) + .1 * pow(max(dot(n, normalize(vec3(-.5, .5, .7))), 0.), 2.));
  c = 1. - exp(-c * 1.35);
  c *= mix(.3, .86, steep) + .16 * glow;
  /* engraved: a ruler for quality, and the height as contour lines */
  float x = (vO.x + 1.) * 6.5, w = fwidth(x); float lines = .3 * rule(x, w) + .3 * rule(x * .5 + .25, w * .5);
  float hy = vO.y * 26., wh = max(fwidth(hy), .001); float level = rule(hy, wh) * smoothstep(.02, .06, vO.y);
  c = mix(c, c * .4 + .16, clamp(lines, 0., 1.) * .8);
  c += level * (.16 + .62 * glow);
  /* the crest of each hill carries a line of light; the winner's is a filament */
  float cw = max(fwidth(vF), .001), crest = uQ * (1. - smoothstep(.6, 2.2, lane / cw));
  float pulse = .8 + .2 * sin(uTime * 2.6 - vO.x * 7.);
  c += crest * smoothstep(-.02, .1, vO.y) * mix(.3, 1.5 * pulse, glow) * alive;
  c += glow * (.05 + .62 * smoothstep(.0, .8, vO.y)) * pulse;
  /* a model that is out: its lane goes dark and is hatched */
  float hatch = rule((vO.x * 9. + vO.z * 9.), fwidth(vO.x * 9. + vO.z * 9.));
  c = mix(c * .22 + hatch * .13 * smoothstep(.5, .3, lane), c, alive);
  float d = (vO.x - uSweep) * 7.; c += exp(-d * d) * .75 + exp(-d * d * 30.) * .8;
  o = vec4(INK * min(c, 1.35), 1.);
}`;
const GRAIN_VS = SHARED + `
in vec4 a; uniform float uDpr, uSince; out float vFall, vLit;
void main() {
  /* a: x, lane, a random number, the moment it starts to fall */
  float age = uSince - a.w;
  /* once it has settled, a few draws keep falling */
  if (a.z < .05 && age > 3.) age = mod(age + a.z * 160., 5.);
  float t = clamp(age / ${FALL.toFixed(2)}, 0., 1.), z = ((a.y + .5) / 3. - 1.) * D + (fract(a.z * 7.13) - .5) * .13;
  float floor_ = ground(vec2(a.x, z)) + .012, y = mix(1.5 + .5 * a.z, floor_, t * t);
  vec4 p = lens(turn(vec3(a.x, y, z))); vFall = 1. - step(1., t);
  float hit = exp(-max(age - ${FALL.toFixed(2)}, 0.) * 6.) * step(1., t);
  vLit = age < 0. ? 0. : mix(.7 * smoothstep(0., .3, t), .2 + .3 * pow(.5 + .5 * sin(uTime * 2.4 + a.z * 90.), 6.) + .55 * hit, step(1., t));
  gl_Position = age < 0. ? vec4(2., 2., 2., 1.) : p;
  gl_PointSize = uDpr * mix(1.9 + 5. * hit, 24., vFall) * uCam.w / 620. * (uCam.w > 1000. ? .72 : 1.);
}`;
const GRAIN_FS = SHARED + `
in float vFall, vLit; out vec4 o;
void main() {
  vec2 q = gl_PointCoord * 2. - 1.;
  float dot_ = 1. - smoothstep(.2, 1., length(q)), trail = (1. - smoothstep(.02, .13, abs(q.x))) * smoothstep(-1., .9, q.y) * step(q.y, .92);
  o = vec4(INK * mix(dot_, trail, vFall) * vLit, 0.);
}`;

function metal() {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "high-performance" });
  if (!gl) return null;
  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    }
    gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const at = {}; return { p, u: name => at[name] ||= gl.getUniformLocation(p, name) };
  };
  const sheet = program(SHEET_VS, SHEET_FS), grain = program(GRAIN_VS, GRAIN_FS);
  /* the surface, then walls along the front and both sides */
  const nx = lite ? 180 : 320, nz = LANES * (lite ? 16 : 26), pts = [], tri = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) pts.push(i / nx * 2 - 1, (j / nz * 2 - 1) * D, 0, 0);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = j * (nx + 1) + i; tri.push(q, q + 1, q + nx + 1, q + 1, q + nx + 2, q + nx + 1); }
  const wall = (count, at, side) => { for (let i = 0; i <= count; i++) { const [x, z] = at(i / count); pts.push(x, z, 0, side, x, z, 1, side); if (i < count) { const q = pts.length / 4 - 2; tri.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } };
  wall(nx, t => [t * 2 - 1, D], 1); wall(nz, t => [1, (t * 2 - 1) * D], 2); wall(nz, t => [-1, (t * 2 - 1) * D], 3);
  const buf = (kind, data) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, gl.STATIC_DRAW); return b; };
  const mesh = buf(gl.ARRAY_BUFFER, new Float32Array(pts)), index = buf(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(tri)), rain = gl.createBuffer();
  let count = 0, dpr = 1, q = 1;
  const common = P => {
    gl.useProgram(P.p); gl.uniform4fv(P.u("uL[0]"), new Float32Array(hills.flat())); gl.uniform2fv(P.u("uS[0]"), new Float32Array(now.alive.flatMap((a, i) => [a, now.glow[i]])));
    gl.uniform4f(P.u("uCam"), cam.yaw, cam.pitch, cam.dist, cam.F); gl.uniform4f(P.u("uView"), cam.x, cam.y, cam.W, cam.H); gl.uniform1f(P.u("uTime"), clock);
  };
  return {
    kind: "gl",
    size(cap) { dpr = Math.min(devicePixelRatio || 1, cap); canvas.width = Math.round(cam.W * dpr); canvas.height = Math.round(cam.H * dpr); },
    rain(data) { count = data.length / 4; gl.bindBuffer(gl.ARRAY_BUFFER, rain); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); },
    draw(since) {
      /* on a graphics card that can't keep up with a scroll, it draws as small as the scene behind it (field.js) */
      const w = Math.round(canvas.width * Flow.scale), h = Math.round(canvas.height * Flow.scale);
      if (w / canvas.width !== q) { q = w / canvas.width; canvas.style.transformOrigin = "0 0"; canvas.style.transform = q === 1 ? "" : `scale(${1 / q}, ${canvas.height / h})`; }
      gl.viewport(0, canvas.height - h, w, h); gl.clearColor(0, 0, 0, 0); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      gl.enableVertexAttribArray(0);
      common(sheet); gl.uniform1f(sheet.u("uQ"), q); gl.uniform1f(sheet.u("uSweep"), since < 1.1 ? mix(-1.6, 1.8, since / 1.1) : 9); gl.uniform2f(sheet.u("uLook"), cam.yaw * 0.6 + 0.1 * Math.sin(clock * 0.5), 0.05 * Math.sin(clock * 0.37));
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index); gl.drawElements(gl.TRIANGLES, tri.length, gl.UNSIGNED_INT, 0);
      if (!count) return;
      common(grain); gl.uniform1f(grain.u("uDpr"), dpr * q); gl.uniform1f(grain.u("uSince"), since);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      gl.bindBuffer(gl.ARRAY_BUFFER, rain); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.POINTS, 0, count);
    }
  };
}

/* ─── THE SAME TERRAIN WITHOUT WEBGL ───────────────────────── */
function paper() {
  const g = canvas.getContext("2d"); let dpr = 1, data = new Float32Array(0);
  const path = pts => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); };
  return {
    kind: "2d",
    size(cap) { dpr = Math.min(devicePixelRatio || 1, cap); canvas.width = Math.round(cam.W * dpr); canvas.height = Math.round(cam.H * dpr); },
    rain(d) { data = d; },
    draw(since) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cam.W, cam.H); g.lineJoin = "round";
      const c = [[-1, 0, -D], [1, 0, -D], [1, 0, D], [-1, 0, D]].map(p => project(...p)), low = [[-1, -0.2, D], [1, -0.2, D]].map(p => project(...p));
      path([c[3], c[2], low[1], low[0]]); g.closePath(); g.fillStyle = "#101116"; g.fill(); g.strokeStyle = "rgba(255,255,255,.3)"; g.lineWidth = 1; g.stroke();
      path(c); g.closePath(); const top = g.createLinearGradient(0, c[0][1], 0, c[2][1]); top.addColorStop(0, "#0a0b0f"); top.addColorStop(1, "#1b1c23"); g.fillStyle = top; g.fill(); g.strokeStyle = "rgba(255,255,255,.35)"; g.stroke();
      g.strokeStyle = "rgba(255,255,255,.07)"; for (let q = 0.4; q < 1; q += 0.1) { path([project(toX(q), 0, -D), project(toX(q), 0, D)]); g.stroke(); }
      for (let i = 0; i < LANES; i++) {
        const z = laneZ(i), foot = z + D / LANES * 0.86, crest = [], base = []; let peak = Infinity;
        for (let k = 0; k <= 110; k++) { const x = k / 55 - 1, p = project(x, rise(hills[i], x), z); crest.push(p); base.push(project(x, 0, foot)); peak = Math.min(peak, p[1]); }
        const on = now.glow[i], f = g.createLinearGradient(0, peak, 0, base[55][1]), t = (a, b) => { const v = Math.round(mix(a, b, on)); return `rgb(${v},${v + 2},${v + 8})`; };
        f.addColorStop(0, t(150, 255)); f.addColorStop(0.28, t(58, 190)); f.addColorStop(0.42, t(104, 236)); f.addColorStop(0.75, t(26, 84)); f.addColorStop(1, t(14, 26));
        path(crest.concat(base.reverse())); g.closePath(); g.globalAlpha = now.alive[i]; g.fillStyle = f; g.fill();
        path(crest); g.strokeStyle = `rgba(255,255,255,${mix(0.45, 1, on)})`; g.lineWidth = mix(1, 2, on); g.stroke(); g.globalAlpha = 1;
        g.fillStyle = "#fff";
        for (let k = 0; k < data.length; k += 4) {
          if (data[k + 1] !== i) continue; const age = since - data[k + 3]; if (age < 0) continue;
          const fall = clamp(age / FALL), zz = z + (data[k + 2] * 7.13 % 1 - 0.5) * 0.13, h = rise(hills[i], data[k]), p = project(data[k], mix(1.5, h, fall * fall), zz);
          g.globalAlpha = fall < 1 ? 0.7 * fall : 0.6; g.fillRect(p[0], p[1] - (fall < 1 ? 10 : 0), 1.2, fall < 1 ? 10 : 1.2);
        }
        g.globalAlpha = 1;
      }
    }
  };
}

/* ─── LABELS ───────────────────────────────────────────────── */
tags.innerHTML = MODELS.map(m => `<span class="tag"><b>${m.name}</b><i>${m.note}</i></span><span class="pct">0%</span>`).join("");
const names = [...tags.querySelectorAll(".tag")], shares = [...tags.querySelectorAll(".pct")];
const table = $("arena-table");
function label() {
  for (let i = 0; i < LANES; i++) {
    const L = project(-0.985, 0.02, laneZ(i)), R = project(1.035, 0.02, laneZ(i));
    names[i].style.transform = `translate(${L[0].toFixed(1)}px, ${L[1].toFixed(1)}px) translateY(-50%)`;
    shares[i].style.transform = `translate(${R[0].toFixed(1)}px, ${R[1].toFixed(1)}px) translateY(-50%)`;
  }
}

/* ─── THE STORY IN WORDS ───────────────────────────────────── */
const FACTORS = [["quality", "q", 1], ["speed", "s", 1], ["reliability", "r", 1], ["safety", "f", 1], ["health", "h", 1], ["cost", "c", -1], ["spread", "u", -1]];
const steps = [...document.querySelectorAll("#arena-steps li")], step = k => steps.forEach((el, i) => { el.classList.toggle("on", i === k); el.classList.toggle("done", i < k); });
function words(final) {
  const m = models[best], p = wins[best] / DRAWS;
  $("pick").textContent = m.name; $("pick-note").textContent = m.note;
  $("sure").textContent = percent(p) + "%"; $("ring").style.strokeDashoffset = 100 - 100 * p;
  const next = models.filter(x => !x.out && x !== m).sort((a, b) => b.utility - a.utility)[0];
  $("why").textContent = `It scores ${m.utility.toFixed(2)}, ahead of ${next.name} at ${next.utility.toFixed(2)}.`;
  $("flag").classList.toggle("busy", !final);
  if (!final) { $("flag").textContent = "Now testing that choice 1,500 times."; return; }
  $("flag").textContent = p < SURE ? "Under 55%, so the router asks a person to check." : "Over 55%, so the router sends it without a check.";
  $("flag").classList.toggle("low", p < SURE);
  $("arena-say").textContent = `The request goes to ${m.name}. It wins ${percent(p)}% of 1,500 simulated draws. ${$("flag").textContent}`;
  table.innerHTML = models.map((x, i) => `<tr><th scope="row">${x.name}, ${x.note}</th><td>${x.out ? "dropped" : "score " + x.utility.toFixed(2) + ", wins " + percent(wins[i] / DRAWS) + "%"}</td></tr>`).join("");
}
function percents() {
  for (let i = 0; i < LANES; i++) {
    const m = models[i]; shares[i].textContent = m.out ? "out" : percent(wins[i] / DRAWS) + "%";
    names[i].classList.toggle("best", i === best); shares[i].classList.toggle("best", i === best);
    names[i].classList.toggle("out", m.out); shares[i].classList.toggle("out", m.out);
  }
}
function facts() {
  const w = WEIGHTS[profile];
  const fresh = FACTORS.map(([key]) => [$("w-" + key), w[key].toFixed(2)]).filter(([el, v]) => el && el.textContent !== v);
  fresh.forEach(([el, v]) => { el.textContent = v; el.classList.remove("flip"); });
  if (fresh.length) { void stage.offsetWidth; fresh.forEach(([el]) => el.classList.add("flip")); }
  const gone = models.filter(m => m.out);
  $("say-drop").textContent = gone.map(m => `${m.name} is out. ${m.by} is better on quality, cost, speed, reliability and health.`).join(" ");
}

/* ─── RUN ──────────────────────────────────────────────────── */
let view = null, grains = null, from = null;
const seen = () => Math.round(10 * Math.pow(40, $("seen").value / 100));
function run(play) {
  want.n = seen(); $("seen-n").textContent = want.n;
  models = score(profile, want.n);
  best = models.reduce((b, m, i) => !m.out && (b < 0 || m.utility > models[b].utility) ? i : b, -1);
  models.forEach((m, i) => { want.alive[i] = m.out ? 0 : 1; want.glow[i] = i === best ? 1 : 0; });
  draws = simulate(models, profile, want.n);
  const data = new Float32Array(DRAWS * 4), spot = models.map(m => source(m, want.n));
  draws.forEach(([lane, q], i) => data.set([toX(spot[lane](q)), lane, Math.random(), play ? RAIN + LENGTH * (i + Math.random()) / DRAWS : -9], i * 4));
  grains = data; if (view) view.rain(data);
  began = clock; landed = 0; wins = MODELS.map(() => 0); settled = false; facts();
  if (!play || still) { draws.forEach(d => wins[d[0]]++); landed = DRAWS; settled = true; began = clock - 60; percents(); words(true); step(3); }
  else { percents(); words(false); step(0); }
}
function count(since) {
  if (settled) return;
  const to = Math.min(DRAWS, Math.max(0, Math.floor((since - RAIN - FALL) / LENGTH * DRAWS)));
  while (landed < to) wins[draws[landed++][0]]++;
  step(since < RAIN * 0.6 ? 0 : since < RAIN + 0.3 ? 1 : 2);
  if (landed === DRAWS) { settled = true; step(3); }
  else if (clock - told < 0.1) return;   /* numbers change ten times a second, which is as fast as anyone reads */
  told = clock; percents(); words(settled);
}

let last = 0, visible = false, started = false, cap = 2, slow = 0, ticks = 0, sway = 0, held = 0, push = 0, told = 0, moved = 0, lost = false;
/* flung past, the hills stand ready; the first test waits until you stop to look */
let pageY = scrollY, speed = 0, close = false;
addEventListener("scroll", () => { const t = performance.now(), y = scrollY, gap = t - moved; speed = gap > 120 ? Math.abs(y - pageY) / 0.12 : speed * 0.4 + Math.abs(y - pageY) / Math.max(gap, 8) * 600; pageY = y; moved = t; }, { passive: true });
const flung = () => speed > 1600 && performance.now() - moved < 120;
function tick(t) {
  if (!visible) { last = 0; return; }
  if (document.hidden || (lite && settled && !from && clock - began > RAIN + FALL + LENGTH + 0.6 && last && t - last < 28)) return;
  if (close && !started && !flung()) { started = true; run(true); }
  const dt = last ? Math.min((t - last) / 1000, 0.1) : 0.016; last = t; clock += dt;
  const k = 1 - Math.pow(0.004, dt), near = (a, b) => a + (b - a) * k;
  now.n = Math.exp(near(Math.log(now.n), Math.log(want.n))); now.lift = near(now.lift, started || now.lift > 0.5 ? 1 : 0);
  for (let i = 0; i < LANES; i++) { now.alive[i] = near(now.alive[i], want.alive[i]); now.glow[i] = near(now.glow[i], want.glow[i]); }
  shape();
  /* the block swings round as it scrolls into view, then sways a little; a finger or the mouse turns it.
     It never leans so far by itself that a front hill hides a win rate behind it */
  const box = canvas.getBoundingClientRect(), mid = (box.top + box.height / 2 - innerHeight / 2) / innerHeight;
  held = held === 2 ? 2 : held; if (held !== 2) push *= Math.pow(0.5, dt);
  sway = near(sway, push);
  cam.yaw = clamp(sway + (cam.wide ? 0.1 * Math.sin(clock * 0.45) - 0.03 : 0.08 * Math.sin(clock * 0.45) - 0.05) + clamp(mid, cam.wide ? -0.2 : 0, 0.9) * (lite ? -0.2 : -0.42), -0.8, 0.8); cam.pitch = cam.base + 0.03 * Math.sin(clock * 0.31) + clamp(mid, 0, 1) * 0.12;
  const since = clock - began; count(since); if (!lost) view.draw(since); label();
  if (settled) { slow = ticks = 0; return; }
  slow += dt; if (++ticks < 50 || t - moved < 400) return;
  if (slow / ticks > 0.027 && cap > (lite ? 1.5 : 1)) { cap = cap > 1.5 ? 1.5 : 1; view.size(cap); }
  slow = ticks = 0;
}
function wake(on) {
  if (on === visible) return; visible = on;
  if (on && flung()) now.lift = 1;
}
function fit() { frame(); view.size(cap); shape(); if (still) { now.lift = 1; now.n = want.n; now.alive = [...want.alive]; now.glow = [...want.glow]; shape(); cam.yaw = 0.12; cam.pitch = cam.base; } view.draw(clock - began); label(); }

try { view = metal(); } catch (e) { console.warn("Terrain drawn flat:", e); const c = canvas.cloneNode(); canvas.replaceWith(c); canvas = c; }
if (!view) { view = paper(); stage.classList.add("flat"); }
frame(); run(false); fit();
/* a phone may take the 3D away to save memory: the terrain is then built again in place */
canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); lost = true; });
canvas.addEventListener("webglcontextrestored", () => { try { view = metal(); lost = false; view.rain(grains); fit(); } catch (e) { console.warn("Terrain off:", e); } });
new ResizeObserver(() => { if (canvas.clientWidth !== cam.W || canvas.clientHeight !== cam.H) fit(); }).observe(canvas);

const goals = [...document.querySelectorAll("#router .seg button")];
goals.forEach(b => b.addEventListener("click", () => { profile = b.dataset.p; goals.forEach(x => x.setAttribute("aria-pressed", x === b)); run(true); if (still) fit(); }));
let sliding = false;   /* a slider can report faster than the screen draws */
$("seen").addEventListener("input", () => { if (sliding) return; sliding = true; requestAnimationFrame(() => { sliding = false; run(false); if (still) fit(); }); });
$("seen").addEventListener("change", () => run(true));
$("again").addEventListener("click", () => run(true));
/* a finger has to move sideways before it turns the block, so that scrolling past never does */
canvas.addEventListener("pointerdown", e => { from = [e.clientX, push, e.pointerType === "mouse" ? 0 : 10]; held = 2; }, { passive: true });
addEventListener("pointermove", e => { if (!from) return; const x = e.clientX - from[0]; if (Math.abs(x) < from[2]) return; from[2] = 0; push = clamp(from[1] + x / 260, -0.75, 0.75); }, { passive: true });
["pointerup", "pointercancel"].forEach(n => addEventListener(n, () => { from = null; held = 0; }, { passive: true }));

if (!still) {
  Flow.each(tick);
  new IntersectionObserver(es => wake(es[es.length - 1].isIntersecting), { rootMargin: "30% 0px" }).observe(canvas);
  /* the first run starts when the terrain is properly in view */
  const first = new IntersectionObserver(es => { close = es[es.length - 1].isIntersecting; }, { threshold: 0.45 });
  first.observe(canvas);
}
})();
