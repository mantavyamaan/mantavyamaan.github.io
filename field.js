/* The scene behind the page: one cloud of points that forms the portrait,
   then the math each section is about. Plain WebGL2, no libraries.
   Without WebGL2 the page falls back to the photo and still pictures. */
(() => {
"use strict";

/* ─── THE FORMS ────────────────────────────────────────────────
   Each one fills an array with a position and a packed colour per point:
   x, y, z in about -1..1, then floor(light * 63) + hue. */
const TAU = Math.PI * 2;
const pack = (light, hue) => Math.floor(Math.max(0, Math.min(1, light)) * 63) + Math.min(0.98, ((hue % 1) + 1) % 1 * 0.98);
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random());

const FORMS = {
  /* What the router believes about two models, as Beta(qn, (1-q)n).
     Front to back: 6 results seen, up to 400. */
  belief(n) {
    const out = new Float32Array(n * 4), lanes = 60;
    const steps = 480, table = [];
    for (let l = 0; l < lanes; l++) {
      const seen = 6 * Math.pow(400 / 6, l / (lanes - 1));
      table.push([0.6, 0.82].map(q => {
        const a = q * seen, b = (1 - q) * seen, row = new Float32Array(steps + 1);
        let sum = 0, top = -1e9;
        for (let i = 0; i <= steps; i++) { const x = (i + 0.5) / (steps + 1); row[i] = (a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x); top = Math.max(top, row[i]); }
        for (let i = 0; i <= steps; i++) { row[i] = Math.exp(row[i] - top); sum += row[i]; }
        for (let i = 0; i <= steps; i++) row[i] = Math.pow(row[i] * steps / sum / 21, 0.6);
        return row;
      }));
    }
    for (let k = 0; k < n; k++) {
      const l = k % lanes, x = 0.22 + 0.78 * Math.random(), i = Math.min(steps, Math.round(x * steps));
      const a = table[l][0][i], b = table[l][1][i], h = Math.max(a, b), v = l / (lanes - 1);
      out[k * 4] = (x - 0.61) * 3.1;
      out[k * 4 + 1] = h * 1.25 - 0.55;
      out[k * 4 + 2] = 0.95 - v * 1.9;
      out[k * 4 + 3] = pack(0.1 + h * 1.15, b > a ? 0.48 + h * 0.42 : 0.18 - h * 0.18);
    }
    return out;
  },

  /* A vector index: things that mean the same sit close together on a sphere.
     The arcs join one search to its nearest neighbours. */
  index(n) {
    const out = new Float32Array(n * 4), centres = 18, golden = Math.PI * (3 - Math.sqrt(5));
    const at = i => { const y = 1 - 2 * (i + 0.5) / centres, r = Math.sqrt(1 - y * y); return [Math.cos(i * golden) * r, y, Math.sin(i * golden) * r]; };
    const C = Array.from({ length: centres }, (_, i) => at(i));
    const norm = p => { const l = Math.hypot(...p); return p.map(c => c / l); };
    const q = norm([0.15, 0.2, 1]);
    const near = C.map((c, i) => [c[0] * q[0] + c[1] * q[1] + c[2] * q[2], i]).sort((a, b) => b[0] - a[0]).slice(0, 5).map(e => e[1]);
    for (let k = 0; k < n; k++) {
      const pick = Math.random(); let p, r = 0.92, light, hue;
      if (pick < 0.56) {
        const i = Math.floor(Math.random() * centres), s = 0.09 + 0.05 * (i % 3);
        p = norm(C[i].map(c => c + gauss() * s)); r += Math.abs(gauss()) * 0.05; hue = i / centres; light = 0.62;
      } else if (pick < 0.72) {
        const c = C[near[Math.floor(Math.random() * 5)]], t = Math.random(), e = t * t * (3 - 2 * t);
        p = norm(q.map((v, j) => v * (1 - e) + c[j] * e)); r += Math.sin(t * Math.PI) * 0.2; hue = C.indexOf(c) / centres; light = 0.8;
      } else if (pick < 0.9) {
        const m = Math.random() < 0.5, a = Math.random() * TAU, g = Math.floor(Math.random() * 12) / 12 * Math.PI;
        p = m ? [Math.cos(g) * Math.sin(a), Math.cos(a), Math.sin(g) * Math.sin(a)] : [Math.sin(g) * Math.cos(a), Math.cos(g), Math.sin(g) * Math.sin(a)];
        hue = 0.55; light = 0.16;
      } else { p = norm([gauss(), gauss(), gauss()]); r = 0.92 + Math.random() * 0.16; hue = Math.random(); light = 0.24; }
      out.set([p[0] * r, p[1] * r, p[2] * r, pack(light, hue)], k * 4);
    }
    return out;
  },

  /* The Riemann surface of w^3 = z. Height is Re w, colour is the phase of w. */
  riemann(n) {
    const out = new Float32Array(n * 4);
    for (let k = 0; k < n; k++) {
      const pick = Math.random(); let r = Math.sqrt(Math.random()), a = Math.random() * 3 * TAU, light = 0.34;
      if (pick < 0.3) { r = Math.ceil(r * 11) / 11; light = 0.85; }
      else if (pick < 0.62) { a = Math.round(a / TAU * 24) / 24 * TAU; r = Math.random(); light = 0.7; }
      const w = Math.cbrt(r);
      out.set([r * Math.cos(a) * 1.05, w * Math.cos(a / 3) * 0.72, r * Math.sin(a) * 1.05, pack(light * (0.55 + 0.45 * r), a / 3 / TAU)], k * 4);
    }
    return out;
  }
};

/* ─── SHADERS ──────────────────────────────────────────────── */
const COMMON = `#version 300 es
precision highp float;
precision highp sampler2D;
const vec3 P[6] = vec3[6](vec3(.35,.93,1.), vec3(.25,.45,1.), vec3(.72,.36,1.), vec3(1.,.3,.52), vec3(1.,.55,.22), vec3(1.,.88,.45));
vec3 phase(float h) { float f = fract(h) * 6.; int i = int(f); float t = fract(f); return mix(P[i % 6], P[(i + 1) % 6], t * t * (3. - 2. * t)); }
float solid(vec2 uv, float cut) {
  float e = abs(uv.x - .5) * 2.;
  float n = sin(uv.x * 43. + 3. * sin(uv.y * 17.)) * sin(uv.y * 39. + 2. * sin(uv.x * 23.));
  return 1. - smoothstep(0., .2, uv.y + .3 * e * e * smoothstep(.35, .75, uv.y) + .035 * n - cut);
}
`;

/* points: move from form A to form B */
const POINT_VS = COMMON + `
in vec4 a, b, s;
uniform float uT, uTime, uScatter, uAlpha, uGlow, uSize, uDpr, uCut;
uniform vec2 uRes, uCa, uCb, uK, uPhoto, uSat;
uniform mat3 uRa, uRb;
out vec3 vCol;
const float K = .28;
void main() {
  float t = clamp(uT * 1.6 - s.x * .6, 0., 1.); t = t * t * (3. - 2. * t);
  vec3 A = uRa * a.xyz, B = uRb * b.xyz;
  float ka = 1. / (1. - A.z * K), kb = 1. / (1. - B.z * K);
  vec2 pa = uCa + vec2(A.x, -A.y) * ka * uK.x, pb = uCb + vec2(B.x, -B.y) * kb * uK.y;
  vec2 p = mix(pa, pb, t);
  float air = sin(t * 3.14159) + uScatter * 1.6, w = s.y * 6.2832;
  p += air * (30. + 190. * s.z) * vec2(cos(w + p.y * .006 + uTime * .35), sin(w * 1.7 + p.x * .005 - uTime * .3));
  p += step(.93, s.w) * mix(10., 34., smoothstep(.0, .2, t)) * vec2(cos(w + uTime * .22), sin(w * 2.3 + uTime * .27)) + .7 * vec2(sin(uTime * 1.3 + w), cos(uTime * 1.1 + w * 2.));
  float z = mix(A.z, B.z, t), la = floor(a.w) / 63., lb = floor(b.w) / 63.;
  if (uPhoto.x > .5) la *= 1. - .97 * solid(a.xy * (1. / (1. - a.z * K)) * vec2(.5, -.5) + .5, uCut);
  float light = mix(la, lb, t) * clamp(.34 + .5 * (z + 1.), .1, 1.35) + air * .12;
  vec3 ca = mix(vec3(.86, .9, 1.), phase(fract(a.w) / .98), uSat.x), cb = mix(vec3(.86, .9, 1.), phase(fract(b.w) / .98), uSat.y);
  if (uPhoto.x > .5) light *= mix(1.5, 1., t);
  float star = step(.988, s.w) * (.6 + .4 * sin(uTime * 2. + w));
  vCol = mix(ca, cb, t) * light * uAlpha * (1. + star * 1.4);
  gl_Position = vec4(p / uRes * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
  float size = uSize * (.75 + .7 * s.z) * (1. + .35 * z) * (1. + star * 1.5);
  gl_PointSize = uGlow > .5 ? min(size * 11., 60. * uDpr) : max(size * uDpr, 1.);
  if (light * uAlpha < .004) gl_Position = vec4(2., 2., 0., 1.);
}`;
const POINT_FS = COMMON + `
in vec3 vCol; uniform float uGlow; out vec4 o;
void main() {
  float d = length(gl_PointCoord * 2. - 1.);
  float k = uGlow > .5 ? .05 * exp(-d * d * 3.5) * (1. - smoothstep(.7, 1., d)) : 1. - smoothstep(.35, 1., d);
  o = vec4(vCol * k, 0.);
}`;

/* the photo as a relief: a small grid of heights, read as a smooth
   cubic surface, gives it depth and clean contour lines */
const HEIGHT = `
uniform sampler2D uHeight;
vec4 cubic(float t) { float s = 1. - t; return vec4(s * s * s, 4. - 6. * t * t + 3. * t * t * t, 4. - 6. * s * s + 3. * s * s * s, t * t * t) / 6.; }
float height(vec2 uv) {
  vec2 g = uv * 96. - .5, f = fract(g); ivec2 i = ivec2(floor(g)); vec4 wx = cubic(f.x), wy = cubic(f.y); float h = 0.;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) h += wx[x] * wy[y] * texelFetch(uHeight, clamp(i + ivec2(x - 1, y - 1), ivec2(0), ivec2(95)), 0).r;
  return h;
}
`;
const FACE_VS = COMMON + HEIGHT + `
in vec2 uv; uniform mat3 uRa; uniform vec2 uRes, uCa, uK; out vec2 vUv; out vec2 vPx;
void main() {
  float z = height(uv) * .62 - .3;
  vec3 p = uRa * vec3((uv * 2. - 1.) * vec2(1., -1.) * (1. - z * .28), z);
  vPx = uCa + vec2(p.x, -p.y) / (1. - p.z * .28) * uK.x; vUv = uv;
  gl_Position = vec4(vPx / uRes * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`;
const FACE_FS = COMMON + HEIGHT + `
in vec2 vUv, vPx; uniform sampler2D uImg, uMap; uniform float uTime, uCut, uAlpha, uK1, uSweep; uniform vec3 uPtr; out vec4 o;
void main() {
  vec3 m = texture(uMap, vUv).rgb;
  float depth = height(vUv);
  float body = solid(vUv, uCut), a = m.b * body;
  vec3 c = texture(uImg, vUv).rgb;
  c = pow(max(c - .05 * (1. - m.b), 0.), vec3(.92));
  vec2 q = vUv - vec2(.5, .36);
  vec3 tint = phase(atan(q.y, q.x) / 6.2832 + uTime * .025);
  float rim = smoothstep(.02, .22, m.g) * (1. - smoothstep(.2, .95, m.g));
  float lum = dot(c, vec3(.3, .59, .11));
  c += tint * rim * (.03 + 1.5 * lum) + tint * (1. - smoothstep(.0, .5, m.g)) * lum * .9;
  float level = depth * 30. - uTime * .22, slope = max(fwidth(level), .001);
  float line = (1. - smoothstep(.6, 1.7, abs(fract(level) - .5) / slope)) * smoothstep(.9, .3, slope);
  float lens = uPtr.z * (1. - smoothstep(.5, 1., length(vPx - uPtr.xy) / (uK1 * .36)));
  float band = 1. - smoothstep(0., .06, abs(vUv.y - uSweep));
  float in_ = smoothstep(.1, .5, m.g); lens *= in_; band *= in_;
  vec3 ink = phase(depth * 1.6 + uTime * .03) * line;
  c = mix(c, c * .28 + ink * 1.1, lens) + ink * band * .75 * (1. - lens);
  float edge = body * (1. - body) * 4.;
  c += phase(vUv.y * 1.4 - uTime * .05) * edge * .28 * smoothstep(.05, .4, m.g);
  o = vec4(c * a, a) * uAlpha;
}`;

/* the plane behind the portrait: phase and size of a complex function,
   with one of its zeros at the cursor */
const SKY_VS = COMMON + `in vec2 uv; void main() { gl_Position = vec4(uv * 2. - 1., 0., 1.); }`;
const SKY_FS = COMMON + `
uniform float uTime, uAlpha, uDpr, uH, uS, uCalm; uniform vec2 uC, uZ, uEdge; out vec4 o;
void main() {
  vec2 px = vec2(gl_FragCoord.x, uH - gl_FragCoord.y) / uDpr, q = (px - uC) / uS; q.y = -q.y;
  float arg = 0., mod_ = 0., near = 0.; vec2 g = vec2(0.);
  for (int i = 0; i < 6; i++) {
    float f = float(i), sgn = i < 3 ? 1. : -1., w = i % 2 == 0 ? .05 : -.04;
    vec2 z = i == 0 ? uZ : vec2(.2 + (.95 + .12 * f) * cos(f * 2.2 + uTime * w), .95 * sin(f * 2.2 + uTime * w));
    vec2 d = q - z; float r = dot(d, d) + 1e-5;
    mod_ += sgn * .5 * log(r); arg += sgn * atan(d.y, d.x); g += sgn * vec2(d.x, -d.y) / r; near += .0009 / (r + .0006);
  }
  float dens = 20. / 6.2832, dv = length(g) / (uS * uDpr) * dens;
  float a = arg * dens, m = mod_ * dens, ease = smoothstep(.55, .12, dv);
  float la = (1. - smoothstep(.55, 1.5, abs(fract(a + .5) - .5) / dv)) * ease, lm = (1. - smoothstep(.55, 1.5, abs(fract(m + .5) - .5) / dv)) * ease;
  float pulse = pow(.5 + .5 * sin(mod_ * 4. - uTime * 1.1), 5.);
  vec3 c = phase(arg / 6.2832) * (la * (.34 + .9 * pulse) + lm * (.16 + .3 * pulse) + .035 + .07 * fract(m * .25)) + phase(arg / 6.2832) * min(near, 1.) + min(near * near, 1.);
  float fade = exp(-dot(q, q) * .4) * mix(uCalm, 1., smoothstep(-1.75, -.75, q.x)) * smoothstep(uEdge.x, uEdge.x + 90., px.y) * smoothstep(uEdge.y, uEdge.y - 170., px.y);
  o = vec4(c * fade * uAlpha, 1.);
}`;

/* ─── SETUP ────────────────────────────────────────────────── */
const root = document.documentElement, canvas = document.getElementById("field");
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
if (!gl) { root.classList.add("no-gl"); return; }

const small = Math.min(innerWidth, innerHeight) < 640;
const COUNT = small ? 34000 : 80000;
const full = new URLSearchParams(location.search).has("full");
let detail = 1, cap = 1.75, W = 0, H = 0, dpr = 1;

function program(vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  }
  ["a", "b", "s", "uv"].forEach((n, i) => gl.bindAttribLocation(p, i, n));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
  return { p, u };
}
const buffer = (data, kind = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, gl.STATIC_DRAW); return b; };
function texture(source, unit) {
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
}
const pixels = (img, w, h) => {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
  return x.getImageData(0, 0, w, h).data;
};
const bitmap = async url => {
  try { const r = await fetch(url); if (r.ok) return await createImageBitmap(await r.blob()); } catch { /* try it as a plain image */ }
  const img = new Image(); img.src = url; await img.decode(); return img;
};

/* heights averaged down to 96 x 96, as floats, so the surface has no steps */
function heights(map) {
  const n = 96, k = 4, d = pixels(map, n * k, n * k), grid = new Float32Array(n * n);
  for (let y = 0; y < n * k; y++) for (let x = 0; x < n * k; x++) grid[(y / k | 0) * n + (x / k | 0)] += d[(y * n * k + x) * 4] / 255 / k / k;
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, n, n, 0, gl.RED, gl.FLOAT, grid);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
}

/* points spread over the portrait: more of them where the photo is bright */
function portrait(photo, map, n) {
  const w = 388, h = 384, c = pixels(photo, w, h), d = pixels(map, w, h), sum = new Float32Array(w * h);
  let total = 0;
  for (let i = 0; i < w * h; i++) {
    const light = (c[i * 4] * 0.3 + c[i * 4 + 1] * 0.59 + c[i * 4 + 2] * 0.11) / 255, solid = d[i * 4 + 2] / 255;
    total += solid < 0.1 ? 0 : solid * (0.045 + Math.pow(light, 0.95) * 0.95) * Math.min(1, (h - i / w) / h / 0.2) + (d[i * 4 + 1] < 120 && i > w * h * 0.5 && i < w * h * 0.93 ? 0.2 : 0); sum[i] = total;
  }
  const out = new Float32Array(n * 4);
  for (let k = 0; k < n; k++) {
    const r = Math.random() * total; let lo = 0, hi = w * h - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sum[m] < r) lo = m + 1; else hi = m; }
    const x = (lo % w + Math.random()) / w, y = (Math.floor(lo / w) + Math.random()) / h, i = lo * 4;
    const z = d[i] / 255 * 0.62 - 0.3, light = (c[i] * 0.3 + c[i + 1] * 0.59 + c[i + 2] * 0.11) / 255, near = 1 - z * 0.28;
    out.set([(x * 2 - 1) * near, (1 - y * 2) * near, z, pack(0.12 + Math.pow(light, 0.72) * 1.05 + (d[i + 1] < 120 && y > 0.5 ? 0.2 : 0), d[i] / 255 * 1.7)], k * 4);
  }
  return out;
}

/* ─── STAGES: which form shows where ───────────────────────── */
const stages = [...document.querySelectorAll("[data-form]")].map(el => ({
  el, slot: el.querySelector(".slot"), form: el.dataset.form, photo: "photo" in el.dataset
}));
const FIT = { face: 1, belief: 0.72, index: 0.9, riemann: 0.82 };
const pose = (s, time, turn, px, py) => ({
  face: [px * 0.17 + 0.03 * Math.sin(time * 0.5), py * 0.09],
  belief: [-0.4 + px * 0.2 + turn * 0.5 + 0.06 * Math.sin(time * 0.3), 0.42 + py * 0.12],
  index: [-0.15 + 0.42 * Math.sin(time * 0.16) + px * 0.25 + turn * 0.7, 0.2 + py * 0.15],
  riemann: [0.5 + time * 0.12 + px * 0.3 + turn, 0.42 + py * 0.2]
})[s.form];
const spin = ([yaw, pitch]) => {
  const c = Math.cos(yaw), s = Math.sin(yaw), C = Math.cos(pitch), S = Math.sin(pitch);
  return [c, S * s, -C * s, 0, C, S, s, -S * c, C * c];   /* columns */
};
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = t => t * t * (3 - 2 * t);

function where() {
  const mid = H / 2, r = stages.map(s => s.el.getBoundingClientRect());
  let i = 0; while (i < stages.length - 1 && r[i + 1].top + 0.3 * H < mid) i++;
  const at = { a: stages[i], b: stages[i], t: 0, scatter: 0, alpha: 1 };
  const next = stages[i + 1];
  if (next) {
    const near = r[i + 1].top - r[i].bottom < H, half = 0.7 * H;
    const from = r[i].bottom - (near ? 0.32 : 0.1) * H, to = r[i + 1].top + 0.3 * H, gone = mid - from, gap = to - from;
    if (gone > 0 && near) { at.b = next; at.t = clamp(gone / gap); }
    else if (gone > 0 && gone < half) { at.scatter = gone / half; at.alpha = 1 - at.scatter; }
    else if (gone > gap - half) { at.a = at.b = next; at.scatter = (gap - gone) / half; at.alpha = 1 - at.scatter; }
    else if (gone > 0) at.alpha = 0;
  }
  return at;
}
const place = s => { const r = s.slot.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, k: (s.form === "face" ? r.width : Math.min(r.width, r.height * 1.25)) / 2 * FIT[s.form], r }; };

/* ─── RUN ──────────────────────────────────────────────────── */
const ptr = { x: 0, y: 0, tx: 0, ty: 0, on: 0, seen: false };
addEventListener("pointermove", e => { ptr.tx = e.clientX; ptr.ty = e.clientY; if (!ptr.seen) { ptr.x = ptr.tx; ptr.y = ptr.ty; } ptr.seen = e.pointerType === "mouse" || ptr.seen; }, { passive: true });
document.addEventListener("mouseleave", () => { ptr.seen = false; });

async function start() {
  const [photo, map] = await Promise.all([bitmap("me.webp"), bitmap("me-depth.webp")]);
  const point = program(POINT_VS, POINT_FS), face = program(FACE_VS, FACE_FS), sky = program(SKY_VS, SKY_FS);
  texture(photo, 0); texture(map, 1); heights(map);

  const seeds = new Float32Array(COUNT * 4).map(Math.random);
  const seedBuf = buffer(seeds), forms = { face: buffer(portrait(photo, map, COUNT)) };
  const make = name => forms[name] ||= buffer(FORMS[name](COUNT));
  const N = 110, grid = new Float32Array((N + 1) * (N + 1) * 2), tri = new Uint16Array(N * N * 6);
  for (let y = 0, k = 0; y <= N; y++) for (let x = 0; x <= N; x++) { grid[k++] = x / N; grid[k++] = y / N; }
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * (N + 1) + x; tri.set([i, i + 1, i + N + 1, i + 1, i + N + 2, i + N + 1], k); k += 6; }
  const gridBuf = buffer(grid), triBuf = buffer(tri, gl.ELEMENT_ARRAY_BUFFER), quad = buffer(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
  const attr = (i, buf, size) => { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 0, 0); };

  function size() {
    W = canvas.clientWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, cap);
    const h = canvas.clientHeight; canvas.width = Math.round(W * dpr); canvas.height = Math.round(h * dpr);
    size.h = h; dirty = true;
  }
  let dirty = true, born = 0, last = 0, slow = 0, frames = 0;
  addEventListener("resize", size); addEventListener("scroll", () => { dirty = true; }, { passive: true });
  size();

  function draw(now) {
    const time = still ? 6 : now / 1000, age = still ? 9 : (now - born) / 1000, Hc = size.h;
    const st = where(), A = place(st.a), B = st.b === st.a ? A : place(st.b);
    const px = ptr.seen ? (ptr.x / W - 0.5) * 2 : 0.5 * Math.sin(time * 0.4), py = ptr.seen ? (ptr.y / H - 0.5) * 2 : 0.4 * Math.cos(time * 0.33);
    const turn = (s, r) => { const b = s.el.getBoundingClientRect(); return clamp((H / 2 - b.top) / b.height) - 0.5; };
    const Ra = spin(pose(st.a, time, turn(st.a), px, py)), Rb = spin(pose(st.b, time, turn(st.b), px, py));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.0118, 0.0118, 0.0196, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND);

    /* the complex plane, behind whichever portrait is on screen */
    for (const s of stages) {
      if (s.form !== "face") continue;
      const b = s.el.getBoundingClientRect(); if (b.bottom < 0 || b.top > H) continue;
      const c = place(s), k = c.k * 0.98;
      let zx = (ptr.x - c.x) / k, zy = -(ptr.y - c.y) / k;
      if (!ptr.seen) { zx = 0.95 * Math.cos(time * 0.21); zy = 0.55 + 0.35 * Math.sin(time * 0.31); }
      const top = Math.max(0, b.top), bottom = Math.min(Hc, b.bottom);
      gl.enable(gl.SCISSOR_TEST); gl.scissor(0, Math.round((Hc - bottom) * dpr), canvas.width, Math.round((bottom - top) * dpr));
      gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(sky.p); const u = sky.u;
      gl.uniform1f(u.uTime, time); gl.uniform1f(u.uAlpha, (s.photo ? 0.9 : 0.55) * ease(clamp(age / 1.6))); gl.uniform1f(u.uDpr, dpr); gl.uniform1f(u.uH, canvas.height); gl.uniform1f(u.uS, k); gl.uniform1f(u.uCalm, W > 1020 ? 0.3 : 1);
      gl.uniform2f(u.uC, c.x, c.y - c.k * 0.2); gl.uniform2f(u.uZ, zx, zy - 0.2); gl.uniform2f(u.uEdge, b.top - 60, b.bottom);
      attr(3, quad, 2); gl.disableVertexAttribArray(0); gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disable(gl.SCISSOR_TEST);
    }

    /* the photo; it breaks up from the shoulders to the hair as you scroll */
    const cut = 0.8 - 1.25 * ease(clamp(Math.max(st.t, st.scatter) / 0.6));
    if (st.a.photo && cut > -0.3) {
      gl.useProgram(face.p); const u = face.u;
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1i(u.uImg, 0); gl.uniform1i(u.uMap, 1); gl.uniform1i(u.uHeight, 2); gl.uniformMatrix3fv(u.uRa, false, Ra); gl.uniform2f(u.uRes, W, Hc); gl.uniform2f(u.uCa, A.x, A.y); gl.uniform2f(u.uK, A.k, A.k); gl.uniform1f(u.uK1, A.k);
      gl.uniform1f(u.uTime, time); gl.uniform1f(u.uCut, cut); gl.uniform1f(u.uAlpha, ease(clamp(age / 0.5)));
      gl.uniform1f(u.uSweep, still ? -1 : ((time * 0.16) % 1.9) - 0.2); gl.uniform3f(u.uPtr, ptr.x, ptr.y, ptr.on);
      attr(3, gridBuf, 2); gl.disableVertexAttribArray(0); gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triBuf); gl.drawElements(gl.TRIANGLES, tri.length, gl.UNSIGNED_SHORT, 0);
    }

    /* the points */
    if (st.alpha > 0.01) {
      gl.useProgram(point.p); const u = point.u, n = Math.floor(COUNT * detail);
      gl.blendFunc(gl.ONE, gl.ONE); gl.disableVertexAttribArray(3);
      attr(0, make(st.a.form), 4); attr(1, make(st.b.form), 4); attr(2, seedBuf, 4);
      gl.uniformMatrix3fv(u.uRa, false, Ra); gl.uniformMatrix3fv(u.uRb, false, Rb);
      gl.uniform2f(u.uRes, W, Hc); gl.uniform2f(u.uCa, A.x, A.y); gl.uniform2f(u.uCb, B.x, B.y); gl.uniform2f(u.uK, A.k, B.k);
      gl.uniform2f(u.uPhoto, st.a.photo ? 1 : 0, 0); gl.uniform2f(u.uSat, st.a.form === "face" ? (st.a.photo ? 0.55 : 0.42) : 1, st.b.form === "face" ? (st.b.photo ? 0.55 : 0.42) : 1);
      const intro = still ? 0 : 1 - ease(clamp(age / 2.6));
      gl.uniform1f(u.uT, st.t); gl.uniform1f(u.uTime, time); gl.uniform1f(u.uScatter, Math.max(st.scatter, intro * 1.4)); gl.uniform1f(u.uCut, cut); gl.uniform1f(u.uDpr, dpr);
      gl.uniform1f(u.uSize, clamp(Math.max(A.k, B.k) / 330, 0.8, 1.35) * 1.5); gl.uniform1f(u.uAlpha, st.alpha * 0.85 / Math.sqrt(detail) * clamp(age / 0.8));
      gl.uniform1f(u.uGlow, 0); gl.drawArrays(gl.POINTS, 0, n);
      gl.uniform1f(u.uGlow, 1); gl.drawArrays(gl.POINTS, 0, Math.floor(n / 9));
    }
  }

  function loop(now) {
    requestAnimationFrame(loop);
    if (!born) { born = last = now; root.classList.add("gl"); }
    if (still && !dirty) return;
    const dt = Math.min(now - last, 100); last = now; dirty = false;
    const k = 1 - Math.pow(0.002, dt / 1000);
    ptr.x += (ptr.tx - ptr.x) * k; ptr.y += (ptr.ty - ptr.y) * k; ptr.on += ((ptr.seen ? 1 : 0) - ptr.on) * k;
    draw(now);
    /* on slower machines, draw fewer points at a lower resolution */
    if (full || still) return;
    slow += dt; frames++;
    if (frames === 45) {
      const ms = slow / frames; slow = frames = 0;
      if (ms > 27 && detail > 0.3) { detail *= 0.62; cap = cap > 1.25 ? 1.25 : 1; size(); }
    }
  }
  canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); root.classList.remove("gl"); root.classList.add("no-gl"); });
  requestAnimationFrame(loop);
  /* build the other forms while nothing else is happening */
  const idle = window.requestIdleCallback || (f => setTimeout(f, 300));
  ["belief", "index", "riemann"].forEach(f => idle(() => make(f)));
}
start().catch(err => { console.warn("Scene off:", err); root.classList.remove("gl"); root.classList.add("no-gl"); });
})();
