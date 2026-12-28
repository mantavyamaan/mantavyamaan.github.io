/* One clock for everything that moves with the page.
   With a mouse or a trackpad the page glides: each turn of the wheel moves a
   target, and the page sets off after it at once and lands gently. The page, the 3D scene and the panels are all moved in the
   same step, one after another, so the text and the shapes never drift apart.
   Touch screens and reduced motion scroll the normal way, and so does a
   computer that is too busy to glide. */
var Flow = (() => {
"use strict";
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const lite = matchMedia("(max-width: 800px), (hover: none) and (pointer: coarse)").matches;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = t => t * t * (3 - 2 * t);
/* y: where the page is. speed: px a second, down is positive. move: 0 at rest, near 1 in any real scroll.
   rush: 0 while you read, 1 in a fast scroll. lean: a spring that the speed pulls on, about -1 to 1.
   scale: how large the 3D draws itself, 1 for full size (field.js) */
const flow = { y: scrollY, speed: 0, move: 0, rush: 0, lean: 0, scale: 1, still, lite };
const parts = [], limit = () => Math.max(0, document.documentElement.scrollHeight - innerHeight);
let glides = !still && matchMedia("(hover: hover) and (pointer: fine)").matches;

/* ─── THE GLIDE ────────────────────────────────────────────── */
let to = scrollY, at = scrollY, pace = 0, quick = 0.028, tail = 0.1, on = false, set = scrollY, trip = null;
const put = y => { scrollTo({ top: y, behavior: "instant" }); set = scrollY; };
/* it always starts from where the page is now, whoever brought it there: the scroll bar, a reload, the back button */
const begin = () => { if (!on) { on = true; at = to = set = scrollY; pace = 0; } };
/* quick: how soon the page answers. tail: how long it takes to come to rest. Both in seconds */
function push(by, q, t) { trip = null; begin(); to = clamp(to + by, 0, limit()); quick = q; tail = t; }
/* a long way, as from the menu: a slow start, a fast middle, a soft landing */
function travel(y) {
  y = clamp(y, 0, limit()); if (!glides) { scrollTo({ top: y, behavior: still ? "instant" : "smooth" }); return; }
  begin(); trip = { from: at, to: y, t: 0, long: clamp(0.45 + Math.sqrt(Math.abs(y - at)) / 55, 0.6, 2.2) }; to = y;
}
function glide(dt) {
  if (!on) return;
  if (Math.abs(scrollY - set) > 2) { on = false; trip = null; return; }   /* the scroll bar, a find or a tab key took over */
  if (trip) {
    trip.t = Math.min(1, trip.t + dt / trip.long); const t = trip.t, k = t * t * t * (t * (6 * t - 15) + 10);
    at = trip.from + (trip.to - trip.from) * k; if (t === 1) { trip = null; pace = 0; }
  } else {
    /* two decays, a quick one that sets off and a slow one that lands, solved exactly, so that it is the same at any frame rate */
    const a = 1 / quick, b = 1 / tail, d = at - to, n = (pace + a * d) / (a - b), m = d - n, ea = Math.exp(-a * dt), eb = Math.exp(-b * dt);
    at = to + m * ea + n * eb; pace = -a * m * ea - b * n * eb;
    if (Math.abs(at - to) < 0.3 && Math.abs(pace) < 6) { at = to; on = false; }
  }
  put(at);
}
if (glides) {
  const inner = (el, dy) => { for (; el && el !== document.body && el !== document.documentElement; el = el.parentElement) { if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY) && (dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0)) return true; } return false; };
  /* A wheel comes in single steps and needs a long tail. A trackpad sends a stream that is smooth already, and should
     move the page as if it lay under your fingers. One gesture is one or the other from start to end: telling them
     apart afresh at every event would change the feel in the middle of a swipe. */
  let wheeled = 0, steps = true, beat = 0.016;
  addEventListener("wheel", e => {
    if (!glides || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY) || inner(e.target, e.deltaY)) return;
    e.preventDefault();
    const by = e.deltaY * (e.deltaMode === 1 ? 36 : e.deltaMode === 2 ? innerHeight * 0.85 : 1);
    const gap = (e.timeStamp - wheeled) / 1000, ticks = Math.abs(e.wheelDeltaY || 0), step = e.deltaMode > 0 || (ticks >= 120 && ticks % 120 === 0); wheeled = e.timeStamp;
    if (gap > 0.32) { steps = step; beat = step ? 0.06 : 0.016; } else { if (!step) steps = false; beat += (clamp(gap, 0.004, 0.14) - beat) * 0.35; }
    /* the slower the steps come, the longer the tail, so that one runs into the next without a pulse */
    if (steps) push(by, gap > 0.32 ? 0.035 : 0.05, clamp(beat * 1.5, 0.095, 0.17)); else push(by, 0.014, clamp(beat * 1.6, 0.036, 0.1));
  }, { passive: false });
  addEventListener("keydown", e => {
    if (e.key === "Tab") { on = false; trip = null; return; }   /* the browser brings the next link into view by itself */
    const t = e.target; if (!glides || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !t.closest || t.closest("input, textarea, select, [contenteditable], [role=tab]") || (e.key === " " && t.closest("a, button, summary"))) return;
    const page = innerHeight * 0.86, by = { ArrowDown: 110, ArrowUp: -110, PageDown: page, PageUp: -page, " ": e.shiftKey ? -page : page }[e.key];
    if (by) { e.preventDefault(); Math.abs(by) > 200 ? push(by, 0.05, 0.13) : push(by, 0.028, 0.09); }
    else if (e.key === "Home" || e.key === "End") { e.preventDefault(); travel(e.key === "Home" ? 0 : limit()); }
  });
  document.addEventListener("click", e => {
    const a = e.target.closest?.('a[href^="#"]'); if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const goal = document.getElementById(a.getAttribute("href").slice(1)); if (!goal) return;
    e.preventDefault(); const s = getComputedStyle(goal), pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    travel(goal.getBoundingClientRect().top + scrollY - pad - (parseFloat(s.scrollMarginTop) || 0));
    try { if (a.hash !== location.hash) history.pushState(null, "", a.getAttribute("href")); } catch { /* not allowed in some frames */ }
    /* the keyboard carries on from there too */
    if (!goal.matches("a, button, input")) goal.setAttribute("tabindex", "-1"); goal.focus({ preventScroll: true });
  });
  addEventListener("pointerdown", e => { if (e.pointerType !== "mouse" || e.button === 1) { on = false; trip = null; } }, { passive: true });
}

/* ─── THE CLOCK ────────────────────────────────────────────── */
let last = 0, pull = 0, busy = 0, count = 0, late = 0;
function step(now) {
  requestAnimationFrame(step);
  if (document.hidden) { last = 0; return; }
  const gap = last ? now - last : 16.7, dt = Math.min(gap, 50) / 1000; last = now;
  /* if this computer can't keep up while the page glides, the browser scrolls by itself from here on */
  if (on && gap < 400) { busy += gap; if (++count === 50) { late = busy / count > 34 ? late + 1 : 0; if (late === 3) { glides = false; on = false; trip = null; } busy = count = 0; } }
  glide(dt);
  const y = scrollY, v = still ? 0 : clamp((y - flow.y) / Math.max(gap / 1000, 0.004), -12000, 12000), speed = Math.abs(flow.speed); flow.y = y;   /* with reduced motion nothing leans, races or streaks */
  flow.speed += (v - flow.speed) * (1 - Math.exp(-dt / 0.045)); if (Math.abs(flow.speed) < 1 && !v) flow.speed = 0;
  const near = (from, goal, up, down) => { const n = from + (goal - from) * (1 - Math.exp(-dt / (goal > from ? up : down))); return Math.abs(n - goal) < 0.0005 ? goal : n; };
  flow.move = near(flow.move, 1 - Math.exp(-speed / 420), 0.1, 0.24);
  flow.rush = near(flow.rush, ease(clamp((speed - 700) / 1600)), 0.07, 0.34);
  /* the spring, in small steps so that it stays calm in a slow frame */
  const goal = clamp(flow.speed / 3600, -1, 1);
  for (let i = 0; i < 3; i++) { pull += (90 * (goal - flow.lean) - 13 * pull) * dt / 3; flow.lean += pull * dt / 3; }
  if (Math.abs(flow.lean) < 0.0004 && Math.abs(pull) < 0.002 && !goal) flow.lean = pull = 0;
  for (const f of parts) f(now, dt);
}
requestAnimationFrame(step);

/* the scene first, because it reads where things are; then what moves them */
return Object.assign(flow, { travel, each(f, first) { first ? parts.unshift(f) : parts.push(f); } });
})();
