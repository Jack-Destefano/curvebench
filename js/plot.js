/* Curvebench plotter: turns analysed plots into canvas drawing. */
(function (root) {
'use strict';
const E = root.Engine;

class Plotter {
  constructor(canvas) { this.cv = canvas; this.g = canvas.getContext('2d'); this.v = { x0: -10, x1: 10, y0: -10, y1: 10 }; this.w = this.h = 100; this.hits = []; this.layer = document.createElement('canvas'); }
  resize(w, h, keep) {
    const d = Math.min(3, root.devicePixelRatio || 1), v = this.v, ow = this.w, oh = this.h;
    this.w = Math.max(50, w); this.h = Math.max(50, h); this.d = d;
    this.cv.width = Math.round(this.w * d); this.cv.height = Math.round(this.h * d); this.layer.width = this.cv.width; this.layer.height = this.cv.height;
    if (keep) { const cx = (v.x0 + v.x1) / 2, cy = (v.y0 + v.y1) / 2, sx = (v.x1 - v.x0) / ow, sy = (v.y1 - v.y0) / oh; this.v = { x0: cx - sx * this.w / 2, x1: cx + sx * this.w / 2, y0: cy - sy * this.h / 2, y1: cy + sy * this.h / 2 }; }
  }
  square(half) { const s = 2 * half / Math.min(this.w, this.h); this.v = { x0: -s * this.w / 2, x1: s * this.w / 2, y0: -s * this.h / 2, y1: s * this.h / 2 }; }
  px(x) { return (x - this.v.x0) / (this.v.x1 - this.v.x0) * this.w; }
  py(y) { return (this.v.y1 - y) / (this.v.y1 - this.v.y0) * this.h; }
  ux(p) { return this.v.x0 + p / this.w * (this.v.x1 - this.v.x0); }
  uy(p) { return this.v.y1 - p / this.h * (this.v.y1 - this.v.y0); }

  /* ---- grid ---- */
  static step(span, px, fixed) {
    if (fixed > 0 && span / fixed < px / 8) return { major: fixed, n: 4 };
    const raw = span / px * 85, p = 10 ** Math.floor(Math.log10(raw)), m = raw / p, k = m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10;
    return { major: k * p, n: k === 2 ? 4 : 5 };
  }
  label(v, st) {
    if (Math.abs(v) < st * 1e-6) return '0';
    const q = st / Math.PI;
    for (const d of [1, 2, 3, 4, 6, 8, 12]) if (Math.abs(q * d - Math.round(q * d)) < 1e-9 && Math.round(q * d)) {
      const n = Math.round(v / Math.PI * d), g = gcd(Math.abs(n), d), a = n / g, b = d / g;
      return (a === 1 ? '' : a === -1 ? '−' : String(a).replace('-', '−')) + 'π' + (b > 1 ? '/' + b : '');
    }
    const a = Math.abs(v); let s;
    if (a >= 1e6 || a < 1e-4) { const e = Math.floor(Math.log10(a) + 1e-9), m = +(v / 10 ** e).toPrecision(4); s = (m === 1 ? '' : m === -1 ? '-' : m + '×') + '10' + sup(e); }
    else s = String(+v.toPrecision(10));
    return s.replace('-', '−');
  }
  grid(o, c) {
    const { g, w, h, v } = this, sx = Plotter.step(v.x1 - v.x0, w, o.xStep), sy = Plotter.step(v.y1 - v.y0, h, o.yStep);
    g.fillStyle = c.paper; g.fillRect(0, 0, w, h);
    const ox = this.px(0), oy = this.py(0);
    const line = (x, y, x2, y2) => { g.moveTo(x, y); g.lineTo(x2, y2); };
    const each = (a, b, st, f) => { const i0 = Math.ceil(a / st - 1e-9), i1 = Math.floor(b / st + 1e-9); if (i1 - i0 < 2000) for (let i = i0; i <= i1; i++) f(i * st, i); };
    if (o.grid && o.polar) {
      const st = sx.major, R = Math.max(...[[v.x0, v.y0], [v.x0, v.y1], [v.x1, v.y0], [v.x1, v.y1]].map(p => Math.hypot(...p))), kx = w / (v.x1 - v.x0), ky = h / (v.y1 - v.y0);
      const near = v.x0 <= 0 && v.x1 >= 0 && v.y0 <= 0 && v.y1 >= 0 ? 0 : Math.min(...[[Math.max(v.x0, Math.min(0, v.x1)), Math.max(v.y0, Math.min(0, v.y1))]].map(p => Math.hypot(...p)));
      const rings = (s, col) => { g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); each(Math.max(s, near), R, s, r => { g.moveTo(ox + r * kx, oy); g.ellipse(ox, oy, r * kx, r * ky, 0, 0, 2 * Math.PI); }); g.stroke(); };
      if (o.minor) rings(st / sx.n, c.minor); rings(st, c.major);
      g.beginPath(); for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; line(ox, oy, ox + R * Math.cos(a) * kx, oy - R * Math.sin(a) * ky); } g.stroke();
    } else if (o.grid) {
      const pass = (kx, ky, col) => { g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); each(v.x0, v.x1, kx, x => { const p = Math.round(this.px(x)) + .5; line(p, 0, p, h); }); each(v.y0, v.y1, ky, y => { const p = Math.round(this.py(y)) + .5; line(0, p, w, p); }); g.stroke(); };
      if (o.minor) pass(sx.major / sx.n, sy.major / sy.n, c.minor); pass(sx.major, sy.major, c.major);
    }
    g.strokeStyle = g.fillStyle = c.axis; g.lineWidth = o.bold ? 2.5 : 1.5;
    if (o.yAxis) { g.beginPath(); line(ox, 0, ox, h); g.stroke(); if (o.arrows) { arrow(g, ox, 0, 0, -1); arrow(g, ox, h, 0, 1); } }
    if (o.xAxis) { g.beginPath(); line(0, oy, w, oy); g.stroke(); if (o.arrows) { arrow(g, 0, oy, -1, 0); arrow(g, w, oy, 1, 0); } }
    if (o.numbers) {
      const fs = o.bold ? 17 : 13; g.font = `${fs}px ${c.font}`; g.lineJoin = 'round'; g.strokeStyle = c.paper; g.lineWidth = 4;
      const put = (s, x, y, off) => { g.fillStyle = off ? c.faint : c.axis; g.strokeText(s, x, y); g.fillText(s, x, y); };
      if (o.xAxis) { const y = Math.max(4, Math.min(h - fs - 6, oy + 5)), off = oy < 0 || oy > h; g.textAlign = 'center'; g.textBaseline = 'top'; let lastR = -1e9; each(v.x0, v.x1, sx.major, (x, i) => { if (!i && o.yAxis) return; const s = this.label(x, sx.major), t = g.measureText(s).width, p = this.px(x); if (p - t / 2 < Math.max(2, lastR + 6) || p + t / 2 > w - 2) return; lastR = p + t / 2; put(s, p, y, off); }); }
      if (o.yAxis) { g.textBaseline = 'middle'; const off = ox < 0 || ox > w; each(v.y0, v.y1, sy.major, (y, i) => { if (!i && o.xAxis) return; const p = this.py(y); if (p < fs || p > h - fs) return; const s = this.label(y, sy.major), t = g.measureText(s).width; g.textAlign = 'right'; put(s, Math.max(t + 5, Math.min(w - 5, ox - 7)), p, off); }); }
      if (o.xAxis && o.yAxis && ox > 14 && ox < w && oy > 0 && oy < h - 16) { g.textAlign = 'right'; g.textBaseline = 'top'; put('0', ox - 6, oy + 5); }
    }
    g.font = `600 15px ${c.font}`; g.strokeStyle = c.paper; g.lineWidth = 4; g.fillStyle = c.axis;
    if (o.xLabel) { g.textAlign = 'right'; g.textBaseline = 'bottom'; const y = Math.max(24, Math.min(h - 26, oy - 7)); g.strokeText(o.xLabel, w - 12, y); g.fillText(o.xLabel, w - 12, y); }
    if (o.yLabel) { g.save(); g.translate(Math.max(8, Math.min(w - 28, ox + 9)), 14); g.rotate(Math.PI / 2); g.textAlign = 'left'; g.textBaseline = 'bottom'; g.strokeText(o.yLabel, 0, 0); g.fillText(o.yLabel, 0, 0); g.restore(); }
  }

  /* ---- sampling: every curve becomes polylines in pixel space ---- */
  explicit(p) { // returns runs of [px,py]
    const yAx = p.axis === 'y', n = Math.ceil((yAx ? this.w : this.h) / 1), H = yAx ? this.h : this.w;
    const U = yAx ? q => this.ux(q) : q => this.uy(q), W = yAx ? v => this.py(v) : v => this.px(v), P = yAx ? (a, b) => [a, b] : (a, b) => [b, a];
    const f = q => { const v = p.f(U(q)); return Number.isFinite(v) ? W(v) : v === v ? NaN : NaN; };
    return this.trace(f, -2, n + 2, n + 4, H, P);
  }
  trace(f, a, b, n, H, P) {
    const runs = []; let run = null, evals = 0; const clamp = v => v < -4 * H ? -4 * H : v > 5 * H ? 5 * H : v;
    const push = (q, v) => { if (!run) runs.push(run = []); run.push(P(q, clamp(v))); }, cut = () => { run = null; };
    const off = (u, v) => (u < -9 && v < -9) || (u > H + 9 && v > H + 9);
    const seg = (q0, v0, q1, v1, d) => { // draws from (q0,v0], start already pushed
      const g0 = v0 === v0, g1 = v1 === v1;
      if (!g0 && !g1) return;
      if (g0 && g1 && (Math.abs(v1 - v0) < 2.5 || off(v0, v1))) { push(q1, v1); return; }
      if (d <= 0 || evals > 60000) {
        if (g0 && g1) { if (Math.abs(v1 - v0) < 14) push(q1, v1); else { cut(); push(q1, v1); } }
        else if (g1) { cut(); push(q1, v1); } else cut();
        return;
      }
      const m = (q0 + q1) / 2, vm = f(m); evals++;
      if (g0 !== g1 && vm !== vm && !g0) { seg(m, vm, q1, v1, d - 1); return; }
      if (g0 && !g1 && vm !== vm) { seg(q0, v0, m, vm, d - 1); return; }
      seg(q0, v0, m, vm, d - 1); seg(m, vm, q1, v1, d - 1);
    };
    let q0 = a, v0 = f(a); if (v0 === v0) push(q0, v0);
    for (let i = 1; i <= n; i++) { const q1 = a + (b - a) * i / n, v1 = f(q1); seg(q0, v0, q1, v1, 14); if (v1 !== v1) cut(); q0 = q1; v0 = v1; }
    return runs;
  }
  param(fx, fy, a, b, n) {
    const runs = []; let run = null, evals = 0; const M = 6 * Math.max(this.w, this.h);
    const at = t => { evals++; const x = this.px(fx(t)), y = this.py(fy(t)); return Number.isFinite(x) && Number.isFinite(y) ? [Math.max(-M, Math.min(M, x)), Math.max(-M, Math.min(M, y)), t] : null; };
    const push = p => { if (!run) runs.push(run = []); run.push(p); };
    const outside = (p, q) => (p[0] < 0 && q[0] < 0) || (p[1] < 0 && q[1] < 0) || (p[0] > this.w && q[0] > this.w) || (p[1] > this.h && q[1] > this.h);
    const seg = (t0, p, t1, q, d) => {
      if (!p && !q) return;
      if (p && q) { const l = Math.hypot(p[0] - q[0], p[1] - q[1]); if (l < 3 || outside(p, q) && d < 6) return push(q); if (d <= 0 || evals > 80000) { if (l > 12) run = null; return push(q); } }
      else if (d <= 0) { run = null; if (q) push(q); return; }
      const m = (t0 + t1) / 2, r = at(m); seg(t0, p, m, r, d - 1); if (!r) run = null; seg(m, r, t1, q, d - 1);
    };
    if (!(b > a)) return runs;
    let t0 = a, p = at(a); if (p) push(p);
    for (let i = 1; i <= n; i++) { const t1 = a + (b - a) * i / n, q = at(t1); seg(t0, p, t1, q, 10); if (!q) run = null; t0 = t1; p = q; }
    return runs;
  }
  curveFns(p, dom) { // parametric form used for tracing and intersections
    if (p.kind === 'explicit') return p.axis === 'y' ? { x: u => u, y: p.f, a: this.v.x0, b: this.v.x1 } : { x: p.f, y: u => u, a: this.v.y0, b: this.v.y1 };
    if (p.kind === 'param') return { x: p.x, y: p.y, a: dom[0], b: dom[1] };
    if (p.kind === 'polar') { const k = dom[2] ? Math.PI / 180 : 1; return { x: t => p.r(t) * Math.cos(t * k), y: t => p.r(t) * Math.sin(t * k), a: dom[0], b: dom[1] }; }
    return null;
  }
  implicit(p, fill) {
    const { w, h } = this, C = 8, nx = Math.ceil(w / C), ny = Math.ceil(h / C), F = (a, b) => p.F(this.ux(a), this.uy(b));
    const val = new Float64Array((nx + 1) * (ny + 1)); for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) val[j * (nx + 1) + i] = F(i * C, j * C);
    const segs = [], polys = [], full = [];
    const root = (x0, y0, a, x1, y1, b) => { // crossing on an edge; .j marks a jump, not a zero
      if (a === 0) return [x0, y0]; if (b === 0) return [x1, y1];
      if (x0 > x1 || y0 > y1) { [x0, x1] = [x1, x0]; [y0, y1] = [y1, y0]; [a, b] = [b, a]; }
      let l = 0, r = 1, fl = a, fr = b, t = .5, v = 0;
      for (let k = 0; k < 9; k++) { t = k % 3 === 2 || !Number.isFinite(fl - fr) ? (l + r) / 2 : l + (r - l) * Math.min(.95, Math.max(.05, fl / (fl - fr))); v = F(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t); if (v === 0) break; if (v !== v) break; if (v > 0 === fl > 0) { l = t; fl = v; } else { r = t; fr = v; } }
      const q = [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]; if (v !== v || v !== 0 && Math.min(Math.abs(fl), Math.abs(fr)) > .3 * Math.max(Math.abs(a), Math.abs(b))) q.j = 1; return q;
    };
    const cell = (x, y, s, a, b, c, d, depth, force) => { // a tl, b tr, c br, d bl
      const nan = (a !== a) + (b !== b) + (c !== c) + (d !== d); if (nan === 4) return;
      const pos = (a > 0) + (b > 0) + (c > 0) + (d > 0);
      if (!nan && !force) { if (pos === 4) { if (fill) full.push(x, y, s); return; } if (!pos && a && b && c && d) return; }
      if (depth > 0 || nan && depth > -2) {
        const q = s / 2, m = x + q, n = y + q, t = F(m, y), r = F(x + s, n), u = F(m, y + s), l = F(x, n), z = F(m, n);
        cell(x, y, q, a, t, z, l, depth - 1); cell(m, y, q, t, b, r, z, depth - 1); cell(m, n, q, z, r, c, u, depth - 1); cell(x, n, q, l, z, u, d, depth - 1); return;
      }
      if (nan) { if (fill && pos * 2 >= 4 - nan) full.push(x, y, s); if (nan > 1) return; }
      const cs = [[x, y, a], [x + s, y, b], [x + s, y + s, c], [x, y + s, d]], cr = [], poly = [];
      for (let i = 0; i < 4; i++) { const p = cs[i], q = cs[(i + 1) % 4]; if (p[2] > 0) poly.push(p); if (p[2] === p[2] && q[2] === q[2] && p[2] > 0 !== q[2] > 0) { const r = root(p[0], p[1], p[2], q[0], q[1], q[2]); cr.push(r); poly.push(r); } }
      if (cr.length === 2) { if (!cr[0].j && !cr[1].j) segs.push(cr); }
      else if (cr.length === 4) { const z = F(x + s / 2, y + s / 2) > 0 === a > 0; const k = z ? [[0, 1], [2, 3]] : [[0, 3], [1, 2]]; for (const [i, j] of k) if (!cr[i].j && !cr[j].j) segs.push([cr[i], cr[j]]); }
      if (fill && !nan && poly.length > 2) polys.push(poly);
    };
    // refine every cell the curve crosses and its neighbours too: a curve can nick a cell without changing any corner's sign
    const hot = new Uint8Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i, s = val[k] > 0; if (val[k + 1] > 0 !== s || val[k + nx + 1] > 0 !== s || val[k + nx + 2] > 0 !== s) { const c = j * nx + i; hot[c] = 1; if (i) hot[c - 1] = 1; if (i < nx - 1) hot[c + 1] = 1; if (j) hot[c - nx] = 1; if (j < ny - 1) hot[c + nx] = 1; } }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i; cell(i * C, j * C, C, val[k], val[k + 1], val[k + nx + 2], val[k + nx + 1], 1, hot[j * nx + i]); }
    return { runs: chain(segs), polys, full };
  }

  /* ---- drawing ---- */
  stroke(runs, st, dash) {
    const g = this.g; if (!(st.width > 0)) return; g.save(); g.globalAlpha = st.opacity; g.strokeStyle = st.color; g.lineWidth = st.width; g.lineJoin = 'round'; g.lineCap = 'round';
    const d = dash || st.dash; if (d === 'dashed') { g.setLineDash([st.width * 3.2, st.width * 3]); } else if (d === 'dotted') g.setLineDash([0.01, st.width * 2.4]);
    g.beginPath(); for (const r of runs) { if (r.length === 1) { g.moveTo(r[0][0], r[0][1]); g.lineTo(r[0][0] + .01, r[0][1]); continue; } r.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); if (r.closed) g.closePath(); } g.stroke(); g.restore();
  }
  shade(st, draw) { // solid on a layer, then blended once, so overlaps never darken
    const l = this.layer.getContext('2d'); l.setTransform(1, 0, 0, 1, 0, 0); l.clearRect(0, 0, this.layer.width, this.layer.height); l.setTransform(this.d, 0, 0, this.d, 0, 0); l.fillStyle = l.strokeStyle = st.color; draw(l);
    this.g.save(); this.g.globalAlpha = st.fill; this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.drawImage(this.layer, 0, 0); this.g.restore();
  }
  plot(p, st, dom, tag) {
    const { g, w, h } = this;
    const add = (runs, src) => { if (runs.length) this.hits.push({ tag, p, runs, st, dom }); };
    switch (p.kind) {
      case 'explicit': {
        const runs = this.explicit(p);
        if (p.op !== '=' ) { const up = p.op[0] === '>', yA = p.axis === 'y', edge = yA ? (up ? -5 : h + 5) : (up ? w + 5 : -5); this.shade(st, l => { l.beginPath(); for (const r of runs) { r.forEach((q, i) => i ? l.lineTo(q[0], q[1]) : l.moveTo(q[0], q[1])); const a = r[r.length - 1], b = r[0]; if (yA) { l.lineTo(a[0], edge); l.lineTo(b[0], edge); } else { l.lineTo(edge, a[1]); l.lineTo(edge, b[1]); } l.closePath(); } l.fill(); }); }
        this.stroke(runs, st, p.op === '<' || p.op === '>' ? 'dashed' : null); add(runs); break;
      }
      case 'implicit': {
        const f = p.op !== '=', r = this.implicit(p, f);
        if (f) this.shade(st, l => { for (let i = 0; i < r.full.length; i += 3) l.fillRect(r.full[i] - .25, r.full[i + 1] - .25, r.full[i + 2] + .5, r.full[i + 2] + .5); l.lineWidth = .5; l.beginPath(); for (const q of r.polys) { q.forEach((c, i) => i ? l.lineTo(c[0], c[1]) : l.moveTo(c[0], c[1])); l.closePath(); } l.fill(); l.stroke(); });
        this.stroke(r.runs, st, p.op === '>' ? 'dashed' : null); add(r.runs); break;
      }
      case 'param': case 'polar': {
        const c = this.curveFns(p, dom), runs = this.param(c.x, c.y, c.a, c.b, p.kind === 'polar' ? 2400 : 800);
        if (st.fillShape) this.shade(st, l => { l.beginPath(); for (const r of runs) { r.forEach((q, i) => i ? l.lineTo(q[0], q[1]) : l.moveTo(q[0], q[1])); l.closePath(); } l.fill('evenodd'); });
        this.stroke(runs, st); add(runs); break;
      }
      case 'polygon': { if (!p.pts.length || p.pts.some(q => !q.every(Number.isFinite))) break; const r = p.pts.map(q => [this.px(q[0]), this.py(q[1])]); r.closed = true; if (st.fillShape !== false) this.shade(st, l => { l.beginPath(); r.forEach((q, i) => i ? l.lineTo(q[0], q[1]) : l.moveTo(q[0], q[1])); l.closePath(); l.fill(); }); this.stroke([r], st); break; }
      case 'bars': { const r = p.bars.filter(b => this.px(b[1]) > 0 && this.px(b[0]) < w).map(b => { const a = this.px(b[0]), c = this.px(b[1]), t = this.py(b[2]), z = this.py(0), q = [[a, z], [a, t], [c, t], [c, z]]; q.closed = true; return q; }); this.shade(st, l => { for (const q of r) l.fillRect(q[0][0], q[1][1], q[2][0] - q[0][0], q[0][1] - q[1][1]); }); this.stroke(r, { ...st, width: Math.min(st.width, 1.5) }); break; }
      case 'box': { const [a, b, c, d, e] = p.q.map(v => this.px(v)), t = this.py(1.5), z = this.py(.5), m = this.py(1), box = [[b, t], [d, t], [d, z], [b, z]]; box.closed = true; this.shade(st, l => l.fillRect(b, t, d - b, z - t)); this.stroke([box, [[c, t], [c, z]], [[a, m], [b, m]], [[d, m], [e, m]], [[a, t], [a, z]], [[e, t], [e, z]]], st); break; }
      case 'points': {
        const pts = p.pts.filter(q => Number.isFinite(q[0]) && Number.isFinite(q[1])).map(q => [this.px(q[0]), this.py(q[1]), q]);
        if (st.join) this.stroke([pts], st);
        if (st.points !== false) for (const q of pts) if (q[0] > -30 && q[0] < w + 30 && q[1] > -30 && q[1] < h + 30) { g.globalAlpha = st.opacity; dot(g, q[0], q[1], st.size, st.pointStyle, st.color); g.globalAlpha = 1; }
        this.hits.push({ tag, p, pts, st }); break;
      }
    }
  }
  text(s, x, y, st, c) { const g = this.g; g.font = `600 ${st.labelSize || 16}px ${c.font}`; g.textAlign = 'left'; g.textBaseline = 'bottom'; g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = c.paper; g.fillStyle = st.color; g.strokeText(s, x + 8, y - 6); g.fillText(s, x + 8, y - 6); }
  begin() { this.hits = []; this.g.setTransform(this.d, 0, 0, this.d, 0, 0); }

  /* ---- picking ---- */
  hit(x, y, r) {
    let best = null, bd = r;
    for (let i = this.hits.length - 1; i >= 0; i--) { const H = this.hits[i]; if (H.pts && (H.st.points !== false)) for (const q of H.pts) { const d = Math.hypot(q[0] - x, q[1] - y) - H.st.size / 2; if (d < bd) { bd = d; best = { hit: H, pt: q[2], at: [q[0], q[1]] }; } } }
    if (best) return best;
    bd = r * .8;
    for (let i = this.hits.length - 1; i >= 0; i--) { const H = this.hits[i]; if (!H.runs) continue; for (const run of H.runs) for (let k = 1; k < run.length; k++) { const n = nearest(x, y, run[k - 1], run[k]); if (n[2] < bd - .3) { bd = n[2]; best = { hit: H, at: n, curve: true, t: run[k][2] }; } } }
    return best;
  }
  /* ---- special points of a curve ---- */
  special(H, others) {
    const c = this.curveFns(H.p, H.dom), out = [], v = this.v, tx = (v.x1 - v.x0), ty = (v.y1 - v.y0), n = 1600;
    const add = (x, y, kind) => { if (![x, y].every(Number.isFinite) || x < v.x0 || x > v.x1 || y < v.y0 || y > v.y1) return; if (Math.abs(x) < tx * 1e-9) x = 0; if (Math.abs(y) < ty * 1e-9) y = 0; const o = out.find(p => Math.abs(p.x - x) < tx * 2e-3 && Math.abs(p.y - y) < ty * 2e-3); if (o) { if (!o.kind.includes(kind)) o.kind.push(kind); } else if (out.length < 200) out.push({ x, y, kind: [kind] }); };
    const roots = (f, a, b, cb, touch) => {
      const d = (b - a) / n; let p0 = f(a), pp = NaN;
      for (let i = 1; i <= n; i++) {
        const u = a + d * i, q = f(u), u0 = u - d;
        if (p0 === 0) cb(u0);
        else if (p0 * q < 0) { let l = u0, r = u, fl = p0; for (let k = 0; k < 80; k++) { const m = (l + r) / 2; if (m === l || m === r) break; const y = f(m); if (y === 0) { l = r = m; break; } if (y > 0 === fl > 0) l = m; else r = m; } const m = (l + r) / 2; if (Math.min(Math.abs(f(l)), Math.abs(f(r))) <= Math.max(Math.abs(p0), Math.abs(q)) * (touch === 'any' ? 2 : 1e-3)) cb(m); }
        else if (touch === true && Math.abs(p0) < Math.abs(pp) && Math.abs(p0) < Math.abs(q)) { let l = u0 - d, r = u; for (let k = 0; k < 90; k++) { const m1 = l + (r - l) * .382, m2 = l + (r - l) * .618; if (Math.abs(f(m1)) < Math.abs(f(m2))) r = m2; else l = m1; } const m = (l + r) / 2; if (Math.abs(f(m)) < 1e-9 * Math.max(Math.abs(pp), Math.abs(q))) cb(m); }
        pp = p0; p0 = q;
      }
    };
    const cross = (f, a, b, x, y, touch, kind) => { const us = []; roots(f, a, b, u => us.push(u), touch); if (us.length <= 60) for (const u of us) add(x(u), y(u), kind || 'intersection'); }; // more than that means the curves overlap
    if (c) {
      const at = k => u => add(c.x(u), c.y(u), k), S = H.p.kind;
      if (S === 'explicit') {
        const yA = H.p.axis === 'y';
        roots(H.p.f, c.a, c.b, at(yA ? 'x-intercept' : 'y-intercept'), true); add(yA ? 0 : H.p.f(0), yA ? H.p.f(0) : 0, yA ? 'y-intercept' : 'x-intercept');
        roots(H.p.df, c.a, c.b, u => { const e = (c.b - c.a) * 1e-6, f0 = H.p.f(u), a = H.p.f(u - e), b = H.p.f(u + e), big = Math.abs(yA ? ty : tx) * .01; if (Math.abs(a - f0) > big || Math.abs(b - f0) > big || !(a === a && b === b)) return; const da = H.p.df(u - e), db = H.p.df(u + e); if (da > 0 && db < 0) at('maximum')(u); else if (da < 0 && db > 0) at('minimum')(u); }, 'any');
      } else { roots(c.y, c.a, c.b, at('x-intercept')); roots(c.x, c.a, c.b, at('y-intercept')); }
      for (const o of others) if (o.p.F) cross(u => o.p.F(c.x(u), c.y(u)), c.a, c.b, c.x, c.y, true);
      for (const o of others) if (!o.p.F && H.p.F) { const q = this.curveFns(o.p, o.dom); if (q) cross(u => H.p.F(q.x(u), q.y(u)), q.a, q.b, q.x, q.y); }
    } else if (H.p.kind === 'implicit') {
      cross(x => H.p.F(x, 0), v.x0, v.x1, x => x, () => 0, false, 'x-intercept'); cross(y => H.p.F(0, y), v.y0, v.y1, () => 0, y => y, false, 'y-intercept');
      for (const o of others) { const q = this.curveFns(o.p, o.dom); if (q) cross(u => H.p.F(q.x(u), q.y(u)), q.a, q.b, q.x, q.y, true); }
    }
    return out;
  }
}
function nearest(x, y, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0, px = a[0] + t * dx, py = a[1] + t * dy; return [px, py, Math.hypot(px - x, py - y)]; }
function chain(segs) {
  const key = p => Math.round(p[0] * 256) + ',' + Math.round(p[1] * 256), ends = new Map(), used = new Uint8Array(segs.length), out = [];
  segs.forEach((s, i) => { for (const p of s) { const k = key(p); let l = ends.get(k); if (!l) ends.set(k, l = []); l.push(i); } });
  const walk = (run, p) => { for (;;) { const l = ends.get(key(p)); let n = -1; for (const i of l) if (!used[i]) { n = i; break; } if (n < 0) return; used[n] = 1; const s = segs[n]; p = key(s[0]) === key(p) ? s[1] : s[0]; run.push(p); } };
  segs.forEach((s, i) => { if (used[i]) return; used[i] = 1; const a = [s[0], s[1]]; walk(a, s[1]); const b = [s[0]]; walk(b, s[0]); out.push(b.length > 1 ? b.slice(1).reverse().concat(a) : a); });
  return out;
}
function dot(g, x, y, s, k, col) {
  const r = s / 2; g.fillStyle = g.strokeStyle = col; g.beginPath();
  if (k === 'open') { g.lineWidth = Math.max(1.5, s / 4); g.arc(x, y, r - g.lineWidth / 2, 0, 7); g.stroke(); }
  else if (k === 'cross') { g.lineWidth = Math.max(1.5, s / 4.5); g.lineCap = 'round'; g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); g.stroke(); }
  else if (k === 'square') g.fillRect(x - r * .9, y - r * .9, s * .9, s * .9);
  else if (k === 'diamond') { g.moveTo(x, y - r * 1.2); g.lineTo(x + r * 1.2, y); g.lineTo(x, y + r * 1.2); g.lineTo(x - r * 1.2, y); g.fill(); }
  else { g.arc(x, y, r, 0, 7); g.fill(); }
}
function arrow(g, x, y, dx, dy) { g.beginPath(); g.moveTo(x, y); g.lineTo(x - dx * 11 - dy * 5, y - dy * 11 - dx * 5); g.lineTo(x - dx * 11 + dy * 5, y - dy * 11 + dx * 5); g.fill(); }
const gcd = (a, b) => b ? gcd(b, a % b) : a || 1;
const sup = n => String(n).replace(/./g, c => ({ '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' })[c]);
Plotter.dot = dot; root.Plotter = Plotter;
})(self);
