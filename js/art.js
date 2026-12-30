// The decorations of the web report, as SVG: string art, jigsaw pieces and wood grain. The picture (picture.js) draws the same shapes.
import { h, raw } from './ui.js';

const f = n => n.toFixed(1), YELLOW = '#e0a800';
export const patternOf = seed => { let n = 7; for (const ch of String(seed)) n = (n * 31 + ch.codePointAt(0)) >>> 0; return 2 + n % 6; };
export function stringArt(seed) {
  const n = 144, r = 196, k = patternOf(seed), p = i => { const a = i / n * 2 * Math.PI - Math.PI / 2; return `${f(200 + r * Math.cos(a))} ${f(200 + r * Math.sin(a))}`; };
  let d = '', nails = ''; for (let i = 0; i < n; i++) { d += `M${p(i)}L${p(i * k % n)}`; if (i % 2 === 0) nails += `M${p(i)}h.01`; }
  return h`<svg class="threads" viewBox="0 0 400 400" aria-hidden="true"><path d="${raw(d)}" fill="none" stroke="#f4bc1c" stroke-opacity=".34" stroke-width=".9"/><path d="${raw(nails)}" fill="none" stroke="#f4bc1c" stroke-opacity=".7" stroke-width="3.6" stroke-linecap="round"/></svg>`;
}
let clips = 0;
export function jigsaw(pieces, total) {
  const id = 'jc' + ++clips;
  const W = 900, H = 132, least = 138, r = 25, m = H / 2, big = pieces.map(p => Math.max(least, p.v / total * W)), extra = big.reduce((a, b) => a + b, 0) - W, room = big.reduce((a, b) => a + b - least, 0);
  const at = []; big.map(b => b - (room ? extra * (b - least) / room : 0)).reduce((a, b, i) => (at[i] = a + b), 0);
  const seam = x => `L${f(x)} 0V${f(m - r * .66)}A${r} ${r} 0 1 1 ${f(x)} ${f(m + r * .66)}V${H}`, last = pieces.length - 1;
  return h`<svg class="jig" viewBox="0 0 ${W} ${H}" role="img" aria-label="${pieces.map(p => `${p.name} ${p.pct}%`).join(', ')}"><defs><clipPath id="${id}"><rect width="${W}" height="${H}" rx="22"/></clipPath></defs><g clip-path="url(#${id})">${pieces.map((p, i) => ({ p, i })).reverse().map(({ p, i }) => h`<path d="${raw(i === last ? `M0 0H${W}V${H}H0z` : `M0 0${seam(at[i])}H0z`)}" fill="${p.color}"/>`)}${pieces.slice(0, -1).map((p, i) => h`<path d="${raw('M' + seam(at[i]).slice(1))}" fill="none" stroke="var(--card)" stroke-width="6" stroke-linejoin="round"/>`)}</g>${pieces.map((p, i) => { const a = i ? at[i - 1] + 46 : 8; return h`<text x="${f((a + at[i] - 8) / 2)}" y="${m + 16}" text-anchor="middle" fill="${p.color === YELLOW ? '#14262b' : '#fff'}">${p.pct ? p.pct + '%' : '<1%'}</text>`; })}</svg>`;
}
export function grain() {
  let s = 9, out = []; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let y = -10; y < 210; y += 5 + rnd() * 8) { const p = rnd() * 6, m = 4 + rnd() * 6; let d = ''; for (let x = 0; x <= 1000; x += 40) d += `${x ? 'L' : 'M'}${x} ${f(y + Math.sin(x / 180 + p) * m)}`; out.push(h`<path d="${raw(d)}" stroke-opacity="${(.08 + rnd() * .18).toFixed(2)}" stroke-width="${f(1 + rnd() * 2)}"/>`); }
  return h`<svg class="grain" viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="#6e3e16">${out}</g></svg>`;
}
