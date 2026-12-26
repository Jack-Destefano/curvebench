/* Built-in example graphs. Each is a normal saved document. */
window.EXAMPLES = (() => {
  const e = (latex, o) => ({ type: 'expression', latex, ...o }), n = text => ({ type: 'note', text });
  const s = (latex, min, max, step, o) => e(latex, { slider: { min: String(min), max: String(max), step: step ? String(step) : '' }, ...o });
  const L = '\\left(', R = '\\right)', op = w => `\\operatorname{${w}}`;
  const view = (x, y) => ({ x0: x[0], x1: x[1], y0: y[0], y1: y[1] });
  const T = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], H = [2.1, 3.9, 7.2, 12.8, 21.5, 33.4, 46.1, 57.9, 66.8, 72.4];
  return [
    { title: 'Tangent line explorer', view: view([-5.2, 5.2], [-3.6, 5]), items: [
      n('Drag the point, or play the slider, to slide the tangent along the curve.'),
      e(`f${L}x${R}=\\frac{x^{3}}{5}-x+1`, { color: 'c1', width: 3 }), s('a=1.8', -3, 3, 0.01, { color: 'c0' }),
      e(`y=f'${L}a${R}${L}x-a${R}+f${L}a${R}`, { color: 'c0' }), e(`${L}a,f${L}a${R}${R}`, { color: 'c0', size: 13, showLabel: true, label: 'slope ${f\'(a)}' }),
      e(`0<y<f${L}x${R}\\left\\{-2.6<x<a\\right\\}`, { color: 'c1', width: 0, fill: 0.16 }), e(`\\int_{-2.6}^{a}f${L}x${R}dx`) ] },
    { title: 'Rose curves', view: view([-5.4, 5.4], [-4, 4]), set: { polar: true }, items: [
      s('n=5', 1, 12, 1, { color: 'c5' }), s('d=3', 1, 9, 1, { color: 'c3' }), e(`r=3.4\\cos${L}\\frac{n}{d}\\theta${R}`, { color: 'c5', dom: { min: '0', max: '18pi' } }) ] },
    { title: 'Building sine from polynomials', view: view([-11, 11], [-4.2, 4.2]), set: { xStep: 'pi' }, items: [
      e('y=\\sin x', { color: 'c6', dash: 'dashed' }), s('N=4', 0, 12, 1), e(`y=\\sum_{k=0}^{N}\\frac{${L}-1${R}^{k}x^{2k+1}}{${L}2k+1${R}!}`, { color: 'c0', width: 3.5 }) ] },
    { title: 'Fitting a growth curve', view: view([-1.5, 13.5], [-12, 92]), items: [
      n('Sample data: height of a plant in centimetres, by week.'),
      { type: 'table', columns: [{ latex: 'x_{1}', values: T.map(String) }, { latex: 'y_{1}', values: H.map(String), color: 'c2', size: 11 }] },
      e('y_{1}\\sim\\frac{c}{1+ae^{-bx_{1}}}', { color: 'c2', width: 3 }), e('y=c', { color: 'c4', dash: 'dashed' }) ] },
    { title: 'Three shaded regions', view: view([-7.5, 7.5], [-5.2, 5.2]), items: [
      e('x^{2}+y^{2}\\le16', { color: 'c1' }), e('y>\\frac{x^{2}}{3}-2', { color: 'c4' }), e(`${L}x-2${R}^{2}+${L}y-1${R}^{2}<4`, { color: 'c5' }) ] },
    { title: 'Riemann rectangles', view: view([-1, 7.4], [-0.8, 5.2]), items: [
      e(`f${L}x${R}=2+\\sin x+\\frac{x}{4}`, { color: 'c1', width: 3 }), s('n=12', 1, 60, 1), e('w=\\frac{6}{n}'), e('X=w\\left[0...n-1\\right]', { hidden: true }),
      e(`0\\le y\\le f${L}X${R}\\left\\{X\\le x\\le X+w\\right\\}`, { color: 'c0', width: 1, fill: 0.2 }), e(`w${op('total')}${L}f${L}X${R}${R}`), e(`\\int_{0}^{6}f${L}x${R}dx`) ] },
    { title: 'Lissajous figure', view: view([-6, 6], [-4.4, 4.4]), items: [
      s('a=3', 1, 9, 1), s('b=4', 1, 9, 1), s('c=0.6', 0, 6.28, 0.01, { play: true }), e(`${L}4\\cos${L}at+c${R},3.4\\sin${L}bt${R}${R}`, { color: 'c7', width: 3, dom: { min: '0', max: '2pi' } }) ] },
    { title: 'Contours of a landscape', view: view([-7.2, 7.2], [-5, 5]), items: [
      e(`\\sin x+\\cos y=\\left[-1.6,-0.8...1.6\\right]`, { color: 'c2' }), e('\\sin x+\\cos y>1.6', { color: 'c0', width: 0 }) ] },
    { title: 'Normal distribution', view: view([-5, 5], [-0.12, 0.6]), items: [
      s('m=0', -3, 3, 0.1), s('s=1', 0.4, 3, 0.05), s('b=1', -4, 4, 0.05, { color: 'c0' }), e(`D=${op('normaldist')}${L}m,s${R}`, { color: 'c3', width: 3 }),
      e(`0<y<D.${op('pdf')}${L}x${R}\\left\\{x<b\\right\\}`, { color: 'c0', width: 0 }), e(`D.${op('cdf')}${L}b${R}`) ] }
  ];
})();
