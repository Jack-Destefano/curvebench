/* End-to-end check in a real browser:  node tests/browser.js [screenshot-dir]   (needs Playwright) */
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = process.argv[2], T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split(/[?#]/)[0].replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'text/plain' }); r.end(d); }); });
let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x))); };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch(), errs = [];
  const open = async o => { const c = await b.newContext(o), p = await c.newPage(); p.setDefaultTimeout(5000); p.on('pageerror', e => errs.push(e.stack.slice(0, 400))); await p.goto(url); await p.waitForTimeout(500); return p; };
  const shot = (p, n) => out && p.screenshot({ path: path.join(out, n + '.png') });
  const kit = async () => {
  const p = await open({ viewport: { width: 1280, height: 800 } }), st = () => p.evaluate(() => Curvebench.doc.items.map(i => { const r = Curvebench.res[i.id] || {}; return { latex: i.latex, err: r.error, kinds: (r.plots || []).map(q => q.kind), v: r.value, fit: r.fit && r.fit.params, type: i.type }; }));
  const fresh = async (...l) => { await p.click('#b-new'); await p.waitForTimeout(60); for (let i = 0; i < l.length; i++) { if (i) await p.keyboard.press('Enter'); await p.keyboard.type(l[i]); } await p.waitForTimeout(160); return st(); };
    return { p, st, fresh };
  };
  const parts = [
  async ({ p, st, fresh }) => { let s;
  const n = await p.evaluate(() => EXAMPLES.length);
  for (let i = 0; i < n; i++) { await p.click('#b-open'); await p.locator('.card').nth(i).click(); await p.waitForTimeout(350); const s = await st(), t = await p.inputValue('#title'); ok(s.every(q => !q.err), 'example: ' + t, s.filter(q => q.err)); await shot(p, 'ex' + i); }
  },
  async ({ p, st, fresh }) => { let s;
  s = await fresh('y=x^2'); ok(s[0].latex === 'y=x^2' && s[0].kinds[0] === 'explicit', 'type y=x^2', s);
  s = await fresh('y=sin(x)/2'); ok(s[0].kinds[0] === 'explicit', 'type sin(x)/2', s);
  s = await fresh('y=sin(1/x)', 'y=(1/x)+2', 'y=e^(x+1)', 'y=((x+1)/x)'); ok(s[0].latex === 'y=\\sin\\left(\\frac{1}{x}\\right)' && s[1].latex === 'y=\\left(\\frac{1}{x}\\right)+2' && s.every(q => q.kinds.length === 1), 'brackets close outside a fraction', s.map(q => q.latex));
  s = await fresh('x^2'); await p.keyboard.press('ArrowRight'); await p.keyboard.type('+y^2'); await p.keyboard.press('ArrowRight'); await p.keyboard.type('<=9'); await p.waitForTimeout(100); s = await st(); ok(s[0].kinds[0] === 'implicit', 'type a disc', s);
  s = await fresh('y=x{0<x<3}'); ok(s[0].kinds[0] === 'explicit' && !s[0].err, 'type a restriction', s);
  s = await fresh('f(x)=x^3', "f'(2)", 'L=[1...5]', 'mean(L)', '[n^2'); ok(Math.abs(s[1].v.num - 12) < 1e-9 && s[3].v.num === 3, 'function, derivative, list', s);
  await p.keyboard.press('ArrowRight'); await p.keyboard.type('for n=[1...3]]'); await p.waitForTimeout(100); s = await st(); ok(s[4].v && s[4].v.list.join() === '1,4,9', 'comprehension', s[4]);
  s = await fresh('r=2cos(3theta)', '(cos(t),sin(t))', 'x=3', 'd/dx'); ok(s[0].kinds[0] === 'polar' && s[1].kinds[0] === 'param' && s[2].kinds[0] === 'explicit', 'polar, parametric, vertical', s);
  await p.keyboard.press('ArrowRight'); await p.keyboard.type('x^3'); await p.waitForTimeout(100); s = await st(); ok(s[3].kinds[0] === 'explicit', 'd/dx typed', s[3]);
  s = await fresh('int0'); await p.keyboard.press('ArrowUp'); await p.keyboard.type('1'); await p.keyboard.press('ArrowRight'); await p.keyboard.type('x^2'); await p.keyboard.press('ArrowRight'); await p.keyboard.type('dx'); await p.waitForTimeout(100); s = await st(); ok(s[0].v && Math.abs(s[0].v.num - 1 / 3) < 1e-12, 'integral typed', s);
  s = await fresh('sum1'); await p.keyboard.press('ArrowUp'); await p.keyboard.type('10'); await p.keyboard.press('ArrowRight'); await p.keyboard.type('n'); await p.waitForTimeout(100); s = await st(); ok(s[0].v && s[0].v.num === 55, 'sum typed', s);
  },
  async ({ p, st, fresh }) => { let s;
  s = await fresh('y=mx+b'); ok((await p.locator('.chip').allTextContents()).join() === 'm,b,all', 'offers sliders'); await p.click('.chip:has-text("all")'); await p.waitForTimeout(150); s = await st(); ok(s.length === 3 && s[0].kinds.length === 1, 'adds sliders', s);
  await p.locator('input[type=range]').first().fill('0.9'); await p.waitForTimeout(120); s = await st(); ok(s[1].latex === 'm=8', 'slider moves', s[1]);
  await p.locator('.play').first().click(); await p.waitForTimeout(400); await p.locator('.play').first().click(); const pl = (await st())[1].latex; await p.waitForTimeout(150); ok(pl !== 'm=8' && pl === (await st())[1].latex, 'slider plays and pauses', pl);
  await p.click('#b-undo'); await p.click('#b-undo'); await p.waitForTimeout(100); const u = await st(); await p.click('#b-redo'); ok(u.length <= 3, 'undo and redo');
  s = await fresh('(1,2)'); const box = await p.locator('#cv').boundingBox(); const at = (x, y) => p.evaluate(([x, y]) => [Curvebench.plot.px(x), Curvebench.plot.py(y)], [x, y]).then(q => [box.x + q[0], box.y + q[1]]);
  let [ax, ay] = await at(1, 2), [bx, by] = await at(-3, 4); await p.mouse.move(ax, ay); await p.mouse.down(); await p.mouse.move((ax + bx) / 2, ay); await p.mouse.move(bx, by); await p.mouse.up(); await p.waitForTimeout(100); s = await st(); ok(s[0].v && s[0].v.pt.join() === '-3,4', 'drag a point', s);
  s = await fresh('y=x^2-4', 'y=x'); await p.locator('.row').first().locator('.mf').click(); await p.waitForTimeout(400); const sp = await p.evaluate(() => Curvebench.special.map(q => [+q.x.toFixed(6), +q.y.toFixed(6), q.kind.join()])); ok(sp.length === 5 && sp.some(q => q[2].includes('minimum') && q[1] === -4) && sp.filter(q => q[2] === 'intersection').length === 2, 'special points', sp);
  [ax, ay] = await at(1, -3); await p.mouse.move(ax, ay); await p.mouse.down(); await p.waitForTimeout(80); ok(/1.*−3|1\..*, −/.test(await p.textContent('#tip')), 'trace', await p.textContent('#tip')); await p.mouse.up();
  const v0 = await p.evaluate(() => Curvebench.plot.v); await p.mouse.move(box.x + 100, box.y + 100); await p.mouse.wheel(0, -200); await p.waitForTimeout(60); const v1 = await p.evaluate(() => Curvebench.plot.v); ok(v1.x1 - v1.x0 < v0.x1 - v0.x0, 'wheel zoom');
  },
  async ({ p, st, fresh }) => { let s;
  await fresh(); await p.click('#b-add'); await p.click('#menu >> text=Table'); await p.waitForTimeout(100); for (const [x, y] of [[1, 3], [2, 5], [3, 7], [4, 9]]) { await p.keyboard.type(String(x)); await p.keyboard.press('ArrowRight'); await p.keyboard.type(String(y)); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('Home'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('Enter'); }
  await p.waitForTimeout(150); await p.locator('.row:has(.tbl) .more').click(); await p.click('#menu >> text=Fit a curve'); await p.click('#menu >> text=Line'); await p.waitForTimeout(200); s = await st(); const fit = s.find(q => q.fit); ok(fit && Math.abs(fit.fit.m - 2) < 1e-9 && Math.abs(fit.fit.b - 1) < 1e-9 && fit.kinds.length === 1, 'table and line fit', s); await shot(p, 'table');
  await p.keyboard.press('Escape'); await p.locator('.row:has(.fit) .more').click(); await p.click('#menu >> text=Style'); await p.click('[title=Violet]'); await p.click('#menu >> text=Dashed'); await shot(p, 'style'); ok(await p.evaluate(() => Curvebench.doc.items.some(i => i.color === 'c3' && i.dash === 'dashed')), 'style menu'); await p.keyboard.press('Escape');
  await p.click('#b-set'); await p.click('#setpanel >> text=Degrees'); await p.click('#setpanel >> text=Polar'); await p.fill('#s-x0', '-30'); await p.waitForTimeout(100); ok(await p.evaluate(() => Curvebench.doc.set.degree && Curvebench.doc.set.polar && Curvebench.plot.v.x0 === -30), 'settings'); await shot(p, 'settings'); await p.keyboard.press('Escape');
  },
  async ({ p, st, fresh }) => { let s;
  await fresh('y=2x'); await p.fill('#title', 'Saved one'); await p.click('#b-save'); await p.click('#b-share'); await p.waitForSelector('#code-out'); const code = await p.inputValue('#code-out'); await p.keyboard.press('Escape'); await fresh('y=1'); await p.click('#b-open'); ok(await p.locator('.card:has-text("Saved one")').count() === 1, 'saved graph listed'); await p.fill('#code-in', code); await p.click('text=Open code'); await p.waitForTimeout(200); s = await st(); ok(s[0].latex === 'y=2x', 'share code round trip', s);
  await p.goto('about:blank'); await p.goto(url + '#g=' + code); await p.waitForTimeout(500); ok((await st())[0].latex === 'y=2x', 'share link'); await p.reload(); await p.waitForTimeout(400); ok((await st())[0].latex === 'y=2x', 'autosave survives reload');
  await fresh('"'); await p.waitForTimeout(100); await p.keyboard.type('hello'); ok((await st())[0].type === 'note' && await p.inputValue('.note') === 'hello', 'quote makes a note');
  await fresh('y=x'); await p.keyboard.press('Enter'); await p.keyboard.press('Backspace'); await p.waitForTimeout(80); ok((await st()).length === 1, 'backspace removes empty row');
  await p.click('#b-keys'); for (const k of ['+', '7']) await p.locator('#keys .g button', { hasText: new RegExp('^[' + k + ']$') }).click(); await p.waitForTimeout(100); ok((await st())[0].latex === 'y=x+7', 'keypad', await st()); await p.click('#keys >> text=Functions'); await shot(p, 'keypad');
  },
  async ({ p, st, fresh }) => { let s;
  ok(await p.evaluate(() => { const r = Engine.analyze([{ id: 'a', type: 'expression', latex: 'x^2+y^2=9' }, { id: 'b', type: 'expression', latex: 'xy=\\sin x' }, { id: 'c', type: 'expression', latex: 'y^2=x^3-x' }]); const P = Curvebench.plot, loose = []; for (const k of ['a', 'b', 'c']) for (const q of P.implicit(r[k].plots[0], false).runs) { const s = q[0], e = q[q.length - 1]; if (Math.hypot(s[0] - e[0], s[1] - e[1]) < 1) continue; for (const [x, y] of [s, e]) if (x > 1 && y > 1 && x < P.w - 1 && y < P.h - 1 && Math.hypot(x - P.px(0), y - P.py(1)) > 25) loose.push([k, P.ux(x), P.uy(y)]); } return loose.length; }) === 0, 'implicit curves have no gaps');
  await fresh('y=tan(x)', 'y=1/x', 'y=floor(x)', 'y=sin(1/x)', 'xy=sin(x)'); await p.waitForTimeout(300); const fl = await p.evaluate(() => Curvebench.special.length); ok(fl < 60, 'overlapping curves do not flood the graph with dots', fl); await shot(p, 'curves'); const ms = await p.evaluate(() => { const t = performance.now(); for (let i = 0; i < 10; i++) { Curvebench.plot.v.x0 += 1e-9; dispatchEvent(new Event('resize')); Curvebench.plot.begin(); for (const it of Curvebench.doc.items) for (const q of (Curvebench.res[it.id] || {}).plots || []) Curvebench.plot.plot(q, { color: '#000', width: 2, opacity: 1, fill: .2 }, [0, 1], { it }); } return (performance.now() - t) / 10; }); ok(ms < 60, `draws 5 hard curves in ${ms.toFixed(1)} ms`);
  },
  async ({ p, st, fresh }) => { let s;
  const d = await open({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark' }); await shot(d, 'dark');
  const m = await open({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); await shot(m, 'phone'); ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'phone: no sideways scroll'); await m.locator('.mf').first().tap(); await m.waitForTimeout(300); ok(await m.isVisible('#keys'), 'phone: keypad opens'); await shot(m, 'phonekeys');
  },
  ];
  await Promise.all(parts.map(async f => { const c = await kit(); try { await f(c); } catch (e) { ok(false, 'a part stopped early', String(e.message).slice(0, 300)); } }));
  ok(!errs.length, 'no page errors', errs.slice(0, 4)); await b.close(); srv.close(); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
