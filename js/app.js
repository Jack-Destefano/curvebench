/* Curvebench interface: worksheet, graph interaction, saving and sharing. */
{
const $ = id => document.getElementById(id), E = Engine, MQ = MathQuill.getInterface(2);
const el = (tag, attrs, ...kids) => { const n = document.createElement(tag); for (const k in attrs || {}) { const v = attrs[k]; if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'html') n.innerHTML = v; else if (v === true) n.setAttribute(k, ''); else if (v !== false && v != null) n.setAttribute(k, v); } n.append(...kids.filter(k => k != null)); return n; };
const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const IC = { dots: '<path d="M12 5h.01M12 12h.01M12 19h.01" stroke-width="3.4"/>', play: '<path d="M8 5l11 7-11 7z"/>', pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>', note: '<path d="M5 5h14v14H5zM8 10h8M8 14h5"/>', open: '<path d="M6 9l6 6 6-6"/>', shut: '<path d="M9 6l6 6-6 6"/>', img: '<path d="M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', warn: '<path d="M12 4l9 16H3zM12 10v4M12 17h.01"/>', f: '<path d="M16 5c-5-1-5 3-5 7s0 8-5 7M7 11h8"/>' };
const COLORS = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c7', 'c6'], CN = { c0: 'Persimmon', c1: 'Blue', c2: 'Green', c3: 'Violet', c4: 'Ochre', c5: 'Pink', c6: 'Ink', c7: 'Lagoon' };
const cssCol = c => /^c\d$/.test(c) ? `var(--${c})` : c, coarse = matchMedia('(pointer:coarse)').matches, framed = window.top !== window;
const store = { get(k) { try { return JSON.parse(localStorage.getItem('curvebench.' + k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem('curvebench.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } } };
const SET0 = { grid: true, minor: true, polar: false, xAxis: true, yAxis: true, numbers: true, arrows: false, bold: false, degree: false, xLabel: '', yLabel: '', xStep: '', yStep: '' };
let doc, res = {}, rows = new Map(), sel = null, uid = 1, active = null, seed = 1, curId = null, quiet = 0;
const plot = new Plotter($('cv'));
const clone = v => JSON.parse(JSON.stringify(v));

/* ---------- documents ---------- */
function normal(d) { // accept only what we understand, whoever wrote it
  const str = (v, m) => typeof v === 'string' ? v.slice(0, m || 5000) : '', n = v => Number.isFinite(+v) ? +v : undefined, col = v => typeof v === 'string' && (/^c[0-7]$/.test(v) || /^#[0-9a-f]{6}$/i.test(v)) ? v : null;
  const out = { title: str(d.title, 80), set: { ...SET0 }, view: null, items: [] };
  for (const k in SET0) if (d.set && typeof d.set[k] === typeof SET0[k]) out.set[k] = typeof SET0[k] === 'string' ? str(d.set[k], 60) : d.set[k];
  const v = d.view; if (v && [v.x0, v.x1, v.y0, v.y1].every(Number.isFinite) && v.x1 > v.x0 && v.y1 > v.y0) out.view = { x0: v.x0, x1: v.x1, y0: v.y0, y1: v.y1 };
  const ids = new Map(); uid = 1; let ci = 0;
  for (const it of (Array.isArray(d.items) ? d.items : []).slice(0, 2000)) {
    if (!it || typeof it !== 'object') continue;
    const o = { id: 'i' + uid++, type: ['note', 'table', 'folder', 'image'].includes(it.type) ? it.type : 'expression' }; if (it.id) ids.set(it.id, o.id);
    if (it.folder && ids.has(it.folder)) o.folder = ids.get(it.folder);
    const sty = (s, t) => { t.color = col(s.color) || COLORS[ci++ % 7]; for (const k of ['width', 'opacity', 'fill', 'size', 'labelSize']) if (n(s[k]) !== undefined) t[k] = Math.max(0, Math.min(k === 'opacity' || k === 'fill' ? 1 : 80, n(s[k]))); if (['dashed', 'dotted'].includes(s.dash)) t.dash = s.dash; if (['open', 'cross', 'square', 'diamond'].includes(s.pointStyle)) t.pointStyle = s.pointStyle; for (const k of ['hidden', 'join', 'showLabel', 'fillShape', 'points']) if (typeof s[k] === 'boolean') t[k] = s[k]; if (s.label) t.label = str(s.label, 200); };
    if (o.type === 'expression') { o.latex = str(it.latex); sty(it, o); if (it.slider) o.slider = { min: str(String(it.slider.min ?? ''), 60), max: str(String(it.slider.max ?? ''), 60), step: str(String(it.slider.step ?? ''), 60), mode: ['loop', 'once'].includes(it.slider.mode) ? it.slider.mode : 'bounce', speed: n(it.slider.speed) || 1 }; if (it.dom) o.dom = { min: str(it.dom.min, 60), max: str(it.dom.max, 60) }; }
    if (o.type === 'note') o.text = str(it.text);
    if (o.type === 'folder') { o.title = str(it.title, 200); o.shut = !!it.shut; o.hidden = !!it.hidden; }
    if (o.type === 'table') o.columns = (Array.isArray(it.columns) ? it.columns : []).slice(0, 40).map(c => { const q = { latex: str(c.latex), values: (Array.isArray(c.values) ? c.values : []).slice(0, 5000).map(v => str(String(v ?? ''), 200)) }; sty(c, q); return q; });
    if (o.type === 'image') { if (!/^data:image\/(png|jpeg|webp|gif);base64,/.test(it.src || '')) continue; o.src = it.src; for (const k of ['x', 'y', 'w', 'h']) o[k] = str(String(it[k] ?? ''), 60); o.opacity = n(it.opacity) ?? 1; o.hidden = !!it.hidden; }
    out.items.push(o);
  }
  return out;
}
function dump() { return clone({ ...doc, view: plot.v }); }
function load(d, id, keepHist) {
  stopAll(); doc = normal(d); curId = id || null; sel = null; active = null; $('title').value = doc.title;
  if (doc.view) fitView(doc.view); else plot.square(8);
  if (!doc.items.length) doc.items.push(blank());
  build(); if (!keepHist) { hist = [snap()]; hp = 0; histUI(); } compute();
}
function fitView(v) { // show at least the requested window with the aspect it was saved in
  const sx = (v.x1 - v.x0) / plot.w, sy = (v.y1 - v.y0) / plot.h, cx = (v.x0 + v.x1) / 2, cy = (v.y0 + v.y1) / 2, r = sy / sx; let kx = sx, ky = sy;
  if (r > .4 && r < 2.5) kx = ky = Math.max(sx, sy);
  plot.v = { x0: cx - kx * plot.w / 2, x1: cx + kx * plot.w / 2, y0: cy - ky * plot.h / 2, y1: cy + ky * plot.h / 2 };
}
const blank = (latex = '', o) => ({ id: 'i' + uid++, type: 'expression', latex, color: nextColor(), ...o });
function nextColor() { let n = 0; if (doc) for (const i of doc.items) if (i.type === 'expression' || i.type === 'table') n++; return COLORS[n % 7]; }

/* ---------- undo ---------- */
let hist = [], hp = 0, hT = 0;
const snap = () => JSON.stringify({ title: doc.title, set: doc.set, items: doc.items });
function commit(now) { clearTimeout(hT); const f = () => { hT = 0; const s = snap(); if (s === hist[hp]) return; hist = hist.slice(0, hp + 1); hist.push(s); if (hist.length > 200) hist.shift(); hp = hist.length - 1; histUI(); autosave(); }; if (now) f(); else hT = setTimeout(f, 450); }
function travel(d) { if (hT) commit(true); if (hp + d < 0 || hp + d >= hist.length) return; hp += d; const v = plot.v, id = curId; load({ ...JSON.parse(hist[hp]), view: null }, id, true); plot.v = v; histUI(); compute(); autosave(); }
function histUI() { $('b-undo').disabled = hp <= 0; $('b-redo').disabled = hp >= hist.length - 1; }
let aT = 0; const autosave = () => { clearTimeout(aT); aT = setTimeout(() => store.set('draft', { doc: dump(), id: curId }), 300); };

/* ---------- compute and draw ---------- */
let need = 0, special = [], spT = 0;
function compute() { need |= 2; tick(); }
function redraw() { need |= 1; tick(); }
function tick() { if (tick.on) return; tick.on = requestAnimationFrame(() => { tick.on = 0; const n = need; need = 0; if (n & 2) solve(); if (n) draw(); }); }
const items4 = () => doc.items.filter(i => i.type === 'expression' || i.type === 'table');
const cval = (s, dflt) => { s = String(s ?? '').trim(); if (!s) return dflt; const n = Number(s); if (n === n) return n; const v = E.evaluate(s, items4()); return Number.isFinite(v) ? v : dflt; };
function solve() {
  try { res = E.analyze(items4(), { degree: doc.set.degree, seed }); } catch (e) { console.error(e); return; }
  for (const it of doc.items) {
    const r = res[it.id]; if (r && r.param && it.type === 'expression') { const th = r.param === 'theta', d = it.dom || {}; r.dom = [cval(d.min, 0), cval(d.max, th ? (doc.set.degree ? 2160 : 12 * Math.PI) : 1), th && doc.set.degree]; }
    if (r && it.showLabel && it.label) r.label = it.label.replace(/\$\{([^}]*)\}/g, (_, s) => { const v = E.evaluate(s, items4()); return v === v ? E.fmt(+v.toPrecision(5)) : '?'; });
    if (it.type === 'image') it._ = { x: cval(it.x, 0), y: cval(it.y, 0), w: cval(it.w, 10), h: cval(it.h, 10) };
    const w = rows.get(it.id); if (w && w.update) w.update(r || {});
  }
  special = [];
}
function theme() { const p = $('probe'), g = v => { p.style.color = `var(--${v})`; return getComputedStyle(p).color; }; const c = { font: getComputedStyle(document.body).fontFamily }; p.hidden = false; for (const k of ['paper', 'major', 'minor', 'axis', 'faint', 'c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'ink', 'bg']) c[k] = g(k); p.hidden = true; return c; }
let C = null; const images = new Map();
function style(it) { const b = doc.set.bold ? 1.7 : 1; return { color: C[it.color] || it.color || C.c0, width: (it.width ?? 2.5) * b, opacity: it.opacity ?? 1, fill: it.fill ?? .22, dash: it.dash, size: (it.size ?? 10) * b, pointStyle: it.pointStyle, join: it.join, points: it.points, fillShape: it.fillShape, labelSize: it.labelSize }; }
const shown = it => !it.hidden && !(it.folder && (doc.items.find(f => f.id === it.folder) || {}).hidden);
function draw(P = plot, extra = true) {
  C = C || theme(); const s = doc.set, g = P.g; P.begin(); P.grid({ ...s, xStep: cval(s.xStep, 0), yStep: cval(s.yStep, 0) }, C);
  for (const it of doc.items) if (it.type === 'image' && shown(it) && it._) { let im = images.get(it.src); if (!im) { im = new Image(); im.onload = redraw; im.src = it.src; images.set(it.src, im); } if (im.complete && im.naturalWidth) { const q = it._; g.globalAlpha = it.opacity ?? 1; g.drawImage(im, P.px(q.x - q.w / 2), P.py(q.y + q.h / 2), P.px(q.w) - P.px(0), P.py(0) - P.py(q.h)); g.globalAlpha = 1; } }
  for (const it of doc.items) {
    const r = res[it.id]; if (!r || !shown(it)) continue;
    if (it.type === 'table') { (r.cols || []).forEach((c, j) => { if (j && it.columns[j] && !it.columns[j].hidden) for (const p of c.plots) P.plot(p, style(it.columns[j]), null, { it, col: j }); }); continue; }
    const st = style(it); if (sel === it.id && r.plots.length && st.width) st.width += 1;
    for (const p of r.plots) P.plot(p, st, r.dom, { it });
    if (r.label) for (const p of r.plots) if (p.kind === 'points') p.pts.forEach(q => P.text(r.label, P.px(q[0]), P.py(q[1]), st, C));
  }
  if (!extra) return;
  for (const q of special) { g.fillStyle = C.paper; g.strokeStyle = C.faint; g.lineWidth = 2; g.beginPath(); g.arc(P.px(q.x), P.py(q.y), 4.5, 0, 7); g.fill(); g.stroke(); }
  if (trace) { g.fillStyle = trace.color; g.strokeStyle = C.paper; g.lineWidth = 2; g.beginPath(); g.arc(P.px(trace.x), P.py(trace.y), 6.5, 0, 7); g.fill(); g.stroke(); }
  placeTip(); clearTimeout(spT); if (sel && !playing.size) spT = setTimeout(findSpecial, 90);
}
function findSpecial() {
  const H = plot.hits.filter(h => h.runs && h.tag.it.id === sel).slice(0, 6), sig = JSON.stringify(plot.v) + sel + H.length; if (findSpecial.sig === sig && special.length) return; findSpecial.sig = sig;
  const old = special.length; special = []; for (const h of H) special.push(...plot.special(h, plot.hits.filter(o => o.runs && o !== h).slice(0, 40)));
  if (special.length || old) draw.bind(null)();
}
/* keep the search from looping: draw() reschedules it, and the signature stops the repeat */

/* ---------- graph interaction ---------- */
let trace = null, tip = null; const cv = $('cv'), ptr = new Map(); let mode = null;
const coord = (v, span) => { const d = Math.max(0, Math.min(12, 3 - Math.floor(Math.log10(span)))); return E.fmt(+v.toFixed(d)); };
const pt2 = (x, y) => `(${coord(x, plot.v.x1 - plot.v.x0)}, ${coord(y, plot.v.y1 - plot.v.y0)})`.replace(/-/g, '−');
function placeTip() { const t = $('tip'); if (!tip) { t.hidden = true; return; } t.hidden = false; t.textContent = tip.text; if (tip.kind) t.append(el('small', {}, tip.kind)); const x = plot.px(tip.x), y = plot.py(tip.y), w = t.offsetWidth, h = t.offsetHeight; t.style.left = Math.max(6, Math.min(plot.w - w - 6, x + 12)) + 'px'; t.style.top = Math.max(6, Math.min(plot.h - h - 6, y - h - 12)) + 'px'; }
const xyOf = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
function zoom(f, x, y, ax) { const v = plot.v, cx = plot.ux(x), cy = plot.uy(y), nx = ax === 'y' ? 1 : f, ny = ax === 'x' ? 1 : f; const n = { x0: cx + (v.x0 - cx) * nx, x1: cx + (v.x1 - cx) * nx, y0: cy + (v.y0 - cy) * ny, y1: cy + (v.y1 - cy) * ny }; const s = Math.min(n.x1 - n.x0, n.y1 - n.y0), b = Math.max(n.x1 - n.x0, n.y1 - n.y0), m = Math.max(...Object.values(n).map(Math.abs)); if (s < 1e-12 || s < m * 1e-11 || b > 1e15) return; plot.v = n; moved(); }
function moved() { special = []; findSpecial.sig = ''; redraw(); setView(); autosave(); }
const near = (list, x, y, r) => { let b = null, d = r; for (const q of list) { const k = Math.hypot(plot.px(q.x) - x, plot.py(q.y) - y); if (k < d) { d = k; b = q; } } return b; };
function traceAt(H, x, y) {
  const p = H.p, sp = near(special, x, y, 13); if (sp) { trace = { x: sp.x, y: sp.y, color: H.st.color }; tip = { x: sp.x, y: sp.y, text: pt2(sp.x, sp.y), kind: sp.kind.join(', ') }; return redraw(); }
  let q = null;
  if (p.kind === 'explicit') { const u = p.axis === 'y' ? plot.ux(x) : plot.uy(y), v = p.f(u); if (v === v) q = p.axis === 'y' ? [u, v] : [v, u]; }
  else { const h = plot.hit.call({ hits: [H] }, x, y, 1e4); if (h) q = [plot.ux(h.at[0]), plot.uy(h.at[1])]; }
  if (q && q.every(Number.isFinite)) { trace = { x: q[0], y: q[1], color: H.st.color }; tip = { x: q[0], y: q[1], text: pt2(...q) }; } redraw();
}
function dragPoint(h, x, y) {
  const { it, col } = h.tag, v = plot.v, g = Plotter.step(v.x1 - v.x0, plot.w, 0), k = Plotter.step(v.y1 - v.y0, plot.h, 0);
  const rnd = (val, span, px, st) => { const m = st.major / st.n, s = Math.round(val / m) * m; if (Math.abs(s - val) < span / px * 5) return +s.toPrecision(12); return +val.toFixed(Math.max(0, Math.min(12, Math.ceil(-Math.log10(span / px))))); };
  let nx = rnd(plot.ux(x), v.x1 - v.x0, plot.w, g), ny = rnd(plot.uy(y), v.y1 - v.y0, plot.h, k);
  if (col) { const i = h.idx, c0 = it.columns[0], c = it.columns[col], r = res[it.id].cols; if (!r[0].computed) c0.values[i] = String(nx); if (!r[col].computed) c.values[i] = String(ny); rows.get(it.id).fill(); }
  else {
    const d = res[it.id].drag; if (!d) return; const lit = {};
    for (const [a, val] of [['x', nx], ['y', ny]]) { const q = d[a]; if (q && q.lit) lit[a] = val; if (q && q.slider) setSlider(doc.items.find(i => i.id === q.id), val); }
    if (lit.x !== undefined || lit.y !== undefined) { const m = /^(.*?=)?/.exec(it.latex)[0], nm = q => q.slider ? texName(q.slider) : ''; setLatex(it, `${m}\\left(${lit.x ?? nm(d.x)},${lit.y ?? nm(d.y)}\\right)`); }
    nx = NaN;
  }
  solve(); need = 0; const r = res[it.id], p = col ? [+it.columns[0].values[h.idx], +it.columns[col].values[h.idx]] : r.value && r.value.pt; tip = p ? { x: p[0], y: p[1], text: pt2(...p) } : null; draw(); commit();
}
const texName = n => { const [a, b] = n.split('_'); return (a.length > 1 ? '\\' + a + ' ' : a) + (b ? `_{${b}}` : ''); };
const canDrag = h => h && h.hit.pts && (h.hit.tag.col ? true : !!(res[h.hit.tag.it.id] || {}).drag);
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId); const [x, y] = xyOf(e); ptr.set(e.pointerId, [x, y]); closePops(); if (document.activeElement && document.activeElement !== cv) document.activeElement.blur(); cv.focus({ preventScroll: true });
  if (ptr.size === 2) { mode = { k: 'pinch' }; trace = tip = null; return; }
  const sp = near(special, x, y, coarse ? 20 : 11), h = plot.hit(x, y, e.pointerType === 'mouse' ? 11 : 24);
  if (canDrag(h)) { mode = { k: 'point', h: { ...h.hit, idx: h.pt[2] } }; select(h.hit.tag.it.id); }
  else if (sp) { tip = { x: sp.x, y: sp.y, text: pt2(sp.x, sp.y), kind: sp.kind.join(', ') }; const H = plot.hits.find(q => q.runs && q.tag.it.id === sel); mode = H ? { k: 'trace', H } : { k: 'tap' }; }
  else if (h && h.pt) { tip = { x: h.pt[0], y: h.pt[1], text: pt2(h.pt[0], h.pt[1]) }; mode = { k: 'tap' }; select(h.hit.tag.it.id); }
  else if (h) { select(h.hit.tag.it.id); mode = { k: 'trace', H: h.hit }; traceAt(h.hit, x, y); }
  else { mode = { k: 'pan', at: [x, y], ax: e.shiftKey ? (Math.abs(y - plot.py(0)) < 24 ? 'x' : Math.abs(x - plot.px(0)) < 24 ? 'y' : null) : null }; trace = tip = null; }
  cv.classList.toggle('drag', mode.k !== 'tap'); redraw();
});
cv.addEventListener('pointermove', e => {
  const [x, y] = xyOf(e), o = ptr.get(e.pointerId);
  if (!o) { const h = plot.hit(x, y, 9); cv.classList.toggle('on', !!h || !!near(special, x, y, 10)); return; }
  if (mode.k === 'pinch') { const q = [...ptr.entries()].find(([k]) => k !== e.pointerId); if (q) { const p = q[1], d0 = Math.hypot(o[0] - p[0], o[1] - p[1]), d1 = Math.hypot(x - p[0], y - p[1]), mx = (x - o[0]) / 2, my = (y - o[1]) / 2; pan(mx, my); if (d1 > 10 && d0 > 10) zoom(d0 / d1, (x + p[0]) / 2, (y + p[1]) / 2); } }
  else if (mode.k === 'pan') { if (mode.ax) { const c = mode.ax === 'x' ? plot.px(0) : plot.py(0), a = (mode.ax === 'x' ? o[0] : o[1]) - c, b = (mode.ax === 'x' ? x : y) - c; if (Math.abs(b) > 8 && a * b > 0) zoom(a / b, plot.px(0), plot.py(0), mode.ax); } else pan(x - o[0], y - o[1]); }
  else if (mode.k === 'trace') traceAt(mode.H, x, y);
  else if (mode.k === 'point') dragPoint(mode.h, x, y);
  ptr.set(e.pointerId, [x, y]);
});
const lift = e => { ptr.delete(e.pointerId); if (mode && mode.k === 'point') { commit(true); tip = null; redraw(); } if (!ptr.size) { mode = null; cv.classList.remove('drag'); } else mode = { k: 'pan' }; };
cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
function pan(dx, dy) { const v = plot.v, a = dx / plot.w * (v.x1 - v.x0), b = dy / plot.h * (v.y1 - v.y0); plot.v = { x0: v.x0 - a, x1: v.x1 - a, y0: v.y0 + b, y1: v.y1 + b }; moved(); }
cv.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = xyOf(e), d = e.deltaY * (e.deltaMode === 1 ? 16 : 1) || e.deltaX; zoom(Math.exp(Math.max(-60, Math.min(60, d)) * (e.ctrlKey ? .008 : .0028)), Math.abs(x - plot.px(0)) < 12 ? plot.px(0) : x, Math.abs(y - plot.py(0)) < 12 ? plot.py(0) : y); }, { passive: false });
cv.addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey) return; const s = 40, k = { ArrowLeft: () => pan(s, 0), ArrowRight: () => pan(-s, 0), ArrowUp: () => pan(0, s), ArrowDown: () => pan(0, -s), '+': () => zoom(.8, plot.w / 2, plot.h / 2), '=': () => zoom(.8, plot.w / 2, plot.h / 2), '-': () => zoom(1.25, plot.w / 2, plot.h / 2), 0: home }[e.key]; if (k) { e.preventDefault(); k(); } });
function home() { plot.square(8); moved(); }
$('b-in').onclick = () => zoom(.7, plot.w / 2, plot.h / 2); $('b-out').onclick = () => zoom(1 / .7, plot.w / 2, plot.h / 2); $('b-home').onclick = home;

/* ---------- worksheet rows ---------- */
const OPS = [...E.FUNCS].filter(w => w !== 'sqrt' && w !== 'nthroot').join(' ');
const mqOpts = h => ({ spaceBehavesLikeTab: true, leftRightIntoCmdGoes: 'up', restrictMismatchedBrackets: false, sumStartsWithNEquals: true, supSubsRequireOperand: true, charsThatBreakOutOfSupSub: '+-=<>', autoSubscriptNumerals: true,
  autoCommands: 'pi theta tau sqrt nthroot sum prod int infinity alpha beta gamma delta lambda sigma omega rho phi', autoOperatorNames: OPS,
  substituteTextarea: () => { const t = document.createElement('textarea'); for (const [k, v] of [['autocapitalize', 'off'], ['autocomplete', 'off'], ['autocorrect', 'off'], ['spellcheck', 'false']]) t.setAttribute(k, v); if (coarse) t.setAttribute('inputmode', 'none'); return t; }, handlers: h });
function mathField(latex, label, h) {
  const s = el('span', { class: 'mf' }); const f = { el: s };
  f.start = () => { if (f.mq) return; quiet++; f.mq = MQ.MathField(s, mqOpts({ edit: m => { if (!quiet) h.edit(m.latex()); }, enter: () => h.enter && h.enter(), upOutOf: () => h.up && h.up(), downOutOf: () => h.down && h.down(), deleteOutOf: (d, m) => { if (d === MQ.L && !m.latex() && h.del) h.del(); } })); f.mq.latex(latex); quiet--; const t = s.querySelector('textarea'); t.setAttribute('aria-label', label); t.addEventListener('focus', () => { active = f; h.focus && h.focus(); if (coarse) keypad(true); }); t.addEventListener('paste', e => h.paste && h.paste(e), true); s.addEventListener('keydown', e => { if (')]}'.includes(e.key)) return closeOut(); if (e.key !== ' ' || e.shiftKey) return; const c = s.querySelector('.mq-cursor'), b = c && c.parentElement; if (!b || !b.closest || !b.matches('.mq-sup,.mq-sub,.mq-numerator,.mq-denominator,.mq-sqrt-stem,.mq-nthroot,.mq-from,.mq-to')) { e.preventDefault(); e.stopImmediatePropagation(); } }, true); /* space leaves an exponent or fraction, but never a bracket */ };
  /* typing a closing bracket inside a fraction or exponent closes the bracket outside it, as in sin(1/x) */
  const closeOut = () => { for (let i = 0; i < 8; i++) { const c = s.querySelector('.mq-cursor'), b = c && c.parentElement; if (!b || c.nextElementSibling || !b.matches('.mq-denominator,.mq-sup,.mq-sub')) return; if ([...b.children].some(k => k.querySelector(':scope>.mq-ghost'))) return; let o = b.parentElement, g = false; while (o && o !== s) { if (o.parentElement && o.parentElement.querySelector(':scope>.mq-paren.mq-ghost')) { g = true; break; } o = o.parentElement; } if (!g) return; f.mq.keystroke('Right'); } };
  f.closeOut = closeOut; f.set = v => { quiet++; f.mq.latex(v); quiet--; }; f.focus = () => f.mq.focus();
  f.key = k => { f.mq.focus(); if (k.cmd) f.mq.cmd(k.cmd); else if (k.write) f.mq.write(k.write); else if (k.ks) f.mq.keystroke(k.ks); else { if (/^[)\]}]$/.test(k.t)) closeOut(); f.mq.typedText(k.t); } if (k.back) for (let i = 0; i < k.back; i++) f.mq.keystroke('Left'); };
  return f;
}
function build() {
  rows = new Map(); const L = $('list'); L.textContent = '';
  for (const it of doc.items) { const r = makeRow(it); rows.set(it.id, r); L.append(r.el); r.mount && r.mount(); }
  L.append(el('button', { id: 'new', onclick: () => insert(blank()) }, 'New expression')); layout();
}
function layout() { // order, folding and selection, without rebuilding rows
  const L = $('list'), last = $('new'); let prev = null;
  for (const it of doc.items) { const r = rows.get(it.id).el, f = it.folder && doc.items.find(q => q.id === it.folder); if (!f) delete it.folder; if (r.previousSibling !== prev || !r.parentNode) L.insertBefore(r, prev ? prev.nextSibling : L.firstChild); prev = r; r.classList.toggle('in', !!f); r.hidden = !!(f && f.shut); r.classList.toggle('sel', sel === it.id); }
  if (last && last.previousSibling !== prev) L.append(last);
}
function select(id) { if (sel === id) return; sel = id; special = []; findSpecial.sig = ''; for (const [k, r] of rows) r.el.classList.toggle('sel', k === id); const r = rows.get(id); if (r && !r.el.contains(document.activeElement)) r.el.scrollIntoView({ block: 'nearest' }); redraw(); }
function insert(it, after, noFocus) {
  let i = after ? doc.items.findIndex(q => q.id === after) + 1 : doc.items.length; const p = doc.items[i - 1];
  if (after && p && it.type !== 'folder') { if (p.type === 'folder' && !p.shut) it.folder = p.id; else if (p.folder) it.folder = p.folder; if (p.type === 'folder' && p.shut) while (doc.items[i] && doc.items[i].folder === p.id) i++; }
  doc.items.splice(i, 0, it); const r = makeRow(it); rows.set(it.id, r); const n = $('new'), nx = doc.items[i + 1]; $('list').insertBefore(r.el, nx ? rows.get(nx.id).el : n); r.mount && r.mount(); layout(); if (!noFocus) { r.focus && r.focus(); r.el.scrollIntoView({ block: 'nearest' }); } compute(); commit(); return r;
}
function remove(id, focusPrev) {
  const i = doc.items.findIndex(q => q.id === id), it = doc.items[i]; if (!it) return; playing.delete(id); const kill = it.type === 'folder' ? doc.items.filter(q => q.id === id || q.folder === id) : [it];
  for (const k of kill) { playing.delete(k.id); rows.get(k.id).el.remove(); rows.delete(k.id); } doc.items = doc.items.filter(q => !kill.includes(q)); if (sel === id) { sel = null; special = []; trace = tip = null; }
  if (!doc.items.length) insert(blank(), null, true); layout(); if (focusPrev) { const p = doc.items[Math.max(0, i - 1)]; const r = rows.get(p.id); r.focus && r.focus(); } compute(); commit();
}
function step(id, d) { let i = doc.items.findIndex(q => q.id === id) + d; while (doc.items[i] && rows.get(doc.items[i].id).el.hidden) i += d; const n = doc.items[i]; if (n) { const r = rows.get(n.id); r.focus && r.focus(d); } else if (d > 0) insert(blank(), id); }
function setLatex(it, l) { it.latex = l; const r = rows.get(it.id); if (r && r.field) r.field.set(l); }
const sample = it => { const d = it.dash === 'dashed' ? '5 5' : it.dash === 'dotted' ? '.1 5.5' : ''; return `<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M4 21C11 21 10 7 15 7s4 9 9 9" stroke-dasharray="${d}"/></svg>`; };
function swatch(b, it, st) { b.style.setProperty('--k', cssCol(it.color)); b.style.setProperty('--w', Math.max(2, Math.min(6, it.width ?? 2.5))); b.classList.toggle('off', !!it.hidden && st === 'plot'); b.classList.toggle('none', st !== 'plot'); const k = st + it.dash + (it.pointStyle || '') + (st === 'plot' && it._pt); if (b.dataset.k !== k) { b.dataset.k = k; b.innerHTML = st === 'err' ? icon(IC.warn) : st === 'plot' ? (it._pt ? '<svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="8" cy="19" r="2.4" fill="currentColor"/><circle cx="14" cy="9" r="2.4" fill="currentColor"/><circle cx="21" cy="16" r="2.4" fill="currentColor"/></svg>' : sample(it)) : icon(IC.f); } b.disabled = st !== 'plot'; b.setAttribute('aria-label', st === 'plot' ? (it.hidden ? 'Show on graph' : 'Hide on graph') : 'Not graphed'); b.title = st === 'plot' ? (it.hidden ? 'Show' : 'Hide') : ''; }

function makeRow(it) {
  const r = { it }, sw = el('button', { class: 'sw' }), body = el('div', { class: 'body' }), more = el('button', { class: 'more', 'aria-label': 'Options', title: 'Options', html: icon(IC.dots), onclick: () => itemMenu(it, more) });
  r.el = el('div', { class: 'row', role: 'listitem' }, sw, body, more, el('div', { class: 'grip', title: 'Drag to reorder', onpointerdown: e => reorder(e, it) })); r.sw = sw;
  r.el.addEventListener('focusin', () => select(it.id));
  sw.onclick = () => { it.hidden = !it.hidden; r.paint && r.paint(); redraw(); commit(); };
  ({ expression: exprRow, note: noteRow, folder: folderRow, table: tableRow, image: imageRow })[it.type](r, it, body, sw); return r;
}
function exprRow(r, it, body, sw) {
  const out = el('div', { class: 'out' }), sl = el('div', {}), dm = el('div', {});
  const f = r.field = mathField(it.latex, 'Expression', { edit: l => { if (/^\\?"|^''/.test(l)) { const n = { id: it.id, type: 'note', text: '' }; if (it.folder) n.folder = it.folder; setTimeout(() => swap(it, n)); return; } it.latex = l; if (it.slider && !it.slider.touched) delete it.slider; playing.delete(it.id); trace = tip = null; compute(); commit(); }, enter: () => insert(blank(), it.id), up: () => step(it.id, -1), down: () => step(it.id, 1), del: () => remove(it.id, true),
    paste: e => { const t = e.clipboardData && e.clipboardData.getData('text'); if (t && /[\t\n]/.test(t.trim()) && !it.latex) { const g = t.trim().split(/\r?\n/).map(l => l.split(/\t|,|;/).map(c => c.trim())); if (g.length > 1 && g[0].length > 1) { e.preventDefault(); e.stopImmediatePropagation(); swap(it, tableFrom(g)); } } } });
  body.append(f.el, sl, dm, out); r.mount = () => f.start(); r.focus = () => f.focus(); let kind = '', S = null, D = null, frac = false, st = 'none';
  r.paint = () => swatch(sw, it, st);
  r.update = q => {
    it._pt = undefined; Object.defineProperty(it, '_pt', { value: !!(q.plots || []).length && q.plots.every(p => p.kind === 'points'), enumerable: false, configurable: true, writable: true });
    st = q.error && !q.undef ? 'err' : (q.plots || []).length ? 'plot' : 'none'; r.paint();
    /* slider */
    if (q.slider) { if (!it.slider) it.slider = defSlider(q.slider.value); if (!S) { S = sliderUI(it); sl.append(S.el); } S.set(q.slider.value); } else if (S) { S.el.remove(); S = null; }
    /* domain */
    if (q.param) { if (!D || D.p !== q.param) { if (D) D.el.remove(); D = domUI(it, q.param); dm.append(D.el); } } else if (D) { D.el.remove(); D = null; }
    /* result */
    const k = JSON.stringify([q.error, q.undef, q.value, q.slider ? 1 : 0, q.fit && [q.fit.params, q.fit.r2], frac]); if (k === kind) return; kind = k; out.textContent = '';
    if (q.undef) { const n = q.undef.filter(u => !['r', 'theta'].includes(u) || true); out.append(el('span', { class: 'lab' }, 'Add slider:'), ...n.map(u => el('button', { class: 'chip', onclick: () => addSliders([u], it) }, E.pretty(u))), n.length > 1 ? el('button', { class: 'chip', onclick: () => addSliders(n, it) }, 'all') : null || ''); }
    else if (q.error) out.append(el('span', { class: 'err' }, q.error));
    else if (q.fit) out.append(fitUI(q.fit, it));
    else if (q.value && !q.slider) {
      const v = q.value; if (v.num !== undefined) { const fr = E.toFraction(v.num); if (it.latex.replace(/^[^=]*=/, '') !== String(v.num)) { out.append(el('span', { class: 'val' }, '= ' + (frac && fr ? `${fr[0]}/${fr[1]}` : E.fmt(v.num)).replace(/-/g, '−'))); if (fr) out.append(el('button', { class: 'chip', onclick: () => { frac = !frac; r.update(q); } }, frac ? 'Decimal' : 'Fraction')); } }
      else if (v.pt) { if (!q.drag) out.append(el('span', { class: 'val' }, '= ' + `(${E.fmt(v.pt[0])}, ${E.fmt(v.pt[1])})`)); }
      else if (v.bool !== undefined) out.append(el('span', { class: 'val' }, String(v.bool)));
      else if (v.list) { const s = v.list.slice(0, 12).map(x => Array.isArray(x) ? `(${x.map(y => E.fmt(+y.toPrecision(6))).join(', ')})` : E.fmt(+x.toPrecision(8))); out.append(el('span', { class: 'val' }, `${v.list.length} item${v.list.length === 1 ? '' : 's'}: [${s.join(', ')}${v.list.length > 12 ? ', …' : ''}]`)); }
    }
  };
  swatch(sw, it, 'none');
}
function swap(it, n) { const i = doc.items.indexOf(it); if (i < 0) return; if (it.folder) n.folder = it.folder; n.id = 'i' + uid++; doc.items[i] = n; const o = rows.get(it.id).el, r = makeRow(n); rows.delete(it.id); rows.set(n.id, r); o.replaceWith(r.el); r.mount && r.mount(); layout(); r.focus && r.focus(); compute(); commit(); }
function fitUI(f, it) { const t = el('table', { class: 'fit' }), n = v => E.fmt(+v.toPrecision(7)).replace(/-/g, '−'); for (const k in f.params) t.append(el('tr', {}, el('td', {}, E.pretty(k) + ' ='), el('td', {}, n(f.params[k])))); t.append(el('tr', {}, el('td', {}, 'R² ='), el('td', {}, f.r2 === f.r2 ? E.fmt(+f.r2.toFixed(6)) : '–')), el('tr', {}, el('td', {}, 'RMSE ='), el('td', {}, n(f.rmse)))); return t; }
function addSliders(names, it) { let at = it.id; const rs = names.map(n => { const b = blank(texName(n) + '=1'), r = insert(b, at, true); at = b.id; return r; }); compute(); commit(true); if (rs[0]) rs[0].el.scrollIntoView({ block: 'nearest' }); }

/* sliders */
const playing = new Map();
const defSlider = v => { const a = Math.abs(v), m = a <= 10 ? 10 : 10 ** Math.ceil(Math.log10(a)); return { min: String(-m), max: String(m), step: '', mode: 'bounce', speed: 1 }; };
const bounds = it => { const s = it.slider, a = cval(s.min, -10), b = cval(s.max, 10), st = Math.abs(cval(s.step, 0)); return [Math.min(a, b), Math.max(a, b), st]; };
function snapTo(it, v) { const [a, b, st] = bounds(it), s = st || 10 ** Math.floor(Math.log10((b - a) / 100 || 1) + 1e-9); v = Math.min(b, Math.max(a, v)); v = a + Math.round((v - a) / s) * s; if (v > b + s * 1e-6) v -= s; return +v.toPrecision(12); }
function setSlider(it, v, raw) { v = raw ? v : snapTo(it, v); setLatex(it, it.latex.replace(/=.*$/s, '=' + (Math.abs(v) < 1e-6 && v ? +v.toFixed(12) : v))); it.slider.touched = true; }
function sliderUI(it) {
  const inp = el('input', { type: 'range', min: 0, max: 1, step: 'any', 'aria-label': 'Slider value' }), play = el('button', { class: 'play' }), lo = el('button', { class: 'lim', title: 'Edit slider range' }), hi = el('button', { class: 'lim', title: 'Edit slider range' });
  const e = el('div', { class: 'slider' }, play, lo, inp, hi); inp.style.setProperty('--k', cssCol(it.color));
  inp.oninput = () => { const [a, b] = bounds(it); playing.delete(it.id); setSlider(it, a + (b - a) * inp.value); compute(); commit(); };
  inp.onkeydown = k => { const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageUp: 10, PageDown: -10 }[k.key]; if (!d) return; k.preventDefault(); const [a, b, st] = bounds(it); setSlider(it, u.v + d * (st || (b - a) / 100)); compute(); commit(); };
  play.onclick = () => { if (playing.has(it.id)) playing.delete(it.id); else { playing.set(it.id, { v: u.v, d: 1 }); run(); } u.set(u.v); }; lo.onclick = hi.onclick = x => sliderMenu(it, x.currentTarget);
  const u = { el: e, v: 0, set(v) { u.v = v; const [a, b] = bounds(it), p = b > a ? (v - a) / (b - a) : 0; if (document.activeElement !== inp || Math.abs(inp.value - p) > 1e-3) inp.value = p; inp.style.setProperty('--p', Math.max(0, Math.min(1, p)) * 100 + '%'); inp.style.setProperty('--k', cssCol(it.color)); inp.setAttribute('aria-valuetext', E.fmt(v)); lo.textContent = E.fmt(a).replace('-', '−'); hi.textContent = E.fmt(b).replace('-', '−'); const on = playing.has(it.id); if (play.dataset.s !== String(on)) { play.dataset.s = on; play.innerHTML = icon(on ? IC.pause : IC.play); play.setAttribute('aria-label', on ? 'Pause slider' : 'Play slider'); } } }; return u;
}
let lastT = 0, raf = 0;
function run() { if (raf) return; lastT = performance.now(); const f = t => { raf = 0; if (!playing.size) { commit(); redraw(); return; } const dt = Math.min(.1, (t - lastT) / 1000); lastT = t;
  for (const [id, p] of playing) { const it = doc.items.find(q => q.id === id); if (!it || !it.slider) { playing.delete(id); continue; } const [a, b] = bounds(it), m = it.slider.mode; p.v += p.d * dt * (b - a) / 6 * (it.slider.speed || 1); if (p.v > b || p.v < a) { if (m === 'loop') p.v = a; else if (m === 'once') { p.v = b; playing.delete(id); } else { p.d *= -1; p.v = Math.max(a, Math.min(b, p.v)); } } setSlider(it, p.v); }
  need = 0; solve(); draw(); raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); }
const stopAll = () => playing.clear();
function field(label, val, on, attrs) { const i = el('input', { class: 't', value: val ?? '', autocomplete: 'off', ...attrs }); i.oninput = () => on(i.value); return el('label', {}, label, i); }
function seg(opts, cur, on) { const s = el('div', { class: 'seg' }); for (const [v, t] of opts) s.append(el('button', { 'aria-pressed': String(v === cur), onclick: e => { for (const b of s.children) b.setAttribute('aria-pressed', 'false'); e.currentTarget.setAttribute('aria-pressed', 'true'); on(v); } }, t)); return s; }
function sliderMenu(it, at) { const s = it.slider, ch = () => { s.touched = true; compute(); commit(); }; pop(at, el('div', { class: 'sty' }, el('div', { class: 'grid2' }, field('From', s.min, v => { s.min = v; ch(); }), field('To', s.max, v => { s.max = v; ch(); })), field('Step (blank for smooth)', s.step, v => { s.step = v; ch(); }), el('div', {}, el('span', { class: 'lab' }, 'When playing'), seg([['bounce', 'Back and forth'], ['loop', 'Loop'], ['once', 'Once']], s.mode || 'bounce', v => { s.mode = v; ch(); })), el('div', {}, el('span', { class: 'lab' }, 'Speed'), seg([[.25, '¼×'], [.5, '½×'], [1, '1×'], [2, '2×'], [4, '4×']], s.speed || 1, v => { s.speed = v; ch(); })))); }
function domUI(it, p) { const th = p === 'theta', d = it.dom || {}; const mk = (k, ph, lb) => { const i = el('input', { class: 't', value: d[k] || '', placeholder: ph, 'aria-label': lb, autocomplete: 'off' }); i.oninput = () => { it.dom = { min: '', max: '', ...it.dom, [k]: i.value }; compute(); commit(); }; return i; }; return { p, el: el('div', { class: 'dom' }, mk('min', '0', 'From'), `≤ ${E.pretty(p)} ≤`, mk('max', th ? (doc.set.degree ? '2160' : '12pi') : '1', 'To')) }; }

function noteRow(r, it, body, sw) { sw.outerHTML; sw.className = 'sw none'; sw.disabled = true; sw.innerHTML = icon(IC.note); sw.setAttribute('aria-label', 'Note'); const t = el('textarea', { class: 'note', rows: 1, placeholder: 'Write a note', 'aria-label': 'Note' }); t.value = it.text; const fit = () => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }; t.oninput = () => { it.text = t.value; fit(); commit(); }; t.onkeydown = e => { if (e.key === 'Backspace' && !t.value) { e.preventDefault(); remove(it.id, true); } if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); insert(blank(), it.id); } }; body.append(t); r.mount = fit; r.focus = () => t.focus(); t.onfocus = () => { active = { input: t }; }; }
function folderRow(r, it, body, sw) { const p = () => { sw.className = 'sw none'; sw.innerHTML = icon(it.shut ? IC.shut : IC.open); sw.setAttribute('aria-label', it.shut ? 'Open folder' : 'Close folder'); sw.setAttribute('aria-expanded', String(!it.shut)); r.el.style.opacity = it.hidden ? .6 : ''; }; r.paint = p; sw.onclick = () => { it.shut = !it.shut; p(); layout(); commit(); }; const t = el('input', { class: 'ft', placeholder: 'Folder name', 'aria-label': 'Folder name' }); t.value = it.title; t.oninput = () => { it.title = t.value; commit(); }; t.onkeydown = e => { if (e.key === 'Enter') insert(blank(), it.id); }; body.append(t); p(); r.focus = () => t.focus(); }
function imageRow(r, it, body, sw) { r.paint = () => { sw.className = 'sw' + (it.hidden ? ' off' : ''); sw.style.setProperty('--k', 'var(--ink)'); sw.innerHTML = icon(IC.img); sw.setAttribute('aria-label', it.hidden ? 'Show image' : 'Hide image'); }; r.paint(); const im = el('img', { alt: 'Imported picture' }); im.src = it.src; const F = (l, k) => field(l, it[k], v => { it[k] = v; compute(); commit(); }); body.append(el('div', { class: 'img' }, im, el('div', {}, F('Centre x', 'x'), F('Centre y', 'y'), F('Width', 'w'), F('Height', 'h')))); }

/* tables */
const tableFrom = g => { const head = g[0].every(c => c && isNaN(Number(c))), d = head ? g.slice(1) : g, n = Math.max(...g.map(r => r.length)); let k = 1; const used = JSON.stringify(doc.items.filter(i => i.type === 'table').map(i => i.columns.map(c => c.latex))); while (used.includes(`x_{${k}}`)) k++; return { id: 'i' + uid++, type: 'table', columns: Array.from({ length: Math.min(n, 12) }, (_, j) => ({ latex: j ? `${j === 1 ? 'y' : String.fromCharCode(120 + (j + 1) % 3 === 120 ? 122 : 122 - j)}_{${k}}` : `x_{${k}}`, values: d.map(r => r[j] || ''), color: COLORS[(j + doc.items.length) % 7] })) }; };
function tableRow(r, it, body, sw) {
  r.paint = () => { sw.className = 'sw' + (it.hidden ? ' off' : ''); sw.style.setProperty('--k', 'var(--ink)'); sw.innerHTML = icon('<path d="M4 5h16v14H4zM4 10h16M12 5v14"/>'); sw.setAttribute('aria-label', it.hidden ? 'Show table points' : 'Hide table points'); }; r.paint();
  const wrap = el('div', { class: 'tbl' }), out = el('div', { class: 'out' }); body.append(wrap, out); let cells = [], heads = [], q = {};
  const len = () => { let n = 0; it.columns.forEach(c => c.values.forEach((v, i) => { if (String(v).trim()) n = Math.max(n, i + 1); })); return n; };
  const rowsN = () => Math.min(5000, Math.max(3, len() + 1));
  function build() {
    const t = el('table'), hr = el('tr'); heads = it.columns.map((c, j) => { const f = mathField(c.latex, j ? 'Column heading' : 'First column heading', { edit: l => { c.latex = l; compute(); commit(); }, enter: () => go(0, j), down: () => go(0, j) }); const s = j ? el('button', { class: 'sw', onclick: e => styleMenu(c, e.currentTarget, true, () => { r.update(q); }) }) : null; hr.append(el('th', {}, el('div', {}, f.el, s))); return { f, s }; });
    const tb = el('tbody'); cells = []; for (let i = 0, n = rowsN(); i < n; i++) tb.append(mk(i)); t.append(el('thead', {}, hr), tb); wrap.replaceChildren(t); r.tb = tb; heads.forEach(h => h.f.start());
  }
  function mk(i) { const tr = el('tr'); cells[i] = it.columns.map((c, j) => { const n = el('input', { 'aria-label': `Row ${i + 1}, column ${j + 1}`, autocomplete: 'off', inputmode: coarse ? 'none' : null }); n.value = c.values[i] || ''; n.onfocus = () => { active = { input: n, next: () => go(i + 1, j) }; if (coarse) keypad(true); }; n.oninput = () => { while (c.values.length < i) c.values.push(''); c.values[i] = n.value; grow(); compute(); commit(); };
    n.onkeydown = e => { const k = e.key, at = n.selectionStart; if (k === 'Enter' || k === 'ArrowDown') { e.preventDefault(); go(i + 1, j); } else if (k === 'ArrowUp') { e.preventDefault(); if (i) go(i - 1, j); else heads[j].f.focus(); } else if (k === 'ArrowRight' && at === n.value.length && j + 1 < it.columns.length) { e.preventDefault(); go(i, j + 1); } else if (k === 'ArrowLeft' && at === 0 && n.selectionEnd === 0 && j) { e.preventDefault(); go(i, j - 1); } else if (k === 'Backspace' && !n.value && it.columns.every(c => !(c.values[i] || '')) && i) { e.preventDefault(); it.columns.forEach(c => c.values.splice(i, 1)); r.fill(); go(i - 1, j); compute(); commit(); } };
    n.onpaste = e => { const t = e.clipboardData.getData('text'); if (!/[\t\n]/.test(t.trim())) return; e.preventDefault(); t.trim().split(/\r?\n/).forEach((l, a) => l.split(/\t|,/).forEach((v, b) => { const c = it.columns[j + b]; if (c) { while (c.values.length < i + a) c.values.push(''); c.values[i + a] = v.trim(); } })); r.fill(); compute(); commit(); };
    tr.append(el('td', {}, n)); return n; }); return tr; }
  const grow = () => { while (cells.length < rowsN()) r.tb.append(mk(cells.length)); };
  const go = (i, j) => { if (i >= cells.length) { if (cells.length > len() + 2) return; r.tb.append(mk(cells.length)); } cells[Math.min(i, cells.length - 1)][j].focus(); };
  r.fill = () => { grow(); cells.forEach((row, i) => row.forEach((n, j) => { const v = it.columns[j].values[i] || ''; if (!n.readOnly && n.value !== v) n.value = v; })); }; r.mount = build; r.rebuild = () => { build(); compute(); commit(); }; r.focus = () => cells[0] && cells[0][0].focus();
  r.update = p => { q = p; out.textContent = ''; (p.cols || []).forEach((o, j) => { if (!it.columns[j]) return; if (heads[j] && heads[j].s) { const c = it.columns[j]; swatch(heads[j].s, c, 'plot'); heads[j].s.setAttribute('aria-label', 'Column style'); heads[j].s.title = 'Column style'; } if (o.computed) cells.forEach((row, i) => { const v = o.vals[i]; row[j].readOnly = true; row[j].value = v === undefined || i >= (p.cols[0].vals || []).length ? '' : v !== v ? '' : E.fmt(+v.toPrecision(8)); }); else cells.forEach((row, i) => { if (row[j].readOnly) { row[j].readOnly = false; row[j].value = it.columns[j].values[i] || ''; } }); if (o.error && !out.firstChild) out.append(el('span', { class: 'err' }, o.error)); }); };
}
const FITS = [['Line', 'mX+b', 'mb'], ['Parabola', 'aX^{2}+bX+c', 'abc'], ['Cubic', 'aX^{3}+bX^{2}+cX+d', 'abcd'], ['Exponential', 'a\\cdot b^{X}', 'ab'], ['Logarithmic', 'a+b\\ln X', 'ab'], ['Power', 'aX^{b}', 'ab'], ['Logistic', '\\frac{c}{1+ae^{-bX}}', 'abc'], ['Sine', 'a\\sin\\left(bX+c\\right)+d', 'abcd']];
function addFit(it, F) { // pick parameter letters nobody uses yet
  const x = it.columns[0].latex, y = it.columns[1].latex, all = doc.items.map(i => i.latex || (i.columns || []).map(c => c.latex).join(' ')).join(' ').replace(/\\[a-z]+/gi, ' '), map = {}; let k = 1; const taken = s => s.includes('_') ? all.replace(/\s/g, '').includes(s) : new RegExp(`${s}(?!_)`).test(all);
  while ([...F[2]].some(c => taken(k > 1 ? `${c}_{${k}}` : c))) k++; for (const c of F[2]) map[c] = k > 1 ? `${c}_{${k}}` : c;
  const rhs = F[1].split(/(\\[a-z]+)/i).map(s => s[0] === '\\' ? s + ' ' : s.replace(/[A-Za-z]/g, c => c === 'X' ? (/^[A-Za-z](_|$)/.test(x) ? x : `\\left(${x}\\right)`) : map[c] || c)).join(''); insert(blank(`${y}\\sim ${rhs}`, { color: it.columns[1].color }), it.id);
}

/* reorder */
function reorder(e, it) {
  e.preventDefault(); const L = $('list'), r = rows.get(it.id).el, g = e.currentTarget; g.setPointerCapture(e.pointerId); r.classList.add('moving'); let ch = false;
  const mv = q => { const b = L.getBoundingClientRect(); if (q.clientY < b.top + 30) L.scrollTop -= 12; if (q.clientY > b.bottom - 30) L.scrollTop += 12; const grp = it.type === 'folder' ? doc.items.filter(i => i === it || i.folder === it.id) : [it], rest = doc.items.filter(i => !grp.includes(i)); let k = rest.length; for (let i = 0; i < rest.length; i++) { const w = rows.get(rest[i].id).el; if (w.hidden) continue; const c = w.getBoundingClientRect(); if (q.clientY < c.top + c.height / 2) { k = i; break; } }
    const p = rest[k - 1]; if (it.type === 'folder') { while (rest[k] && rest[k].folder) k++; } else { const f = p && (p.type === 'folder' && !p.shut ? p.id : p.type !== 'folder' ? p.folder : null), nx = rest[k]; if (f && (p.type === 'folder' || (nx && nx.folder === f) || it.folder === f)) it.folder = f; else delete it.folder; if (p && p.folder && !it.folder && nx && nx.folder === p.folder) it.folder = p.folder; }
    const n = [...rest.slice(0, k), ...grp, ...rest.slice(k)]; if (n.some((v, i) => v !== doc.items[i])) { doc.items = n; ch = true; } layout(); };
  const up = () => { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up); r.classList.remove('moving'); if (ch) { compute(); commit(true); } }; g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
}
function nudge(it, d) { const i = doc.items.indexOf(it), j = i + d; if (j < 0 || j >= doc.items.length || it.type === 'folder') return; const o = doc.items[j]; doc.items[i] = o; doc.items[j] = it; const p = doc.items[j - 1]; it.folder = p ? (p.type === 'folder' ? p.id : p.folder) : undefined; if (!it.folder) delete it.folder; layout(); compute(); commit(true); }

/* ---------- menus ---------- */
let popAt = null;
function closePops() { const m = $('menu'); if (!m.hidden) { m.hidden = true; m.textContent = ''; } if (popAt) { popAt.removeAttribute('aria-expanded'); popAt = null; } $('setpanel').hidden = true; $('b-set').setAttribute('aria-expanded', 'false'); }
function pop(at, ...kids) { const same = popAt === at; closePops(); if (same) return; const m = $('menu'); m.replaceChildren(...kids); m.hidden = false; popAt = at; at.setAttribute('aria-expanded', 'true'); const b = at.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight; m.style.left = Math.max(8, Math.min(innerWidth - w - 8, b.right - w)) + 'px'; m.style.top = (b.bottom + h + 8 > innerHeight ? Math.max(8, b.top - h - 4 > 8 ? b.top - h - 4 : innerHeight - h - 8) : b.bottom + 4) + 'px'; }
const mi = (t, f, c) => el('button', { class: c, onclick: () => { closePops(); f(); } }, t);
document.addEventListener('pointerdown', e => { if (popAt && !$('menu').contains(e.target) && !popAt.contains(e.target)) closePops(); if (!$('setpanel').hidden && !$('setpanel').contains(e.target) && !$('b-set').contains(e.target)) closePops(); }, true);
function itemMenu(it, at) {
  const k = [], q = res[it.id] || {};
  if (it.type === 'expression' && (q.plots || []).length) k.push(mi('Style and label', () => styleMenu(it, at)));
  if (it.type === 'expression' && q.slider) k.push(mi('Slider range and speed', () => sliderMenu(it, at)));
  if (it.type === 'expression' && (q.plots || []).length === 1 && q.plots[0].kind === 'explicit' && q.plots[0].axis === 'y') k.push(mi('Make a table of values', () => toTable(it, q.plots[0])));
  if (it.type === 'table') { k.push(mi('Add a column', () => { it.columns.push({ latex: '', values: [], color: nextColor() }); rows.get(it.id).rebuild(); })); if (it.columns.length > 2) k.push(mi('Remove last column', () => { it.columns.pop(); rows.get(it.id).rebuild(); })); if (it.columns.length > 1) k.push(mi('Fit a curve', () => pop(at, ...FITS.map(F => mi(F[0], () => addFit(it, F)))))); k.push(mi('Zoom to data', () => zoomData(q))); }
  if (it.type === 'folder' || it.type === 'image') k.push(mi(it.hidden ? 'Show on graph' : 'Hide on graph', () => { it.hidden = !it.hidden; rows.get(it.id).paint(); redraw(); commit(); }));
  if (it.type !== 'folder') k.push(mi('Duplicate', () => { const c = clone(it); c.id = 'i' + uid++; insert(c, it.id); }), mi('Move up', () => nudge(it, -1)), mi('Move down', () => nudge(it, 1)));
  k.push(el('hr'), mi(it.type === 'folder' ? 'Delete folder and contents' : 'Delete', () => { remove(it.id); toast('Deleted. Undo brings it back.'); }, 'del')); pop(at, ...k);
}
function styleMenu(it, at, col, after) {
  const ch = () => { const r = rows.get(it.id); if (r && r.paint) r.paint(); if (after) after(); compute(); commit(); }, ps = col ? [{ kind: 'points' }] : (res[it.id] || {}).plots || [], has = (...k) => ps.some(p => k.includes(p.kind)), pts = has('points'), line = !pts || it.join, reg = ps.some(p => p.op && p.op !== '='), shape = has('polygon', 'bars', 'box'), k = [];
  const cols = el('div', { class: 'cols' }), pick = v => { it.color = v; [...cols.children].forEach(b => b.setAttribute && b.dataset.c && b.setAttribute('aria-pressed', String(b.dataset.c === v))); ch(); };
  for (const c of COLORS) { const b = el('button', { 'data-c': c, 'aria-label': CN[c], title: CN[c], 'aria-pressed': String(it.color === c), onclick: () => pick(c) }); b.style.setProperty('--k', cssCol(c)); cols.append(b); }
  const cust = el('input', { type: 'color', 'aria-label': 'Custom colour', title: 'Custom colour', value: /^#/.test(it.color) ? it.color : '#888888' }); cust.oninput = () => pick(cust.value); cols.append(cust); k.push(cols);
  const rg = (l, key, a, b, st, d) => { const i = el('input', { type: 'range', min: a, max: b, step: st, value: it[key] ?? d }), p = () => i.style.setProperty('--p', (i.value - a) / (b - a) * 100 + '%'); p(); i.oninput = () => { it[key] = +i.value; p(); ch(); }; return el('label', {}, l, i); };
  const ck = (l, get, set) => { const i = el('input', { type: 'checkbox' }); i.checked = get; i.onchange = () => { set(i.checked); ch(); }; return el('label', { class: 'chk' }, i, l); };
  if (col) k.push(ck('Show points', it.points !== false, v => { it.points = v; }), ck('Show column on graph', !it.hidden, v => { it.hidden = !v; }));
  if (pts) { k.push(el('div', {}, el('span', { class: 'lab' }, 'Points'), seg([['dot', '●'], ['open', '○'], ['cross', '✕'], ['square', '■'], ['diamond', '◆']], it.pointStyle || 'dot', v => { it.pointStyle = v === 'dot' ? undefined : v; ch(); })), rg('Point size', 'size', 3, 30, 1, 10), ck('Join with lines', !!it.join, v => { it.join = v; })); }
  k.push(el('div', {}, el('span', { class: 'lab' }, 'Line'), seg([['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted']], it.dash || 'solid', v => { it.dash = v === 'solid' ? undefined : v; ch(); })), rg('Line width', 'width', 0, 12, .5, 2.5), rg('Opacity', 'opacity', 0, 1, .05, 1));
  if (has('param', 'polar')) k.push(ck('Fill the shape', !!it.fillShape, v => { it.fillShape = v; })); if (reg || shape || has('param', 'polar')) k.push(rg('Fill strength', 'fill', 0, 1, .02, .22));
  if (pts && !col) k.push(ck('Show label', !!it.showLabel, v => { it.showLabel = v; }), field('Label (use ${a} for a value)', it.label, v => { it.label = v; it.showLabel = !!v; ch(); }), rg('Label size', 'labelSize', 10, 48, 1, 16));
  pop(at, el('div', { class: 'sty' }, ...k));
}
function toTable(it, p) { const v = plot.v, st = Plotter.step(v.x1 - v.x0, plot.w).major, c = Math.round((v.x0 + v.x1) / 2 / st) * st, xs = [-2, -1, 0, 1, 2].map(i => +(c + i * st).toPrecision(10)), l = it.latex, fn = res[it.id].fn, m = /^([^=]*)=(.*)$/s.exec(l); insert({ id: 'i' + uid++, type: 'table', columns: [{ latex: 'x', values: xs.map(String), color: 'c0' }, { latex: fn ? texName(fn) + '\\left(x\\right)' : m ? m[2] : l, values: [], color: it.color }] }, it.id); }
function zoomData(q) { const X = [], Y = []; (q.cols || []).forEach((c, j) => { if (j) c.plots.forEach(p => p.pts.forEach(t => { X.push(t[0]); Y.push(t[1]); })); }); if (!X.length) return toast('There are no points to zoom to yet.'); const f = a => { let l = Math.min(...a), h = Math.max(...a), p = (h - l) * .12 || 1; return [l - p, h + p]; }, [a, b] = f(X), [c, d] = f(Y); plot.v = { x0: a, x1: b, y0: c, y1: d }; moved(); }
$('b-add').onclick = e => { const id = sel; pop(e.currentTarget, mi('Expression', () => insert(blank(), id)), mi('Note', () => insert({ id: 'i' + uid++, type: 'note', text: '' }, id)), mi('Table', () => insert(tableFrom([['', '']]), id)), mi('Folder', () => insert({ id: 'i' + uid++, type: 'folder', title: '' }, id && doc.items.find(i => i.id === id).folder ? doc.items.filter(i => i.folder === doc.items.find(q => q.id === id).folder).pop().id : id)), mi('Image', () => pickFile('image/*', addImage)), el('hr'), mi('New random values', () => { seed = (Math.random() * 1e9) | 0; compute(); })); };
$('b-undo').onclick = () => travel(-1); $('b-redo').onclick = () => travel(1);
function pickFile(accept, f) { const i = $('file'); i.accept = accept; i.value = ''; i.onchange = () => i.files[0] && f(i.files[0]); i.click(); }
function addImage(file) { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { const k = Math.min(1, 1000 / Math.max(im.width, im.height)), c = el('canvas'); c.width = Math.max(1, im.width * k); c.height = Math.max(1, im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); const v = plot.v, w = +((v.x1 - v.x0) / 2).toPrecision(3); insert({ id: 'i' + uid++, type: 'image', src: c.toDataURL(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', .85), x: String(+((v.x0 + v.x1) / 2).toPrecision(3)), y: String(+((v.y0 + v.y1) / 2).toPrecision(3)), w: String(w), h: String(+(w * im.height / im.width).toPrecision(3)), opacity: 1 }, sel); }; im.onerror = () => toast('That file isn’t a picture this browser can open.'); im.src = u; }

/* ---------- settings ---------- */
let vIn = null;
function setView() { if (!vIn) return; for (const k in vIn) if (document.activeElement !== vIn[k]) vIn[k].value = +plot.v[k].toPrecision(6); }
$('b-set').onclick = () => {
  const p = $('setpanel'), open = p.hidden; closePops(); if (!open) return; const s = doc.set, ch = () => { compute(); commit(); };
  const ck = (l, k) => { const i = el('input', { type: 'checkbox', id: 's-' + k }); i.checked = s[k]; i.onchange = () => { s[k] = i.checked; ch(); }; return el('label', { class: 'chk' }, i, l); }; vIn = {};
  const V = (l, k) => { const f = field(l, +plot.v[k].toPrecision(6), t => { const n = cval(t, NaN), v = { ...plot.v, [k]: n }; if (n === n && v.x1 > v.x0 && v.y1 > v.y0) { plot.v = v; special = []; redraw(); autosave(); } }, { id: 's-' + k }); vIn[k] = f.lastChild; return f; }, F = (l, k, ph) => field(l, s[k], t => { s[k] = t; ch(); }, { id: 's-' + k, placeholder: ph || '' });
  p.replaceChildren(el('h2', {}, 'Graph settings'), el('div', {}, el('span', { class: 'lab' }, 'Angles'), seg([[false, 'Radians'], [true, 'Degrees']], s.degree, v => { s.degree = v; ch(); })), el('div', {}, el('span', { class: 'lab' }, 'Grid'), seg([['sq', 'Square'], ['po', 'Polar'], ['no', 'None']], s.grid ? (s.polar ? 'po' : 'sq') : 'no', v => { s.grid = v !== 'no'; s.polar = v === 'po'; ch(); })),
    el('div', { class: 'grid2' }, ck('Minor lines', 'minor'), ck('Numbers', 'numbers'), ck('x-axis', 'xAxis'), ck('y-axis', 'yAxis'), ck('Arrows', 'arrows'), ck('Large print', 'bold')),
    el('div', { class: 'grid2' }, V('x from', 'x0'), V('x to', 'x1'), V('y from', 'y0'), V('y to', 'y1'), F('x-axis label', 'xLabel'), F('y-axis label', 'yLabel'), F('x step', 'xStep', 'auto, or pi/2'), F('y step', 'yStep', 'auto')), el('button', { class: 'ghost', onclick: () => { const v = plot.v, k = (v.x1 - v.x0) / plot.w, c = (v.y0 + v.y1) / 2; plot.v = { ...v, y0: c - k * plot.h / 2, y1: c + k * plot.h / 2 }; moved(); } }, 'Make the axes equal'));
  p.hidden = false; $('b-set').setAttribute('aria-expanded', 'true');
};

/* ---------- keypad ---------- */
const par = w => ({ l: w, t: w + '(', c: 'w' });
const PADS = { '123': [7, ['x', 'y', { l: 'x²', write: '^{2}' }, { l: 'xⁿ', cmd: '^' }, '7', '8', '9', '(', ')', '<', '>', '4', '5', '6', { l: '|a|', cmd: '|' }, ',', '≤', '≥', '1', '2', '3', { l: '√', cmd: '\\sqrt' }, { l: 'π', cmd: '\\pi' }, { l: 'θ', cmd: '\\theta' }, '=', '0', '.', { l: '÷', cmd: '\\frac' }, 'a', { l: 'e' , t: 'e' }, { l: '[ ]', cmd: '[' }, { l: '{ }', cmd: '{' }, { l: '×', t: '*' }, { l: '−', t: '-' }, '+', { l: '←', ks: 'Left' }, { l: '→', ks: 'Right' }, { l: 'a₁', cmd: '_' }, '~', { l: '!', t: '!' }, { l: '⌫', ks: 'Backspace' }, { l: 'Enter', enter: 1, c: 'go w' }]],
  abc: [10, [...'qwertyuiopasdfghjkl', { l: '⌫', ks: 'Backspace' }, { l: '⇧', shift: 1 }, ...'zxcvbnm', { l: '′', t: "'" }, { l: 'Enter', enter: 1, c: 'go w' }]] };
const FNS = [['Trigonometry', ['sin', 'cos', 'tan', 'csc', 'sec', 'cot', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh'].map(par)], ['Calculus', [{ l: 'd/dx', write: '\\frac{d}{dx}' }, { l: '∫', cmd: '\\int' }, { l: '∑', cmd: '\\sum' }, { l: '∏', cmd: '\\prod' }, { l: "f′", t: "'" }, { l: '∞', write: '\\infty ' }]], ['Numbers', [par('ln'), par('log'), { l: 'logₐ', write: '\\log_{}\\left(\\right)', back: 3 }, par('exp'), par('abs'), par('round'), par('floor'), par('ceil'), par('mod'), par('gcd'), par('lcm'), { l: 'ⁿ√', cmd: '\\nthroot' }, par('nCr'), par('nPr'), par('sign')]],
  ['Lists and statistics', ['mean', 'median', 'min', 'max', 'total', 'length', 'stdev', 'stdevp', 'var', 'quartile', 'quantile', 'corr', 'sort', 'join', 'unique', 'shuffle', 'random', 'repeat'].map(par).concat({ l: 'for', t: 'for', c: 'w' }, { l: 'with', t: 'with', c: 'w' })], ['Distributions and charts', ['normaldist', 'tdist', 'chisqdist', 'uniformdist', 'binomialdist', 'poissondist', 'histogram', 'dotplot', 'boxplot'].map(w => ({ ...par(w), l: w.replace('dist', '') })).concat({ l: '.pdf', t: '.pdf(', c: 'w' }, { l: '.cdf', t: '.cdf(', c: 'w' }, { l: '.inversecdf', t: '.inversecdf(', c: 'w' })], ['Geometry', ['distance', 'midpoint', 'polygon'].map(par)]];
let pad = '123', shift = false;
function press(k) {
  if (k.shift) { shift = !shift; return drawPad(); } let f = active;
  if (!f || (f.el && !f.el.isConnected) || (f.input && !f.input.isConnected)) { const r = insert(blank(), sel); f = r.field; }
  if (f.input) { const i = f.input; i.focus(); if (k.enter) return f.next ? f.next() : null; const a = i.selectionStart, b = i.selectionEnd; if (k.ks === 'Backspace') i.setRangeText('', a === b ? Math.max(0, a - 1) : a, b, 'end'); else if (k.ks) { const c = Math.max(0, a + (k.ks === 'Left' ? -1 : 1)); i.setSelectionRange(c, c); return; } else i.setRangeText({ 'π': 'pi', '÷': '/' }[k.l] || k.t || '', a, b, 'end'); i.dispatchEvent(new Event('input')); return; }
  if (k.enter) { f.mq.focus(); f.mq.keystroke('Enter'); } else f.key(k);
}
function drawPad() {
  const K = $('keys'), b = k => { if (typeof k === 'string') k = { l: shift && /[a-z]/.test(k) ? k.toUpperCase() : k, t: shift && /[a-z]/.test(k) ? k.toUpperCase() : k }; if (k.t === '≤') k = { l: '≤', cmd: '\\le' }; if (k.t === '≥') k = { l: '≥', cmd: '\\ge' }; const n = el('button', { class: k.c, 'aria-label': { '⌫': 'Backspace', '⇧': 'Shift', '←': 'Left', '→': 'Right' }[k.l] }, k.l); n.onpointerdown = e => e.preventDefault(); n.onclick = () => press(k); return n; };
  const tabs = seg([['123', '123'], ['abc', 'abc'], ['fn', 'Functions']], pad, v => { pad = v; drawPad(); }); for (const t of tabs.children) t.onpointerdown = e => e.preventDefault();
  let g; if (pad === 'fn') { g = el('div', { class: 'fnl' }); for (const [h, ks] of FNS) { const d = el('div', { class: 'g' }, ...ks.map(b)); d.style.setProperty('--n', 5); g.append(el('h3', {}, h), d); } } else { g = el('div', { class: 'g' }, ...PADS[pad][1].map(b)); g.style.setProperty('--n', PADS[pad][0]); } K.replaceChildren(tabs, g);
}
function keypad(on) { const K = $('keys'); if (K.hidden === !on) return; K.hidden = !on; $('b-keys').setAttribute('aria-pressed', String(on)); document.querySelector('main').classList.toggle('kb', on && coarse); if (on) drawPad(); setTimeout(() => { const r = sel && rows.get(sel); if (r) r.el.scrollIntoView({ block: 'nearest' }); }, 60); }
$('b-keys').onpointerdown = e => e.preventDefault(); $('b-keys').onclick = () => keypad($('keys').hidden);

/* ---------- dialogs ---------- */
let toT = 0; function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toT); toT = setTimeout(() => t.classList.remove('on'), 2600); }
function dialog(title, ...kids) { closePops(); const d = $('dlg'); d.replaceChildren(el('div', { class: 'dh' }, el('h2', { id: 'dlg-h' }, title), el('button', { 'aria-label': 'Close', html: icon(IC.x), onclick: () => d.close() })), el('div', { class: 'db' }, ...kids)); if (!d.open) d.showModal(); }
$('dlg').addEventListener('click', e => { if (e.target === $('dlg')) $('dlg').close(); });
const saved = () => store.get('saved') || [];
function thumb(d) { // render any document off-screen with the real plotter
  const c = el('canvas'), P = new Plotter(c), keep = [doc, res, plot.v]; P.resize(300, 200); const w = plot.w, h = plot.h;
  try { doc = normal(d); const u = uid; const v = doc.view || { x0: -12, x1: 12, y0: -8, y1: 8 }, k = Math.max((v.x1 - v.x0) / 300, (v.y1 - v.y0) / 200), sq = (v.y1 - v.y0) / (v.x1 - v.x0); P.v = sq > .3 && sq < 3 ? { x0: (v.x0 + v.x1) / 2 - k * 150, x1: (v.x0 + v.x1) / 2 + k * 150, y0: (v.y0 + v.y1) / 2 - k * 100, y1: (v.y0 + v.y1) / 2 + k * 100 } : v; const rr = rows; rows = new Map(); try { solve(); doc.set.numbers = false; draw(P, false); } finally { rows = rr; } uid = u; } catch (e) { console.error(e); } finally { [doc, res] = keep; }
  return c;
}
function withUid(f) { const u = uid; try { return f(); } finally { uid = Math.max(u, uid); } }
$('b-open').onclick = () => {
  const mine = saved(), g = el('div', { class: 'cards' }, ...mine.map(s => el('div', { class: 'wrapc' }, el('button', { class: 'card', onclick: () => { $('dlg').close(); load(s.doc, s.id); } }, withUid(() => thumb(s.doc)), el('b', {}, s.doc.title || 'Untitled graph')), el('button', { class: 'x', 'aria-label': `Delete ${s.doc.title || 'Untitled graph'}`, html: icon(IC.x), onclick: e => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.style.width = 'auto'; b.style.padding = '0 8px'; b.style.background = 'var(--bg)'; b.textContent = 'Delete?'; return; } store.set('saved', saved().filter(q => q.id !== s.id)); $('b-open').click(); } }))));
  const ta = el('textarea', { class: 'code', id: 'code-in', 'aria-label': 'Graph code', placeholder: 'Paste a graph code or link' });
  dialog('Open a graph', el('h3', {}, 'Your saved graphs'), mine.length ? g : el('p', { class: 'lab' }, 'Nothing saved in this browser yet. Save keeps the current graph here.'), el('h3', {}, 'Examples'), el('div', { class: 'cards' }, ...EXAMPLES.map(x => el('button', { class: 'card', onclick: () => { $('dlg').close(); load(x); autosave(); const p = x.items.findIndex(i => i.play); if (p >= 0) { solve(); rows.get(doc.items[p].id).el.querySelector('.play').click(); } } }, withUid(() => thumb(x)), el('b', {}, x.title)))),
    el('h3', {}, 'From a code or file'), ta, el('div', { class: 'acts' }, el('button', { class: 'solid', onclick: async () => { try { load(await decode(ta.value)); $('dlg').close(); autosave(); } catch (e) { toast('That code isn’t a Curvebench graph.'); } } }, 'Open code'), el('button', { class: 'ghost', onclick: () => pickFile('.json,application/json', async f => { try { load(JSON.parse(await f.text())); $('dlg').close(); autosave(); } catch (e) { toast('That file isn’t a Curvebench graph.'); } }) }, 'Choose a file')));
};
function save() { commit(true); const l = saved(), i = l.findIndex(s => s.id === curId); if (!curId || i < 0) curId = 'g' + Date.now().toString(36); const s = { id: curId, doc: dump() }; if (i >= 0) l.splice(i, 1); l.unshift(s); toast(store.set('saved', l) ? 'Saved in this browser.' : 'This browser has no room to save. Use Share to copy the graph code.'); autosave(); }
$('b-save').onclick = save; $('b-new').onclick = () => { const old = dump(), id = curId; load({ items: [] }); autosave(); rows.get(doc.items[0].id).focus(); if (old.items.some(i => i.latex || i.text || i.columns)) { toast('New graph started.'); const b = $('toast'); b.append(' ', (() => { const x = el('button', { onclick: () => { load(old, id); autosave(); b.classList.remove('on'); } }, 'Bring back the last one'); x.style.cssText = 'text-decoration:underline;min-height:30px;pointer-events:auto;font-weight:600'; return x; })()); } };
$('title').oninput = () => { doc.title = $('title').value; commit(); };
/* sharing: the whole graph, compressed, travels in the link itself */
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
async function pipe(u, s) { return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(s)).arrayBuffer()); }
async function encode(d) { const u = new TextEncoder().encode(JSON.stringify(d)); return self.CompressionStream ? 'z' + b64(await pipe(u, new CompressionStream('deflate-raw'))) : 'j' + b64(u); }
async function decode(s) { s = s.trim().replace(/^.*#g=/s, '').replace(/\s/g, ''); const u = Uint8Array.from(atob(s.slice(1).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), d = JSON.parse(new TextDecoder().decode(s[0] === 'z' ? await pipe(u, new DecompressionStream('deflate-raw')) : u)); if (!d || !Array.isArray(d.items)) throw Error('shape'); return d; }
$('b-share').onclick = async () => {
  const code = await encode(dump()), link = framed || location.protocol === 'file:' ? null : location.href.replace(/#.*$/, '') + '#g=' + code; const c = el('canvas'), P = new Plotter(c); P.resize(plot.w, plot.h); P.v = plot.v; draw(P, false); const img = c.toDataURL('image/png'), sh = el('img', { class: 'shot', alt: 'Picture of the current graph' }); sh.src = img;
  const copy = (t, m) => async () => { try { await navigator.clipboard.writeText(t); toast(m); } catch (e) { const a = $('code-out'); a.value = t; a.focus(); a.select(); toast('Press Ctrl or ⌘ C to copy.'); } }, dl = (href, n) => { const a = el('a', { href, download: n }); document.body.append(a); a.click(); a.remove(); }, nm = (doc.title || 'graph').replace(/[^\w-]+/g, '-');
  const ta = el('textarea', { class: 'code', id: 'code-out', readonly: true, 'aria-label': 'Graph code' }); ta.value = code;
  dialog('Share this graph', sh, el('p', { class: 'lab' }, framed ? 'Right-click or press and hold the picture to save it.' : 'The link and the code hold the whole graph. Nothing is uploaded.'), el('div', { class: 'acts' }, link ? el('button', { class: 'solid', onclick: copy(link, 'Link copied.') }, 'Copy link') : null, el('button', { class: link ? 'ghost' : 'solid', onclick: copy(code, 'Code copied. Paste it into Open to load the graph.') }, 'Copy graph code'), framed ? null : el('button', { class: 'ghost', onclick: () => dl(img, nm + '.png') }, 'Download picture'), framed ? null : el('button', { class: 'ghost', onclick: () => { const u = URL.createObjectURL(new Blob([JSON.stringify(dump(), null, 1)], { type: 'application/json' })); dl(u, nm + '.json'); setTimeout(() => URL.revokeObjectURL(u), 2000); } }, 'Download file')), el('h3', {}, 'Graph code'), ta);
};
$('b-help').onclick = () => { const t = (h, a) => [el('h3', {}, h), el('div', { class: 'keysl' }, ...a.flatMap(([c, d]) => [el('code', {}, c), el('span', {}, d)]))];
  dialog('What you can type', ...t('Graphs', [['y=x^2', 'A curve. x=y^2 works too'], ['x^2+y^2=9', 'Any equation in x and y'], ['y<2x+1', 'Shaded inequality; < draws a dashed edge'], ['y=x{0<x<3}', 'Limit a curve with a condition'], ['r=2cos(3theta)', 'Polar curve'], ['(cos t, sin t)', 'Parametric curve'], ['(1,2)', 'A point you can drag']]), ...t('Building blocks', [['a=1', 'A slider'], ['f(x)=sin(ax)', 'A function; then use f(2), f′(x), f(f(x))'], ['{x<0:-x, x}', 'Different rules on different pieces'], ['L=[1,2,5]', 'A list; [1...10], L[2], L[L>1]'], ['[n^2 for n=[1...5]]', 'Build a list from a rule'], ['d/dx x^3', 'Derivative; int and sum also work'], ['y_1~mx_1+b', 'Fit a model to table data'], ['"', 'Start a row with a quote mark to write a note']]), ...t('Shortcuts', [['Enter', 'New row'], ['Ctrl Z / Ctrl Y', 'Undo and redo (⌘ on a Mac)'], ['Ctrl S', 'Save in this browser'], ['Shift + drag axis', 'Stretch one axis'], ['Arrows, + − 0', 'Move and zoom when the graph is focused']]), el('p', { class: 'lab' }, 'You can paste two or more columns from a spreadsheet into an empty row to make a table. Select a curve to see its intercepts, turning points and crossings.')); };
document.addEventListener('keydown', e => { const k = e.key.toLowerCase(), m = e.ctrlKey || e.metaKey; if (e.key === 'Escape' && !$('dlg').open) { closePops(); if (sel) { select(null); trace = tip = null; if (document.activeElement) document.activeElement.blur(); } return; } if (!m || $('dlg').open) return; if (k === 'z' && !e.altKey) { e.preventDefault(); e.stopPropagation(); travel(e.shiftKey ? 1 : -1); } else if (k === 'y') { e.preventDefault(); e.stopPropagation(); travel(1); } else if (k === 's') { e.preventDefault(); save(); } }, true);

/* ---------- start ---------- */
const themes = new MutationObserver(() => { C = null; redraw(); }); themes.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] }); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => { C = null; redraw(); });
const size = keep => { const b = $('graph').getBoundingClientRect(); plot.resize(b.width, b.height, keep); }; size(false);
const sizes = new ResizeObserver(() => { const b = $('graph').getBoundingClientRect(); if (Math.abs(b.width - plot.w) < .5 && Math.abs(b.height - plot.h) < .5) return; size(true); if (doc) { special = []; findSpecial.sig = ''; need = 0; draw(); } }); sizes.observe($('graph'));
async function start(hot) {
  let d = hot && hot.doc, id = hot && hot.id;
  if (!d && /^#g=/.test(location.hash)) try { d = await decode(location.hash); history.replaceState(null, '', location.pathname + location.search); } catch (e) { toast('That link doesn’t hold a graph this page can read.'); }
  if (!d) { const s = store.get('draft'); if (s && s.doc && s.doc.items) { d = s.doc; id = s.id; } } load(d || EXAMPLES[0], id);
  if (document.fonts) document.fonts.ready.then(() => { C = null; redraw(); });
}
addEventListener('hashchange', async () => { if (/^#g=/.test(location.hash)) try { load(await decode(location.hash)); history.replaceState(null, '', location.pathname + location.search); } catch (e) { toast('That link doesn’t hold a graph this page can read.'); } });
addEventListener('pagehide', () => { if (doc) store.set('draft', { doc: dump(), id: curId }); });
const H = window.claude && window.claude.hot; if (H && H.snapshot) H.snapshot(() => ({ doc: dump(), id: curId })); if (H && H.ready) H.ready(start); else start(H && H.data);
window.Curvebench = { get doc() { return doc; }, get res() { return res; }, plot, get special() { return special; } };
}
