# Curvebench

A graphing calculator that runs entirely in the browser. No server, account or build step.

## Run it

Serve this folder with any static file server, then open the address it prints:

```bash
python3 -m http.server 8000
```

## Put it online

Upload the folder as it is to any static host (GitHub Pages, Netlify, Cloudflare Pages, your own server).
There is nothing to build. `index.html` is the entry page.

## What is where

| File | Job |
| --- | --- |
| `js/engine.js` | Parser, exact derivatives, integration, statistics, regression. No DOM, so it also runs in Node |
| `js/plot.js` | Grid, curve sampling, implicit curves, special points |
| `js/app.js` | Worksheet, sliders, tables, saving, sharing |
| `js/examples.js` | Built-in example graphs |
| `vendor/` | jQuery 3.7.1 (MIT) and MathQuill 0.10.1 (MPL 2.0, script unmodified; stylesheet font list trimmed) for typing maths |

## Test it

```bash
node --test tests/engine.test.js
```

```bash
node tests/browser.js
```

The second one needs Playwright with Chromium.
