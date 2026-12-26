/* Curvebench math engine.
   text/LaTeX -> tokens -> AST -> typed values made of small numeric IR nodes -> closures.
   No DOM, no eval. Runs in the browser (window.Engine) and in Node (module.exports). */
(function (root) {
'use strict';

/* ---------- errors ---------- */
class MathError extends Error { constructor(m, undef) { super(m); this.undef = undef || null; } }
const fail = m => { throw new MathError(m); };

/* ---------- slots: every free variable lives in one shared numeric array ---------- */
const S = new Float64Array(8192);
const X = 0, Y = 1, T = 2, TH = 3;
let nextSlot = 16;
const newSlot = () => { const s = nextSlot++; if (nextSlot >= 8192) nextSlot = 16; return s; };

/* ---------- IR ---------- */
const NONE = [];
function uni(a, b) {
  if (!a.length || a === b) return b;
  if (!b.length) return a;
  let r = a;
  for (const s of b) if (!r.includes(s)) { if (r === a) r = a.slice(); r.push(s); }
  return r;
}
const without = (a, s) => a.includes(s) ? a.filter(v => v !== s) : a;
let budget = 0;
const spend = () => { if (++budget > 400000) fail('This expression is too large to compute.'); };

const num = v => ({ k: 'num', v, fv: NONE });
const NAN = num(NaN), ZERO = num(0), ONE = num(1);
const V = s => ({ k: 'var', s, fv: [s] });
const isNum = (n, v) => n.k === 'num' && (v === undefined || n.v === v);

function op(name, ...a) { return opA(name, a); }
function opA(name, a) {
  spend();
  if (!OPS[name]) fail('Unknown operation ' + name);
  let fv = NONE;
  for (const n of a) fv = uni(fv, n.fv);
  const node = { k: 'op', op: name, a, fv };
  if (!fv.length) return num(fn(node)());
  if (name === 'add') { if (isNum(a[0], 0)) return a[1]; if (isNum(a[1], 0)) return a[0]; }
  if (name === 'sub' && isNum(a[1], 0)) return a[0];
  if (name === 'mul') { if (isNum(a[0], 1)) return a[1]; if (isNum(a[1], 1)) return a[0]; }
  if ((name === 'div' || name === 'pow') && isNum(a[1], 1)) return a[0];
  return node;
}
function fold(node) { spend(); return node.fv.length ? node : num(fn(node)()); }
function pw(a) { // [cond, value, cond, value, ..., otherwise]
  const out = [];
  let i = 0;
  for (; i < a.length - 1; i += 2) {
    if (a[i].k === 'num') { if (a[i].v) { out.push(a[i + 1]); break; } continue; }
    out.push(a[i], a[i + 1]);
  }
  if (i >= a.length - 1) out.push(a[a.length - 1]);
  if (out.length === 1) return out[0];
  let fv = NONE; for (const n of out) fv = uni(fv, n.fv);
  return { k: 'pw', a: out, fv };
}
function letIn(s, val, body) {
  if (!body.fv.includes(s)) return body;
  if (body.k === 'var') return val;
  return fold({ k: 'let', s, val, body, fv: uni(without(body.fv, s), val.fv) });
}
const loop = (k, s, lo, hi, body) => fold({ k, s, lo, hi, body, fv: uni(uni(lo.fv, hi.fv), without(body.fv, s)) });

/* ---------- numeric helpers ---------- */
const FACT = [1]; for (let i = 1; i <= 170; i++) FACT[i] = FACT[i - 1] * i;
const LG = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
  12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
function lgamma(z) {
  if (z < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * z))) - lgamma(1 - z);
  z -= 1; let x = LG[0]; for (let i = 1; i < 9; i++) x += LG[i] / (z + i);
  const t = z + 7.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}
function gamma(z) {
  if (Number.isInteger(z)) return z <= 0 ? NaN : z <= 171 ? FACT[z - 1] : Infinity;
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  if (z > 171.7) return Infinity;
  z -= 1; let x = LG[0]; for (let i = 1; i < 9; i++) x += LG[i] / (z + i);
  const t = z + 7.5, h = Math.pow(t, (z + 0.5) / 2);
  return Math.sqrt(2 * Math.PI) * h * Math.exp(-t) * h * x;
}
function rational(b) { // odd-denominator fraction p/q equal to b, for real roots of negatives
  for (let q = 1; q < 100; q += 2) { const p = Math.round(b * q); if (Math.abs(b * q - p) < 1e-13 * Math.max(1, Math.abs(p))) return [p, q]; }
  return null;
}
function rpow(a, b) {
  const r = Math.pow(a, b);
  if (r === r || !(a < 0) || b !== b) return r;
  const f = rational(b);
  return f ? (f[0] % 2 ? -1 : 1) * Math.pow(-a, b) : NaN;
}
const snap = (r, x) => Math.abs(r) < 4e-16 * Math.max(1, Math.abs(x)) && Math.abs(x) > 1 ? 0 : r;
const sin = x => snap(Math.sin(x), x), cos = x => snap(Math.cos(x), x);
const tan = x => { const c = cos(x); return c === 0 ? NaN : snap(Math.tan(x), x); };
const mod = (a, b) => a - b * Math.floor(a / b);
const gcd2 = (a, b) => { a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b)); while (b) [a, b] = [b, a % b]; return a; };
const lcm2 = (a, b) => { const g = gcd2(a, b); return g ? Math.abs(Math.round(a) * Math.round(b)) / g : 0; };
function nCr(n, r) {
  n = Math.round(n); r = Math.round(r); if (r < 0 || r > n) return n >= 0 ? 0 : NaN;
  r = Math.min(r, n - r); let v = 1;
  for (let i = 1; i <= r; i++) v = v * (n - r + i) / i;
  return v < 9e15 ? Math.round(v) : v;
}
function nPr(n, r) { n = Math.round(n); r = Math.round(r); if (r < 0 || r > n) return n >= 0 ? 0 : NaN; let v = 1; for (let i = 0; i < r; i++) v *= n - i; return v; }
function gammaP(a, x) { // regularised lower incomplete gamma
  if (!(x > 0)) return x === x ? 0 : NaN;
  if (x === Infinity) return 1;
  const pre = Math.exp(-x + a * Math.log(x) - lgamma(a));
  if (x < a + 1) { let s = 1 / a, d = s; for (let n = 1; n < 2000; n++) { d *= x / (a + n); s += d; if (d < s * 1e-17) break; } return s * pre; }
  let b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
  for (let i = 1; i < 2000; i++) { const an = -i * (i - a); b += 2; d = 1 / (an * d + b || 1e-300); c = b + an / c || 1e-300; const q = d * c; h *= q; if (Math.abs(q - 1) < 1e-16) break; }
  return 1 - pre * h;
}
function betaI(x, a, b) { // regularised incomplete beta
  if (x <= 0) return 0; if (x >= 1) return 1;
  if (x > (a + 1) / (a + b + 2)) return 1 - betaI(1 - x, b, a);
  let c = 1, d = 1 - (a + b) * x / (a + 1); d = 1 / (d || 1e-300); let h = d;
  for (let m = 1; m < 1000; m++) {
    let n = m * (b - m) * x / ((a + 2 * m - 1) * (a + 2 * m));
    d = 1 / (1 + n * d || 1e-300); c = 1 + n / c || 1e-300; h *= d * c;
    n = -(a + m) * (a + b + m) * x / ((a + 2 * m) * (a + 2 * m + 1));
    d = 1 / (1 + n * d || 1e-300); c = 1 + n / c || 1e-300; const q = d * c; h *= q;
    if (Math.abs(q - 1) < 1e-16) break;
  }
  return Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x)) * h / a;
}
const erf = x => x < 0 ? -gammaP(0.5, x * x) : gammaP(0.5, x * x);
/* distributions: cdf and pdf by name; discrete ones flagged */
const DIST = {
  normaldist: { n: [0, 1], ok: (m, s) => s > 0, pdf: (x, m, s) => Math.exp(-(((x - m) / s) ** 2) / 2) / (s * Math.sqrt(2 * Math.PI)),
    cdf: (x, m, s) => { const z = (x - m) / (s * Math.SQRT2); return z < 0 ? 0.5 * (1 - gammaP(0.5, z * z)) : 0.5 * (1 + gammaP(0.5, z * z)); }, lo: (m, s) => m - 40 * s, hi: (m, s) => m + 40 * s },
  tdist: { n: [null], ok: v => v > 0, pdf: (x, v) => Math.exp(lgamma((v + 1) / 2) - lgamma(v / 2)) / Math.sqrt(v * Math.PI) * Math.pow(1 + x * x / v, -(v + 1) / 2),
    cdf: (x, v) => { if (x === Infinity) return 1; if (x === -Infinity) return 0; const p = betaI(v / (v + x * x), v / 2, 0.5) / 2; return x > 0 ? 1 - p : p; }, lo: () => -1e8, hi: () => 1e8 },
  chisqdist: { n: [null], ok: v => v > 0, pdf: (x, v) => x < 0 ? 0 : x === 0 ? (v === 2 ? 0.5 : v > 2 ? 0 : Infinity) : Math.exp((v / 2 - 1) * Math.log(x) - x / 2 - v / 2 * Math.LN2 - lgamma(v / 2)),
    cdf: (x, v) => gammaP(v / 2, x / 2), lo: () => 0, hi: v => 100 * v + 1000 },
  uniformdist: { n: [0, 1], ok: (a, b) => b > a, pdf: (x, a, b) => x >= a && x <= b ? 1 / (b - a) : 0, cdf: (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a))), lo: a => a, hi: (a, b) => b },
  binomialdist: { n: [null, 0.5], disc: 1, ok: (n, p) => n >= 0 && p >= 0 && p <= 1, pdf: (x, n, p) => { n = Math.round(n); if (!Number.isInteger(x) || x < 0 || x > n) return 0; if (p === 0) return x === 0 ? 1 : 0; if (p === 1) return x === n ? 1 : 0; return n < 1000 ? nCr(n, x) * p ** x * (1 - p) ** (n - x) : Math.exp(lgamma(n + 1) - lgamma(x + 1) - lgamma(n - x + 1) + x * Math.log(p) + (n - x) * Math.log(1 - p)); },
    cdf: (x, n, p) => { n = Math.round(n); x = Math.floor(x); return x < 0 ? 0 : x >= n ? 1 : betaI(1 - p, n - x, x + 1); }, lo: () => 0, hi: n => Math.round(n) },
  poissondist: { n: [null], disc: 1, ok: l => l > 0, pdf: (x, l) => !Number.isInteger(x) || x < 0 ? 0 : Math.exp(x * Math.log(l) - l - lgamma(x + 1)),
    cdf: (x, l) => { x = Math.floor(x); return x < 0 ? 0 : x === Infinity ? 1 : 1 - gammaP(x + 1, l); }, lo: () => 0, hi: l => Math.ceil(l + 40 * Math.sqrt(l) + 40) }
};
function distInv(name, p, ...a) {
  const d = DIST[name]; if (!(p >= 0 && p <= 1)) return NaN;
  if (!d.disc && name !== 'uniformdist') { if (p === 0) return name === 'chisqdist' ? 0 : -Infinity; if (p === 1) return Infinity; }
  let lo = d.lo(...a), hi = d.hi(...a);
  if (d.disc) { while (lo < hi) { const m = Math.floor((lo + hi) / 2); if (d.cdf(m, ...a) >= p - 1e-14) hi = m; else lo = m + 1; } return lo; }
  for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (m === lo || m === hi) break; if (d.cdf(m, ...a) < p) lo = m; else hi = m; }
  const r = (lo + hi) / 2; return Math.abs(r) < 1e-13 ? 0 : r;
}

/* statistics on plain arrays */
const asc = a => Array.from(a).sort((x, y) => x - y);
const sum = a => { let s = 0, c = 0; for (const v of a) { const t = s + v; c += Math.abs(s) >= Math.abs(v) ? (s - t) + v : (v - t) + s; s = t; } return Number.isFinite(c) ? s + c : s; };
const mean = a => a.length ? sum(a) / a.length : NaN;
const sq = (a, b) => { const m = mean(a), k = mean(b); return sum(Array.from(a, (v, i) => (v - m) * (b[i] - k))); };
const quantS = (s, p) => { if (!s.length || !(p >= 0 && p <= 1)) return NaN; const h = (s.length - 1) * p, i = Math.floor(h); return i + 1 < s.length ? s[i] + (h - i) * (s[i + 1] - s[i]) : s[i]; };
function quart(a, q) { // median-of-halves quartiles
  const s = asc(a), n = s.length, h = n >> 1; q = Math.round(q);
  return q === 0 ? s[0] : q === 4 ? s[n - 1] : q === 2 ? quantS(s, 0.5) : n === 1 ? s[0] : q === 1 ? quantS(s.slice(0, h), 0.5) : q === 3 ? quantS(s.slice(n - h), 0.5) : NaN;
}
const ranks = a => { const s = asc(a); return Array.from(a, v => (s.indexOf(v) + s.lastIndexOf(v)) / 2 + 1); };
const corr = (a, b) => sq(a, b) / Math.sqrt(sq(a, a) * sq(b, b));
const hasNaN = a => { for (const v of a) if (v !== v) return true; return false; };

/* ---------- operation table: f = value; d = partial derivatives (IR builders); va = receives one array ---------- */
const m2 = (a, b) => isNum(a, 0) || isNum(b, 0) ? ZERO : op('mul', a, b);
const a2 = (a, b) => op('add', a, b), s2 = (a, b) => isNum(a, 0) ? op('neg', b) : op('sub', a, b), d2 = (a, b) => isNum(a, 0) ? ZERO : op('div', a, b);
const sqr = a => op('pow', a, num(2));
const F1 = (f, d) => ({ f, d: d ? [d] : null });
const OPS = {
  add: { f: (a, b) => a + b, d: [() => ONE, () => ONE] },
  sub: { f: (a, b) => a - b, d: [() => ONE, () => num(-1)] },
  mul: { f: (a, b) => a * b, d: [(a, b) => b, (a, b) => a] },
  div: { f: (a, b) => a / b, d: [(a, b) => op('div', ONE, b), (a, b) => op('neg', op('div', a, sqr(b)))] },
  neg: F1(a => -a, () => num(-1)),
  pow: { f: rpow, d: [(a, b) => m2(b, op('pow', a, op('sub', b, ONE))), (a, b) => m2(op('pow', a, b), op('ln', a))] },
  sin: F1(sin, a => op('cos', a)), cos: F1(cos, a => op('neg', op('sin', a))),
  tan: F1(tan, a => sqr(op('sec', a))),
  sec: F1(x => { const c = cos(x); return c ? 1 / c : NaN; }, a => m2(op('sec', a), op('tan', a))),
  csc: F1(x => { const c = sin(x); return c ? 1 / c : NaN; }, a => op('neg', m2(op('csc', a), op('cot', a)))),
  cot: F1(x => { const c = sin(x); return c ? cos(x) / c : NaN; }, a => op('neg', sqr(op('csc', a)))),
  arcsin: F1(Math.asin, a => d2(ONE, op('sqrt', s2(ONE, sqr(a))))),
  arccos: F1(Math.acos, a => op('neg', d2(ONE, op('sqrt', s2(ONE, sqr(a)))))),
  arctan: F1(Math.atan, a => d2(ONE, a2(ONE, sqr(a)))),
  arcsec: F1(x => Math.acos(1 / x), a => d2(ONE, m2(op('abs', a), op('sqrt', s2(sqr(a), ONE))))),
  arccsc: F1(x => Math.asin(1 / x), a => op('neg', d2(ONE, m2(op('abs', a), op('sqrt', s2(sqr(a), ONE)))))),
  arccot: F1(x => Math.PI / 2 - Math.atan(x), a => op('neg', d2(ONE, a2(ONE, sqr(a))))),
  sinh: F1(Math.sinh, a => op('cosh', a)), cosh: F1(Math.cosh, a => op('sinh', a)),
  tanh: F1(Math.tanh, a => sqr(op('sech', a))), sech: F1(x => 1 / Math.cosh(x), a => op('neg', m2(op('sech', a), op('tanh', a)))),
  csch: F1(x => x ? 1 / Math.sinh(x) : NaN, a => op('neg', m2(op('csch', a), op('coth', a)))), coth: F1(x => x ? 1 / Math.tanh(x) : NaN, a => op('neg', sqr(op('csch', a)))),
  arcsinh: F1(Math.asinh, a => d2(ONE, op('sqrt', a2(sqr(a), ONE)))), arccosh: F1(Math.acosh, a => d2(ONE, op('sqrt', s2(sqr(a), ONE)))),
  arctanh: F1(Math.atanh, a => d2(ONE, s2(ONE, sqr(a)))), arcsech: F1(x => Math.acosh(1 / x)), arccsch: F1(x => Math.asinh(1 / x)), arccoth: F1(x => Math.atanh(1 / x)),
  atan2: { f: Math.atan2, d: [(y, x) => d2(x, a2(sqr(x), sqr(y))), (y, x) => op('neg', d2(y, a2(sqr(x), sqr(y))))] },
  exp: F1(Math.exp, a => op('exp', a)), ln: F1(x => x < 0 ? NaN : Math.log(x), a => d2(ONE, a)),
  log10: F1(x => x < 0 ? NaN : Math.log10(x), a => d2(num(1 / Math.LN10), a)),
  logb: { f: (x, b) => x < 0 || b <= 0 || b === 1 ? NaN : b === 10 ? Math.log10(x) : b === 2 ? Math.log2(x) : Math.log(x) / Math.log(b), d: [(x, b) => d2(ONE, m2(x, op('ln', b))), (x, b) => op('neg', d2(op('ln', x), m2(b, sqr(op('ln', b)))))] },
  sqrt: F1(Math.sqrt, a => d2(num(0.5), op('sqrt', a))),
  root: { f: (x, n) => n === 2 ? Math.sqrt(x) : n === 3 ? Math.cbrt(x) : rpow(x, 1 / n), d: [(x, n) => d2(op('root', x, n), m2(n, x)), (x, n) => op('neg', d2(m2(op('root', x, n), op('ln', x)), sqr(n)))] },
  abs: F1(Math.abs, a => op('sign', a)), sign: F1(Math.sign, a => op('undefAt0', a)), undefAt0: F1(x => x === 0 ? NaN : 0, a => op('undefAt0', a)),
  floor: F1(x => Math.floor(x), () => ZERO), ceil: F1(x => Math.ceil(x), () => ZERO),
  round: { f: (x, n) => { const p = Math.pow(10, Math.round(n)); const r = Math.round(x * p) / p; return Number.isFinite(p) ? r : x; }, d: [() => ZERO, () => ZERO] },
  mod: { f: mod, d: [() => ONE, (a, b) => op('neg', op('floor', op('div', a, b)))] },
  min2: { f: (a, b) => a !== a || b !== b ? NaN : a < b ? a : b, d: [(a, b) => op('le', a, b), (a, b) => op('gt', a, b)] },
  max2: { f: (a, b) => a !== a || b !== b ? NaN : a > b ? a : b, d: [(a, b) => op('ge', a, b), (a, b) => op('lt', a, b)] },
  factorial: F1(x => gamma(x + 1)), gamma: F1(gamma), erf: F1(erf, a => m2(num(2 / Math.sqrt(Math.PI)), op('exp', op('neg', sqr(a))))),
  gcd: { f: gcd2 }, lcm: { f: lcm2 }, nCr: { f: nCr }, nPr: { f: nPr },
  lt: { f: (a, b) => a < b ? 1 : 0, d: [() => ZERO, () => ZERO] }, le: { f: (a, b) => a <= b ? 1 : 0, d: [() => ZERO, () => ZERO] },
  gt: { f: (a, b) => a > b ? 1 : 0, d: [() => ZERO, () => ZERO] }, ge: { f: (a, b) => a >= b ? 1 : 0, d: [() => ZERO, () => ZERO] },
  eq: { f: (a, b) => a === b ? 1 : 0, d: [() => ZERO, () => ZERO] }, and: { f: (a, b) => a && b ? 1 : 0, d: [() => ZERO, () => ZERO] },
  pick: { va: a => { const i = Math.floor(a[0]); return i >= 1 && i < a.length ? a[i] : NaN; }, lazy: 1 },
  total: { va: sum }, mean: { va: mean }, min: { va: a => hasNaN(a) || !a.length ? NaN : a.reduce((p, q) => Math.min(p, q)) }, max: { va: a => hasNaN(a) || !a.length ? NaN : a.reduce((p, q) => Math.max(p, q)) },
  median: { va: a => quantS(asc(a), 0.5) },
  quantile: { va: a => quantS(asc(a.slice(1)), a[0]) }, quartile: { va: a => a.length < 2 ? NaN : quart(a.slice(1), a[0]) },
  varp: { va: a => sq(a, a) / a.length }, var: { va: a => a.length < 2 ? NaN : sq(a, a) / (a.length - 1) },
  stdevp: { va: a => Math.sqrt(sq(a, a) / a.length) }, stdev: { va: a => a.length < 2 ? NaN : Math.sqrt(sq(a, a) / (a.length - 1)) },
  mad: { va: a => { const m = mean(a); return mean(a.map(v => Math.abs(v - m))); } },
  cov: { va: a => { const n = a.length / 2; return sq(a.slice(0, n), a.slice(n)) / (n - 1); } }, covp: { va: a => { const n = a.length / 2; return sq(a.slice(0, n), a.slice(n)) / n; } },
  corr: { va: a => { const n = a.length / 2; return corr(a.slice(0, n), a.slice(n)); } }, spearman: { va: a => { const n = a.length / 2; return corr(ranks(a.slice(0, n)), ranks(a.slice(n))); } },
  nth: { va: a => { const i = a[0]; return hasNaN(a) ? NaN : asc(a.slice(1))[i]; } }
};
for (const n in DIST) {
  const d = DIST[n], g = f => (x, ...a) => d.ok(...a) ? f(x, ...a) : NaN;
  OPS[n + '.pdf'] = { f: g(d.pdf) };
  OPS[n + '.cdf'] = { f: g(d.cdf), d: d.disc ? null : [(...a) => opA(n + '.pdf', a), null, null] };
  OPS[n + '.inversecdf'] = { f: g((p, ...a) => distInv(n, p, ...a)) };
}

/* ---------- closures ---------- */
function fn(n) { return n.f || (n.f = build(n)); }
function build(n) {
  switch (n.k) {
    case 'num': { const v = n.v; return () => v; }
    case 'var': { const s = n.s; return () => S[s]; }
    case 'let': { const s = n.s, v = fn(n.val), b = fn(n.body); return () => { S[s] = v(); return b(); }; }
    case 'pw': {
      const f = n.a.map(fn), e = f.length - 1;
      if (e === 2) { const [c, a, b] = f; return () => c() ? a() : b(); }
      return () => { for (let i = 0; i < e; i += 2) if (f[i]()) return f[i + 1](); return f[e](); };
    }
    case 'sum': case 'prod': {
      const s = n.s, lo = fn(n.lo), hi = fn(n.hi), b = fn(n.body), add = n.k === 'sum';
      return () => {
        const a = Math.round(lo()), z = Math.round(hi() - 1e-9 + 0) , h = hi(); const end = Number.isFinite(h) ? Math.floor(h + 1e-9) : h;
        if (a !== a || z !== z || !Number.isFinite(a) || end - a > 1e6) return NaN;
        let r = add ? 0 : 1, c = 0;
        for (let i = a; i <= end; i++) { S[s] = i; const v = b(); if (add) { const y = v - c, t = r + y; c = Number.isFinite(t) ? (t - r) - y : 0; r = t; } else r *= v; }
        return r;
      };
    }
    case 'int': { const s = n.s, lo = fn(n.lo), hi = fn(n.hi), b = fn(n.body); return () => integrate(t => { S[s] = t; return b(); }, lo(), hi()); }
    case 'nd': {
      const s = n.s, b = fn(n.body);
      return () => {
        const x = S[s], h = 1e-3 * Math.max(1, Math.abs(x));
        S[s] = x + h; const p1 = b(); S[s] = x - h; const q1 = b(); S[s] = x + 2 * h; const p2 = b(); S[s] = x - 2 * h; const q2 = b(); S[s] = x;
        return (8 * (p1 - q1) - (p2 - q2)) / (12 * h);
      };
    }
  }
  const o = OPS[n.op], f = n.a.map(fn);
  if (n.op === 'pick') { const i0 = f[0]; return () => { const i = Math.floor(i0()); return i >= 1 && i < f.length ? f[i]() : NaN; }; }
  if (o.va) return () => { const v = new Array(f.length); for (let i = 0; i < f.length; i++) v[i] = f[i](); return o.va(v); };
  const [a, b, c] = f, g = o.f;
  switch (n.op) {
    case 'add': return () => a() + b();
    case 'sub': return () => a() - b();
    case 'mul': return () => a() * b();
    case 'div': return () => a() / b();
    case 'neg': return () => -a();
    case 'pow': if (n.a[1].k === 'num') {
      const e = n.a[1].v; if (e === 2) return () => { const v = a(); return v * v; };
      if (Number.isInteger(e)) return () => Math.pow(a(), e);
      const r = rational(e), sg = r && r[0] % 2 ? -1 : 1;
      return r ? () => { const v = a(); return v < 0 ? sg * Math.pow(-v, e) : Math.pow(v, e); } : () => Math.pow(a(), e);
    }
  }
  if (f.length === 1) return () => g(a());
  if (f.length === 2) return () => g(a(), b());
  if (f.length === 3) return () => g(a(), b(), c());
  return () => g(...f.map(h => h()));
}

/* adaptive Gauss-Kronrod with an endpoint-softening substitution */
const GKx = [0.991455371120812639206854697526329, 0.949107912342758524526189684047851, 0.864864423359769072789712788640926, 0.741531185599394439863864773280788, 0.586087235467691130294144691693013, 0.405845151377397166906606412076961, 0.207784955007898467600689403773245, 0];
const GKk = [0.022935322010529224963732008058970, 0.063092092629978553290700663189204, 0.104790010322250183839876322541518, 0.140653259715525918745189590510238, 0.169004726639267902826583426598550, 0.190350578064785409913256402421014, 0.204432940075298892414161999234649, 0.209482141084727828012999174891714];
const GKg = [0.129484966168869693270611432679082, 0.279705391489276667901467771423780, 0.381830050505118944950369775488975, 0.417959183673469387755102040816327];
function integrate(f, a, b) {
  if (a !== a || b !== b) return NaN;
  if (a === b) return 0;
  if (a > b) return -integrate(f, b, a);
  let g, lo = 0, hi = 1;
  if (a === -Infinity && b === Infinity) { lo = -1; g = u => { const q = 1 - u * u, v = f(u / q); return v === 0 ? 0 : v * (1 + u * u) / (q * q); }; }
  else if (b === Infinity) g = u => { const q = 1 - u, v = f(a + u / q); return v === 0 ? 0 : v / (q * q); };
  else if (a === -Infinity) g = u => { const q = 1 - u, v = f(b - u / q); return v === 0 ? 0 : v / (q * q); };
  else { const w = b - a; g = u => f(u < 0.5 ? a + w * u * u * (3 - 2 * u) : b - w * (1 - u) * (1 - u) * (1 + 2 * u)) * 6 * u * (1 - u) * w; }
  let evals = 0, bad = 0;
  const gk = (l, h) => {
    const c = (l + h) / 2, r = (h - l) / 2; let k = 0, q = 0; evals += 15;
    for (let i = 0; i < 8; i++) { const v = i === 7 ? g(c) : g(c - r * GKx[i]) + g(c + r * GKx[i]); k += v * GKk[i]; if (i & 1) q += v * GKg[i >> 1]; }
    return [k * r, Math.abs(k - q) * r];
  };
  let whole = Math.abs(gk(lo, hi)[0]) || 0;
  const rec = (l, h, d) => {
    const [k, e] = gk(l, h);
    if (e <= 1e-13 * Math.max(whole, 1e-3) + 1e-15 * Math.abs(k) || k !== k) return k;
    if (d <= 0 || evals > 60000) { bad += e; return k; }
    const m = (l + h) / 2; return rec(l, m, d - 1) + rec(m, h, d - 1);
  };
  const r = rec(lo, (lo + hi) / 2, 48) + rec((lo + hi) / 2, hi, 48);
  return bad > 1e-5 * Math.max(1, Math.abs(r)) || !Number.isFinite(r) ? NaN : r;
}

/* ---------- symbolic derivative ---------- */
function diff(n, s) {
  if (!n.fv.includes(s)) return ZERO;
  switch (n.k) {
    case 'var': return ONE;
    case 'pw': { const a = n.a.map((v, i) => i % 2 || i === n.a.length - 1 ? (isNum(v) && v.v !== v.v ? NAN : keepUndef(v, diff(v, s))) : v); return pw(a); }
    case 'let': return letIn(n.s, n.val, a2(diff(n.body, s), m2(diff(n.body, n.s), diff(n.val, s))));
    case 'sum': if (!n.lo.fv.includes(s) && !n.hi.fv.includes(s)) return loop('sum', n.s, n.lo, n.hi, diff(n.body, s)); break;
    case 'int': {
      let r = ZERO;
      if (n.hi.fv.includes(s)) r = a2(r, m2(letIn(n.s, n.hi, n.body), diff(n.hi, s)));
      if (n.lo.fv.includes(s)) r = s2(r, m2(letIn(n.s, n.lo, n.body), diff(n.lo, s)));
      if (n.body.fv.includes(s)) r = a2(r, loop('int', n.s, n.lo, n.hi, diff(n.body, s)));
      return r;
    }
    case 'op': {
      const o = OPS[n.op];
      if (n.op === 'add') return a2(diff(n.a[0], s), diff(n.a[1], s));
      if (n.op === 'sub') return s2(diff(n.a[0], s), diff(n.a[1], s));
      if (n.op === 'exp') return m2(n, diff(n.a[0], s));
      if (n.op === 'total') return opA('total', n.a.map(a => diff(a, s)));
      if (n.op === 'mean') return opA('mean', n.a.map(a => diff(a, s)));
      if (n.op === 'pick' && !n.a[0].fv.includes(s)) return opA('pick', [n.a[0], ...n.a.slice(1).map(a => diff(a, s))]);
      if (o.d && n.a.every((a, i) => !a.fv.includes(s) || o.d[i])) {
        let r = ZERO;
        n.a.forEach((a, i) => { if (a.fv.includes(s)) r = a2(r, m2(o.d[i](...n.a), diff(a, s))); });
        return r;
      }
    }
  }
  return { k: 'nd', s, body: n, fv: n.fv };
}
const keepUndef = (v, d) => d;

/* ---------- tokens ---------- */
const FUNCS = new Set(('sin cos tan sec csc cot arcsin arccos arctan arcsec arccsc arccot sinh cosh tanh sech csch coth arcsinh arccosh arctanh arcsech arccsch arccoth ' +
  'exp ln log sqrt cbrt nthroot abs sign sgn signum floor ceil round mod gcd lcm min max gamma erf nCr nPr choose ' +
  'mean median total length count stdev stdevp stddev var varp variance mad cov covp corr spearman quantile quartile join sort shuffle unique repeat random distance midpoint polygon ' +
  'normaldist tdist chisqdist uniformdist binomialdist poissondist pdf cdf inversecdf histogram dotplot boxplot for with').split(' '));
const BYLEN = [...FUNCS, 'pi', 'theta', 'tau', 'infty', 'infinity', 'phi', 'alpha', 'beta'].sort((a, b) => b.length - a.length);
const GREEK = new Set('alpha beta gamma delta epsilon varepsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau upsilon phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega'.split(' '));
const CMD = { cdot: '*', times: '*', ast: '*', div: '/', le: '<=', leq: '<=', ge: '>=', geq: '>=', lt: '<', gt: '>', sim: '~', ldots: '...', dots: '...', cdots: '...', vert: '|', mid: '|', prime: "'", lbrace: '\\{', rbrace: '\\}', lbrack: '[', rbrack: ']' };
function word(w, out) {
  if (w === 'infty' || w === 'infinity') out.push({ t: 'num', v: Infinity });
  else if (GREEK.has(w)) out.push({ t: 'id', v: w });
  else if (w === 'arsinh' || w === 'arcosh' || w === 'artanh') out.push({ t: 'fn', v: { arsinh: 'arcsinh', arcosh: 'arccosh', artanh: 'arctanh' }[w] });
  else if (FUNCS.has(w)) out.push({ t: 'fn', v: w });
  else return false;
  return true;
}
function tokenize(src) {
  const out = []; let i = 0, m;
  const raw = () => { // braces group as raw text
    let d = 0, j = i; do { if (src[j] === '{' && src[j - 1] !== '\\') d++; if (src[j] === '}' && src[j - 1] !== '\\') d--; j++; } while (d && j < src.length);
    const s = src.slice(i + 1, j - 1); i = j; return s;
  };
  while (i < src.length) {
    const c = src[i], rest = src.slice(i);
    if (/\s/.test(c)) { i++; continue; }
    if ((m = /^(\d+(\.(?!\.)\d*)?|\.\d+)/.exec(rest))) { out.push({ t: 'num', v: parseFloat(m[0]), s: m[0] }); i += m[0].length; continue; }
    if (rest.startsWith('...')) { out.push({ t: '...' }); i += 3; continue; }
    if (c === '…') { out.push({ t: '...' }); i++; continue; }
    if (c === '\\') {
      if ((m = /^\\([a-zA-Z]+)/.exec(rest))) {
        const w = m[1]; i += m[0].length;
        if (w === 'left' || w === 'right') {
          while (src[i] === ' ') i++;
          const p = src[i] === '\\' ? (/^\\([a-zA-Z]+|.)/.exec(src.slice(i)) || ['\\'])[0] : src[i]; i += p.length;
          const q = p === '|' || p === '\\vert' || p === '\\lvert' || p === '\\rvert' ? (w === 'left' ? '|L' : '|R') : p === '\\lbrace' ? '\\{' : p === '\\rbrace' ? '\\}' : p;
          if (q !== '.') out.push({ t: q });
        } else if (w === 'operatorname' || w === 'mathrm' || w === 'text') { while (src[i] === ' ') i++; const g = src[i] === '{' ? raw().replace(/\s|\\/g, '') : src[i++]; if (g && !word(g, out)) letters(g, out); }
        else if (CMD[w]) out.push({ t: CMD[w] });
        else if (w === 'frac' || w === 'dfrac' || w === 'tfrac' || w === 'sum' || w === 'prod' || w === 'int') out.push({ t: 'cmd', v: w.replace(/^[dt]frac/, 'frac') });
        else if (w === 'sqrt') out.push({ t: 'cmd', v: 'sqrt' });
        else if (w === 'quad' || w === 'qquad') ;
        else if (!word(w, out)) fail(`I don't recognise “\\${w}”.`);
        continue;
      }
      const d = src[i + 1]; i += 2;
      if (d === '{' || d === '}') out.push({ t: '\\' + d });
      else if (d === '%') out.push({ t: '%' });
      continue;
    }
    if ((m = /^[a-zA-Z]+/.exec(rest))) { letters(m[0], out); i += m[0].length; continue; }
    const U = { 'π': 'pi', 'θ': 'theta', 'τ': 'tau', '∞': 'infty' }[c];
    if (U) { word(U, out); i++; continue; }
    const two = src.slice(i, i + 2);
    if (two === '<=' || two === '>=') { out.push({ t: two }); i += 2; continue; }
    const A = { '≤': '<=', '≥': '>=', '·': '*', '×': '*', '÷': '/', '−': '-', '′': "'" }[c] || c;
    if (!'+-*/^_=<>~()[]{},.:!|\'%'.includes(A) && A.length === 1) fail(`I don't recognise “${c}”.`);
    out.push({ t: A }); i++;
  }
  return out;
}
function letters(s, out) {
  for (let i = 0; i < s.length;) {
    const w = BYLEN.find(k => s.startsWith(k, i));
    if (w && out.length && out[out.length - 1].t === '_') { out.push({ t: 'id', v: s[i++] }); continue; }
    if (w) { word(w, out); i += w.length; } else out.push({ t: 'id', v: s[i++] });
  }
}

/* ---------- parser ---------- */
class Parser {
  constructor(toks, isFn) { this.k = toks; this.i = 0; this.isFn = isFn || (() => false); this.abs = 0; this.integ = 0; }
  get p() { return this.k[this.i] || { t: 'end' }; }
  at(t, o = 0) { return (this.k[this.i + o] || { t: 'end' }).t === t; }
  eat(t) { if (this.at(t)) return this.k[this.i++]; return null; }
  need(t, m) { return this.eat(t) || fail(m || (this.at('end') ? 'This expression isn’t finished yet.' : `Expected “${t.replace(/[\\LR]/g, '')}”.`)); }
  isWord(w) { return this.p.t === 'fn' && this.p.v === w; }

  statement() {
    if (this.at('end')) fail('');
    const parts = [this.expr()], ops = [];
    while (['=', '<', '>', '<=', '>=', '~'].includes(this.p.t)) { ops.push(this.k[this.i++].t); parts.push(this.expr()); }
    if (!this.at('end')) fail(this.stray());
    return { parts, ops };
  }
  stray() {
    const t = this.p.t;
    if (t === ')' || t === ']' || t === '\\}' || t === '|R') return 'There’s a closing bracket without an opening one.';
    if (t === ',') return 'That comma isn’t inside brackets. Points look like (1,2).';
    if (t === '...') return 'Ranges go in square brackets, like [1...10].';
    return `I wasn’t expecting “${this.p.v || t}” there.`;
  }
  expr() {
    let a = this.additive();
    if (this.isWord('with')) { this.i++; const b = this.binds(); a = { k: 'with', body: a, binds: b }; }
    return a;
  }
  binds() {
    const b = [];
    do { const n = this.ident() || fail('Expected a variable name after “with” or “for”.'); this.need('=', 'Expected “=” after the variable name.'); b.push({ name: n, v: this.additive() }); } while (this.eat(','));
    return b;
  }
  additive() {
    let a = this.term();
    for (;;) {
      if (this.eat('+')) a = { k: 'bin', op: 'add', a, b: this.term() };
      else if (this.eat('-')) a = { k: 'bin', op: 'sub', a, b: this.term() };
      else return a;
    }
  }
  starts() {
    const { t, v } = this.p;
    if (t === 'id' && v === 'd' && this.integ && (this.k[this.i + 1] || {}).t === 'id') return false;
    if (t === 'fn') return v !== 'for' && v !== 'with';
    return t === 'num' || t === 'id' || t === 'cmd' || t === '(' || t === '[' || t === '\\{' || t === '|L' || t === '{' || (t === '|' && !this.abs);
  }
  term() {
    let a = this.unary();
    for (;;) {
      if (this.eat('*')) a = { k: 'bin', op: 'mul', a, b: this.unary() };
      else if (this.eat('/')) a = { k: 'bin', op: 'div', a, b: this.unary() };
      else if (this.starts()) a = { k: 'bin', op: 'mul', a, b: this.power() };
      else return a;
    }
  }
  unary() {
    if (this.eat('-')) return { k: 'neg', a: this.unary() };
    if (this.eat('+')) return this.unary();
    return this.power();
  }
  group() { // argument of ^ _ \frac \sqrt
    if (this.eat('{')) { const s = [this.abs, this.integ]; this.abs = this.integ = 0; if (this.at('}')) fail('There’s an empty box to fill in.'); const e = this.expr(); this.need('}'); [this.abs, this.integ] = s; return e; }
    if (this.at('num')) { const d = this.digit(); if (d !== null) return { k: 'num', v: +d }; }
    if (this.eat('-')) return { k: 'neg', a: this.atom() };
    return this.atom();
  }
  power() {
    let a = this.atom();
    for (;;) {
      if (this.eat('^')) a = { k: 'pow', a, b: this.group() };
      else if (this.eat('!')) a = { k: 'fn', name: 'factorial', args: [a] };
      else if (this.eat('%')) a = { k: 'bin', op: 'div', a, b: { k: 'num', v: 100 } };
      else if (this.at('[')) { this.i++; const s = this.abs; this.abs = 0; const x = this.listBody(true); this.abs = s; a = { k: 'index', a, i: x }; }
      else if (this.at('.') ) {
        this.i++; const t = this.p;
        if (t.t === 'id' && (t.v === 'x' || t.v === 'y')) { this.i++; a = { k: 'member', a, m: t.v }; }
        else if (t.t === 'fn') { this.i++; const args = this.at('(') ? this.args() : []; a = { k: 'fn', name: t.v, args: [a, ...args], dot: true }; }
        else fail('After a dot, use .x or .y for a point, or a list function such as .length.');
      } else return a;
    }
  }
  args() {
    this.need('('); const s = [this.abs, this.integ]; this.abs = this.integ = 0;
    const a = []; if (!this.at(')')) do a.push(this.expr()); while (this.eat(','));
    this.need(')'); [this.abs, this.integ] = s; return a;
  }
  digit() { // unbraced LaTeX arguments are a single digit: x^28 means x^2 * 8
    const s = this.p.s; if (this.plain || !s || s.length < 2 || !/\d/.test(s[0])) return null;
    this.k = this.k.slice(); this.k[this.i] = { t: 'num', v: parseFloat(s.slice(1)) || 0, s: s.slice(1) }; return s[0];
  }
  sub() { // subscript text -> string
    if (this.eat('{')) { let s = ''; while (!this.at('}')) { if (this.at('end')) fail('This expression isn’t finished yet.'); const t = this.k[this.i++]; s += t.t === 'num' ? (t.s || t.v) : t.v || t.t; } this.i++; if (!s) fail('There’s an empty box to fill in.'); return s; }
    if (this.at('num')) { const d = this.digit(); if (d !== null) return d; }
    const t = this.k[this.i++] || fail('This expression isn’t finished yet.'); return String(t.s || t.v || t.t);
  }
  ident() { if (!this.at('id')) return null; let n = this.k[this.i++].v; if (this.eat('_')) n += '_' + this.sub(); return n; }
  atom() {
    const t = this.p;
    switch (t.t) {
      case 'num': this.i++; return { k: 'num', v: t.v };
      case 'id': {
        const n = this.ident(); let pr = 0; while (this.eat("'")) pr++;
        if (this.at('(') && (pr || this.isFn(n))) return { k: 'call', name: n, args: this.args(), pr };
        if (n === 'Gamma' && this.at('(')) return { k: 'fn', name: 'gamma', args: this.args() };
        if (pr) fail(`Write the input too, like ${n}′(x).`);
        return { k: 'id', name: n };
      }
      case '(': {
        this.i++; const s = [this.abs, this.integ]; this.abs = this.integ = 0;
        if (this.at(')')) fail('These brackets are empty.');
        const a = [this.expr()]; while (this.eat(',')) a.push(this.expr());
        this.need(')'); [this.abs, this.integ] = s;
        if (a.length > 2) fail('Points here have two coordinates, like (1,2).');
        return a.length === 1 ? { k: 'paren', a: a[0] } : { k: 'point', a: a[0], b: a[1] };
      }
      case '{': { const g = this.group(); return g; }
      case '[': { this.i++; const s = [this.abs, this.integ]; this.abs = this.integ = 0; const l = this.listBody(false); [this.abs, this.integ] = s; return l; }
      case '\\{': return this.piecewise();
      case '|L': { this.i++; const s = this.abs; this.abs = 0; const e = this.expr(); this.need('|R', 'An absolute value bar is missing.'); this.abs = s; return { k: 'fn', name: 'abs', args: [e] }; }
      case '|': { this.i++; this.abs++; const e = this.expr(); this.need('|', 'An absolute value bar is missing.'); this.abs--; return { k: 'fn', name: 'abs', args: [e] }; }
      case 'cmd': return this.command();
      case 'fn': return this.func();
      case 'end': fail('This expression isn’t finished yet.');
    }
    fail(['+', '*', '/', '^', ',', '=', '<', '>', '<=', '>=', ')', '}', '\\}', ']', '|R', '~'].includes(t.t) ? 'Something is missing here.' : this.stray());
  }
  listBody(index) {
    if (this.eat(']')) return { k: 'list', a: [] };
    if (index) { // allow a condition
      const save = this.i;
      try { const c = this.cond(); if (this.at(']') && c.k === 'cmp') { this.i++; return c; } } catch (e) { if (!(e instanceof MathError)) throw e; }
      this.i = save;
    }
    const a = [this.expr()];
    if (this.isWord('for')) { this.i++; const b = this.binds(); this.need(']'); return { k: 'comp', body: a[0], binds: b }; }
    let hi, range = false;
    for (;;) {
      const comma = this.eat(',');
      if (this.eat('...')) { range = true; this.eat(','); hi = this.at(']') ? null : this.expr(); break; }
      if (!comma) break;
      a.push(this.expr());
    }
    this.need(']');
    return range ? { k: 'range', a, hi } : index && a.length === 1 ? a[0] : { k: 'list', a };
  }
  cond() {
    const parts = [this.additive()], ops = [];
    while (['=', '<', '>', '<=', '>='].includes(this.p.t)) { ops.push(this.k[this.i++].t); parts.push(this.additive()); }
    return ops.length ? { k: 'cmp', parts, ops } : parts[0];
  }
  piecewise() {
    this.i++; const s = [this.abs, this.integ]; this.abs = this.integ = 0;
    const br = []; let other = null;
    if (this.at('\\}')) fail('Put a condition inside the braces, like {x>0}.');
    do {
      const c = this.cond();
      if (c.k === 'cmp') { const v = this.eat(':') ? this.expr() : { k: 'num', v: 1 }; br.push([c, v]); }
      else { other = c; break; }
    } while (this.eat(','));
    this.need('\\}', this.at('end') ? undefined : 'Pieces look like {x<0: -x, x}.'); [this.abs, this.integ] = s;
    if (!br.length) fail('Put a condition inside the braces, like {x>0}.');
    return { k: 'pw', br, other };
  }
  command() {
    const c = this.k[this.i++].v;
    if (c === 'frac') {
      // d/dx ?
      const q = this.k.slice(this.i, this.i + 7);
      if (q[0] && q[0].t === '{' && q[1] && q[1].v === 'd' && q[1].t === 'id' && q[2] && q[2].t === '}' && q[3] && q[3].t === '{' && q[4] && q[4].t === 'id' && q[4].v === 'd') {
        this.i += 5; const v = this.ident() || fail('Write d/dx with a variable name.'); this.need('}', 'Write d/dx with a single variable.');
        if (!this.starts() && !this.at('-')) fail('Write what to differentiate after d/dx.');
        return { k: 'deriv', v, body: this.tight() };
      }
      const a = this.group(), b = this.group(); return { k: 'bin', op: 'div', a, b };
    }
    if (c === 'sqrt') {
      let n = null;
      if (this.eat('[')) { n = this.expr(); this.need(']'); }
      if (this.at('(')) { const a = this.args(); return { k: 'fn', name: 'sqrt', args: a }; }
      const a = this.group(); return n ? { k: 'fn', name: 'nthroot', args: [a, n] } : { k: 'fn', name: 'sqrt', args: [a] };
    }
    if (c === 'sum' || c === 'prod') {
      let v, lo, hi;
      for (let j = 0; j < 2; j++) {
        if (this.eat('_')) { this.need('{', 'Write the start value, like n=1.'); v = this.ident() || fail('Write the start value, like n=1.'); this.need('=', 'Write the start value, like n=1.'); if (this.at('}')) fail('There’s an empty box to fill in.'); lo = this.expr(); this.need('}'); }
        else if (this.eat('^')) hi = this.group();
      }
      if (!lo || !hi) fail('A sum or product needs a start and an end value.');
      return { k: 'loop', op: c, v, lo, hi, body: this.tight() };
    }
    if (c === 'int') {
      let lo, hi;
      for (let j = 0; j < 2; j++) { if (this.eat('_')) lo = this.group(); else if (this.eat('^')) hi = this.group(); }
      if (!lo || !hi) fail('An integral needs a lower and an upper limit.');
      this.integ++; const body = this.additive(); this.integ--;
      const d = this.eat('id'); if (!d || d.v !== 'd') fail('End the integral with dx (or another variable).');
      return { k: 'integral', lo, hi, body, v: this.ident() || fail('End the integral with dx (or another variable).') };
    }
  }
  tight() { // operand of sum / derivative: a product, not a sum
    let a = this.unary();
    for (;;) {
      if (this.eat('*')) a = { k: 'bin', op: 'mul', a, b: this.unary() };
      else if (this.eat('/')) a = { k: 'bin', op: 'div', a, b: this.unary() };
      else if (this.starts()) a = { k: 'bin', op: 'mul', a, b: this.power() };
      else return a;
    }
  }
  func() {
    let name = this.k[this.i++].v, exp = null, base = null;
    if (name === 'for' || name === 'with') fail(`Something is missing before “${name}”.`);
    for (;;) { if (this.at('^') && !exp) { this.i++; exp = this.group(); } else if (this.at('_') && name === 'log' && !base) { this.i++; base = this.group(); } else break; }
    let args;
    if (this.at('(')) args = this.args();
    else if (this.starts() && !NEEDP.has(name)) {
      let a = this.power();
      while (this.starts() && !this.at('fn') && !this.at('(') && !(this.p.t === 'cmd' && ['sum', 'int', 'prod'].includes(this.p.v))) a = { k: 'bin', op: 'mul', a, b: this.power() };
      args = [a];
    } else if (this.at('-') && !NEEDP.has(name)) { this.i++; args = [{ k: 'neg', a: this.power() }]; }
    else fail(this.at('end') ? `Write the input of ${name} in brackets.` : `Write the input of ${name} in brackets.`);
    if (base) args.push(base);
    if (exp && exp.k === 'neg' && exp.a.k === 'num' && exp.a.v === 1 && INV[name]) return { k: 'fn', name: INV[name], args };
    const f = { k: 'fn', name, args };
    return exp ? { k: 'pow', a: f, b: exp } : f;
  }
}
const NEEDP = new Set('min max mean median total length count stdev stdevp stddev var varp variance mad cov covp corr spearman quantile quartile join sort shuffle unique repeat random distance midpoint polygon mod gcd lcm nCr nPr choose nthroot round normaldist tdist chisqdist uniformdist binomialdist poissondist histogram dotplot boxplot pdf cdf inversecdf'.split(' '));
const INV = {}; for (const h of ['', 'h']) for (const f of ['sin', 'cos', 'tan', 'sec', 'csc', 'cot']) INV[f + h] = 'arc' + f + h;

/* names used but not bound inside */
function freeNames(n, out, bound) {
  if (!n || typeof n !== 'object') return out;
  if (Array.isArray(n)) { for (const v of n) freeNames(v, out, bound); return out; }
  switch (n.k) {
    case 'id': if (!bound.includes(n.name)) out.add(n.name); return out;
    case 'call': if (!bound.includes(n.name)) out.add(n.name + '()'); return freeNames(n.args, out, bound);
    case 'comp': case 'with': n.binds.forEach(b => freeNames(b.v, out, bound)); return freeNames(n.body, out, bound.concat(n.binds.map(b => b.name)));
    case 'loop': case 'integral': freeNames(n.lo, out, bound); freeNames(n.hi, out, bound); return freeNames(n.body, out, bound.concat(n.v));
    case 'deriv': freeNames(n.body, out, bound); if (!bound.includes(n.v)) out.add(n.v); return out;
  }
  for (const k in n) if (k !== 'k' && k !== 'name' && k !== 'op' && typeof n[k] === 'object') freeNames(n[k], out, bound);
  return out;
}

/* ---------- typed values ---------- */
const N = e => ({ t: 'n', e }), P = (x, y) => ({ t: 'p', x, y }), B = e => ({ t: 'b', e }), L = a => ({ t: 'l', a });
const TN = { n: 'a number', p: 'a point', b: 'a condition', l: 'a list', poly: 'a polygon', dist: 'a distribution', viz: 'a chart' };
function mapS(v, f) {
  switch (v.t) {
    case 'n': return N(f(v.e)); case 'b': return B(f(v.e)); case 'p': return P(f(v.x), f(v.y));
    case 'l': return L(v.a.map(w => mapS(w, f))); case 'poly': return { t: 'poly', a: v.a.map(w => mapS(w, f)) };
    case 'dist': return { ...v, p: v.p.map(f) }; default: return v;
  }
}
function lift(f, vals) { // broadcast over lists
  let n = Infinity;
  for (const v of vals) if (v && v.t === 'l') n = Math.min(n, v.a.length);
  if (n === Infinity) return f(...vals);
  const out = []; for (let i = 0; i < n; i++) out.push(f(...vals.map(v => v && v.t === 'l' ? v.a[i] : v)));
  return L(out);
}
const needN = (v, w) => v.t === 'n' ? v.e : fail(`${w || 'This'} needs a number, not ${TN[v.t]}.`);
const constN = (v, w) => { const e = needN(v, w); return e.k === 'num' ? e.v : fail(`${w} can’t depend on a graphing variable.`); };
const lerpErr = (o, a, b) => fail(`You can’t ${{ add: 'add', sub: 'subtract', mul: 'multiply', div: 'divide' }[o]} ${TN[a.t]} and ${TN[b.t]}.`);
function arith(o, a, b) {
  return lift((a, b) => {
    if (a.t === 'n' && b.t === 'n') return N(op(o, a.e, b.e));
    if (a.t === 'p' && b.t === 'p' && (o === 'add' || o === 'sub')) return P(op(o, a.x, b.x), op(o, a.y, b.y));
    if (a.t === 'p' && b.t === 'n' && (o === 'mul' || o === 'div')) return P(op(o, a.x, b.e), op(o, a.y, b.e));
    if (a.t === 'n' && b.t === 'p' && o === 'mul') return P(op(o, a.e, b.x), op(o, a.e, b.y));
    return lerpErr(o, a, b);
  }, [a, b]);
}
const CMPOP = { '<': 'lt', '>': 'gt', '<=': 'le', '>=': 'ge', '=': 'eq' };

function rng(seed) { let a = seed | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h | 0; };

const TRIG = new Set(['sin', 'cos', 'tan', 'sec', 'csc', 'cot']), ATRIG = new Set(['arcsin', 'arccos', 'arctan', 'arcsec', 'arccsc', 'arccot']);
const ALIAS = { sgn: 'sign', signum: 'sign', stddev: 'stdev', variance: 'var', choose: 'nCr' };
const STATS = new Set(['mean', 'median', 'total', 'min', 'max', 'stdev', 'stdevp', 'var', 'varp', 'mad']);

/* ---------- compiler: AST -> value ---------- */
class Compiler {
  constructor(o) { Object.assign(this, { degree: false, lookup: () => null, func: () => null, seed: 1 }, o); this.depth = 0; this.rand = rng(this.seed); }
  reseed(k) { this.rand = rng(hash(this.seed + ':' + k)); }
  c(n, sc) {
    spend();
    switch (n.k) {
      case 'num': return N(num(n.v));
      case 'paren': return this.c(n.a, sc);
      case 'id': return this.id(n.name, sc);
      case 'neg': return lift(v => v.t === 'n' ? N(op('neg', v.e)) : v.t === 'p' ? P(op('neg', v.x), op('neg', v.y)) : fail(`You can’t negate ${TN[v.t]}.`), [this.c(n.a, sc)]);
      case 'bin': return arith(n.op, this.c(n.a, sc), this.c(n.b, sc));
      case 'pow': {
        if (n.a.k === 'id' && n.a.name === 'e' && !(sc && 'e' in sc)) return lift(v => N(op('exp', needN(v, 'An exponent'))), [this.c(n.b, sc)]);
        return lift((a, b) => N(op('pow', needN(a, 'A power'), needN(b, 'An exponent'))), [this.c(n.a, sc), this.c(n.b, sc)]);
      }
      case 'point': return lift((a, b) => P(needN(a, 'A coordinate'), needN(b, 'A coordinate')), [this.c(n.a, sc), this.c(n.b, sc)]);
      case 'list': { const a = n.a.map(v => this.c(v, sc)); for (const v of a) if (v.t === 'l') fail('A list can’t contain another list. Use join().'); if (a.some(v => v.t !== a[0].t)) fail('Everything in a list must be the same kind of thing.'); return L(a); }
      case 'range': return this.range(n, sc);
      case 'index': return this.index(n, sc);
      case 'member': return lift(v => v.t === 'p' ? N(v[n.m]) : fail(`.${n.m} works on points, not ${TN[v.t]}.`), [this.c(n.a, sc)]);
      case 'cmp': return this.cmp(n, sc);
      case 'pw': return this.piece(n.br, 0, n.other, sc);
      case 'with': { const s = Object.create(sc || null); for (const b of n.binds) s[b.name] = this.c(b.v, s); return this.c(n.body, s); }
      case 'comp': return this.comp(n, sc);
      case 'loop': return this.loop(n, sc);
      case 'integral': {
        const s = newSlot(), sc2 = Object.create(sc || null); sc2[n.v] = N(V(s));
        return lift((lo, hi, b) => N(loop('int', s, needN(lo, 'An integral'), needN(hi, 'An integral'), needN(b, 'An integral'))), [this.c(n.lo, sc), this.c(n.hi, sc), this.c(n.body, sc2)]);
      }
      case 'deriv': {
        const at = this.id(n.v, sc), s = newSlot(), sc2 = Object.create(sc || null); sc2[n.v] = N(V(s));
        const b = this.c(n.body, sc2);
        return lift((b, at) => mapS(b, e => letIn(s, needN(at, 'A derivative'), diff(e, s))), [b, at]);
      }
      case 'call': return this.call(n, sc);
      case 'fn': return this.fn(n, sc);
    }
    fail('I can’t work this out.');
  }
  id(name, sc) {
    if (sc && name in sc) return sc[name];
    switch (name) {
      case 'x': return N(V(X)); case 'y': return N(V(Y)); case 'theta': return N(V(TH));
      case 'pi': return N(num(Math.PI)); case 'e': return N(num(Math.E));
    }
    const v = this.lookup(name);
    if (v) return v;
    if (name === 'tau') return N(num(2 * Math.PI));
    if (name === 't') return N(V(T));
    if (this.func(name)) fail(`${pretty(name)} is a function. Give it an input, like ${pretty(name)}(x).`);
    throw new MathError(`${pretty(name)} isn’t defined yet.`, [name]);
  }
  range(n, sc, len) {
    if (n.a.length > 2) { // [1,2,3,...,10]
      const h = n.a.map(v => constN(this.c(v, sc), 'A range')), d = h[1] - h[0];
      for (let i = 1; i < h.length; i++) if (Math.abs(h[i] - h[i - 1] - d) > 1e-9 * Math.max(1, Math.abs(d))) fail('The start of this range doesn’t go up in equal steps.');
    }
    const lo = constN(this.c(n.a[0], sc), 'A range'), hi = n.hi ? constN(this.c(n.hi, sc), 'A range') : len !== undefined ? len : fail('This range needs an end value.');
    const st = n.a.length > 1 ? constN(this.c(n.a[1], sc), 'A range') - lo : hi >= lo ? 1 : (len !== undefined ? 1 : -1);
    if (![lo, hi, st].every(Number.isFinite) || !st) fail('This range never ends.');
    const c = Math.floor((hi - lo) / st + 1e-9) + 1;
    if (c > 10000) fail('Lists can hold up to 10,000 items.');
    const a = []; for (let i = 0; i < c; i++) a.push(N(num(+(lo + i * st).toPrecision(15))));
    return L(a);
  }
  index(n, sc) {
    const l = this.c(n.a, sc); if (l.t !== 'l' && ['range', 'list', 'comp'].includes(n.i.k)) return arith('mul', l, this.c(n.i, sc)); // 2[1...3] is a product
    if (l.t !== 'l') fail(`Square brackets pick from a list, not from ${TN[l.t]}.`);
    const i = n.i.k === 'range' ? this.range(n.i, sc, l.a.length) : this.c(n.i, sc);
    const undef = l.a[0] && l.a[0].t === 'p' ? P(NAN, NAN) : N(NAN);
    const pick = v => {
      const e = needN(v, 'A list position');
      if (e.k === 'num') return l.a[Math.floor(e.v) - 1] || undef;
      return undef.t === 'p' ? P(opA('pick', [e, ...l.a.map(p => p.x)]), opA('pick', [e, ...l.a.map(p => p.y)])) : N(opA('pick', [e, ...l.a.map(p => needN(p))]));
    };
    if (i.t === 'b') fail('Compare the list itself, like L[L>2].');
    if (i.t === 'l' && i.a[0] && i.a[0].t === 'b') return L(l.a.filter((v, j) => { const b = i.a[j]; if (!b) return false; if (b.e.k !== 'num') fail('A list filter can’t depend on a graphing variable.'); return b.e.v; }));
    return i.t === 'l' ? L(i.a.map(pick)) : pick(i);
  }
  cmp(n, sc) {
    const v = n.parts.map(p => this.c(p, sc)); let r = null;
    n.ops.forEach((o, i) => { const c = lift((a, b) => B(op(CMPOP[o], needN(a, 'A comparison'), needN(b, 'A comparison'))), [v[i], v[i + 1]]); r = r ? lift((a, b) => B(op('and', a.e, b.e)), [r, c]) : c; });
    return r;
  }
  piece(br, i, other, sc) {
    if (i === br.length) return other ? this.c(other, sc) : null;
    const c = this.c(br[i][0], sc);
    if (c.t === 'b' && c.e.k === 'num') return c.e.v ? this.c(br[i][1], sc) : this.piece(br, i + 1, other, sc) || N(NAN);
    const v = this.c(br[i][1], sc), r = this.piece(br, i + 1, other, sc);
    return lift((c, v, r) => {
      if (r && r.t !== v.t) { if (r.t === 'n' && r.e.k === 'num' && r.e.v !== r.e.v) r = null; else fail('Every piece must give the same kind of thing.'); }
      if (v.t === 'n') return N(pw([c.e, v.e, r ? r.e : NAN]));
      if (v.t === 'p') return P(pw([c.e, v.x, r ? r.x : NAN]), pw([c.e, v.y, r ? r.y : NAN]));
      return fail(`A piece can’t be ${TN[v.t]}.`);
    }, [c, v, r]);
  }
  comp(n, sc) {
    const out = [], go = (i, s) => {
      if (i < 0) { const v = this.c(n.body, s); if (v.t === 'l') fail('A list can’t contain another list.'); out.push(v); if (out.length > 10000) fail('Lists can hold up to 10,000 items.'); return; }
      const l = this.c(n.binds[i].v, sc); if (l.t !== 'l') fail(`${pretty(n.binds[i].name)} needs a list, like [1...5].`);
      for (const v of l.a) { const s2 = Object.create(s || null); s2[n.binds[i].name] = v; go(i - 1, s2); }
    };
    go(n.binds.length - 1, sc); return L(out);
  }
  loop(n, sc) {
    const lo = needN(this.c(n.lo, sc), 'The start value'), hi = needN(this.c(n.hi, sc), 'The end value');
    const s = newSlot(), sc2 = Object.create(sc || null); sc2[n.v] = N(V(s));
    let b;
    try { b = this.c(n.body, sc2); } catch (e) {
      if (!(e instanceof MathError) || e.undef || lo.k !== 'num' || hi.k !== 'num' || hi.v - lo.v > 1000) throw e;
      let r = null; // unroll with a constant index
      for (let i = Math.round(lo.v); i <= hi.v + 1e-9; i++) { const s3 = Object.create(sc || null); s3[n.v] = N(num(i)); const v = this.c(n.body, s3); r = r ? arith(n.op === 'sum' ? 'add' : 'mul', r, v) : v; }
      return r || N(n.op === 'sum' ? ZERO : ONE);
    }
    return lift(b => { if (b.t !== 'n' && !(b.t === 'p' && n.op === 'sum')) fail(`You can’t add up ${TN[b.t]}.`); return mapS(b, e => loop(n.op, s, lo, hi, e)); }, [b]);
  }
  bind(v, lets) { return mapS(v, e => { if (e.k === 'num' || e.k === 'var') return e; const s = newSlot(); lets.push([s, e]); return V(s); }); }
  apply(f, args, pr) {
    if (args.length !== f.params.length) fail(`${pretty(f.name)} takes ${f.params.length} input${f.params.length > 1 ? 's' : ''}, not ${args.length}.`);
    if (++this.depth > 400) { this.depth = 0; fail(`${pretty(f.name)} keeps calling itself. Add a stopping case.`); }
    try {
      const sc = Object.create(null);
      if (pr) {
        if (args.length !== 1) fail('Prime notation works on functions with one input.');
        const s = newSlot(); sc[f.params[0]] = N(V(s)); const b = this.c(f.body, sc);
        return lift((b, at) => mapS(b, e => { for (let i = 0; i < pr; i++) e = diff(e, s); return letIn(s, needN(at, 'A derivative'), e); }), [b, args[0]]);
      }
      const lets = []; f.params.forEach((p, i) => { sc[p] = this.bind(args[i], lets); });
      const r = this.c(f.body, sc);
      return lets.length ? mapS(r, e => { for (let i = lets.length - 1; i >= 0; i--) e = letIn(lets[i][0], lets[i][1], e); return e; }) : r;
    } finally { this.depth--; }
  }
  call(n, sc) {
    const f = this.func(n.name); if (!f) throw new MathError(`Define the function ${pretty(n.name)} first, like ${pretty(n.name)}(x)=x+1.`);
    return this.apply(f, n.args.map(a => this.c(a, sc)), n.pr);
  }
  /* built-in functions */
  fn(n, sc) {
    let name = ALIAS[n.name] || n.name; const a = n.args.map(v => this.c(v, sc)), k = a.length;
    const ar = (lo, hi = lo) => { if (k < lo || k > hi) fail(`${name} takes ${lo === hi ? lo : lo + ' or ' + hi} input${hi > 1 ? 's' : ''}.`); };
    const one = (o, f) => { ar(1); return lift(v => N((f || (e => op(o, e)))(needN(v, name))), a); };
    const D = this.degree ? num(Math.PI / 180) : null;
    const flat = () => { const r = k === 1 && a[0].t === 'l' ? a[0].a : a.flatMap(v => v.t === 'l' ? v.a : [v]); return r.map(v => needN(v, name)); };
    const list = i => a[i] && a[i].t === 'l' ? a[i].a : fail(`${name} needs a list, like [1,2,3].`);
    if (n.dot && a[0].t === 'dist') return this.distFn(name, a);
    if (TRIG.has(name)) return one(name, e => op(name, D ? op('mul', e, D) : e));
    if (name === 'arctan' && k === 2) return lift((y, x) => N(D ? op('div', op('atan2', needN(y), needN(x)), D) : op('atan2', needN(y), needN(x))), a);
    if (ATRIG.has(name)) return one(name, e => D ? op('div', op(name, e), D) : op(name, e));
    if (/^(arc)?(sin|cos|tan|sec|csc|cot)h$/.test(name) || ['exp', 'ln', 'sign', 'floor', 'ceil', 'factorial', 'gamma', 'erf', 'sqrt'].includes(name)) return one(name);
    if (STATS.has(name)) {
      if (k === 1 && a[0].t === 'l' && a[0].a[0] && a[0].a[0].t === 'p' && (name === 'mean' || name === 'total')) return P(opA(name, a[0].a.map(p => p.x)), opA(name, a[0].a.map(p => p.y)));
      if (!k) fail(`${name} needs a list, like [1,2,3].`);
      const f = flat(); if ((name === 'min' || name === 'max') && f.length === 2) return N(op(name + '2', ...f)); return N(opA(name, f));
    }
    switch (name) {
      case 'cbrt': return one('', e => op('root', e, num(3)));
      case 'abs': return lift(v => v.t === 'p' ? N(op('sqrt', op('add', sqr(v.x), sqr(v.y)))) : N(op('abs', needN(v, 'abs'))), a);
      case 'nthroot': ar(1, 2); return lift((x, m) => N(op('root', needN(x, name), m ? needN(m, name) : num(2))), a);
      case 'log': ar(1, 2); return lift((x, b) => N(b ? op('logb', needN(x, name), needN(b, name)) : op('log10', needN(x, name))), a);
      case 'round': ar(1, 2); return lift((x, m) => N(op('round', needN(x, name), m ? needN(m, name) : ZERO)), a);
      case 'mod': case 'nCr': case 'nPr': ar(2); return lift((x, y) => N(op(name, needN(x, name), needN(y, name))), a);
      case 'gcd': case 'lcm': { if (k === 2 && (a[0].t === 'l') !== (a[1].t === 'l') || (k === 2 && a[0].t === 'n')) return lift((x, y) => N(op(name, needN(x), needN(y))), a); const f = flat(); return N(f.reduce((p, q) => op(name, p, q))); }
      case 'length': case 'count': ar(1); return N(num(list(0).length));
      case 'cov': case 'covp': case 'corr': case 'spearman': { ar(2); const p = list(0), q = list(1), m = Math.min(p.length, q.length); return N(opA(name, [...p.slice(0, m), ...q.slice(0, m)].map(v => needN(v, name)))); }
      case 'quantile': case 'quartile': { ar(2); const l = list(0).map(v => needN(v, name)); return lift(q => N(opA(name, [needN(q, name), ...l])), [a[1]]); }
      case 'join': { const r = a.flatMap(v => v.t === 'l' ? v.a : [v]); if (r.some(v => v.t !== r[0].t)) fail('Everything in a list must be the same kind of thing.'); return L(r); }
      case 'sort': {
        ar(1, 2); const l = list(0), key = k > 1 ? list(1).map(v => constN(v, 'sort')) : null;
        if (!key && l.some(v => needN(v, 'sort').k !== 'num')) return L(l.map((_, i) => N(opA('nth', [num(i), ...l.map(v => v.e)]))));
        const ks = key || l.map(v => v.e.v); return L(l.map((v, i) => i).filter(i => i < ks.length).sort((i, j) => ks[i] - ks[j]).map(i => l[i]));
      }
      case 'unique': { ar(1); const seen = new Set(); return L(list(0).filter(v => { const q = v.t === 'p' ? constN(N(v.x), name) + ',' + constN(N(v.y), name) : constN(v, name); return !seen.has(q) && seen.add(q); })); }
      case 'repeat': { ar(2); const c = Math.round(constN(a[1], name)), l = a[0].t === 'l' ? a[0].a : [a[0]]; if (c * l.length > 10000) fail('Lists can hold up to 10,000 items.'); return L(Array.from({ length: Math.max(0, c) }, () => l).flat()); }
      case 'shuffle': { ar(1, 2); const r = k > 1 ? rng(hash(constN(a[1], name))) : this.rand, l = list(0).slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return L(l); }
      case 'random': return this.random(a);
      case 'distance': ar(2); return lift((p, q) => p.t === 'p' && q.t === 'p' ? N(op('sqrt', op('add', sqr(op('sub', p.x, q.x)), sqr(op('sub', p.y, q.y))))) : fail('distance needs two points.'), a);
      case 'midpoint': ar(2); return lift((p, q) => p.t === 'p' && q.t === 'p' ? P(op('div', op('add', p.x, q.x), num(2)), op('div', op('add', p.y, q.y), num(2))) : fail('midpoint needs two points.'), a);
      case 'polygon': { const f = a.flatMap(v => v.t === 'l' ? v.a : [v]); if (f.some(v => v.t !== 'p')) fail('polygon needs points, like polygon((0,0),(1,0),(0,1)).'); return { t: 'poly', a: f }; }
      case 'histogram': case 'dotplot': case 'boxplot': { ar(1, 2); return { t: 'viz', kind: name, data: list(0).map(v => constN(v, name)).filter(Number.isFinite), w: k > 1 ? constN(a[1], name) : 1 }; }
      case 'pdf': case 'cdf': case 'inversecdf': fail(`Use ${name} after a distribution, like normaldist(0,1).${name}(1).`);
    }
    if (DIST[name]) {
      const d = DIST[name]; if (k > d.n.length) fail(`${name} takes up to ${d.n.length} input${d.n.length > 1 ? 's' : ''}.`);
      const p = d.n.map((v, i) => a[i] ? needN(a[i], name) : v === null ? fail(`${name} needs its first input.`) : num(v));
      return { t: 'dist', name, p };
    }
    fail(`I don’t know the function ${name}.`);
  }
  distFn(name, a) {
    const d = a[0], f = (o, x) => opA(d.name + '.' + o, [x, ...d.p]);
    if (name === 'pdf' || name === 'inversecdf') { if (a.length !== 2) fail(`${name} takes one input.`); return lift(x => N(f(name, needN(x, name))), [a[1]]); }
    if (name === 'cdf') { if (a.length === 2) return lift(x => N(f('cdf', needN(x, name))), [a[1]]); if (a.length === 3) return lift((l, h) => N(op('sub', f('cdf', needN(h)), f('cdf', DIST[d.name].disc ? op('sub', op('ceil', needN(l)), ONE) : needN(l)))), [a[1], a[2]]); fail('cdf takes one or two inputs.'); }
    if (name === 'random') return this.random([d, ...a.slice(1)]);
    if (name === 'mean' || name === 'median') return N(d.name === 'normaldist' ? d.p[0] : f('inversecdf', num(0.5)));
    fail(`${name} doesn’t work on a distribution.`);
  }
  random(a) {
    const src = a[0] && (a[0].t === 'l' || a[0].t === 'dist') ? a.shift() : null;
    const n = a[0] ? Math.round(constN(a[0], 'random')) : null, r = a[1] ? rng(hash(constN(a[1], 'random'))) : this.rand;
    if (n > 10000) fail('Lists can hold up to 10,000 items.');
    const g = () => !src ? N(num(r())) : src.t === 'l' ? (src.a.length ? src.a[Math.floor(r() * src.a.length)] : N(NAN)) : N(opA(src.name + '.inversecdf', [num(r()), ...src.p]));
    return n === null ? g() : L(Array.from({ length: Math.max(0, n) }, g));
  }
}
function pretty(n) { const [a, b] = n.split('_'); const g = { theta: 'θ', pi: 'π', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', lambda: 'λ', mu: 'μ', sigma: 'σ', phi: 'φ', omega: 'ω', tau: 'τ', rho: 'ρ', epsilon: 'ε' }[a] || a; return b ? g + '_' + b : g; }

/* ---------- regression ---------- */
function solveLinear(A, b) { // Gaussian elimination, partial pivoting
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (!(Math.abs(M[p][c]) > 1e-300)) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) { const f = M[r][c] / M[c][c]; if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  const x = new Array(n);
  for (let r = n - 1; r >= 0; r--) { let s = M[r][n]; for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k]; x[r] = s / M[r][r]; }
  return x.every(Number.isFinite) ? x : null;
}
function lsqQR(J, r) { // Householder least squares with column scaling
  const m = J.length, n = J[0].length, A = J.map(v => v.slice()), b = r.slice();
  const sc = Array.from({ length: n }, (_, j) => Math.hypot(...A.map(v => v[j])) || 1);
  for (const v of A) for (let j = 0; j < n; j++) v[j] /= sc[j];
  for (let k = 0; k < n; k++) {
    let nr = 0; for (let i = k; i < m; i++) nr = Math.hypot(nr, A[i][k]);
    if (nr < 1e-13) return null;
    if (A[k][k] > 0) nr = -nr;
    for (let i = k; i < m; i++) A[i][k] /= -nr; A[k][k] += 1;
    for (let j = k + 1; j <= n; j++) { let s = 0; for (let i = k; i < m; i++) s += A[i][k] * (j < n ? A[i][j] : b[i]); s = -s / A[k][k]; for (let i = k; i < m; i++) if (j < n) A[i][j] += s * A[i][k]; else b[i] += s * A[i][k]; }
    sc[k] = [sc[k], nr];
  }
  const x = new Array(n);
  for (let k = n - 1; k >= 0; k--) { let s = b[k]; for (let j = k + 1; j < n; j++) s -= A[k][j] * x[j]; x[k] = s / sc[k][1]; }
  return x.map((v, k) => v / sc[k][0]);
}
function regress(yv, fv, names, slots) {
  const pairs = yv.map((y, i) => [y, fv[i]]).filter(([y, f]) => !(y.k === 'num' && y.v !== y.v) && !(f.k === 'num' && f.v !== f.v));
  const m = pairs.length, n = names.length;
  if (!m) fail('There’s no data to fit yet.');
  const res = pairs.map(([y, f]) => op('sub', y, f)), R = res.map(fn), D = res.map(r => slots.map(s => diff(r, s))), J = D.map(r => r.map(fn));
  const linear = D.every(r => r.every(d => !slots.some(s => d.fv.includes(s))));
  const set = p => p.forEach((v, i) => { S[slots[i]] = v; });
  const err = p => { set(p); let s = 0; for (const f of R) { const v = f(); s += v * v; } return s === s ? s : Infinity; };
  let best = null, be = Infinity;
  if (n) {
    if (m < n) fail(`This fit needs at least ${n} data points.`);
    const step = p => { set(p); return [J.map(r => r.map(f => f())), R.map(f => -f())]; };
    if (linear) {
      let p = names.map(() => 0);
      for (let it = 0; it < 3; it++) { const [j, r] = step(p); const d = lsqQR(j, r); if (!d) fail('The data doesn’t pin down one best fit.'); p = p.map((v, i) => v + d[i]); }
      best = p; be = err(p);
    } else {
      const r = rng(12345), starts = [names.map(() => 1)];
      for (const q of [0.1, -1, 5, 0.01]) starts.push(names.map(() => q));
      for (let i = 0; i < 60; i++) starts.push(names.map(() => (r() < 0.5 ? -1 : 1) * 10 ** (r() * 4 - 2)));
      for (const s0 of starts) {
        let p = s0, e = err(p), lam = 1e-2; if (!Number.isFinite(e)) continue;
        for (let it = 0; it < 150; it++) {
          const [j, rr] = step(p); if (j.some(q => q.some(v => !Number.isFinite(v)))) break;
          const A = p.map((_, a) => p.map((_, b) => { let s = 0; for (const q of j) s += q[a] * q[b]; return s; })), g = p.map((_, a) => { let s = 0; j.forEach((q, i) => { s += q[a] * rr[i]; }); return s; });
          let ok = false, gain = 0;
          for (let t = 0; t < 12; t++) {
            const M = A.map((q, a) => q.map((v, b) => a === b ? v * (1 + lam) + 1e-14 : v)), d = solveLinear(M, g);
            const q = d && p.map((v, i) => v + d[i]), e2 = q ? err(q) : Infinity;
            if (e2 < e) { gain = (e - e2) / (e || 1); p = q; e = e2; lam = Math.max(lam / 8, 1e-14); ok = true; break; }
            lam *= 6;
          }
          if (!ok || gain < 1e-14) break;
        }
        if (e < be * (1 - 1e-9)) { be = e; best = p; }
        if (be < 1e-18 * m) break;
      }
      if (!best) fail('No good fit found. Try a different model.');
      const [j, rr] = step(best), d = lsqQR(j, rr); if (d) { const q = best.map((v, i) => v + d[i]); const e = err(q); if (e <= be) { be = e; best = q; } }
    }
  } else { best = []; be = err([]); }
  set(best);
  const yc = pairs.map(([y]) => fn(y)()), ym = mean(yc), ss = sum(yc.map(v => (v - ym) ** 2));
  const residuals = yv.map((y, i) => fn(op('sub', y, fv[i]))());
  return { params: Object.fromEntries(names.map((k, i) => [k, best[i]])), r2: ss > 0 ? 1 - be / ss : NaN, rmse: Math.sqrt(be / m), linear, residuals, n: m };
}

/* ---------- worksheet ---------- */
const RESERVED = new Set(['x', 'y', 'theta', 'pi', 'e']);
function defHead(k) {
  let i = 0; const id = () => { if (!k[i] || k[i].t !== 'id') return null; let n = k[i++].v; if (k[i] && k[i].t === '_') { const p = new Parser(k.slice(i + 1)); try { n += '_' + p.sub(); } catch (e) { return null; } i += 1 + p.i; } return n; };
  const name = id(); if (!name || RESERVED.has(name)) return null;
  if (k[i] && k[i].t === '=') return { name, at: i + 1 };
  if (k[i] && k[i].t === '(') { i++; const params = []; do { const p = id(); if (!p || p === 'pi' || p === 'e') return null; params.push(p); } while (k[i] && k[i].t === ',' && ++i); if (k[i] && k[i].t === ')' && k[i + 1] && k[i + 1].t === '=') return { name, params, at: i + 2 }; }
  return null;
}

/* items: {id, type:'expression', latex} | {id, type:'table', columns:[{latex, values}]} */
function analyze(items, opt) {
  opt = opt || {}; budget = 0;
  const out = {}, defs = new Map(), fns = new Map(), recs = [], given = new Map();
  const dup = new Set();
  const claim = (name, r) => { if (defs.has(name) || fns.has(name)) dup.add(name); };
  for (const it of items) {
    const res = out[it.id] = { plots: [] };
    if (it.type === 'table') { recs.push({ it, res, table: true }); continue; }
    if (it.type !== 'expression' || !it.latex || !it.latex.replace(/\\ |\s/g, '')) continue;
    try {
      const k = tokenize(it.latex); if (!k.length) continue;
      const r = { it, res, k }, h = defHead(k), rest = h && k.slice(h.at);
      if (h && !rest.some(t => ['=', '~', '<', '>', '<=', '>='].includes(t.t) && !inside(rest, t)) && !(h.name === 'r' && !h.params && rest.some(t => t.v === 'theta')) && rest.length) {
        r.def = h; claim(h.name); (h.params ? fns : defs).set(h.name, r);
      } else if (h && h.params && !rest.length) fail('This expression isn’t finished yet.');
      recs.push(r);
    } catch (e) { report(res, e); }
  }
  // tables define their header names
  for (const r of recs) if (r.table) r.it.columns.forEach((c, j) => {
    c.data = false; const src = (c.latex || '').trim(); if (!src) return;
    let k; try { k = tokenize(src); } catch (e) { return; }
    const p = new Parser(k); let n = null; try { n = p.ident(); } catch (e) { /* unfinished */ }
    if (n && p.at('end') && !RESERVED.has(n) && (j === 0 || !defs.has(n) && !fns.has(n))) { c.data = true; c.name = n; claim(n); defs.set(n, { table: r, col: c }); }
    else if (n && p.at('end') && (n === 'x' || n === 'y')) { c.data = true; c.name = n; }
  });
  const isFn = n => fns.has(n);
  for (const r of recs) if (r.k) try {
    if (r.def) { const p = new Parser(r.k.slice(r.def.at), isFn); r.st = p.statement(); r.body = r.st.parts[0]; }
    else { const p = new Parser(r.k, isFn); p.plain = r.it.plain; r.st = p.statement(); }
    if (r.st.ops.includes('~')) { if (r.st.ops.length > 1) fail('Use one ~ per fit.'); r.reg = true; }
  } catch (e) { report(r.res, e); r.bad = e; }

  const memo = new Map(), busy = new Set();
  const cmp = new Compiler({ degree: !!opt.degree, seed: opt.seed || 1,
    func: n => { const r = fns.get(n); if (!r) return null; if (dup.has(n)) fail(`${pretty(n)} is defined more than once.`); if (r.bad) fail(`Fix the definition of ${pretty(n)} first.`); return { name: n, params: r.def.params, body: r.body }; },
    lookup: n => {
      if (memo.has(n)) return memo.get(n);
      const r = defs.get(n);
      if (!r) { // a parameter found by a regression?
        for (const q of recs) if (q.reg && !q.done && !q.busy && q.unk && q.unk.includes(n)) { fit(q); if (given.has(n)) return given.get(n); }
        return given.get(n) || null;
      }
      if (dup.has(n)) fail(`${pretty(n)} is defined more than once.`);
      if (busy.has(n)) fail(`${pretty(n)} is defined in terms of itself.`);
      busy.add(n); const keep = cmp.rand;
      try {
        let v;
        if (r.table) v = L(cells(r.col));
        else { if (r.bad) fail(`Fix the definition of ${pretty(n)} first.`); cmp.reseed(r.it.id); v = cmp.c(r.body, null); }
        memo.set(n, v); return v;
      } finally { busy.delete(n); cmp.rand = keep; }
    } });
  const cells = c => { let n = c.values.length; while (n && !String(c.values[n - 1] || '').trim()) n--; return c.values.slice(0, n).map(s => { try { if (!String(s || '').trim()) return N(NAN); const p = new Parser(tokenize(String(s)), isFn); p.plain = true; const v = cmp.c(p.statement().parts[0], null); return v.t === 'n' && !v.e.fv.length ? v : N(NAN); } catch (e) { return N(NAN); } }); };
  const known = n => defs.has(n) || fns.has(n) || RESERVED.has(n) || n === 'tau';
  for (const q of recs) if (q.reg && !q.bad) q.unk = [...freeNames(q.st.parts, new Set(), [])].filter(n => !n.endsWith('()') && !known(n));
  function fit(q) {
    if (q.done || q.busy) return; q.busy = true;
    try {
      const sc = Object.create(null), names = q.unk.filter(n => !given.has(n)), slots = names.map(() => newSlot());
      names.forEach((n, i) => { sc[n] = N(V(slots[i])); });
      let a = cmp.c(q.st.parts[0], sc), b = cmp.c(q.st.parts[1], sc);
      if (a.t !== 'l' && b.t !== 'l') fail('A fit needs lists of data, such as y_1 ~ mx_1+b.');
      const pr = lift((a, b) => P(needN(a, 'A fit'), needN(b, 'A fit')), [a, b]);
      if (pr.a.some(p => [p.x, p.y].some(e => e.fv.some(s => s <= TH)))) fail('Use data lists such as x_1 here instead of x and y.');
      const f = regress(pr.a.map(p => p.x), pr.a.map(p => p.y), names, slots);
      q.res.fit = f; for (const n in f.params) given.set(n, N(num(f.params[n])));
      if (q.st.parts[0].k === 'id') { // draw the fitted curve when the model uses a single data list
        const ls = [...freeNames(q.st.parts[1], new Set(), [])].filter(n => { if (n.endsWith('()') || !defs.has(n)) return false; const v = cmp.lookup(n); return v && v.t === 'l'; });
        if (ls.length === 1) try { const c = Object.create(null); c[ls[0]] = N(V(X)); const v = cmp.c(q.st.parts[1], c); if (v.t === 'n' && v.e.fv.every(k => k === X)) q.res.plots.push(explicit('y', v.e, '=')); } catch (e) { if (!(e instanceof MathError)) throw e; }
      }
    } catch (e) { report(q.res, e, q); }
    q.busy = false; q.done = true;
  }
  for (const q of recs) if (q.reg && !q.bad) fit(q);

  for (const r of recs) {
    if (r.table) { doTable(r); continue; }
    if (r.bad || r.reg) continue;
    try { cmp.reseed(r.it.id); if (r.def) doDef(r); else doStatement(r); } catch (e) { report(r.res, e, r); }
  }
  function report(res, e, r) {
    if (e instanceof RangeError) e = new MathError('This expression is too deeply nested.');
    if (!(e instanceof MathError)) throw e;
    res.plots = []; res.error = e.message; res.empty = !e.message;
    if (e.undef) {
      const all = new Set(e.undef);
      if (r && r.st) for (const n of freeNames(r.st.parts, new Set(), (r.def && r.def.params) || [])) if (!n.endsWith('()') && !known(n) && n !== 't' && !given.has(n)) all.add(n);
      res.undef = [...all]; res.error = res.undef.length > 1 ? `${res.undef.map(pretty).join(', ')} aren’t defined yet.` : res.error;
    }
  }
  function doTable(r) {
    const cols = r.it.columns, sc = Object.create(null); r.res.cols = [];
    cols.forEach((c, j) => {
      const o = { plots: [] }; r.res.cols.push(o);
      try {
        let v;
        if (c.data) { if (c.name && !RESERVED.has(c.name)) cmp.lookup(c.name); v = L(cells(c)); }
        else if (!(c.latex || '').trim()) { if (c.values.some(s => String(s || '').trim())) v = L(cells(c)); else return; }
        else { v = cmp.c(new Parser(tokenize(c.latex), isFn).statement().parts[0], sc); if (v.t !== 'l') v = L((r.res.cols[0].vals || []).map(() => v)); o.computed = true; }
        if (j === 0 && c.name) sc[c.name] = v;
        o.vals = v.a.map(q => q.t === 'n' && q.e.k === 'num' ? q.e.v : NaN);
        if (j) { const x = r.res.cols[0].vals || []; const pts = []; o.vals.forEach((y, i) => { if (Number.isFinite(x[i]) && Number.isFinite(y)) pts.push([x[i], y, i]); }); if (pts.length) o.plots.push({ kind: 'points', pts }); }
      } catch (e) { report(o, e); }
    });
  }
  function doDef(r) {
    const { name, params } = r.def, res = r.res;
    if (name === 'e' || name === 'pi') fail(`${pretty(name)} is a built-in constant.`);
    if (dup.has(name)) fail(`${pretty(name)} is defined more than once.`);
    if (params) {
      if (new Set(params).size < params.length) fail('Each input needs its own name.');
      res.fn = name;
      const sc = Object.create(null); params.forEach((p, i) => { sc[p] = N(V(params.length === 1 ? (p === 'y' ? Y : p === 'theta' ? TH : X) : i === 0 ? X : i === 1 ? Y : newSlot())); });
      let v; try { v = cmp.c(r.body, sc); } catch (e) { if (/keeps calling itself|too large/.test(e.message)) return; throw e; }
      if (params.length === 1) {
        const p = params[0];
        const add = v => {
          if (v.t === 'l') return v.a.forEach(add);
          if (v.t === 'n') { const s = p === 'y' ? Y : p === 'theta' ? TH : X; if (s !== TH && v.e.fv.every(q => q === s)) res.plots.push(explicit(s === Y ? 'x' : 'y', v.e, '=')); }
          if (v.t === 'p' && v.x.fv.concat(v.y.fv).every(q => q === X)) { const w = mapS(v, e => letIn(X, V(T), e)); res.plots.push(param(w)); res.param = p; }
        }; add(v);
      }
      return;
    }
    const v = cmp.lookup(name); res.name = name; showValue(v, res);
    const b = r.body, lit = b.k === 'num' ? b.v : b.k === 'neg' && b.a.k === 'num' ? -b.a.v : null;
    if (lit !== null && Number.isFinite(lit)) res.slider = { name, value: lit };
    else graphValue(v, res, r, true);
    const dg = b.k === 'point' ? dragInfo(b) : null; if (dg) res.drag = dg;
  }
  function showValue(v, res) {
    if (v.t === 'l') { const f = v.a.map(q => q.t === 'n' && q.e.k === 'num' ? q.e.v : q.t === 'p' && q.x.k === 'num' && q.y.k === 'num' ? [q.x.v, q.y.v] : null); if (f.every(q => q !== null)) res.value = { list: f }; }
    else if (v.t === 'n' && v.e.k === 'num') res.value = { num: v.e.v };
    else if (v.t === 'p' && v.x.k === 'num' && v.y.k === 'num') res.value = { pt: [v.x.v, v.y.v] };
    else if (v.t === 'b' && v.e.k === 'num') res.value = { bool: !!v.e.v };
  }
  function graphValue(v, res, r, quiet) {
    const pts = [];
    const add = v => {
      switch (v.t) {
        case 'l': v.a.forEach(add); return;
        case 'n': {
          const f = v.e.fv; if (!f.length) return;
          if (f.every(s => s === X)) res.plots.push(explicit('y', v.e, '='));
          else if (!quiet) fail(f.includes(Y) ? 'To graph this, make it an equation, like … = 0.' : f.includes(TH) ? 'To graph this, write r = … .' : 'To graph this, use x, or make a point like (t, …).');
          return;
        }
        case 'p': {
          const f = uni(v.x.fv, v.y.fv);
          if (!f.length) pts.push([v.x.v, v.y.v]);
          else if (f.every(s => s === T)) { res.plots.push(param(v)); res.param = 't'; }
          else fail('Point coordinates can use t, but not x or y.');
          return;
        }
        case 'poly': { const p = v.a.map(q => [q.x, q.y].map(e => e.k === 'num' ? e.v : fail('Polygon corners can’t depend on a graphing variable.'))); res.plots.push({ kind: 'polygon', pts: p }); return; }
        case 'dist': { const d = DIST[v.name]; if (v.p.some(e => e.k !== 'num')) fail('A graphed distribution needs fixed inputs.'); const p = v.p.map(e => e.v); if (!d.ok(...p)) fail('Those inputs don’t make a valid distribution.');
          if (d.disc) { const a = d.lo(...p), b = Math.min(d.hi(...p), a + 5000), bars = []; for (let i = a; i <= b; i++) { const h = d.pdf(i, ...p); if (h > 1e-12) bars.push([i - 0.5, i + 0.5, h]); } res.plots.push({ kind: 'bars', bars }); }
          else res.plots.push(explicit('y', opA(v.name + '.pdf', [V(X), ...v.p]), '=')); return; }
        case 'viz': res.plots.push(chart(v)); return;
        case 'b': fail('To graph a condition, use x or y in it.');
      }
    };
    add(v);
    if (pts.length) res.plots.push({ kind: 'points', pts });
  }
  function chart(v) {
    const d = asc(v.data); if (!d.length) fail('There’s no data to chart yet.');
    if (v.kind === 'boxplot') return { kind: 'box', q: [0, 1, 2, 3, 4].map(q => quart(d, q)) };
    if (!(v.w > 0)) fail('The bin width must be more than 0.');
    if (v.kind === 'dotplot') { const m = new Map(), pts = []; for (const x of d) { const b = Math.round(x / v.w) * v.w, c = (m.get(b) || 0) + 1; m.set(b, c); pts.push([b, c]); } return { kind: 'points', pts }; }
    const m = new Map(); for (const x of d) { const b = Math.floor(x / v.w + 1e-9); m.set(b, (m.get(b) || 0) + 1); }
    return { kind: 'bars', bars: [...m].map(([b, c]) => [b * v.w, (b + 1) * v.w, c]) };
  }
  function dragInfo(b) { // which coordinates of a literal/slider point can be dragged
    const one = n => { if (n.k === 'num') return { lit: true }; if (n.k === 'neg' && n.a.k === 'num') return { lit: true }; if (n.k === 'id') { const d = defs.get(n.name); if (d && !d.table && d.body && (d.body.k === 'num' || d.body.k === 'neg' && d.body.a.k === 'num')) return { slider: n.name, id: d.it.id }; } return null; };
    const x = one(b.a), y = one(b.b); if (!x && !y) return null; if ((x && x.lit && !y) || (y && y.lit && !x)) return null; return { x, y };
  }
  function doStatement(r) {
    const { parts, ops } = r.st, res = r.res;
    if (!ops.length) {
      let p = parts[0]; while (p.k === 'paren') p = p.a;
      const v = cmp.c(p, null); showValue(v, res); graphValue(v, res, r);
      if (p.k === 'point') { const d = dragInfo(p); if (d) res.drag = d; }
      return;
    }
    const names = freeNames(parts, new Set(), []); let sc = null;
    if (names.has('theta') && !defs.has('r')) {
      if (ops.length === 1 && ops[0] === '=' && parts[0].k === 'id' && parts[0].name === 'r' && !names.has('x') && !names.has('y') && !freeNames(parts[1], new Set(), []).has('r')) {
        const v = cmp.c(parts[1], null);
        lift(v => { const e = needN(v, 'r'); res.plots.push(polar(e)); res.param = 'theta'; return N(ZERO); }, [v]); return;
      }
      sc = Object.create(null); sc.r = N(op('sqrt', op('add', sqr(V(X)), sqr(V(Y))))); const at = op('atan2', V(Y), V(X)), w = pw([op('lt', at, ZERO), op('add', at, num(2 * Math.PI)), at]); sc.theta = N(opt.degree ? op('mul', w, num(180 / Math.PI)) : w);
    }
    const v = parts.map(p => cmp.c(p, sc));
    if (ops.length > 1) {
      if (ops.includes('=')) fail('Use one = at a time.');
      const up = ops.every(o => o[0] === '<'), dn = ops.every(o => o[0] === '>'); if (!up && !dn) fail('Keep the inequality signs pointing the same way.');
      const g = lift((...q) => { let e = null; q.forEach((_, i) => { if (!i) return; const a = needN(q[i - 1], 'An inequality'), b = needN(q[i], 'An inequality'), d = up ? op('sub', b, a) : op('sub', a, b); e = e ? op('min2', e, d) : d; }); if (!e.fv.length) fail('There’s nothing to graph here. Use x or y.'); onlyXY(e); res.plots.push({ kind: 'implicit', F: xy(e), ir: e, op: ops.every(o => o.length > 1) ? '>=' : '>' }); return N(ZERO); }, v);
      return g;
    }
    if (ops[0] === '=' && v.some(q => q.t === 'p')) fail('To name a point, use a capital letter, like P=(1,2).');
    lift((a, b) => { res.plots.push(relation(needN(a, 'An equation'), needN(b, 'An equation'), ops[0])); return N(ZERO); }, v);
  }
  return out;
}
function inside(k, t) { let d = 0; for (const q of k) { if (q === t) return d > 0; if (q.t === '\\{' || q.t === '[' || q.t === '{' || q.t === '(') d++; if (q.t === '\\}' || q.t === ']' || q.t === '}' || q.t === ')') d--; } return false; }
const onlyXY = e => { if (e.fv.some(s => s !== X && s !== Y)) fail(e.fv.includes(T) ? 'Equations use x and y. Use t inside a point, like (t, t^2).' : 'Equations use x and y, or r and θ.'); };
const xy = e => { const f = fn(e); return (x, y) => { S[X] = x; S[Y] = y; return f(); }; };
function explicit(axis, e, o) { // axis 'y': y = e(x)
  const s = axis === 'y' ? X : Y, f = fn(e), de = diff(e, s), df = fn(de);
  const F = axis === 'y' ? (x, y) => { S[X] = x; return y - f(); } : (x, y) => { S[Y] = y; return x - f(); };
  return { kind: 'explicit', axis, op: o, ir: e, f: u => { S[s] = u; return f(); }, df: u => { S[s] = u; return df(); }, F };
}
function param(v) { const a = fn(v.x), b = fn(v.y); return { kind: 'param', x: t => { S[T] = t; return a(); }, y: t => { S[T] = t; return b(); } }; }
function polar(e) { const f = fn(e); return { kind: 'polar', r: t => { S[TH] = t; return f(); } }; }
const FLIP = { '<': '>', '>': '<', '<=': '>=', '>=': '<=', '=': '=' };
function relation(a, b, o) {
  if (!a.fv.length && !b.fv.length) fail('There’s nothing to graph here. Use x or y.');
  const F = op('sub', a, b); onlyXY(F);
  for (const [s, axis] of [[Y, 'y'], [X, 'x']]) {
    const t = axis === 'y' ? X : Y;
    if (a.k === 'var' && a.s === s && !b.fv.includes(s)) return explicit(axis, b, o);
    if (b.k === 'var' && b.s === s && !a.fv.includes(s)) return explicit(axis, a, FLIP[o]);
    if (!F.fv.includes(s)) continue;
    const c = diff(F, s);
    if (c.k !== 'num' || !c.v || !Number.isFinite(c.v)) continue;
    const g = op('div', op('neg', letIn(s, ZERO, F)), c), ff = fn(F), gf = fn(g); let ok = true;
    for (const [p, q] of [[0.37, 1.91], [-2.3, 0.77], [5.13, -3.71], [1.7, 12.3], [-0.6, -0.45]]) { S[t] = p; const r = gf(); S[t] = p; S[s] = q; const l = ff(); if (l === l && Math.abs(l - c.v * (q - r)) > 1e-8 * (1 + Math.abs(l))) ok = false; }
    if (ok) return explicit(axis, g, c.v > 0 ? o : FLIP[o]);
  }
  const G = o[0] === '<' ? op('sub', b, a) : F;
  return { kind: 'implicit', F: xy(G), ir: G, op: o === '=' ? '=' : o.length > 1 ? '>=' : '>' };
}

/* one-off evaluation of a constant, for domain boxes and settings */
function evaluate(src, res) {
  try { const r = analyze([...(res || []), { id: '__v', type: 'expression', latex: String(src), plain: true }]).__v; return r.value && r.value.num !== undefined ? r.value.num : r.slider ? r.slider.value : NaN; } catch (e) { return NaN; }
}

/* ---------- number formatting ---------- */
function fmt(v, d) {
  if (v !== v) return 'undefined'; if (v === Infinity) return '∞'; if (v === -Infinity) return '-∞';
  if (v === 0) return '0';
  const a = Math.abs(v); let s;
  if (a >= 1e12 || a < 1e-6) { const [m, e] = v.toExponential(Math.max(1, (d || 12) - 2)).split('e'); return `${+m}×10^${+e}`; }
  s = +v.toPrecision(d || 12); return String(s);
}
function toFraction(v, max) {
  if (!Number.isFinite(v) || Number.isInteger(v) || Math.abs(v) > 1e6) return null;
  const a = Math.abs(v); let h0 = 0, h1 = 1, k0 = 1, k1 = 0, x = a;
  for (let i = 0; i < 30; i++) { const q = Math.floor(x), h = q * h1 + h0, k = q * k1 + k0; if (k > (max || 10000)) return null; h0 = h1; h1 = h; k0 = k1; k1 = k; if (Math.abs(a - h / k) < 1e-13 * Math.max(1, a)) return [v < 0 ? -h : h, k]; x = 1 / (x - q); }
  return null;
}

const api = { analyze, evaluate, tokenize, Parser, fmt, toFraction, pretty, MathError, FUNCS, quart, integrate, DIST };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(typeof self !== 'undefined' ? self : this);
