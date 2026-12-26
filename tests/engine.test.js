// node --test tests/
const { test } = require('node:test'); const assert = require('node:assert');
const E = require('../js/engine.js');
const run = (...src) => { const it = src.map((s, i) => typeof s === 'string' ? { id: 'e' + i, type: 'expression', latex: s } : { id: 'e' + i, ...s }); const r = E.analyze(it, run.opt); return it.map(i => r[i.id]); };
const last = (...s) => run(...s).at(-1);
const val = (...s) => { const r = last(...s); if (r.error) throw Error(s.at(-1) + ': ' + r.error); return r.value.num; };
const near = (a, b, t = 1e-9) => assert.ok(Math.abs(a - b) <= t * Math.max(1, Math.abs(b)), `${a} != ${b}`);
const f = (...s) => { const r = last(...s); if (r.error) throw Error(s.at(-1) + ': ' + r.error); return r.plots[0]; };

test('arithmetic', () => {
  for (const [s, v] of [['1+2\\cdot3', 7], ['-2^2', -4], ['2^{-1}', .5], ['\\frac{1}{2}3', 1.5], ['\\frac12', .5], ['1/2*4', 2], ['5!', 120], ['\\left|-3\\right|', 3], ['|-3|+|2|', 5], ['|2|-3|', NaN],
    ['\\sqrt[3]{-8}', -2], ['\\left(-8\\right)^{\\frac{1}{3}}', -2], ['\\left(-8\\right)^{\\frac{2}{3}}', 4], ['2\\left(3\\right)\\left(4\\right)', 24], ['3\\pi', 3 * Math.PI], ['e^{2}', Math.E ** 2], ['50\\%', .5], ['\\log_{2}8', 3], ['\\log_28', 3], ['\\log100', 2], ['\\ln e', 1], ['.5+1.', 1.5], ['\\infty', Infinity]])
    try { const g = val(s); if (v === v) near(g === Infinity ? 1e300 : g, v === Infinity ? 1e300 : v); } catch (e) { if (v === v) throw e; }
});
test('trig', () => {
  near(val('\\sin\\frac{\\pi}{6}'), .5); assert.equal(val('\\sin\\pi'), 0); assert.ok(Number.isNaN(val('\\tan\\frac{\\pi}{2}')));
  near(val('\\sin^{2}1+\\cos^{2}1'), 1); near(val('\\sin^{-1}1'), Math.PI / 2); near(val('\\sin2\\cos3'), Math.sin(2) * Math.cos(3)); near(val('\\sin\\left(2\\right)^{2}'), Math.sin(2) ** 2);
  near(val('\\arctan\\left(1,-1\\right)'), 3 * Math.PI / 4); near(val('\\operatorname{arccosh}2'), Math.acosh(2));
  run.opt = { degree: true }; near(val('\\sin30'), .5); near(val('\\arccos0'), 90); near(f('\\frac{d}{dx}\\sin x').f(0), Math.PI / 180); run.opt = null;
});
test('variables, functions, recursion', () => {
  near(val('a=3', 'f\\left(x\\right)=ax^{2}', 'f\\left(2\\right)'), 12); near(val('f(x,y)=x-y', 'f(5,3)'), 2);
  near(val('f(n)=\\left\\{n=0:1,nf(n-1)\\right\\}', 'f(6)'), 720); near(val('x_{1}=4', 'x_1+1'), 5);
  near(val('a=2', 'a(3)^2'), 18); near(val('b=a+1', 'a=1', 'b'), 2);
  assert.match(last('a=b', 'b=a').error, /itself/); assert.match(last('a=1', 'a=2').error, /more than once/); assert.deepEqual(last('y=mx+b').undef.sort(), ['b', 'm']);
  near(f('f(x)=x+x+x', 'y=f(f(f(f(f(f(f(f(x))))))))').f(1), 3 ** 8);
});
test('calculus', () => {
  near(val('f(x)=x^3', "f'(2)"), 12); near(val('f(x)=x^3', "f''(2)"), 12); near(f('y=\\frac{d}{dx}x^{x}').f(2), 4 * (Math.log(2) + 1));
  near(val('\\int_{0}^{1}x^{2}dx'), 1 / 3, 1e-12); near(val('\\int_{-\\infty}^{\\infty}e^{-x^{2}}dx'), Math.sqrt(Math.PI), 1e-10); near(val('\\int_{0}^{1}\\frac{1}{\\sqrt{x}}dx'), 2, 1e-8); assert.ok(Number.isNaN(val('\\int_{0}^{1}\\frac{1}{x}dx')));
  near(val('\\int_{0}^{\\pi}\\sin tdt'), 2, 1e-12); near(f('y=\\frac{d}{dx}\\int_{0}^{x}\\sin\\left(t^{2}\\right)dt').f(1.3), Math.sin(1.69)); near(f('y=\\int_{0}^{x}\\cos tdt').f(2), Math.sin(2));
  near(val('\\int_{0}^{2}\\operatorname{floor}\\left(x\\right)dx'), 1, 1e-9); near(val('\\sum_{n=1}^{10}n^{2}'), 385); near(val('\\prod_{n=1}^{5}n'), 120); near(f('y=\\sum_{n=0}^{20}\\frac{x^{n}}{n!}').f(1), Math.E); near(val('\\sum_{n=1}^{3}n+1'), 7);
  // every differentiable built-in agrees with a finite difference
  for (const g of 'sin cos tan sec csc cot arcsin arccos arctan arccot sinh cosh tanh sech csch coth arcsinh arctanh exp ln log sqrt cbrt abs erf'.split(' ')) { const p = f(`y=\\operatorname{${g}}\\left(x^{2}\\right)`), x = .7, h = 1e-5; near(p.df(x), (p.f(x + h) - p.f(x - h)) / 2 / h, 1e-6); }
  for (const g of ['arcsec', 'arccsc', 'arccosh']) { const p = f(`y=\\operatorname{${g}}\\left(-x\\right)`), q = f(`y=\\operatorname{${g}}\\left(x\\right)`), h = 1e-5; for (const [w, x] of [[q, 1.7], ...(g === 'arccosh' ? [] : [[p, 1.7]])]) near(w.df(x), (w.f(x + h) - w.f(x - h)) / 2 / h, 1e-6); }
});
test('lists and statistics', () => {
  const l = (...s) => { const r = last(...s); if (r.error) throw Error(r.error); return r.value.list; };
  assert.deepEqual(l('[1...4]^2'), [1, 4, 9, 16]); assert.deepEqual(l('[1,3...9]'), [1, 3, 5, 7, 9]); assert.deepEqual(l('L=[5,1,4]', 'L[L>2]'), [5, 4]); assert.deepEqual(l('L=[5,1,4]', 'L[2...]'), [1, 4]); near(val('L=[5,1,4]', 'L[1]'), 5);
  assert.deepEqual(l('[a+b\\operatorname{for}a=[1,2],b=[10,20]]'), [11, 12, 21, 22]); assert.deepEqual(l('\\operatorname{sort}([3,1,2])'), [1, 2, 3]); assert.deepEqual(l('([1,2],3)'), [[1, 3], [2, 3]]);
  near(val('a^2\\operatorname{with}a=3'), 9); near(val('\\operatorname{mean}(1,2,6)'), 3); near(val('\\operatorname{stdev}([1,2,3,4])'), 1.2909944487358056); near(val('\\operatorname{median}([4,1,3,2])'), 2.5); near(val('\\operatorname{quartile}([1,2,3,4,5,6,7],1)'), 2); near(val('\\operatorname{corr}([1,2,3],[2,4,6])'), 1);
  near(val('L=[1,2,3]', 'L.\\operatorname{total}'), 6); near(val('(3,4).y'), 4); near(val('\\operatorname{distance}((0,0),(3,4))'), 5); near(val('\\operatorname{nCr}(5,2)'), 10); near(val('\\operatorname{gcd}(12,18)'), 6); near(val('\\operatorname{lcm}(4,6)'), 12);
  near(f('y=\\operatorname{max}(x,2,-x)').f(-5), 5); assert.equal(last('y=[1,2,3]x').plots.length, 3); near(val('\\sum_{i=1}^{3}L[i]', 'L=[1,2,3]', '\\sum_{i=1}^{3}L[i]'), 6);
  const r = l('\\operatorname{random}(5)'); assert.equal(r.length, 5); assert.deepEqual(r, l('\\operatorname{random}(5)'));
});
test('distributions', () => {
  near(val('\\operatorname{normaldist}().\\operatorname{cdf}(1.96)'), .9750021048517795, 1e-12); near(val('\\operatorname{normaldist}(0,1).\\operatorname{inversecdf}(.975)'), 1.959963984540054, 1e-10); near(val('\\operatorname{normaldist}(0,1).\\operatorname{cdf}(-1,1)'), .6826894921370859, 1e-12);
  near(val('\\operatorname{tdist}(5).\\operatorname{cdf}(2)'), .9490302605850709, 1e-10); near(val('\\operatorname{chisqdist}(3).\\operatorname{cdf}(4)'), .7385358700508894, 1e-10); near(val('\\operatorname{binomialdist}(10,.5).\\operatorname{cdf}(3)'), .171875, 1e-12); near(val('\\operatorname{binomialdist}(10,.5).\\operatorname{cdf}(2,4)'), (45 + 120 + 210) / 1024, 1e-12); near(val('\\operatorname{poissondist}(2).\\operatorname{pdf}(3)'), Math.exp(-2) * 8 / 6, 1e-12);
});
test('classification', () => {
  const k = (...s) => { const r = last(...s); if (r.error) throw Error(s + r.error); const p = r.plots[0]; return p ? p.kind + (p.axis || '') + (p.op || '') : '-'; };
  for (const [s, v] of [['y=x^2', 'explicity='], ['x^2', 'explicity='], ['2x+3y=6', 'explicity='], ['x=3', 'explicitx='], ['x=y^2', 'explicitx='], ['x>3', 'explicitx>'], ['-y<x', 'explicity>'], ['2>y', 'explicity<'], ['x^2+y^2=1', 'implicit='], ['x^2+y^2\\le1', 'implicit>='], ['1<x<y', 'implicit>'], ['r=2\\cos\\theta', 'polar'], ['r^2=\\cos2\\theta', 'implicit='],
    ['(\\cos t,\\sin t)', 'param'], ['(1,2)', 'points'], ['\\operatorname{polygon}((0,0),(1,0),(0,1))', 'polygon'], ['y+\\operatorname{floor}(y)=x^2', 'implicit='], ['y=x\\left\\{y>0\\right\\}', 'implicit='], ['f(y)=y^2', 'explicitx='], ['\\operatorname{normaldist}(0,1)', 'explicity='], ['\\operatorname{histogram}([1,2,2])', 'bars'], ['f(t)=(t,t)', 'param']]) assert.equal(k(s), v, s);
  near(f('2x+3y=6').f(3), 0); near(f('2x+3y=6').f(0), 2); const p = f('y=x^2\\left\\{0<x<2\\right\\}'); near(p.f(1), 1); assert.ok(Number.isNaN(p.f(3))); assert.ok(last('a=5').slider); assert.ok(last('r=5').slider);
  assert.deepEqual(last('a=1', '(a,2)').drag, { x: { slider: 'a', id: 'e0' }, y: { lit: true } });
  const q = f('y=\\left\\{x<0:-x,x<1:5,x^2\\right\\}'); near(q.f(-3), 3); near(q.f(.5), 5); near(q.f(3), 9);
});
test('regression', () => {
  const t = (x, y) => ({ type: 'table', columns: [{ latex: 'x_1', values: x.map(String) }, { latex: 'y_1', values: y.map(String) }] });
  let r = last(t([1, 2, 3, 4], [3, 5, 7, 9.4]), 'y_1\\sim mx_1+b').fit; near(r.params.m, 2.12); near(r.params.b, .8); near(r.r2, .9978685612788633, 1e-6);
  const xs = [0, 1, 2, 3, 4, 5]; r = last(t(xs, xs.map(x => 3 * Math.exp(-.7 * x) + 1)), 'y_1\\sim ae^{bx_1}+c').fit; near(r.params.a, 3, 1e-6); near(r.params.b, -.7, 1e-6); near(r.params.c, 1, 1e-6);
  near(f(t([1, 2, 3], [2, 4, 6]), 'y_1\\sim kx_1', 'y=kx').f(5), 10); r = last(t([1, 2, 3, 4], [1, 4, 9, 16]), 'y_1\\sim ax_1^2+bx_1+c').fit; near(r.params.a, 1, 1e-9); near(r.params.b + 1, 1, 1e-9);
  const p = run({ type: 'table', columns: [{ latex: 'x', values: ['1', '2', ''] }, { latex: 'x^2', values: [] }] })[0]; assert.deepEqual(p.cols[1].vals, [1, 4]);
});
test('messages, not crashes', () => {
  for (const s of ['y=', '\\frac{}{}', 'y=(', ')', 'y=x+', '\\sin', '[1,2', '\\left\\{x\\right\\}', 'x_{}', '\\sum_{ }^{ }', '\\int_{0}^{1}x', '1,2', 'y=\\sqrt{}', '(1,2,3)', "f'", 'f(f(f(', '@', '[1...10^9]', '\\foo', 'x y z', '[(1,2),3]', '~', 'a~b', '=', '...', '(x,y)', 'f(x)=f(x)', 'y=x=2', '|', '^', '{', '}', '_', '\\frac{d}{dx}', '[1,2]+(1,2)', 'L[1]', '\\operatorname{sort}(3)']) { const r = run(s)[0]; assert.ok(r.error !== undefined || r.value || r.plots.length || r.fn, s + ' ' + JSON.stringify(r)); }
  near(val('\\Gamma(5)'), 24); near(E.evaluate('2^10'), 1024); near(val('2^{10}'), 1024); near(val('2^10'), 0);
  assert.equal(E.fmt(1 / 3), '0.333333333333'); assert.equal(E.fmt(6.02e23), '6.02×10^23'); assert.deepEqual(E.toFraction(.125), [1, 8]); near(E.evaluate('2pi'), 2 * Math.PI); near(E.evaluate('-3/2'), -1.5);
});
