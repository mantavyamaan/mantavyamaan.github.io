/* The scene behind the page: the portrait in front of a landscape, and one
   cloud of points that turns into the math each section is about, first as
   dust, then as polished metal. Plain WebGL2, no libraries.
   Without WebGL2 the page falls back to the photo and still pictures. */
(() => {
"use strict";

const { FORMS, SOLIDS, CENTRES, pack } = Forms;   /* forms.js: the shapes themselves */
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = t => t * t * (3 - 2 * t);

/* ─── SHADERS ──────────────────────────────────────────────── */
const COMMON = `#version 300 es
precision highp float;
precision highp sampler2D;
const vec3 INK = vec3(.93, .96, 1.);
vec3 phase(float h) { return INK * (.74 + .26 * cos(6.2832 * h)); }
/* a photo studio in black and white: soft boxes, strip lights, dark floor */
float studio(vec3 r) {
  float box = smoothstep(.66, .78, r.y) * smoothstep(.98, .86, r.y) * smoothstep(.6, .25, abs(r.x + .12)) * 1.15;
  float bar = smoothstep(.06, .015, abs(r.y - .47 - .12 * r.x)) * smoothstep(.95, .5, abs(r.x)) * .85;
  float left = smoothstep(.12, .03, abs(r.x + .74 - .2 * r.y)) * smoothstep(-.5, .0, r.y) * 1.1;
  float right = smoothstep(.2, .05, abs(r.x - .66)) * smoothstep(-.2, .2, r.y) * smoothstep(.8, .4, r.y) * .6;
  return .012 + .1 * smoothstep(-.3, 1., r.y) * (1. - .5 * abs(r.x)) + box + bar + left + right + .05 * smoothstep(-.3, -1., r.y);
}
float solid(vec2 uv, float cut) {
  float e = abs(uv.x - .5) * 2.;
  float n = sin(uv.x * 43. + 3. * sin(uv.y * 17.)) * sin(uv.y * 39. + 2. * sin(uv.x * 23.));
  return 1. - smoothstep(0., .2, uv.y + .3 * e * e * smoothstep(.35, .75, uv.y) + .035 * n - cut);
}
`;

/* points: move from form A to form B */
const POINT_VS = COMMON + `
in vec4 a, b, s;
uniform float uT, uTime, uScatter, uAlpha, uGlow, uSize, uDpr, uCut, uPull, uOpen;
uniform vec2 uRes, uCa, uCb, uK, uPhoto;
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
  p.y += uPull * (.15 + s.z * s.z);
  /* the opening: every point starts somewhere on the screen and spirals in to its place */
  float own = clamp(uOpen * 1.55 - s.z * .55, 0., 1.), home = 1. - pow(1. - own, 3.);
  if (uOpen < 1.) {
    vec2 far = (vec2(fract(s.x * 7.31 + s.w * 3.7), fract(s.y * 5.77 + s.x * 2.3)) * 1.3 - .15) * uRes - p; float w = (1. - home) * (1.1 + 1.3 * s.y), cw = cos(w), sw = sin(w);
    p += mat2(cw, sw, -sw, cw) * far * (1. - home);
  }
  float z = mix(A.z, B.z, t), la = floor(a.w) / 63., lb = floor(b.w) / 63.;
  if (uPhoto.x > .5) la *= 1. - solid(a.xy * (1. / (1. - a.z * K)) * vec2(.5, -.5) + .5, uCut);
  float light = mix(la, lb, t) * clamp(.34 + .5 * (z + 1.), .1, 1.35) + air * .12;
  vec3 ca = phase(fract(a.w) / .98), cb = phase(fract(b.w) / .98);
  if (uPhoto.x > .5) light *= mix(1.5, 1., t);
  float star = step(.988, s.w) * (.6 + .4 * sin(uTime * 2. + w));
  vCol = mix(ca, cb, t) * light * uAlpha * (1. + star * 1.4);
  gl_Position = vec4(p / uRes * vec2(2., -2.) + vec2(-1., 1.), -z * .25 - .006, 1.);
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
/* The photo under a lamp. The relief gives every part of the face a direction,
   so the light of the original shot can be taken out and the lamp's put in:
   what faces the lamp brightens, what turns away darkens, and the nose, the
   brow and the hair throw soft shadows. */
const FACE_FS = COMMON + HEIGHT + `
in vec2 vUv, vPx; uniform sampler2D uImg, uMap; uniform float uTime, uCut, uAlpha, uOn; uniform vec3 uLamp; out vec4 o;
/* height, and how it changes to the right and down */
vec3 relief(vec2 uv) {
  vec2 g = uv * 96. - .5, f = fract(g); ivec2 i = ivec2(floor(g)); vec4 wx = cubic(f.x), wy = cubic(f.y);
  vec2 q = 1. - f; vec4 dx = vec4(-.5 * q.x * q.x, 1.5 * f.x * f.x - 2. * f.x, -1.5 * q.x * q.x + 2. * q.x, .5 * f.x * f.x), dy = vec4(-.5 * q.y * q.y, 1.5 * f.y * f.y - 2. * f.y, -1.5 * q.y * q.y + 2. * q.y, .5 * f.y * f.y);
  vec3 r = vec3(0.);
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { float h = texelFetch(uHeight, clamp(i + ivec2(x - 1, y - 1), ivec2(0), ivec2(95)), 0).r; r += h * vec3(wx[x] * wy[y], dx[x] * wy[y], wx[x] * dy[y]); }
  return vec3(r.x, r.yz * 96.);
}
float grey(vec2 uv) { return dot(texture(uImg, uv).rgb, vec3(.3, .59, .11)); }
/* how much of a light in direction l reaches a surface facing n */
float lit(vec3 n, vec3 l) { float d = dot(n, l) * .82 + .18; return .13 + .95 * d * d * step(0., d); }
void main() {
  vec3 m = texture(uMap, vUv).rgb, r = relief(vUv);
  float body = solid(vUv, uCut), a = m.b * body, inside = smoothstep(.08, .5, m.g);
  vec3 c = texture(uImg, vUv).rgb; c = pow(max(c - .05 * (1. - m.b), 0.), vec3(.92));
  float lum = dot(c, vec3(.3, .59, .11));
  /* the shape of the head, and the finer grain of hair, skin and cloth from the photo itself */
  vec3 smooth_ = normalize(vec3(-r.y, r.z, 1.55));
  vec2 e = vec2(1. / 420., 0.), fine = vec2(grey(vUv - e) - grey(vUv + e), grey(vUv + e.yx) - grey(vUv - e.yx));
  vec3 n = normalize(smooth_ + vec3(fine * 1.3, 0.) * inside);
  vec3 p = vec3((vUv * 2. - 1.) * vec2(1., -1.), r.x * .62 - .3), to = uLamp - p; float far = length(to); vec3 l = to / far;
  /* a soft shadow: walk toward the lamp, and see what stands in the way */
  float shade = 0.; vec2 dir = l.xy * vec2(.5, -.5);
  for (int i = 0; i < 16; i++) { float t = .03 + float(i) * .027, z = p.z + l.z * t; shade = max(shade, (texture(uMap, vUv + dir * t).r * .62 - .3 - z - .012) / (.04 + t * .42)); }
  shade = 1. - .8 * smoothstep(0., 1., shade) * inside;
  /* the shot was lit from the upper right; dividing that out leaves the face itself */
  float was = lit(smooth_, normalize(vec3(.62, .34, .7))), now_ = mix(lit(n, l) * shade * 1.42 / (.68 + .32 * far * far), was, .24);   /* a quarter of the old light stays on as fill */
  float gain = clamp(pow(now_ / was, .75), .3, 2.); gain = 1. + (gain - 1.) * inside * uOn;
  /* the deepest shadows of the shot hold only noise, so they are not lifted; and an ear that glowed red loses some of it */
  if (gain > 1.) { gain = mix(1., gain, smoothstep(.03, .19, lum)); c = mix(vec3(lum), c, 1. - smoothstep(1., 1.9, gain) * (.1 + .5 * smoothstep(1.7, 2.7, c.r / (c.g + .02)))); }
  /* dark parts lift gently, bright ones roll off, so that skin stays skin */
  vec3 k = c * gain; k = mix(k, 1. - exp(-k * 1.25), smoothstep(.55, 1.1, max(k.r, max(k.g, k.b))));
  float shine = pow(max(dot(n, normalize(l + vec3(0., 0., 1.))), 0.), 26.) * shade / (.6 + .7 * far * far);
  k += INK * shine * (.05 + .5 * lum) * .42 * inside * uOn;
  /* the thin edge of light round the shoulders and hair, stronger on the lamp's side */
  float rim = smoothstep(.02, .22, m.g) * (1. - smoothstep(.2, .95, m.g)), side = .55 + .75 * uOn * smoothstep(-.4, .9, dot(normalize(p.xy + vec2(0., .1)), normalize(l.xy + 1e-4)));
  k += INK * (rim * (.02 + .9 * lum) + (1. - smoothstep(.0, .5, m.g)) * lum * .6) * side;
  k += INK * body * (1. - body) * 4. * .16 * smoothstep(.05, .4, m.g);
  o = vec4(k * a, a) * uAlpha;
}`;

/* the landscape behind the portrait: the size of a complex function as
   height, dark and polished, with its level curves drawn on it. One of its
   zeros, a well in the surface, follows the cursor. */
const LAND = `
uniform float uTime, uRise; uniform vec2 uZ; uniform vec3 uDrop; uniform vec4 uTurn;
vec2 orbit(vec2 w) { w -= uTurn.zw; return vec2(uTurn.x * w.x - uTurn.y * w.y, uTurn.y * w.x + uTurn.x * w.y) + uTurn.zw; }
const vec2 HOME[6] = vec2[6](vec2(0.), vec2(1.3, 1.15), vec2(2.7, .2), vec2(-1.05, 1.25), vec2(.3, 3.2), vec2(-3.1, 1.9));
/* log f, and its derivative */
void field(vec2 w, out float mod_, out float arg, out vec2 g) {
  mod_ = 0.; arg = 0.; g = vec2(0.);
  for (int i = 0; i < 6; i++) {
    float f = float(i), sgn = i % 2 == 0 ? 1. : -1., t = uTime * (i % 3 == 0 ? .05 : -.036);
    vec2 z = i == 0 ? uZ : HOME[i] + .16 * vec2(cos(f * 2. + t * 5.), sin(f * 2. + t * 5.));
    vec2 d = w - z; float r = dot(d, d) + .009;
    mod_ += sgn * .5 * log(r); arg += sgn * atan(d.y, d.x); g += sgn * vec2(d.x, -d.y) / r;
  }
}
float lift(float m) { return 1.5 * m / (1. + .42 * abs(m)); }
float ripple(vec2 w) {
  float d = length(w - uZ), e = length(w - uDrop.xy), age = uDrop.z;
  return .035 * sin(d * 15. - uTime * 3.4) * exp(-d * 1.7) + .16 * sin(e * 11. - age * 9.) * exp(-abs(e - age * .85) * 3.2 - age * 1.1);
}
`;
const LAND_VS = COMMON + LAND + `
in vec2 uv; uniform vec2 uRes, uC; uniform float uF; uniform vec3 uCam; out vec3 vP; out float vD;
void main() {
  float d = .7 + 15. * uv.y * uv.y * (.35 + .65 * uv.y), z = uCam.y - d, x = (uv.x * 2. - 1.) * (1.2 + 1.45 * d), m, a; vec2 g;
  vec2 w = orbit(vec2(x, -z) * .5); field(w, m, a, g);
  float h = (lift(m) + ripple(w)) * smoothstep(15., 10., d) * uRise;
  vec3 p = vec3(x, h - uCam.x, z - uCam.y); float c = cos(uCam.z), s = sin(uCam.z);
  p.yz = vec2(p.y * c - p.z * s, p.y * s + p.z * c);
  vP = vec3(x, h, z); vD = -p.z;
  gl_Position = vec4((uC.x * 2. / uRes.x - 1.) * vD + 2. * uF * p.x / uRes.x, (1. - uC.y * 2. / uRes.y) * vD + 2. * uF * p.y / uRes.y, 1.05 * vD - .8, vD);
}`;
const LAND_FS = COMMON + LAND + `
float rule(float x, float w) { return (1. - smoothstep(.5, 1.5, abs(fract(x + .5) - .5) / w)) * smoothstep(.42, .1, w); }
in vec3 vP; in float vD; uniform float uAlpha, uDpr, uH, uBase; uniform vec4 uEdge; uniform vec3 uCam; uniform vec4 uText; uniform vec2 uRush; out vec4 o;
void main() {
  vec2 px = vec2(gl_FragCoord.x, uH - gl_FragCoord.y) / uDpr, w = orbit(vec2(vP.x, -vP.z) * .5), g; float m, a;
  field(w, m, a, g);
  vec2 dx = dFdx(w), dy = dFdy(w);
  /* f is conformal, so g gives the exact spacing of both sets of curves */
  vec2 lx = vec2(g.x * dx.x - g.y * dx.y, g.x * dx.y + g.y * dx.x), ly = vec2(g.x * dy.x - g.y * dy.y, g.x * dy.y + g.y * dy.x);
  float k = 32. / 6.2832, dm = length(vec2(lx.x, ly.x)) * k, da = length(vec2(lx.y, ly.y)) * k, A = a * k, M = m * k;
  /* bold lines, and a finer set between them where there is room */
  float la = rule(A, da) + .38 * rule(A * 3., da * 3.), lm = rule(M, dm) + .38 * rule(M * 3., dm * 3.);
  float q = 1. + .42 * abs(m), slope = 1.5 / (q * q), rp = (ripple(w + vec2(.01, 0.)) - ripple(w)) / .01, rq = (ripple(w + vec2(0., .01)) - ripple(w)) / .01;
  vec2 up = vec2(slope * g.x + rp, slope * -g.y + rq); up = vec2(uTurn.x * up.x + uTurn.y * up.y, uTurn.x * up.y - uTurn.y * up.x) * uRise;
  vec3 n = normalize(vec3(-up.x * .5, 1., up.y * .5));
  vec3 v = normalize(vec3(0., uCam.x, uCam.y) - vP), r = reflect(-v, n);
  float fres = .08 + .92 * pow(1. - max(dot(n, v), 0.), 4.);
  float tilt = 1. - n.y;
  float metal = tilt * (.42 * max(dot(n, normalize(vec3(-.75, .3, .5))), 0.) + .3 * pow(max(dot(r, normalize(vec3(.6, .5, -.4))), 0.), 8.)) + .1 * fres * tilt;
  float pulse = pow(.5 + .5 * sin(m * 4.5 - uRush.x), 6.) * (1. + .9 * uRush.y);
  float light = metal + la * (.34 + .8 * pulse) + lm * (.24 + .55 * pulse);
  vec2 e = max(abs(px - uText.xy) - uText.zw, 0.);
  float fade = smoothstep(13.5, 4.5, vD) * smoothstep(.75, 1.7, vD) * mix(.1, 1., smoothstep(0., 260., length(e))) * smoothstep(uEdge.x, uEdge.x + uEdge.y, px.y) * smoothstep(uEdge.z, uEdge.z - uEdge.w, px.y);
  o = vec4(INK * light * fade * uAlpha + vec3(.0118, .0118, .0196) * uBase, 1.);
}`;

/* the same forms again, solid: polished metal with their grid engraved */
const METAL_VS = COMMON + `
in vec3 a, b; in vec2 uv; uniform mat3 uRa; uniform vec2 uRes, uCa; uniform float uK1; out vec3 vN, vP, vO; out vec2 vUv;
void main() {
  vec3 p = uRa * a; vP = p; vN = uRa * b; vUv = uv; vO = a;
  vec2 q = uCa + vec2(p.x, -p.y) / (1. - p.z * .28) * uK1;
  gl_Position = vec4(q / uRes * vec2(2., -2.) + vec2(-1., 1.), -p.z * .25, 1.);
}`;
const METAL_FS = COMMON + `
in vec3 vN, vP, vO; in vec2 vUv; uniform float uSolid, uTime; uniform vec2 uLines, uLook; out vec4 o;
void main() {
  float n0 = sin(vO.x * 9. + sin(vO.z * 7.) * 1.6) * sin(vO.y * 8. + sin(vO.x * 6.) * 1.4) * sin(vO.z * 9. + 1.7) * .5 + .5;
  float keep = uSolid * 1.3 - .15 - n0; if (keep < 0.) discard;
  vec3 v = normalize(vec3(-vP.xy * .28, 1.)), n = normalize(vN); if (dot(n, v) < 0.) n = -n;
  vec3 r = reflect(-v, n); r.xz = mat2(cos(uLook.x), -sin(uLook.x), sin(uLook.x), cos(uLook.x)) * r.xz; r.y += uLook.y;
  float ndv = max(dot(n, v), 0.), fres = pow(1. - ndv, 4.);
  float c = studio(normalize(r + vP * vec3(.42, .3, .2))) * (.85 + .5 * fres) + .2 * fres;
  vec2 g = vUv * uLines, w = fwidth(g), d = abs(fract(g + .5) - .5) / max(w, vec2(1e-4));
  float cut = max((1. - smoothstep(.4, 1.6, d.x)) * smoothstep(.5, .15, w.x), (1. - smoothstep(.4, 1.6, d.y)) * smoothstep(.5, .15, w.y));
  c = mix(c, c * .35 + .14 * smoothstep(.45, .0, c), cut * .7);
  c += smoothstep(.09, 0., keep) * step(uSolid, .99) * .9;
  c *= clamp(.5 + .42 * (vP.z + .8), .3, 1.1);
  o = vec4(INK * (1. - exp(-c * 1.5)) * 1.12, 1.);
}`;

/* ─── SETUP ────────────────────────────────────────────────── */
const root = document.documentElement, canvas = document.getElementById("field");
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, powerPreference: "high-performance" });
if (!gl) { root.classList.add("no-gl"); dispatchEvent(new Event("scene")); return; }

/* On a phone the page scrolls by itself, a moment ahead of any script. So here
   nothing in the scene has to follow the page: each form holds one place on the
   screen while the text slides over it. It also draws at a steady 30 frames a
   second, and rests while the router's terrain fills the screen. */
const lite = matchMedia("(max-width: 800px), (hover: none) and (pointer: coarse)").matches;
const COUNT = lite ? 15000 : 80000, GRID = lite ? 120 : 180;
const full = new URLSearchParams(location.search).has("full");
const LEVELS = [[1.5, 30, 1], [1.25, 30, 0.6], [1.25, 20, 0.35]];   /* phones: resolution, frames a second, share of the points */
let level = 0, detail = 1, cap = lite ? LEVELS[0][0] : 2, W = 0, H = 0, dpr = 1;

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

const LINES = { belief: [39, 22], index: [24, 15], riemann: [72, 11] };

/* ─── STAGES: which form shows where ───────────────────────── */
const stages = [...document.querySelectorAll("[data-form]")].map(el => ({
  el, slot: el.querySelector(".slot"), form: el.dataset.form, photo: "photo" in el.dataset, text: el.querySelector(".words") || el
}));
const FIT = { face: 1, belief: 0.66, index: 0.92, riemann: 0.84 }, SHIFT = { belief: lite ? -0.2 : 0.1 };
/* names that float over a shape, so that nobody has to guess what it is */
const MARKS = {
  belief: [["Model A", "right 6 in 10", [0, 0.6, -0.95], lite ? 70 : 50], ["Model B", "right 8 in 10", [0.704, 0.77, -0.95], lite ? 40 : 50]],
  index: lite ? [] : [["Your search", "", [0.15, 0.24, 0.98], 50], ["A close match", "", CENTRES[3].map(c => c * 1.04), 50]]
};
const sheet = document.createElement("div"); sheet.id = "marks"; sheet.setAttribute("aria-hidden", "true"); canvas.after(sheet);
const marks = Object.entries(MARKS).flatMap(([form, list]) => list.map(([name, note, at, lean]) => {
  const el = document.createElement("p"); el.append(Object.assign(document.createElement("b"), { textContent: name }), note); sheet.append(el);
  return { form, at, lean, el, shown: 0 };
}));
function mark(form, on, c, R) {
  for (const m of marks) {
    if (m.form !== form) continue;
    const [x, y, z] = m.at, X = R[0] * x + R[3] * y + R[6] * z, Y = R[1] * x + R[4] * y + R[7] * z, Z = R[2] * x + R[5] * y + R[8] * z, w = 1 - Z * 0.28;
    const o = clamp((on - 0.75) * 4) * (form === "index" ? clamp(Z * 4) : 1); m.now = true;
    if (o !== m.shown) { m.shown = o; m.el.style.opacity = o.toFixed(2); }
    if (o) m.el.style.transform = `translate(${(c.x + X / w * c.k).toFixed(1)}px, ${(c.y - Y / w * c.k).toFixed(1)}px) translate(-${m.lean}%, -100%)`;
  }
}
const unmark = () => { for (const m of marks) { if (!m.now && m.shown) { m.shown = 0; m.el.style.opacity = 0; } m.now = false; } };
const pose = (s, time, turn, px, py) => ({
  face: [px * 0.17 + 0.03 * Math.sin(time * 0.5), py * 0.09],
  belief: [-0.4 + px * 0.2 + turn * 0.5 + 0.06 * Math.sin(time * 0.3) + swing * 0.6, 0.42 + py * 0.12 + swing * 0.18],
  index: [-0.15 + 0.42 * Math.sin(time * 0.16) + px * 0.25 + turn * 0.7 + swing * 1.5, 0.2 + py * 0.15 + swing * 0.3],
  riemann: [0.5 + time * 0.12 + px * 0.3 + turn + swing * 1.4, 0.42 + py * 0.2 + swing * 0.25]
})[s.form];
const spin = ([yaw, pitch]) => {
  const c = Math.cos(yaw), s = Math.sin(yaw), C = Math.cos(pitch), S = Math.sin(pitch);
  return [c, S * s, -C * s, 0, C, S, s, -S * c, C * c];   /* columns */
};

function where() {
  const mid = H / 2, r = stages.map(s => s.el.getBoundingClientRect());
  let i = 0; while (i < stages.length - 1 && r[i + 1].top + 0.3 * H < mid) i++;
  const at = { a: stages[i], b: stages[i], t: 0, scatter: 0, alpha: 1 };
  const next = stages[i + 1];
  if (next) {
    const near = r[i + 1].top - r[i].bottom < H, half = 0.7 * H;
    const from = r[i].bottom - (near ? 0.32 : 0.1) * H, to = r[i + 1].top + 0.3 * H, gone = mid - from, gap = to - from;
    if (near) { if (gone > 0) { at.b = next; at.t = clamp(gone / gap); } }
    else if (gone > 0 && gone < half) { at.scatter = gone / half; at.alpha = 1 - at.scatter; }
    else if (gone > gap - half) { at.a = at.b = next; at.scatter = (gap - gone) / half; at.alpha = 1 - at.scatter; }
    else if (gone > 0) at.alpha = 0;
  }
  return at;
}
const place = s => {
  const r = s.slot.getBoundingClientRect(); let top = r.top;
  /* on a phone: where the slot stands when its section reaches the top of the screen */
  if (lite) top = s.form === "face" ? r.top - s.el.getBoundingClientRect().top : (s.form === "belief" ? 0.56 : 0.47) * H - r.height / 2;
  const k = (s.form === "face" ? r.width : Math.min(r.width, r.height * 1.25)) / 2 * FIT[s.form];
  return { x: r.left + r.width / 2 + k * (SHIFT[s.form] || 0), y: top + r.height / 2, k, top, height: r.height };
};

/* ─── HOW FAST THE PAGE MOVES ──────────────────────────────────
   rush is 0 while you read and 1 in a fast scroll. It rises at once and falls
   slowly. The shapes swing with it and settle, the dust trails behind, and the
   lights in the landscape race, so a fast scroll has a look of its own. */
let pageY = scrollY, speed = 0, rush = 0, swing = 0, swung = 0, pull = 0, flow = 0;
function pace(dt) {
  const y = scrollY, v = clamp((y - pageY) / Math.max(dt, 0.004), -9000, 9000); pageY = y;
  speed += (v - speed) * Math.min(1, dt * 20);
  const want = ease(clamp((Math.abs(speed) - 700) / 1300)); rush = want > rush ? want : rush + (want - rush) * (1 - Math.exp(-dt / 0.35));
  for (let i = 0; i < 2; i++) { swung += (speed * 0.0062 - 58 * swing - 9 * swung) * dt / 2; swing += swung * dt / 2; }
  pull += (clamp(speed * 0.035, -190, 190) - pull) * (1 - Math.exp(-dt / 0.14));
  flow += dt * (1.2 + 6 * rush);
}
/* How much of a form is metal, 0 to 1. It sets while it comes onto the screen
   and turns back into dust only as it leaves. In a fast scroll it stays metal
   for as long as any of it shows, so there is always something whole to see. */
function metalOf(s, at, st, dt) {
  let on, shows;
  if (lite) {
    const r = s.el.getBoundingClientRect(); shows = r.top < 0.72 * H && r.bottom > 0.3 * H;
    on = s === st.a ? 1 - Math.max((st.t - 0.12) / 0.3, (st.scatter - 0.25) / 0.4) : (st.t - 0.46) / 0.3;
  } else {
    const c = at.y / H; shows = at.y - at.k < 1.1 * H && at.y + at.k > -0.05 * H;
    on = Math.min((1.14 - c) / 0.26, (c + 0.06) / 0.24);
  }
  on = clamp(Math.max(on, shows ? rush * 2.5 : 0));
  if (still) return on;
  s.on ||= 0; return s.on += (on - s.on) * (on > s.on ? 1 - Math.exp(-dt / (rush > 0.4 ? 0.02 : 0.1)) : 1 - Math.exp(-dt / 0.16));
}

/* ─── THE LAMP ─────────────────────────────────────────────────
   It hangs in front of the portrait, where the mouse is. Left alone it drifts
   near where the photographer's light was. On a phone it swings slowly from
   side to side, and comes to your finger when you tap. */
const lamp = { x: 0.75, y: 0.5, z: 0.9, on: 0, tap: null, until: 0 };
function aim(A, time, dt) {
  let x, y, z;
  const at = ptr.seen ? ptr : clock < lamp.until ? lamp.tap : null;
  if (at) { x = clamp(((ptr.seen ? ptr.tx : at.x) - A.x) / A.k, -1.7, 1.5); y = clamp((A.y - (ptr.seen ? ptr.ty : at.y)) / A.k, -0.25, 1.3);   /* never from below */ z = 0.62 + 0.3 * Math.min(1, Math.hypot(x, y)); }
  else if (lite) { x = 1.15 * Math.sin(time * 0.55 + 0.7); y = 0.45 + 0.2 * Math.cos(time * 0.4); z = 0.85; }
  else { x = 0.75 + 0.45 * Math.sin(time * 0.45); y = 0.5 + 0.15 * Math.cos(time * 0.37); z = 0.9; }
  if (show < 1 && !at) x -= 1.9 * (1 - part(0.35, 1));   /* in the opening it sweeps in from the dark side */
  const k = still || show < 0.35 ? 1 : 1 - Math.exp(-dt / (at ? 0.13 : 0.6)); lamp.x += (x - lamp.x) * k; lamp.y += (y - lamp.y) * k; lamp.z += (z - lamp.z) * k;
}

/* ─── RUN ──────────────────────────────────────────────────── */
const ptr = { x: 0, y: 0, tx: 0, ty: 0, on: 0, seen: false };
addEventListener("pointermove", e => { ptr.tx = e.clientX; ptr.ty = e.clientY; if (!ptr.seen) { ptr.x = ptr.tx; ptr.y = ptr.ty; } ptr.seen = e.pointerType === "mouse" || ptr.seen; }, { passive: true });
const drop = { now: false, t: -99, w: null };
addEventListener(lite ? "click" : "pointerdown", e => { drop.now = true; lamp.tap = { x: e.clientX, y: e.clientY }; lamp.until = clock + 5; }, { passive: true });
document.addEventListener("mouseleave", () => { ptr.seen = false; });

/* ─── THE OPENING ──────────────────────────────────────────────
   About two seconds: points of light gather into the portrait while the land
   rises, the photo comes up inside them as the lamp is turned on, and then the
   name appears (motion.js). It never holds anything up: a scroll, a key or a
   click runs it straight to the end, and someone who has been here before gets
   it at twice the pace. */
let show = 1;   /* 0 at the first frame, 1 when it is over */
const part = (a, b) => ease(clamp((show - a) / (b - a)));

let clock = 0, off = false, ending = new AbortController();
async function start() {
  const life = { signal: ending.signal };
  const [photo, map] = await Promise.all([bitmap("me.webp"), bitmap("me-depth.webp")]);
  const point = program(POINT_VS, POINT_FS), face = program(FACE_VS, FACE_FS), land = program(LAND_VS, LAND_FS), metal = program(METAL_VS, METAL_FS);
  texture(photo, 0); texture(map, 1); heights(map);

  const seeds = new Float32Array(COUNT * 4).map(Math.random);
  const seedBuf = buffer(seeds), forms = { face: buffer(portrait(photo, map, COUNT)) };
  const solids = {}, load = m => ({ pos: buffer(m.pos), nor: buffer(m.nor), uv: buffer(m.uv), tri: buffer(m.tri, gl.ELEMENT_ARRAY_BUFFER), n: m.tri.length });
  const make = name => forms[name] ||= buffer(FORMS[name](COUNT, lite)), solid = name => solids[name] ||= load(SOLIDS[name](lite));
  const names = ["belief", "index", "riemann"], arrived = [];
  let ready = 0, helper = null;
  const N = GRID, grid = new Float32Array((N + 1) * (N + 1) * 2), tri = new Uint16Array(N * N * 6);
  for (let y = 0, k = 0; y <= N; y++) for (let x = 0; x <= N; x++) { grid[k++] = x / N; grid[k++] = y / N; }
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * (N + 1) + x; tri.set([i, i + 1, i + N + 1, i + 1, i + N + 2, i + N + 1], k); k += 6; }
  const gridBuf = buffer(grid), triBuf = buffer(tri, gl.ELEMENT_ARRAY_BUFFER);
  const attr = (i, buf, size) => { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 0, 0); };

  const only = i => { for (let k = 0; k < 4; k++) if (k !== i) gl.disableVertexAttribArray(k); };

  function size() {
    W = canvas.clientWidth; H = lite ? canvas.clientHeight : innerHeight; dpr = Math.min(devicePixelRatio || 1, cap);
    const h = canvas.clientHeight; canvas.width = Math.round(W * dpr); canvas.height = Math.round(h * dpr);
    size.h = h; dirty = true;
  }
  let dirty = true, born = 0, last = 0, slow = 0, frames = 0, moved = 0, circle = null, melt = 0, quiet = 0;
  /* a phone's address bar opens and closes as you scroll; only a new width is a new size */
  addEventListener("resize", () => { if (!lite || canvas.clientWidth !== W) size(); }, life);
  addEventListener("scroll", () => { dirty = true; moved = performance.now(); }, { passive: true, ...life });
  size();

  /* on a phone the words slide over the dust, so it dims as they do */
  const shade = st => 1 - 0.65 * Math.max(st.a.photo ? melt / 0.6 * (1 - st.t) : 0, st.b.form === "face" && !st.b.photo ? clamp(-st.b.el.getBoundingClientRect().top / (0.35 * H)) : 0);

  /* while the router's terrain is what you look at, this scene rests */
  const arena = document.getElementById("arena");
  const covered = () => { if (!arena) return false; const r = arena.getBoundingClientRect(); return r.top < 0.55 * H && r.bottom > 0.45 * H; };

  function draw(now, dt) {
    const time = still ? 6 : lite ? clock : now / 1000, rise = show < 1 ? 1 - Math.pow(1 - clamp(show / 0.92), 3) : 1, Hc = size.h;
    const st = where(), A = place(st.a), B = st.b === st.a ? A : place(st.b);
    const px = ptr.seen ? (ptr.x / W - 0.5) * 2 : 0.5 * Math.sin(time * 0.4), py = ptr.seen ? (ptr.y / H - 0.5) * 2 : 0.4 * Math.cos(time * 0.33);
    const turn = (s, r) => { const b = s.el.getBoundingClientRect(); return clamp((H / 2 - b.top) / b.height) - 0.5; };
    const Ra = spin(pose(st.a, time, turn(st.a), px, py)), Rb = spin(pose(st.b, time, turn(st.b), px, py));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.0118, 0.0118, 0.0196, 1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND);

    /* the landscape. It stands behind the portrait at both ends of the page,
       and in between the camera circles it as you scroll */
    const ends = stages.filter(s => s.form === "face").map(s => ({ s, b: s.el.getBoundingClientRect() }));
    const first = ends[0].b.bottom, final = ends[ends.length - 1].b.top; let base = 1;
    const ground = (c, F, cy, cam, orbit, alpha, edge, text) => {
      /* where the cursor's ray meets the ground */
      const C = Math.cos(cam[2]), S = Math.sin(cam[2]), rx = (ptr.x - c) / F, ry = -(ptr.y - cy) / F, up = ry * C - S, fwd = ry * S + C;
      const far = up < -0.2 ? Math.min(cam[0] / -up, 6) : 6;
      const zx = 1.5 * Math.sin(time * 0.23) - 1, zy = 0.9 + 0.8 * Math.cos(time * 0.19);
      const flat = [zx + (rx * far * 0.5 - zx) * ptr.on, zy + ((fwd * far - cam[1]) * 0.5 - zy) * ptr.on];
      const co = Math.cos(orbit), si = Math.sin(orbit), dx = flat[0], dy = flat[1] - 1, at = [co * dx - si * dy, si * dx + co * dy + 1];
      if (drop.now) { drop.w = at; drop.t = time; drop.now = false; }
      const w = drop.w || [0, 0];
      gl.enable(gl.DEPTH_TEST); gl.useProgram(land.p); const u = land.u;
      if (base) gl.disable(gl.BLEND); else { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); }
      gl.uniform1f(u.uTime, time); gl.uniform1f(u.uAlpha, alpha * (show < 1 ? part(0, 0.5) : 1)); gl.uniform1f(u.uDpr, dpr); gl.uniform1f(u.uH, canvas.height); gl.uniform1f(u.uF, F); gl.uniform1f(u.uBase, base);
      gl.uniform2f(u.uRes, W, Hc); gl.uniform2f(u.uC, c - px * 14, cy); gl.uniform2f(u.uZ, at[0], at[1]); gl.uniform4f(u.uEdge, ...edge); gl.uniform3f(u.uCam, cam[0], cam[1], cam[2]);
      gl.uniform4f(u.uTurn, co, si, 0, 1); gl.uniform3f(u.uDrop, w[0], w[1], drop.w ? Math.min(time - drop.t, 9) : 9); gl.uniform4f(u.uText, ...text); gl.uniform2f(u.uRush, flow, rush); gl.uniform1f(u.uRise, rise);
      only(3); attr(3, gridBuf, 2); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triBuf); gl.drawElements(gl.TRIANGLES, tri.length, gl.UNSIGNED_SHORT, 0);
      gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); base = 0;
    };
    /* behind Experience, Skills and About it drops to a third, so the words stand clear */
    const index = stages.find(s => s.form === "index"), hush = index ? Math.min(clamp((0.85 * H - index.el.getBoundingClientRect().top) / (0.6 * H)), clamp((final - 0.25 * H) / (0.6 * H))) : 0;
    quiet = still ? hush : quiet + (hush - quiet) * (1 - Math.exp(-dt / 0.2));
    if (first < H + 60 && final > -240) {
      let down = -ends[0].b.top / H;
      down = circle = circle === null || still ? down : circle + (down - circle) * (1 - Math.exp(-dt / (lite ? 0.26 : 0.09)));   /* it glides after the page */
      ground(W / 2, H * 0.95, H * 0.34, [1.55 + 0.3 * Math.sin(down * 0.7) - py * 0.1, 4.3, 0.24 + py * 0.015], down * 0.3 + time * 0.012,
        (W < 800 ? 0.5 : 0.58) * (1 - 0.66 * quiet), [first - 260, 300, final + 300, 360], [-9999, 0, 1, 1]);
    }
    for (const { s, b } of ends) {
      if (b.bottom < 0 || b.top > H) continue;
      const c = place(s), t = s.text.getBoundingClientRect();
      ground(c.x, Math.min(b.height, H) * 0.95, c.top + c.height * 0.33, [1.3 - py * 0.12, 4.3, 0.2 + py * 0.015], 0,
        s.photo ? 1 : 0.8, [b.top - 80, 120, b.bottom, 320], [t.left + t.width / 2, t.top + t.height / 2, t.width * 0.42, t.height * 0.4]);
    }

    /* the photo; it breaks up from the shoulders to the hair as you scroll */
    melt = lite ? clamp((-ends[0].b.top - 30) / (0.6 * H)) * 0.6 : 0;
    const cut = 0.8 - 1.25 * ease(clamp(Math.max(st.t, st.scatter, melt) * (1 - 0.75 * rush) / 0.6)) - (show < 1 ? 1.15 * (1 - part(0.4, 0.86)) : 0);   /* it stays whole while it leaves in a hurry */
    if (st.a.photo && cut > -0.3) {
      aim(A, time, dt);
      gl.useProgram(face.p); const u = face.u;
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1i(u.uImg, 0); gl.uniform1i(u.uMap, 1); gl.uniform1i(u.uHeight, 2); gl.uniformMatrix3fv(u.uRa, false, Ra); gl.uniform2f(u.uRes, W, Hc); gl.uniform2f(u.uCa, A.x, A.y); gl.uniform2f(u.uK, A.k, A.k);
      gl.uniform1f(u.uTime, time); gl.uniform1f(u.uCut, cut); gl.uniform1f(u.uAlpha, show < 1 ? part(0.4, 0.8) : 1);
      gl.uniform1f(u.uOn, still ? 0 : 1); gl.uniform3f(u.uLamp, lamp.x, lamp.y, lamp.z);
      only(3); attr(3, gridBuf, 2);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triBuf); gl.drawElements(gl.TRIANGLES, tri.length, gl.UNSIGNED_SHORT, 0);
    }

    /* the metal, once the points have found their places */
    let set = 0; gl.enable(gl.DEPTH_TEST);
    for (const s of stages) if (s !== st.a && s !== st.b) s.on = 0;
    for (const [s, at, R] of st.a === st.b ? [[st.a, A, Ra]] : [[st.a, A, Ra], [st.b, B, Rb]]) {
      if (!SOLIDS[s.form]) continue;
      const on = clamp(metalOf(s, at, st, dt) * 1.04 - 0.02); if (!on) continue;
      const m = solid(s.form), u = metal.u; set = Math.max(set, on); mark(s.form, on, at, R);
      gl.useProgram(metal.p); gl.disable(gl.BLEND); only(-1); attr(0, m.pos, 3); attr(1, m.nor, 3); attr(3, m.uv, 2);
      gl.uniformMatrix3fv(u.uRa, false, R); gl.uniform2f(u.uRes, W, Hc); gl.uniform2f(u.uCa, at.x, at.y); gl.uniform1f(u.uK1, at.k); gl.uniform1f(u.uSolid, on); gl.uniform1f(u.uTime, time);
      gl.uniform2f(u.uLines, ...LINES[s.form]); gl.uniform2f(u.uLook, px * 0.5 + 0.12 * Math.sin(time * 0.4), py * 0.12);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.tri); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0);
      gl.enable(gl.BLEND);
    }

    unmark();

    /* the points */
    gl.depthMask(false);
    if (st.alpha > 0.01) {
      gl.useProgram(point.p); const u = point.u, n = Math.floor(COUNT * detail);
      gl.blendFunc(gl.ONE, gl.ONE); only(-1);
      attr(0, make(st.a.form), 4); attr(1, make(st.b.form), 4); attr(2, seedBuf, 4);
      gl.uniformMatrix3fv(u.uRa, false, Ra); gl.uniformMatrix3fv(u.uRb, false, Rb);
      gl.uniform2f(u.uRes, W, Hc); gl.uniform2f(u.uCa, A.x, A.y); gl.uniform2f(u.uCb, B.x, B.y); gl.uniform2f(u.uK, A.k, B.k);
      gl.uniform2f(u.uPhoto, st.a.photo ? 1 : 0, 0);
      gl.uniform1f(u.uT, st.t); gl.uniform1f(u.uTime, time); gl.uniform1f(u.uScatter, st.scatter); gl.uniform1f(u.uCut, cut); gl.uniform1f(u.uDpr, dpr); gl.uniform1f(u.uPull, pull); gl.uniform1f(u.uOpen, show < 1 ? clamp(show / 0.72) : 1);
      gl.uniform1f(u.uSize, clamp(Math.max(A.k, B.k) / 330, 0.8, 1.35) * 1.5); gl.uniform1f(u.uAlpha, st.alpha * (0.85 - 0.5 * set) / Math.sqrt(detail) * (show < 1 ? part(0, 0.12) * (1.8 - 1.3 * part(0.12, 0.5) + 0.5 * part(0.8, 1)) : 1) * (lite ? shade(st) : 1));
      gl.uniform1f(u.uGlow, 0); gl.drawArrays(gl.POINTS, 0, n);
      gl.uniform1f(u.uGlow, 1); gl.drawArrays(gl.POINTS, 0, Math.floor(n / 9));
    }
    gl.disable(gl.DEPTH_TEST);
  }

  function loop(now) {
    if (off) return;
    requestAnimationFrame(loop);
    if (!born) {
      born = last = now; root.classList.add("gl"); root.classList.remove("no-gl");
      if (root.classList.contains("opening") && !still) show = 0;
      dispatchEvent(new Event("scene"));
    }
    if ((still && !dirty) || document.hidden) return;
    if (lite && !still) { watch(now); if (now - last < 1000 / (show < 1 ? 60 : LEVELS[level][1]) - 5) return; if (covered()) { last = now; return; } }
    const dt = Math.min(now - last, 100); last = now; dirty = false; clock += dt / 1000;
    const k = 1 - Math.pow(0.002, dt / 1000);
    ptr.x += (ptr.tx - ptr.x) * k; ptr.y += (ptr.ty - ptr.y) * k; ptr.on += ((ptr.seen ? 1 : 0) - ptr.on) * k;
    if (arrived.length) { const m = arrived.shift(); ready++; if (!forms[m.name]) forms[m.name] = buffer(m.points); if (!solids[m.name]) solids[m.name] = load(m.solid); }
    if (show < 1) show = Math.min(1, show + Math.min(dt, 40) / 1000 / (root.classList.contains("opening") ? root.classList.contains("again") ? 0.95 : 1.9 : 0.35));
    pace(dt / 1000); draw(now, dt / 1000);
    /* on slower machines, draw fewer points at a lower resolution, but never switch in the middle of a scroll */
    if (full || still || lite) return;
    slow += dt; frames++;
    if (frames >= 45 && now - moved > 300) {
      const ms = slow / frames; slow = frames = 0;
      if (ms > 27 && detail > 0.3) { detail *= 0.62; cap = cap > 1.5 ? 1.5 : cap > 1.25 ? 1.25 : 1; size(); }
    }
  }
  /* a phone that can't keep up gets a lighter scene, but never in the middle of a scroll */
  let tick = 0;
  function watch(now) {
    const gap = now - tick; tick = now;
    if (gap > 250 || full) { slow = frames = 0; return; }
    slow += gap; frames++;
    if (frames < 60 || now - moved < 400) return;
    const ms = slow / frames; slow = frames = 0;
    if (ms > 24 && level < LEVELS.length - 1) { [cap, , detail] = LEVELS[++level]; size(); }
  }
  requestAnimationFrame(loop);

  /* The other forms are worked out beside the page, and handed to the graphics
     card one a frame. Where a page may not have a helper, they are built here,
     between frames. */
  const idle = window.requestIdleCallback || (f => setTimeout(f, 120));
  const jobs = names.flatMap(f => [() => make(f), () => solid(f)]);
  const next = () => { if (off || !jobs.length) return; if (performance.now() - moved > 200) jobs.shift()(); idle(next); };
  try {
    helper = new Worker("forms.js"); life.signal.addEventListener("abort", () => helper.terminate());
    helper.onmessage = e => { arrived.push(e.data); if (arrived.length + ready === names.length) helper.terminate(); };
    helper.onerror = () => { helper.terminate(); idle(next); };
    names.forEach(name => helper.postMessage({ name, count: COUNT, lite }));
  } catch { idle(next); }
}
/* a phone may take the 3D away from a page to save memory. The page then shows
   its still pictures, and the scene comes back by itself when it can */
const fail = err => { console.warn("Scene off:", err); root.classList.remove("gl"); root.classList.add("no-gl"); };
canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); off = true; ending.abort(); root.classList.remove("gl"); root.classList.add("no-gl"); });
canvas.addEventListener("webglcontextrestored", () => { off = false; ending = new AbortController(); start().catch(fail); });
start().catch(fail);
})();
