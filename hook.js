/* test hooks: errors, a stand-in for the graphics card, and a pretend phone or reduced motion */
(() => {
const q = new URLSearchParams(location.search), log = window.__log = [];
const note = (k, m) => { if (log.length < 60) log.push(k + ": " + String(m).slice(0, 220)); };
addEventListener("error", e => { if (e.target && e.target !== window && (e.target.src || e.target.href)) note("missing", e.target.src || e.target.href); else note("error", e.message + " " + (e.filename || "").split("/").pop() + ":" + e.lineno); }, true);
addEventListener("unhandledrejection", e => note("rejected", e.reason && e.reason.stack || e.reason));
for (const k of ["error", "warn"]) { const f = console[k]; console[k] = (...a) => { note("console " + k, a.map(x => x && x.message || x).join(" ")); f.apply(console, a); }; }
const mm = window.matchMedia.bind(window), touch = q.has("touch"), still = q.has("still");
if (touch || still) window.matchMedia = s => {
  let t = s; if (touch) t = t.replace(/\(hover: none\)/g, "(min-width: 1px)").replace(/\(pointer: coarse\)/g, "(min-width: 1px)").replace(/\(hover: hover\)/g, "(max-width: 0px)").replace(/\(pointer: fine\)/g, "(max-width: 0px)");
  if (still) t = t.replace(/\(prefers-reduced-motion: reduce\)/g, "(min-width: 1px)"); return mm(t); };
/* the style sheet has to agree with the pretend device */
const patch = () => { for (const s of document.styleSheets) { let r; try { r = s.cssRules; } catch { continue; } const walk = rs => { for (const x of rs) { if (x.media) { let t = x.media.mediaText; const was = t;
  if (touch) t = t.replace(/\(hover: none\)/g, "(min-width: 1px)").replace(/\(pointer: coarse\)/g, "(min-width: 1px)").replace(/\(hover: hover\)/g, "(max-width: 0px)").replace(/\(pointer: fine\)/g, "(max-width: 0px)");
  if (still) t = t.replace(/\(prefers-reduced-motion: reduce\)/g, "(min-width: 1px)"); if (q.has("print") && /^print$/.test(t)) t = "all"; if (t !== was) x.media.mediaText = t; } if (x.cssRules) walk(x.cssRules); } }; walk(r); } };
if (touch || still || q.has("print")) document.addEventListener("DOMContentLoaded", patch);
if (q.has("nofont")) { /* Safari has no scroll anchoring */ }
if (q.has("noanchor")) document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "* { overflow-anchor: none !important }"; document.head.append(s); });
/* a clock that ticks as on a computer that shows 30 frames a second, or on one whose graphics card is too slow */
if (q.has("fps")) { const raf = window.requestAnimationFrame.bind(window); let fake = performance.now(), last = 0; window.requestAnimationFrame = f => raf(t => { if (t !== last) { last = t; fake = Math.max(fake + (q.get("fps") === "slow" ? 18 + 60 * ((window.__gl.points || 80000) / 80000) : 1000 / +q.get("fps")), 0); } f(fake); }); }
/* a stand-in for WebGL2: nothing is drawn, but every call is checked and counted */
const G = window.__gl = { made: {}, gone: {}, draws: 0, bad: [], last: {}, ctx: [], steps: [] };
if (q.has("mock")) {
  const real = HTMLCanvasElement.prototype.getContext, K = WebGL2RenderingContext;
  HTMLCanvasElement.prototype.getContext = function (kind, o) {
    if (kind !== "webgl2") return real.call(this, kind, o); if (this.__m) return this.__m;
    const el = this, cv = el.id || "canvas"; let prog = null, uid = 0; const bound = {};
    const fns = {
      createShader: t => ({ t }), shaderSource: (s, src) => { s.src = src; }, compileShader() {}, getShaderParameter: () => true, getShaderInfoLog: () => "",
      createProgram: () => ({ s: [], v: {}, id: ++uid }), attachShader: (p, s) => p.s.push(s), linkProgram: p => { const names = new Set(); for (const s of p.s) for (const m of s.src.matchAll(/uniform\s+(\w+)\s+([^;]+);/g)) for (const n of m[2].split(",")) { const a = n.trim().match(/^(\w+)\s*(\[)?/); names.add(a[1] + (a[2] ? "[0]" : "")); } p.names = [...names]; },
      getProgramParameter: (p, k) => k === K.ACTIVE_UNIFORMS ? p.names.length : true, getActiveUniform: (p, i) => ({ name: p.names[i], size: 1, type: 0 }), getProgramInfoLog: () => "",
      getUniformLocation: (p, n) => p.names.includes(n) || p.names.includes(n + "[0]") ? { p, n } : null, useProgram: p => { prog = p; }, isContextLost: () => false,
      createBuffer: () => { G.made.buffer = (G.made.buffer || 0) + 1; return {}; }, createTexture: () => { G.made.texture = (G.made.texture || 0) + 1; return {}; }, deleteBuffer: () => { G.gone.buffer = (G.gone.buffer || 0) + 1; },
      bindBuffer: (t, b) => { bound[t] = b; if (!b) note("gl", "empty buffer bound on " + cv); }, bufferData: (t, d) => { bound[t].n = d.byteLength ?? d; if (d.length) { const i = Math.floor(d.length / 2); for (const k of [0, i, d.length - 1]) if (!Number.isFinite(d[k])) note("gl", "not a number in a buffer on " + cv); } },
      drawElements: (m, n) => { G.draws++; if (!n) note("gl", "drew nothing"); if (!bound[K.ELEMENT_ARRAY_BUFFER]) note("gl", "no index"); }, drawArrays: (m, a, n) => { G.draws++; if (cv === "field" && m === K.POINTS && n > (touch ? 4000 : 9000)) { G.points = n; if (G.steps[G.steps.length - 1] !== n) G.steps.push(n); } if (!(n > 0)) note("gl", "drew no points"); },
      getExtension: () => null };
    const m = new Proxy({}, { get: (_, k) => { if (k in fns) return fns[k]; if (typeof k === "string" && /^[A-Z]/.test(k)) return K[k];
      if (typeof k === "string" && /^uniform/.test(k)) return (loc, ...v) => { if (!loc) return; if (loc.p !== prog) note("gl", "wrong program for " + loc.n); const f = v.flatMap(x => x && x.length !== undefined ? [...x] : typeof x === "boolean" ? [] : [x]); if (f.some(x => !Number.isFinite(x)) && G.bad.length < 20) { G.bad.push(cv + " " + loc.n + " = " + f.join(",")); } G.last[cv + loc.p.id + "." + loc.n] = f; };
      return k === "canvas" ? el : () => {}; } });
    G.ctx.push(el); return this.__m = m;
  };
}
})();
