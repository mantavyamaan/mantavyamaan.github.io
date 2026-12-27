/* The shapes: the math behind each section, worked out as points and as solid
   surfaces. The page loads this file, and also runs it beside itself as a
   worker, so that building a shape never holds up a scroll. */
var Forms = (() => {
"use strict";

/* ─── THE FORMS ────────────────────────────────────────────────
   Each one fills an array with a position and a packed colour per point:
   x, y, z in about -1..1, then floor(light * 63) + hue. */
const TAU = Math.PI * 2;
const pack = (light, hue) => Math.floor(Math.max(0, Math.min(1, light)) * 63) + Math.min(0.98, ((hue % 1) + 1) % 1 * 0.98);
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random());

/* rows of Beta(qn, (1-q)n) for two models, from 6 results to 400,
   sampled from 0.22 to 0.97 and scaled so both ends are readable */
function belief(rows, steps) {
  const table = [];
  for (let l = 0; l < rows; l++) {
    const seen = 6 * Math.pow(400 / 6, l / (rows - 1));
    table.push([0.6, 0.82].map(q => {
      const a = q * seen, b = (1 - q) * seen, f = x => (a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x);
      let sum = 0; const top = f((a - 1) / (a + b - 2));
      for (let i = 0; i < 300; i++) sum += Math.exp(f((i + 0.5) / 300) - top) / 300;
      return Float32Array.from({ length: steps + 1 }, (_, i) => Math.pow(Math.exp(f(Math.min(0.9985, 0.22 + 0.75 * i / steps)) - top) / sum / 21, 0.6));
    }));
  }
  return table;
}
const CENTRES = Array.from({ length: 18 }, (_, i) => {
  const y = 1 - 2 * (i + 0.5) / 18, r = Math.sqrt(1 - y * y), a = i * Math.PI * (3 - Math.sqrt(5));
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});

const FORMS = {
  /* What the router believes about two models, as Beta(qn, (1-q)n).
     Front to back: 6 results seen, up to 400. */
  belief(n, lite) {
    const out = new Float32Array(n * 4), lanes = 60, steps = lite ? 240 : 480, table = belief(lanes, steps);
    for (let k = 0; k < n; k++) {
      const l = k % lanes, x = 0.22 + 0.75 * Math.random(), i = Math.min(steps, Math.round((x - 0.22) / 0.75 * steps));
      const a = table[l][0][i], b = table[l][1][i], h = Math.max(a, b), v = l / (lanes - 1);
      out[k * 4] = (x - 0.6) * 3.2;
      out[k * 4 + 1] = h * 1.25 - 0.55;
      out[k * 4 + 2] = 0.95 - v * 1.9;
      out[k * 4 + 3] = pack(0.1 + h * 1.15, b > a ? 0.48 + h * 0.42 : 0.18 - h * 0.18);
    }
    return out;
  },

  /* A vector index: things that mean the same sit close together on a sphere.
     The arcs join one search to its nearest neighbours. */
  index(n) {
    const out = new Float32Array(n * 4), centres = CENTRES.length, C = CENTRES;
    const norm = p => { const l = Math.hypot(...p); return p.map(c => c / l); };
    const q = norm([0.15, 0.2, 1]);
    const near = C.map((c, i) => [c[0] * q[0] + c[1] * q[1] + c[2] * q[2], i]).sort((a, b) => b[0] - a[0]).slice(0, 4).map(e => e[1]);
    for (let k = 0; k < n; k++) {
      const pick = Math.random(); let p, r = 0.92, light, hue;
      if (pick < 0.56) {
        const i = Math.floor(Math.random() * centres), s = 0.09 + 0.05 * (i % 3);
        p = norm(C[i].map(c => c + gauss() * s)); r += Math.abs(gauss()) * 0.05; hue = i / centres; light = 0.62;
      } else if (pick < 0.72) {
        const c = C[near[Math.floor(Math.random() * 4)]], t = Math.random(), e = t * t * (3 - 2 * t);
        p = norm(q.map((v, j) => v * (1 - e) + c[j] * e)); r += Math.sin(t * Math.PI) * 0.1; hue = C.indexOf(c) / centres; light = 0.8;
      } else if (pick < 0.9) {
        const m = Math.random() < 0.5, a = Math.random() * TAU, g = Math.floor(Math.random() * 12) / 12 * Math.PI;
        p = m ? [Math.cos(g) * Math.sin(a), Math.cos(a), Math.sin(g) * Math.sin(a)] : [Math.sin(g) * Math.cos(a), Math.cos(g), Math.sin(g) * Math.sin(a)];
        hue = 0.55; light = 0.16;
      } else { p = norm([gauss(), gauss(), gauss()]); r = 0.92 + Math.random() * 0.16; hue = Math.random(); light = 0.24; }
      out.set([p[0] * r, p[1] * r, p[2] * r, pack(light, hue)], k * 4);
    }
    return out;
  },

  /* The Riemann surface of w^3 = z. Height is Re w, shade follows the phase of w. */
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

/* ─── SOLIDS ───────────────────────────────────────────────── */
function surface(nu, nv, at) {
  const w = nu + 1, h = nv + 1, pos = new Float32Array(w * h * 3), nor = new Float32Array(w * h * 3), uv = new Float32Array(w * h * 2), tri = new Uint32Array(nu * nv * 6);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) { pos.set(at(i / nu, j / nv), k * 3); uv[k * 2] = i / nu; uv[k * 2 + 1] = j / nv; }
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 3) {
    const e = (j * w + Math.min(nu, i + 1)) * 3, f = (j * w + Math.max(0, i - 1)) * 3, g = (Math.min(nv, j + 1) * w + i) * 3, q = (Math.max(0, j - 1) * w + i) * 3;
    const ax = pos[e] - pos[f], ay = pos[e + 1] - pos[f + 1], az = pos[e + 2] - pos[f + 2], bx = pos[g] - pos[q], by = pos[g + 1] - pos[q + 1], bz = pos[g + 2] - pos[q + 2];
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.sqrt(x * x + y * y + z * z) || 1;
    nor[k] = x / l; nor[k + 1] = y / l; nor[k + 2] = z / l;
  }
  for (let j = 0, k = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * w + i; tri[k++] = q; tri[k++] = q + 1; tri[k++] = q + w; tri[k++] = q + 1; tri[k++] = q + w + 1; tri[k++] = q + w; }
  return { pos, nor, uv, tri };
}
const SOLIDS = {
  belief(lite) {
    const rows = lite ? 70 : 110, cols = lite ? 200 : 420, table = belief(rows + 1, cols);
    return surface(cols, rows, (u, v) => {
      const row = table[Math.round(v * rows)], i = Math.round(u * cols), h = Math.max(row[0][i], row[1][i]);
      return [(0.22 + 0.75 * u - 0.6) * 3.2, h * 1.25 - 0.55, 0.95 - v * 1.9];
    });
  },
  index(lite) {
    return surface(lite ? 140 : 240, lite ? 88 : 150, (u, v) => {
      const t = u * TAU, p = v * Math.PI, d = [Math.sin(p) * Math.cos(t), Math.cos(p), Math.sin(p) * Math.sin(t)];
      let r = 0.72; for (const c of CENTRES) r += 0.2 * Math.exp(26 * (c[0] * d[0] + c[1] * d[1] + c[2] * d[2] - 1));
      return d.map(x => x * r);
    });
  },
  riemann(lite) {
    return surface(lite ? 270 : 540, lite ? 34 : 60, (u, v) => {
      const a = u * 3 * TAU, r = v * v * 0.35 + v * 0.65;
      return [r * Math.cos(a) * 1.05, Math.cbrt(r) * Math.cos(a / 3) * 0.72, r * Math.sin(a) * 1.05];
    });
  }
};
return { FORMS, SOLIDS, CENTRES, pack };
})();
if (typeof document === "undefined") onmessage = ({ data: { name, count, lite } }) => {
  const points = Forms.FORMS[name](count, lite), solid = Forms.SOLIDS[name](lite);
  postMessage({ name, points, solid }, [points.buffer, solid.pos.buffer, solid.nor.buffer, solid.uv.buffer, solid.tri.buffer]);
};
