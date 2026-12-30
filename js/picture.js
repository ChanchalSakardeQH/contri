// The report as one decorated picture, ready for WhatsApp. The look comes from Wood You Love It products:
// a string-art circle, jigsaw pieces and a laser-engraved board.
import qrcode from '../vendor/qrcode.js';
import * as M from './money.js';
import { dayText, monthText } from './ui-text.js';

const C = ['#12808c', '#e0a800', '#8a6bb8', '#c2447c', '#5f8f2f', '#a8683a', '#3f6fc0', '#75858a'], INK = '#14262b', SOFT = '#54686d', SUN = '#f4bc1c', BRAND = '#0b6470', MOST = 60;

// What goes in the picture, without drawing it. hide = for sharing outside the group: no names, titles or group name.
export function pictureData({ g, entries, month, nm, ids, cats, full, hide }) {
  const all = M.live(entries), es = (month ? all.filter(e => e.date.startsWith(month)) : all).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt), fund = g.kind === 'fund', keys = Object.keys(g.members).sort();
  const who = m => ({ name: hide ? `Person ${ids.indexOf(m) + 1}` : nm(m), mark: hide ? String(ids.indexOf(m) + 1) : [...nm(m)][0]?.toUpperCase() ?? '', color: C[Math.max(0, keys.indexOf(m)) % 8] });
  const days = es.map(e => e.date), when = month ? monthText(month) : !days.length ? '' : days[0] === days.at(-1) ? dayText(days[0]) : `${dayText(days[0])} to ${dayText(days.at(-1))}`;
  let by = M.totalsBy(es, e => e.cat).filter(x => x[1] > 0); const total = by.reduce((a, x) => a + x[1], 0);
  if (by.length > 6) by = [...by.slice(0, 5), ['*', by.slice(5).reduce((a, x) => a + x[1], 0)]];
  const d = { title: hide ? { shared: 'Our shared expenses', home: 'Our home bills', fund: 'Our collection' }[g.kind] : g.name, seed: g.id ?? g.name, pieces: by.map(([c, v], i) => ({ name: c === '*' ? 'Everything else' : cats[c] ?? 'Other', v, text: M.fmt(v), pct: Math.round(v / total * 100), color: C[i] })), total };
  if (fund) {
    const f = M.fund(ids, g.dues, all), late = f.people.filter(p => p.pending);
    d.big = M.fmt(f.collected); d.label = `collected of ${M.fmt(f.target)}`; d.piecesTitle = `Spent ${M.fmt(total)}`; d.people = { title: 'Contributions', cols: ['Paid', 'Pending'], rows: f.people.map(p => ({ ...who(p.m), a: M.fmt(p.paid), b: p.pending ? M.fmt(p.pending) : 'Done', good: !p.pending })) };
    d.line = { text: `In hand ${M.fmt(f.inHand)}`, good: f.inHand >= 0 }; d.count = `${f.people.length - late.length} of ${f.people.length} have paid in full`;
  } else {
    const per = M.perPerson(es), rows = ids.filter(m => per[m] && (per[m].paid || per[m].share)), plan = M.settlePlan(M.balances(ids, all)), own = es.filter(e => e.personal);
    d.big = M.fmt(total); d.label = g.kind === 'home' ? 'spent on our home' : 'spent together'; d.count = rows.length ? `${rows.length} ${rows.length === 1 ? 'person' : 'people'}` : '';
    d.piecesTitle = 'Where it went'; d.people = { title: 'Who paid', cols: ['Paid', 'Share'], rows: rows.map(m => ({ ...who(m), a: M.fmt(per[m].paid), b: M.fmt(per[m].share) })) };
    d.settle = plan.map(p => ({ from: who(p.from), to: who(p.to), amount: M.fmt(p.amount) })); if (!plan.length && es.length) d.line = { text: 'Everyone is settled', good: true };
    if (own.length && !hide) d.own = own.map(e => ({ title: e.title, sub: `${nm(Object.keys(e.payers)[0])} paid for ${nm(Object.keys(e.shares)[0])}`, amount: M.fmt(e.amount) }));
  }
  d.when = [when, d.count].filter(Boolean).join(', ');
  if (full && !hide) {
    const l = es.filter(e => (e.kind === 'expense' && !e.personal) || e.kind === 'spend');
    d.list = l.slice(0, MOST).map(e => ({ title: e.title, sub: `${dayText(e.date)}, ${e.kind === 'spend' ? (e.paidBy === 'fund' ? 'from the collection' : `${nm(e.paidBy)} paid`) : Object.keys(e.payers).length > 1 ? 'several people paid' : `${nm(Object.keys(e.payers)[0])} paid`}`, amount: M.fmt(e.amount) })); d.more = l.length - d.list.length;
  }
  return d;
}

const words = d => JSON.stringify(d) + '₹%€£¥$';
export async function decorated(d, promo, app) {
  await Promise.all(['700 60px Baloo', '700 40px Mukta', '600 40px Mukta', '400 40px Mukta'].map(f => document.fonts.load(f, words(d) + words(promo)).catch(() => {})));
  const c = document.createElement('canvas'); c.width = 1080; c.height = 8;
  c.height = Math.ceil(paint(c.getContext('2d'), d, promo, app, 0)); paint(c.getContext('2d'), d, promo, app, c.height);
  return c.toDataURL('image/png');
}

function paint(x, d, promo, app, H) {
  const W = 1080, L = 92, Rr = W - 92;
  const font = (w, s, f = 'Mukta') => { x.font = `${w} ${s}px ${f}, Mukta, sans-serif`; };
  // Shrinks a long text a little, then cuts it.
  const put = (t, px, y, w, s, color, { max = 900, align = 'left', f, min = s * .72 } = {}) => {
    x.textAlign = align; x.textBaseline = 'alphabetic'; font(w, s, f); while (x.measureText(t).width > max && s > min) font(w, --s, f);
    if (x.measureText(t).width > max) { const a = [...t]; while (a.length && x.measureText(a.join('') + '…').width > max) a.pop(); t = a.join('').trimEnd() + '…'; }
    x.fillStyle = color; x.fillText(t, px, y); return x.measureText(t).width;
  };
  const box = (a, b, w, h, r, color) => { x.beginPath(); x.roundRect(a, b, w, h, r); x.fillStyle = color; x.fill(); };
  const face = (p, cx, cy, r) => { x.beginPath(); x.arc(cx, cy, r - 3, 0, 7); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 6; x.strokeStyle = p.color; x.stroke(); put(p.mark, cx, cy + r * .33, 700, Math.round(r * .95), INK, { align: 'center', f: 'Baloo' }); };
  // A laser-cut jigsaw edge going down from (sx, y) to y + h, with one round tab to the right.
  const seam = (sx, y, h, r) => { const m = y + h / 2; x.lineTo(sx, y); x.lineTo(sx, m - r * .66); x.arc(sx + r * .75, m, r, -2.42, 2.42); x.lineTo(sx, y + h); };

  // ---- header with string art; every group gets its own pattern ----
  x.fillStyle = BRAND; x.fillRect(0, 0, W, H || 1);
  let n = 7; for (const ch of String(d.seed)) n = (n * 31 + ch.codePointAt(0)) >>> 0;
  strings(x, 806, 262, 352, 2 + n % 6);
  put(d.title, 60, 138, 700, 84, '#fff', { f: 'Baloo', max: 960 }); if (d.when) put(d.when, 60, 200, 600, 42, '#dcebeb', { max: 960 });
  put(d.big, 54, 392, 700, 176, SUN, { f: 'Baloo', max: 970 }); put(d.label, 60, 458, 600, 48, '#fff', { max: 960 });

  // ---- the card ----
  const top = 520, end = body(false); box(40, top, W - 80, end - top, 40, '#fff'); body(true); return foot(end + 44);

  function body(show) {
    // Measuring and drawing use the same steps, so the card always fits what is in it.
    if (!show) { x.save(); x.beginPath(); x.rect(0, 0, 0, 0); x.clip(); }
    let y = top + 34, first = true;
    const head = (t, cols) => { y += first ? 44 : 84; first = false; put(t, L, y, 700, 50, INK, { f: 'Baloo', max: cols ? 420 : 890 }); if (cols) { put(cols[0], 720, y, 600, 36, SOFT, { align: 'right' }); put(cols[1], Rr, y, 600, 36, SOFT, { align: 'right' }); } y += 30; };
    const rule = () => { x.fillStyle = '#d5dfdf'; x.fillRect(L, y, Rr - L, 2); };
    if (d.pieces.length) {
      head(d.piecesTitle); const w = Rr - L, h = 132, least = 138, big = d.pieces.map(p => Math.max(least, p.v / d.total * w)), extra = big.reduce((a, b) => a + b, 0) - w, room = big.reduce((a, b) => a + b - least, 0);
      const ws = big.map(b => b - (room ? extra * (b - least) / room : 0)), at = []; ws.reduce((a, b, i) => (at[i] = a + b), L);
      x.save(); x.beginPath(); x.roundRect(L, y, w, h, 22); x.clip();
      for (let i = ws.length - 1; i >= 0; i--) { x.beginPath(); x.moveTo(L, y); if (i === ws.length - 1) x.rect(L, y, w, h); else { seam(at[i], y, h, 25); x.lineTo(L, y + h); } x.fillStyle = d.pieces[i].color; x.fill(); }
      x.lineJoin = 'round'; x.lineWidth = 6; x.strokeStyle = '#fff'; for (let i = 0; i < ws.length - 1; i++) { x.beginPath(); seam(at[i], y, h, 25); x.stroke(); }
      x.restore(); d.pieces.forEach((p, i) => { const a = i ? at[i - 1] + 46 : L + 8; put(p.pct ? p.pct + '%' : '<1%', (a + at[i] - 8) / 2, y + h / 2 + 16, 700, 46, p.color === C[1] ? INK : '#fff', { align: 'center', f: 'Baloo', max: at[i] - a - 8, min: 26 }); });
      y += h + 6;
      for (let i = 0; i < d.pieces.length; i += 2) { y += 58; for (const k of [0, 1]) { const p = d.pieces[i + k]; if (!p) continue; const a = L + k * 482; box(a, y - 27, 30, 30, 8, p.color); const v = p.text; x.textAlign = 'left'; const vw = put(v, a + 414, y, 700, 38, INK, { align: 'right' }); put(p.name, a + 46, y, 400, 38, INK, { max: 350 - vw }); } }
    }
    if (d.pieces.length) y += 22;
    const rows = (list, sub) => { for (const [i, e] of list.entries()) { if (i) rule(); y += sub ? 54 : 62; const vw = put(e.amount, Rr, y, 700, 40, INK, { align: 'right' }); put(e.title, L, y, 600, 40, INK, { max: Rr - L - vw - 30 }); y += 44; put(e.sub, L, y, 400, 34, SOFT, { max: 700 }); y += 22; } };
    if (d.list?.length) { head('Every expense'); rows(d.list, true); if (d.more > 0) { y += 40; put(`and ${d.more} more in the app`, L, y, 400, 34, SOFT); } }
    if (d.own) { head('Personal items'); rows(d.own, true); }
    if (d.people.rows.length) { head(d.people.title, d.people.cols); d.people.rows.forEach((p, i) => { if (i) rule(); y += 88; face(p, L + 31, y - 42, 31); put(p.name, L + 82, y - 28, 600, 42, INK, { max: 350 }); put(p.a, 720, y - 28, 600, 40, INK, { align: 'right', max: 230 }); put(p.b, Rr, y - 28, 600, 40, p.good ? '#17713f' : INK, { align: 'right', max: 230 }); }); }
    if (d.settle?.length) {
      head('To settle now');
      for (const p of d.settle) {
        box(L, y, Rr - L, 98, 24, '#dcebeb'); const m = y + 49; face(p.from, L + 54, m, 31); const vw = put(p.amount, Rr - 28, m + 15, 700, 46, INK, { align: 'right', f: 'Baloo' }), max = (Rr - L - vw - 330) / 2;
        const fw = put(p.from.name, L + 98, m + 14, 600, 40, INK, { max }), a = L + 98 + fw + 22; x.strokeStyle = BRAND; x.lineWidth = 6; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(a, m); x.lineTo(a + 52, m); x.moveTo(a + 34, m - 16); x.lineTo(a + 52, m); x.lineTo(a + 34, m + 16); x.stroke();
        face(p.to, a + 106, m, 31); put(p.to.name, a + 150, m + 14, 600, 40, INK, { max }); y += 114;
      }
      y -= 16;
    }
    if (d.line) { y += first ? 20 : 54; first = false; box(L, y, Rr - L, 98, 24, d.line.good ? '#dff1e5' : '#fbe5da'); put(d.line.text, W / 2, y + 64, 700, 44, d.line.good ? '#17713f' : '#ad3f12', { align: 'center', f: 'Baloo' }); y += 98; }
    if (first) { y += 44; put('No entries yet', L, y, 400, 40, SOFT); }
    if (!show) x.restore(); return y + 52;
  }

  // ---- the engraved board, in two pieces, then the app ----
  function foot(y) {
    const h = 330, cut = 716, B = W - 40, qr = (link, cx, cy, size, dark, plate) => {
      const q = qrcode(0, 'M'); q.addData(link); q.make(); const k = q.getModuleCount(), s = Math.floor(size / (k + 8)), t = s * k, p = s * (k + 8); box(cx - p / 2, cy - p / 2, p, p, 14, plate); x.fillStyle = dark;
      for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) if (q.isDark(i, j)) x.fillRect(Math.round(cx - t / 2) + j * s, Math.round(cy - t / 2) + i * s, s, s);
    };
    if (promo?.url) {
      x.save(); x.beginPath(); x.roundRect(40, y, W - 80, h, 26); x.clip(); wood(x, 40, y, W - 80, h);
      x.lineWidth = 7; x.strokeStyle = '#4a2810'; x.lineJoin = 'round'; x.beginPath(); seam(cut, y, h, 34); x.stroke(); x.lineWidth = 2; x.strokeStyle = '#f3d3a0'; x.beginPath(); seam(cut + 5, y, h, 34); x.stroke(); x.restore();
      x.lineWidth = 8; x.strokeStyle = '#4a2810'; x.beginPath(); x.roundRect(40, y, W - 80, h, 26); x.stroke();
      const burn = (t, by, w, s, f) => { put(t, 82, by + 2.5, w, s, '#ffe9c4b0', { max: 610, f }); put(t, 82, by, w, s, '#351a08', { max: 610, f }); };
      burn(promo.name, y + 100, 700, 78, 'Baloo'); let size = 38, l = wrap(promo.line, 610, size); while (l.length > 2 && size > 27) l = wrap(promo.line, 610, --size); l.slice(0, 2).forEach((t, i) => burn(t, y + 158 + i * 46, 600, size)); burn(promo.url.replace(/^https?:\/\//, '').replace(/\/$/, ''), y + h - 46, 700, 50, 'Baloo');
      qr(promo.url, (cut + 44 + B) / 2, y + h / 2, 236, '#2a1305', '#fbecd0'); y += h + 36;
    }
    const fh = app ? 250 : 120; put('SplitContri', 176, y + fh / 2 - 14, 700, 66, '#fff', { f: 'Baloo' }); mark(x, 60, y + fh / 2 - 88, 96);
    put('Split trips, home bills and collections', 60, y + fh / 2 + 62, 600, 38, '#dcebeb', { max: 660 }); if (app) { put(app.replace(/^https?:\/\//, '').replace(/\/$/, ''), 60, y + fh / 2 + 112, 600, 34, SUN, { max: 660 }); qr(app, (cut + 44 + B) / 2, y + fh / 2, 248, '#000', '#fff'); }
    return y + fh + 44;
  }
  function wrap(t, max, size) { font(600, size); const o = ['']; for (const w of t.split(' ')) { const s = (o.at(-1) + ' ' + w).trim(); if (x.measureText(s).width > max && o.at(-1)) o.push(w); else o[o.length - 1] = s; } return o; }
}

// Threads from nail i to nail i × k round a circle.
function strings(x, cx, cy, r, k) {
  const n = 144, p = i => [cx + r * Math.cos(i / n * 2 * Math.PI - Math.PI / 2), cy + r * Math.sin(i / n * 2 * Math.PI - Math.PI / 2)];
  x.lineWidth = 1.6; x.strokeStyle = '#f4bc1c4d'; x.beginPath(); for (let i = 0; i < n; i++) { x.moveTo(...p(i)); x.lineTo(...p(i * k % n)); } x.stroke();
  x.fillStyle = '#f4bc1ca0'; for (let i = 0; i < n; i += 2) { x.beginPath(); x.arc(...p(i), 3.2, 0, 7); x.fill(); }
}
function wood(x, a, b, w, h) {
  let s = 9; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, f = x.createLinearGradient(a, b, a + w, b + h); f.addColorStop(0, '#dcae70'); f.addColorStop(.5, '#cf9a58'); f.addColorStop(1, '#d9a968'); x.fillStyle = f; x.fillRect(a, b, w, h);
  for (let y = b - 40; y < b + h + 40; y += 5 + rnd() * 9) { const p = rnd() * 6, m = 5 + rnd() * 9; x.beginPath(); for (let i = 0; i <= w + 24; i += 24) x.lineTo(a + i, y + Math.sin(i / 210 + p) * m + Math.sin(i / 71 + y / 90) * 3); x.lineWidth = 1 + rnd() * 2.6; x.strokeStyle = `rgba(110,62,22,${.07 + rnd() * .17})`; x.stroke(); }
}
function mark(x, a, b, size) {
  x.save(); x.translate(a, b); x.scale(size / 80, size / 80); x.translate(-14, -14); x.fillStyle = '#dcebeb'; x.fill(new Path2D('M50 14a40 40 0 1 0 0 80z')); x.fillStyle = SUN; x.fill(new Path2D('M58 14a40 40 0 0 1 0 80z')); x.strokeStyle = BRAND; x.lineWidth = 6.5; x.lineCap = 'butt'; x.lineJoin = 'round'; x.stroke(new Path2D('M27 36h23M58 36h23M27 50h23M58 50h23M34 36c15 0 15 28 0 28h-6l18 16')); x.restore();
}
