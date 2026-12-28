/* What moves with the page: headings cut from metal, slabs that rise off the land
   as you reach them and pass over you as you leave, light that travels along the
   headings, and four small 3D figures in Skills. No libraries. */
(() => {
"use strict";
const { still, lite } = Flow;   /* lite: touch screens, the same moves with less depth and nothing tied to the scroll */
const all = (q, el = document) => [...el.querySelectorAll(q)];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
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
const lay = () => headings.forEach(h => {
  const x = h.getBoundingClientRect().left, size = parseFloat(getComputedStyle(h).fontSize), was = h.letters || [];
  h.letters = all(".l", h).map((l, i) => { const r = l.getBoundingClientRect(), at = +(r.left - x).toFixed(1); return { l, at, wide: r.width + size * 0.24, tall: size * 0.4, was: was[i] ? was[i].was : null }; });
  h.letters.forEach(p => p.l.style.setProperty("--x", p.at + "px"));
});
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
   Every heading waits just below the screen and makes its entrance by the clock,
   so it always finishes, wherever you stop. Scroll slowly and its letters swing up
   one after another in front of you. Scroll fast and it starts early, before it
   reaches the screen, so what flies past is whole and readable.
   Scroll back up, and what lies far below gets ready to do it again.
   On touch screens the slabs do the same; on a computer they ride the scroll. */
const FAST = 1600;   /* px a second; one turn of a mouse wheel stays below it */
const waits = still ? [] : [
  ...headings.map(el => ({ el, kind: "metal" })),
  ...(lite ? all(".arena, .wall, .card, .steps li, .skills > div, .study dl div, .job") : []).map(el => ({ el, kind: "slab" })),
  ...all(".lit:not(.lead)").map(el => ({ el, kind: "lit" }))
];
const wait = p => { p.waiting = true; p.kind === "metal" ? p.el.classList.remove("in", "quick", "now", "near") : p.el.dataset.in = "wait"; p.near = false; };
const enter = (p, how) => {
  p.waiting = false;
  if (p.kind === "metal") { p.done = performance.now() + 2400; p.el.classList.toggle("quick", how === "fast"); p.el.classList.toggle("now", how === "fast" && speed > 4200); p.el.classList.add("in"); }
  else if (how === "none" || (p.kind === "lit" && how === "fast")) delete p.el.dataset.in;
  else p.el.dataset.in = how;
};
addEventListener("animationend", e => { const d = e.target.dataset; if (d && (d.in === "slow" || d.in === "fast") && /^(rise|lit)$/.test(e.animationName)) delete d.in; });
const place = el => { let y = 0; for (; el; el = el.offsetParent) y += el.offsetTop; return y; };   /* where it lies, whatever it is doing */
const measure = () => { for (const p of [...waits, ...slabs, ...glow, ...figures]) { p.top = place(p.el); p.tall = p.el.offsetHeight; p.wide = p.el.offsetWidth; } };

/* ─── THE OPENING ──────────────────────────────────────────────
   The scene starts it (field.js), or a clock does if the scene is late. The name
   swings in once the portrait stands. A scroll, a key or a click ends it at once. */
const root = document.documentElement, hero = waits.find(p => p.el.closest("h1")); let named = !root.classList.contains("opening");
const name = how => { if (named) return; named = true; if (hero) enter(hero, how); };
const finish = () => { if (!root.classList.contains("opening")) return; name("fast"); root.classList.remove("opening", "short", "begun"); stops.forEach(s => removeEventListener(s, finish)); };
const stops = ["scroll", "wheel", "touchmove", "pointerdown", "keydown"];
if (!named) {
  const start = () => {
    if (root.classList.contains("begun") || !root.classList.contains("opening")) return;
    const beat = root.classList.contains("no-gl") ? 0.3 : root.classList.contains("short") ? 0.5 : 1; root.style.setProperty("--beat", beat); root.classList.add("begun");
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
  const fast = speed > FAST || Math.abs(dy) > H * 0.8, line = y + H + (fast ? speed * 0.28 : -36);
  for (const p of waits) {
    if (p === hero && !named) continue;
    if (p.waiting) { if (p.top < line) enter(p, p.top + p.tall < y ? "none" : fast ? "fast" : "slow"); }
    else if (p.top > y + H * 1.9) wait(p);
    /* the graphics card gets the letters while they are still off the screen, so that their entrance starts without a catch */
    if (p.kind === "metal" && p.waiting && !p.near && !lite && p.top < y + H * 1.8) { p.near = true; p.el.classList.add("near"); }
  }
}
/* and it lets them go again once they have landed and the page rests */
function letgo(now) { if (Flow.move > 0.01) return; const p = waits.find(p => p.near && !p.waiting && now > p.done); if (p) { p.near = false; p.el.classList.remove("near"); } }

/* ─── SLABS THAT RIDE THE SCROLL (computers) ───────────────────
   Every slab follows the same path as the land you fly over: it comes up lying
   back, a little below and behind its place, stands up straight in the middle of
   the screen, and tips over you as it leaves. How far it leans depends on how much
   the page is moving, so when you stop, everything is flat and easy to read.
   The pose comes from the position alone: it is the same at any speed, and the same
   on the way back up. The job boxes stay out of it, because their stack is straight. */
const slabs = lite || still ? [] : all(".arena, .wall, .model, .card, .steps li, .skills > div, .study dl div").map(el => ({ el, tips: el.classList.contains("tilt"), x: 0, y: 0, z: 0, X: 0, Y: 0, Z: 0 }));
const intro = lite || still ? null : document.querySelector(".hero .intro"); let sunk = false;
/* every slab keeps a layer of its own for good (style.css). Taking one away or handing one out in the middle of a
   scroll makes the browser draw everything round it again */
function ride(dt) {
  const y = Flow.y, H = innerHeight, how = Flow.move * (1 - 0.6 * Flow.rush), lean = Flow.lean * 5 * (1 - 0.6 * Flow.rush), k = 1 - Math.exp(-dt / 0.13);
  for (const p of slabs) {
    const from = p.top - y, till = from + p.tall, near = p.tall > 0 && till > -0.7 * H && from < 1.7 * H;
    if (p.tips) { p.x += (p.X - p.x) * k; p.y += (p.Y - p.y) * k; p.z += (p.Z - p.z) * k; if (!p.Z && p.z < 0.01) p.x = p.y = p.z = 0; }
    if (!near || (how < 0.004 && Math.abs(lean) < 0.01 && !p.z)) { if (p.moved) { p.moved = false; p.el.style.transform = ""; } continue; }
    /* n: 1 as it comes in at the bottom, 0 in the middle, -1 as it goes out at the top */
    const n = clamp(((from + till) / 2 - H * 0.5) / (H * 0.5 + p.tall / 2), -1, 1), m = Math.sign(n) * Math.pow(Math.abs(n), 1.4) * how, size = Math.min(1, 760 / p.tall);
    const turn = (m * (n > 0 ? 34 : 19) + lean) * size + p.x, deep = (n > 0 ? -220 : -70) * m + p.z, drop = n > 0 ? 54 * m : 0;
    p.moved = true; p.el.style.transform = `perspective(1400px) translate3d(0, ${drop.toFixed(2)}px, ${deep.toFixed(2)}px) rotateX(${turn.toFixed(3)}deg)${p.y ? ` rotateY(${p.y.toFixed(3)}deg)` : ""}`;
  }
  /* the first words sink back as you set off */
  if (intro) {
    const t = clamp(y / H); if (t > 0 && t < 1) { sunk = true; intro.style.transform = `perspective(1400px) translate3d(0, ${(y * 0.1).toFixed(2)}px, ${(-150 * t).toFixed(2)}px) rotateX(${(-7 * t).toFixed(3)}deg)`; intro.style.opacity = (1 - 0.75 * t * t).toFixed(3); }
    else if (sunk) { sunk = false; intro.style.transform = intro.style.opacity = ""; }
  }
}
/* a project card also leans toward the mouse */
if (matchMedia("(hover: hover) and (pointer: fine)").matches) for (const p of slabs) if (p.tips) {
  p.el.addEventListener("pointermove", e => { const r = p.el.getBoundingClientRect(); p.X = -((e.clientY - r.top) / r.height - 0.5) * 9; p.Y = ((e.clientX - r.left) / r.width - 0.5) * 11; p.Z = 14; }, { passive: true });
  p.el.addEventListener("pointerleave", () => { p.X = p.Y = p.Z = 0; });
}

/* ─── LIGHT THAT FOLLOWS THE SCROLL ────────────────────────── */
/* one streak runs along each heading. It glides after the page, so it is still
   moving when you land. Only the letters it touches are drawn again, and in a
   scroll too fast to see it, none are */
const glow = headings.map(el => ({ el, at: null }));
function streaks(dt) {
  const H = innerHeight, k = 1 - Math.exp(-dt / 0.11), blurred = Math.abs(Flow.speed) > 1700;
  for (const g of glow) {
    const top = g.top - Flow.y; if (!g.wide || top + g.tall < -50 || top > H + 50) { g.at = null; continue; }
    const to = clamp((1 - (top + g.tall / 2) / H) * 1.5 * Math.max(g.wide, 300) - 120, -250, g.wide + 40);
    g.at = g.at === null || still ? to : g.at + (to - g.at) * k; if (blurred) continue;
    for (const p of g.el.letters) {
      /* the bright part of the streak lies between 91 and 149 px of its 240 */
      const x = Math.round(g.at) - p.at, on = x + 149 + p.tall > 0 && x + 91 - p.tall < p.wide, now = on ? Math.round(g.at) : -9999;
      if (now !== p.was) { p.was = now; p.l.style.setProperty("--sheen", now + "px"); }
    }
  }
}
/* ─── LIGHT ON THE GLASS (mouse only) ──────────────────────── */
/* the edges of the glass near the mouse light up */
if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
  const foils = all(".foil").map(el => ({ el, at: "" })); let x = 0, y = 0, fresh = false, odd = false;
  addEventListener("pointermove", e => { x = e.clientX; y = e.clientY; fresh = true; }, { passive: true });
  Flow.each(() => {
    if (!fresh) return; fresh = false;
    if (Flow.move > 0.1 && (odd = !odd)) { fresh = true; return; }   /* while the page moves, every second frame is enough */
    const seen = foils.map(f => [f, f.el.getBoundingClientRect()]).filter(([, r]) => r.bottom > -300 && r.top < innerHeight + 300);
    for (const [f, r] of seen) {
      /* the light reaches 420 px. Glass farther off than that looks the same wherever the mouse is, so it is left alone */
      const far = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)) > 430, at = far ? "far" : (x - r.left).toFixed(0) + "px," + (y - r.top).toFixed(0) + "px";
      if (at === f.at) continue; f.at = at; const [mx, my] = far ? ["-9999px", "-9999px"] : at.split(",");
      f.el.style.setProperty("--mx", mx); f.el.style.setProperty("--my", my);
    }
  });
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

/* touch screens act on each scroll; computers on every step of the clock, after the scene has read where things are */
let asked = false;
const ask = () => { if (!asked) { asked = true; requestAnimationFrame(() => { asked = false; direct(); }); } };
let seenAt = -1, laying = false;
const relay = () => { if (laying) return; laying = true; requestAnimationFrame(() => { laying = false; pin(); measure(); if (lite) ask(); else seenAt = -1; }); };
function follow(now, dt) { if (seenAt !== Flow.y) { seenAt = Flow.y; direct(); } streaks(dt); ride(dt); letgo(now); }
cutting.then(() => {
  pin(); measure(); const y = scrollY + innerHeight;
  waits.forEach(p => { if (p.top >= y) wait(p); else if (p.kind === "metal") { if (p === hero && !named) p.waiting = true; else requestAnimationFrame(() => enter(p, "slow")); } });
  if (still) headings.forEach(h => h.classList.add("in"));
  if (lite || still) { ask(); addEventListener("scroll", ask, { passive: true }); if (still) streaks(0); } else Flow.each(follow);
  const grown = new ResizeObserver(relay); resized(relay); [document.querySelector("main"), ...all(".model")].forEach(e => grown.observe(e));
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

/* the dots that run along the drawings move only while you can see them, and hold still while the page moves */
let going = false; if (!still) Flow.each(() => { const on = Flow.move > (going ? 0.05 : 0.2); if (on !== going) { going = on; root.classList.toggle("moving", on); } });
const flows = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle("run", e.isIntersecting)));
all(".how svg").forEach(s => flows.observe(s));

/* ─── FOUR SMALL FIGURES ───────────────────────────────────── */
const seeded = s => () => (s = s * 16807 % 2147483647) / 2147483647;
const inks = new Map();   /* a few hundred greys, each written out once */
const ink = (l, a = 1) => { const v = Math.round(clamp(l) * 255), o = Math.round(clamp(a) * 200), key = v * 256 + o; let c = inks.get(key); if (!c) inks.set(key, c = `rgba(${Math.round(v * 0.95)},${Math.round(v * 0.965)},${v},${o / 200})`); return c; };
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
const figures = []; let beat = 0;
all("canvas[data-figure]").forEach((c, n) => {
  const kind = c.dataset.figure, g = c.getContext("2d"), figure = FIGURES[kind](seeded(41 + n * 7)), [yaw0, pitch, zoom] = VIEW[kind]; const me = { el: c, on: false, last: 0 }; let W = 0, H = 0, t0 = n * 3;
  const size = () => { const d = Math.min(devicePixelRatio || 1, 2); if (c.clientWidth === W && c.clientHeight === H) return; W = c.clientWidth; H = c.clientHeight; c.width = W * d; c.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); paint(t0); };
  const paint = t => {
    const roll = ((me.top === undefined ? place(c) : me.top) - Flow.y + H / 2) / innerHeight - 0.5, yaw = (kind === "code" ? 0.55 * Math.sin(t * 0.6) : yaw0 + 0.22 * Math.sin(t * 0.35)) + roll * 0.9, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), S = Math.min(W / 3.1, H / 1.75) * zoom;
    const P = (x, y, z) => { const x1 = x * cy + z * sy, z1 = z * cy - x * sy, y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp, k = 4.4 / (4.4 - z2); return [W / 2 + x1 * k * S, H / 2 - y2 * k * S, z2, k * S / 90]; };
    g.clearRect(0, 0, W, H); figure(g, P, t, yaw);
  };
  me.step = now => { t0 += me.last ? Math.min(now - me.last, 100) / 1000 : 0; me.last = now; paint(t0); }; figures.push(me);
  new ResizeObserver(size).observe(c); size();
  if (!still) new IntersectionObserver(es => { me.on = es[es.length - 1].isIntersecting; if (!me.on) me.last = 0; }).observe(c);
});
/* while the page moves, the four take turns, two in each frame */
Flow.each(now => { beat++; figures.forEach((f, i) => { if (f.on && !(lite ? now - f.last < 28 : Flow.move > 0.04 && (i + beat) % 2)) f.step(now); }); });
})();
