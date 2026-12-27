/* What moves with the page: headings cut from metal, slabs that swing up as you
   reach them, light that travels along the edges, and four small 3D figures in
   Skills. No libraries. */
(() => {
"use strict";
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const all = (q, el = document) => [...el.querySelectorAll(q)];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/* touch screens: the same moves with less depth, and nothing tied to the scroll */
const lite = matchMedia("(max-width: 800px), (hover: none) and (pointer: coarse)").matches;
let width = innerWidth;   /* a phone's address bar changes the height all the time; only a new width is a new layout */
const resized = f => addEventListener("resize", () => { if (!lite || innerWidth !== width) f(); });

/* ─── HEADINGS, LETTER BY LETTER ───────────────────────────── */
const headings = all("[data-metal]");
function cut(el) {
  const text = el.textContent, size = parseFloat(getComputedStyle(el).fontSize), node = el.firstChild, range = document.createRange();
  /* remember where each letter sits, so that kerning survives the cut */
  const left = [...text].map((_, i) => { range.setStart(node, i); range.setEnd(node, i + 1); const r = range.getBoundingClientRect(); return [r.left, r.top]; });
  const say = Object.assign(document.createElement("span"), { className: "sr", textContent: text }), show = document.createElement("span");
  show.setAttribute("aria-hidden", "true"); show.className = "cut";
  let k = 0, word = null; const letters = [];
  [...text].forEach((c, i) => {
    if (c === " ") { word = null; show.append(" "); return; }
    if (!word) { word = document.createElement("span"); word.className = "w"; show.append(word); }
    const l = document.createElement("span"); l.className = "l"; l.textContent = l.dataset.c = c; l.style.setProperty("--i", k++); word.append(l); letters.push([l, i]);
  });
  el.replaceChildren(say, show);
  const widths = letters.map(([l]) => l.offsetWidth ? l.getBoundingClientRect().width : 0);
  letters.forEach(([l, i], n) => {
    const next = left[i + 1]; if (!next || text[i + 1] === " " || Math.abs(next[1] - left[i][1]) > 2 || !widths[n]) return;
    const fix = (next[0] - left[i][0] - widths[n]) / size; if (Math.abs(fix) > 0.002 && Math.abs(fix) < 0.2) l.style.marginRight = fix.toFixed(4) + "em";
  });
  el.classList.add("ready");
}
const lay = () => headings.forEach(h => { const x = h.getBoundingClientRect().left; all(".l", h).forEach(l => l.style.setProperty("--x", (l.getBoundingClientRect().left - x).toFixed(1) + "px")); });
const fonts = document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2500))]) : Promise.resolve();
const cutting = fonts.then(() => {
  /* measure with the letters at rest */
  document.documentElement.classList.add("cutting"); headings.forEach(cut); lay(); document.documentElement.classList.remove("cutting");
});
resized(lay);

/* ─── DRAWINGS GET A THICKNESS ─────────────────────────────── */
all(".how svg").forEach(svg => all("rect.d-box, rect.d-hot, g.d-box rect", svg).forEach(r => {
  const side = r.cloneNode(); side.setAttribute("class", "d-side" + (r.classList.contains("d-hot") ? " lit" : "")); side.setAttribute("y", +r.getAttribute("y") + 7); r.before(side);
}));

/* ─── ENTRANCES ────────────────────────────────────────────────
   Every heading and slab waits just below the screen and makes its entrance by
   the clock, never by the scroll, so it always finishes, wherever you stop.
   Scroll slowly and it swings all the way up in front of you. Scroll fast and it
   starts early, before it reaches the screen, with a shorter swing, so what
   flies past is whole and readable, and settles as you land.
   Scroll back up, and what lies far below gets ready to do it again. */
const FAST = 1600;   /* px a second; one turn of a mouse wheel stays below it */
const waits = still ? [] : [
  ...headings.map(el => ({ el, kind: "metal" })),
  ...all(".arena, .wall, .card, .steps li, .skills > div, .study dl div" + (lite ? ", .job" : "")).map(el => ({ el, kind: "slab" })),
  ...all(".lit:not(.lead)").map(el => ({ el, kind: "lit" }))
];
const wait = p => { p.waiting = true; p.kind === "metal" ? p.el.classList.remove("in", "quick", "now") : p.el.dataset.in = "wait"; };
const enter = (p, how) => {
  p.waiting = false;
  if (p.kind === "metal") { p.el.classList.toggle("quick", how === "fast"); p.el.classList.toggle("now", how === "fast" && speed > 4200); p.el.classList.add("in"); }
  else if (how === "none" || (p.kind === "lit" && how === "fast")) delete p.el.dataset.in;
  else p.el.dataset.in = how;
};
addEventListener("animationend", e => { const d = e.target.dataset; if (d && (d.in === "slow" || d.in === "fast") && /^(rise|lit)$/.test(e.animationName)) delete d.in; });
const place = el => { let y = 0; for (; el; el = el.offsetParent) y += el.offsetTop; return y; };   /* where it lies, whatever it is doing */
const measure = () => { waits.forEach(p => { p.top = place(p.el); p.tall = p.el.offsetHeight; }); };

/* ─── THE OPENING ──────────────────────────────────────────────
   The scene starts it (field.js), or a clock does if the scene is late. The name
   swings in once the portrait stands. A scroll, a key or a click ends it at once. */
const root = document.documentElement, hero = waits.find(p => p.el.closest("h1")); let named = !root.classList.contains("opening");
const name = how => { if (named) return; named = true; if (hero) enter(hero, how); };
const finish = () => { if (!root.classList.contains("opening")) return; name("fast"); root.classList.remove("opening", "again", "go"); stops.forEach(s => removeEventListener(s, finish)); };
const stops = ["scroll", "wheel", "touchmove", "pointerdown", "keydown"];
if (!named) {
  const start = () => {
    if (root.classList.contains("go") || !root.classList.contains("opening")) return;
    const beat = root.classList.contains("no-gl") ? 0.3 : root.classList.contains("again") ? 0.5 : 1; root.style.setProperty("--beat", beat); root.classList.add("go");
    setTimeout(() => cutting.then(() => name("slow")), 1150 * beat); setTimeout(finish, 2300 * beat + 500);
  };
  if (scrollY > innerHeight * 0.3) requestAnimationFrame(finish);
  else { addEventListener("scene", start, { once: true }); setTimeout(start, 1100); stops.forEach(s => addEventListener(s, finish, { passive: true })); }
}

let y0 = scrollY, t0 = 0, speed = 0;
function direct() {
  const y = scrollY, H = innerHeight, now = performance.now(), dy = y - y0, dt = Math.max(now - t0, 8);
  /* the first step of a scroll comes after a rest, so it says little about speed */
  speed = dt > 120 ? Math.abs(dy) / 0.12 : speed * 0.4 + Math.abs(dy) / dt * 1000 * 0.6; y0 = y; t0 = now;
  const fast = speed > FAST || Math.abs(dy) > H * 0.8, line = y + H + (fast ? speed * 0.18 : -36);
  for (const p of waits) {
    if (p === hero && !named) continue;
    if (p.waiting) { if (p.top < line) enter(p, p.top + p.tall < y ? "none" : fast ? "fast" : "slow"); }
    else if (p.top > y + H * 1.9) wait(p);
  }
}

/* ─── LIGHT THAT FOLLOWS THE SCROLL ────────────────────────── */
/* one streak runs along each heading. It glides after the page, so it is still
   moving when you land */
const glow = headings.map(el => ({ el, at: null }));
function streaks() {
  const H = innerHeight; let busy = false;
  for (const g of glow) {
    const r = g.el.getBoundingClientRect(); if (r.bottom < -50 || r.top > H + 50) { g.at = null; continue; }
    const to = (1 - (r.top + r.height / 2) / H) * 1.5 * Math.max(r.width, 300) - 120, was = g.at;
    g.at = was === null || still ? to - (still ? 0 : 160) : was + (to - was) * 0.14; if (Math.abs(to - g.at) > 1) busy = true;
    g.el.style.setProperty("--sheen", g.at.toFixed(0) + "px");
  }
  return busy;
}
/* ─── THE STACK OF JOBS ────────────────────────────────────────
   The boxes slide over one another and stay straight. Each stops below the strip
   that holds the company, the role and the dates of the one before. They stack
   only where every box still shows whole when it stops, so nothing is covered
   before it could be read. In a low window they first draw in a little, and if
   that is not enough they simply follow one another. The browser does the rest
   by itself, so it is right at any speed, and on the way back up. */
const pile = document.querySelector(".jobs"), jobs = all(".job"), side = document.querySelector(".beside > .side"), GAP = 34;
function pin() {
  if (lite || still || !jobs.length) return;
  const H = innerHeight; let end = 0;
  const fit = first => {
    let at = first; const p = jobs.map(j => { const head = j.querySelector(".head"), r = { at, end: at + j.offsetHeight }; at += head.offsetTop + head.offsetHeight + 16; return r; });
    end = Math.max(...p.map(r => r.end)); if (end > H - 14) return false;
    /* all three let go at the same moment, so the strips stay clear to the end */
    p.forEach((r, i) => { const s = jobs[i].style; s.setProperty("--at", r.at + "px"); s.setProperty("--under", end - r.end + "px"); if (i) s.setProperty("--over", GAP - (end - p[i - 1].end) + "px"); });
    return true;
  };
  pile.classList.remove("low"); let ok = fit(92);
  if (!ok) { pile.classList.add("low"); ok = fit(82); if (!ok) pile.classList.remove("low"); }
  pile.classList.toggle("pile", ok);
  /* the metal ball beside them holds on for just as long */
  pile.style.marginBottom = ok ? Math.max(0, parseFloat(getComputedStyle(side).top) + side.offsetHeight - end) + "px" : "";
}

let asked = false, moved = false;
const ask = () => { if (!asked) { asked = true; requestAnimationFrame(follow); } };
function follow() {
  asked = false; if (moved) { moved = false; direct(); }
  if (!lite && streaks()) ask();
}
const relay = () => { pin(); measure(); moved = true; ask(); };
cutting.then(() => {
  pin(); measure(); const y = scrollY + innerHeight;
  waits.forEach(p => { if (p.top >= y) wait(p); else if (p.kind === "metal") { if (p === hero && !named) p.waiting = true; else requestAnimationFrame(() => enter(p, "slow")); } });
  if (still) headings.forEach(h => h.classList.add("in"));
  moved = true; ask();
  addEventListener("scroll", () => { moved = true; ask(); }, { passive: true });
  resized(relay); new ResizeObserver(relay).observe(document.querySelector("main"));
  /* whatever happens, nothing on the screen is left waiting */
  const net = new IntersectionObserver(es => es.forEach(e => { const p = waits.find(p => p.el === e.target); if (e.isIntersecting && p.waiting && (p !== hero || named)) enter(p, "slow"); }), { rootMargin: "0px 0px -36px 0px" });
  waits.forEach(p => net.observe(p.el));
});

/* the pictures further down are fetched and unpacked ahead of time, once the page
   itself is there, so that a fast scroll never meets an empty frame */
const fetchAll = () => all('img[loading="lazy"]').forEach(i => { i.loading = "eager"; if (i.decode) i.decode().catch(() => {}); });
if (document.readyState === "complete") fetchAll(); else addEventListener("load", fetchAll);

/* ─── NOTHING BELOW MAY JUMP ───────────────────────────────── */
/* the four scoring models have texts of different lengths, so all four get the height of the longest */
const suite = document.querySelector(".suite"), models = all(".model");
function level() {
  width = innerWidth; suite.style.removeProperty("--tall"); if (innerWidth > 800) return;
  const was = models.map(m => m.hidden); models.forEach(m => { m.hidden = false; });
  const tall = Math.max(...models.map(m => m.offsetHeight)); models.forEach((m, i) => { m.hidden = was[i]; });
  suite.style.setProperty("--tall", tall + "px");
}
cutting.then(level); resized(level);

/* the dots that run along the drawings move only while you can see them */
const flows = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle("run", e.isIntersecting)));
all(".how svg").forEach(s => flows.observe(s));

/* ─── FOUR SMALL FIGURES ───────────────────────────────────── */
const seeded = s => () => (s = s * 16807 % 2147483647) / 2147483647;
const ink = (l, a = 1) => { const v = Math.round(clamp(l) * 255); return `rgba(${Math.round(v * 0.95)},${Math.round(v * 0.965)},${v},${clamp(a)})`; };
const FIGURES = {
  /* a layered network with signals running through it */
  net(rand) {
    const nodes = [], edges = [];
    [4, 7, 7, 3].forEach((n, l) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + l; nodes.push([-1.35 + l * 0.9, Math.cos(a) * (n > 4 ? 0.66 : 0.46), Math.sin(a) * (n > 4 ? 0.66 : 0.46), l]); } });
    nodes.forEach((a, i) => nodes.forEach((b, j) => { if (b[3] === a[3] + 1 && rand() < 0.62) edges.push([i, j, rand(), 0.25 + rand() * 0.35]); }));
    return (g, P, t) => {
      const p = nodes.map(n => P(n[0], n[1], n[2]));
      for (const [i, j] of edges) { const d = (p[i][2] + p[j][2]) / 2; g.strokeStyle = ink(1, 0.07 + 0.16 * clamp(d * 0.6 + 0.5)); g.lineWidth = 1; g.beginPath(); g.moveTo(p[i][0], p[i][1]); g.lineTo(p[j][0], p[j][1]); g.stroke(); }
      for (const [i, j, o, v] of edges) { const f = (t * v + o) % 1.6; if (f > 1) continue; const a = p[i], b = p[j], e = Math.max(0, f - 0.13); const x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f; const s = g.createLinearGradient(a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, x, y); s.addColorStop(0, "rgba(255,255,255,0)"); s.addColorStop(1, "#fff"); g.strokeStyle = s; g.lineWidth = 1.8; g.beginPath(); g.moveTo(a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e); g.lineTo(x, y); g.stroke(); }
      p.map((q, i) => [q, i]).sort((a, b) => a[0][2] - b[0][2]).forEach(([q]) => ball(g, q[0], q[1], (5.2 + 2.4 * q[2]) * q[3], 0.55 + 0.45 * clamp(q[2] * 0.6 + 0.5)));
    };
  },
  /* a bell surface, tested by random points */
  bell(rand) {
    const f = (x, z) => 1.25 * Math.exp(-(x * x + z * z) * 2.1) - 0.5, dots = Array.from({ length: 90 }, () => [rand() * 2.5 - 1.25, rand() * 2.5 - 1.25, rand()]);
    return (g, P, t) => {
      const N = 21, back = P(0, 0, 1)[2] > P(0, 0, -1)[2] ? 1 : -1;
      for (let j = 0; j <= N; j++) {
        const z = (j / N * 2 - 1) * 1.25 * back, line = [];
        for (let i = 0; i <= 60; i++) { const x = (i / 30 - 1) * 1.25; line.push(P(x, f(x, z) + 0.03 * Math.sin(x * 6 + z * 5 - t * 1.8), z)); }
        g.beginPath(); line.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); const a = P(1.25, -0.62, z), b = P(-1.25, -0.62, z); g.lineTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.closePath();
        g.fillStyle = "rgba(8,8,12,.86)"; g.fill();
        g.beginPath(); line.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
        const h = f(0, z) + 0.5, s = g.createLinearGradient(line[0][0], 0, line[60][0], 0); s.addColorStop(0, ink(1, 0.12)); s.addColorStop(0.5, ink(1, 0.25 + 0.7 * h)); s.addColorStop(1, ink(1, 0.12)); g.strokeStyle = s; g.lineWidth = 1.2; g.stroke();
        for (const [x, zz, o] of dots) { if (Math.abs(zz * back - z * back) > 1.25 / N) continue; const c = (t * 0.45 + o * 4) % 2.4, y = f(x, zz), fall = clamp(c / 0.9), at = P(x, 1.25 + (y - 1.25) * fall * fall, zz); g.fillStyle = ink(1, fall < 1 ? fall * 0.8 : clamp(1.6 - (c - 0.9) * 1.2)); g.beginPath(); g.arc(at[0], at[1], fall < 1 ? 1.2 : 2.1, 0, 7); g.fill(); }
      }
    };
  },
  /* columns of data, rising and falling */
  bars() {
    const X = 9, Z = 5;
    return (g, P, t, yaw) => {
      const list = []; for (let i = 0; i < X; i++) for (let j = 0; j < Z; j++) { const x = (i - (X - 1) / 2) * 0.32, z = (j - (Z - 1) / 2) * 0.32; list.push([x, z, 0.24 + 0.52 * (0.5 + 0.5 * Math.sin(i * 0.9 + t * 0.9) * Math.cos(j * 1.1 - t * 0.6)) + 0.16 * Math.sin(i * 2.3 + j), P(x, 0, z)[2]]); }
      list.sort((a, b) => a[3] - b[3]);
      const s = 0.125, right = Math.sin(yaw) < 0 ? 1 : -1;
      const face = (pts, fill) => { g.beginPath(); pts.forEach((p, i) => { const q = P(...p); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.closePath(); g.fillStyle = fill; g.fill(); };
      for (const [x, z, h] of list) {
        const y0 = -0.6, y1 = y0 + h * 1.25, a = P(x, y1, z + s), b = P(x, y0, z + s), l = g.createLinearGradient(0, a[1], 0, b[1]);
        l.addColorStop(0, ink(0.28 + 0.55 * h)); l.addColorStop(0.4, ink(0.1 + 0.16 * h)); l.addColorStop(1, ink(0.045));
        face([[x + s * right, y0, z - s], [x + s * right, y0, z + s], [x + s * right, y1, z + s], [x + s * right, y1, z - s]], ink(0.05 + 0.2 * h));
        face([[x - s, y0, z + s], [x + s, y0, z + s], [x + s, y1, z + s], [x - s, y1, z + s]], l);
        face([[x - s, y1, z - s], [x + s, y1, z - s], [x + s, y1, z + s], [x - s, y1, z + s]], ink(0.5 + 0.6 * h));
      }
    };
  },
  /* code brackets built from points, a few layers deep */
  code() {
    const c = document.createElement("canvas"); c.width = 150; c.height = 64; const x = c.getContext("2d", { willReadFrequently: true });
    x.font = "700 58px ui-monospace, Menlo, Consolas, monospace"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("</>", 75, 34);
    const d = x.getImageData(0, 0, 150, 64).data, pts = [];
    for (let j = 0; j < 64; j += 2) for (let i = 0; i < 150; i += 2) if (d[(j * 150 + i) * 4 + 3] > 120) for (let k = 0; k < 5; k++) pts.push([(i - 75) / 48, (34 - j) / 48, (k - 2) * 0.075, k]);
    return (g, P, t) => {
      const sweep = (t * 0.7) % 3.6 - 1.8, out = pts.map(p => [P(p[0], p[1], p[2]), p]).sort((a, b) => a[0][2] - b[0][2]);
      for (const [q, p] of out) { const near = clamp(q[2] * 2.2 + 0.5), hot = Math.exp(-Math.pow((p[0] - sweep) * 3.2, 2)); g.fillStyle = ink(0.16 + 0.6 * near * (p[3] === 4 ? 1 : 0.6) + hot * 0.7); const r = (1 + 0.5 * near + hot * 0.5) * q[3]; g.fillRect(q[0] - r, q[1] - r, r * 2, r * 2); }
    };
  }
};
function ball(g, x, y, r, l) { r = Math.max(r, 0.5); const s = g.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.05, x, y, r); s.addColorStop(0, ink(1)); s.addColorStop(0.35, ink(l * 0.75)); s.addColorStop(0.8, ink(l * 0.16)); s.addColorStop(1, ink(l * 0.4)); g.fillStyle = s; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }

const VIEW = { net: [0.5, 0.18, 1.18], bell: [0.6, 0.5, 1.05], bars: [0.62, 0.5, 1.1], code: [0, 0.1, 1.05] };
all("canvas[data-figure]").forEach((c, n) => {
  const kind = c.dataset.figure, g = c.getContext("2d"), figure = FIGURES[kind](seeded(41 + n * 7)), [yaw0, pitch, zoom] = VIEW[kind]; let W = 0, H = 0, on = false, t0 = n * 3;
  const size = () => { const d = Math.min(devicePixelRatio || 1, 2); if (c.clientWidth === W && c.clientHeight === H) return; W = c.clientWidth; H = c.clientHeight; c.width = W * d; c.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); paint(t0); };
  const paint = t => {
    const r = c.getBoundingClientRect(), roll = (r.top + H / 2) / innerHeight - 0.5, yaw = (kind === "code" ? 0.55 * Math.sin(t * 0.6) : yaw0 + 0.22 * Math.sin(t * 0.35)) + roll * 0.9, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), S = Math.min(W / 3.1, H / 1.75) * zoom;
    const P = (x, y, z) => { const x1 = x * cy + z * sy, z1 = z * cy - x * sy, y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp, k = 4.4 / (4.4 - z2); return [W / 2 + x1 * k * S, H / 2 - y2 * k * S, z2, k * S / 90]; };
    g.clearRect(0, 0, W, H); figure(g, P, t, yaw);
  };
  let last = 0; const loop = now => { if (!on) { last = 0; return; } requestAnimationFrame(loop); if (lite && last && now - last < 28) return; t0 += last ? Math.min(now - last, 100) / 1000 : 0; last = now; paint(t0); };
  new ResizeObserver(size).observe(c); size();
  if (!still) new IntersectionObserver(es => { const v = es[es.length - 1].isIntersecting; if (v && !on) { on = true; requestAnimationFrame(loop); } else if (!v) on = false; }).observe(c);
});
})();
