// Turns words read from a bill (with their positions) into date, items and total.
// Several readings of the same photo can be given. Doubtful digits are settled by the bill's own sums:
// quantity x rate = amount, items = sub total, sub total + tax = total.

const MAP = { O: '0', o: '0', D: '0', Q: '0', l: '1', I: '1', i: '1', '|': '1', '[': '1', ']': '1', '!': '1', '}': '1', '{': '1', S: '5', s: '5', B: '8', Z: '2', z: '2', g: '9', q: '9', '$': '?', '#': '?', '%': '?', '&': '?', '£': '?', '¥': '?', '§': '?', '€': '?' };
const val = s => Math.round(parseFloat(s) * 100);

// "57.20" -> exact value. "81%" -> pattern 81? that only counts when the sums confirm it.
export function readNumber(raw) {
  const digits = (raw.match(/\d/g) ?? []).length; if (!digits) return null;
  let s = raw.replace(/^(rs\.?|₹|inr)/i, '').replace(/^[-–—_.,:;'"“”‘’*~+=()\\/]+|[-–—_,:;'"“”‘’*~+=()\\/]+$/g, '').replace(/\.$/, '');
  if (!s) return null;
  let t = [...s].map(c => /[\d.,:?]/.test(c) ? c : MAP[c] ?? '!').join('');
  if (t.includes('!')) return null;
  if (/^\d{1,3}(,\d{2,3})+(\.|$)/.test(t)) t = t.replace(/,/g, '');
  t = t.replace(/[,:](?=[\d?]{2}$)/, '.');
  if (!/^[\d?]{1,7}(\.[\d?]{1,2})?$/.test(t)) return null;
  return t.includes('?') ? { pat: t } : { v: val(t), s: t, sure: digits === s.replace(/[.,:]/g, '').length };
}
const fits = (n, v) => { if (!n) return false; if (n.v != null) return n.v === v; const [r, p] = n.pat.split('.'), R = String(Math.floor(v / 100)), P = String(v % 100).padStart(2, '0'); const m = (a, b) => a.length === b.length && [...a].every((c, i) => c === '?' || c === b[i]); return m(r, R) && (p == null ? P === '00' : m(p.padEnd(2, '0'), P)); };

// Groups words into rows, allowing for a photo taken at a slight angle.
function toRows(words, height) {
  const w = words.filter(x => x.t.trim()).map(x => ({ t: x.t.trim(), x0: x.x0, x1: x.x1, y: (x.y0 + x.y1) / 2, h: x.y1 - x.y0, x: (x.x0 + x.x1) / 2, c: x.c ?? 80 }));
  if (!w.length) return [];
  const hs = w.map(x => x.h).sort((a, b) => a - b), H = hs[hs.length >> 1] || 1;
  // slope of the text at a given height, from neighbouring words
  let n = 0, sy = 0, ss = 0, syy = 0, sys = 0;
  for (const a of w) { const b = w.filter(o => o.x0 > a.x1 - 2 && Math.abs(o.y - a.y) < H * 0.6 && o.x0 - a.x1 < H * 9).sort((p, q) => p.x0 - q.x0)[0]; if (!b) continue; const s = (b.y - a.y) / (b.x - a.x); if (Math.abs(s) > 0.12) continue; const k = b.x - a.x; n += k; sy += a.y * k; ss += s * k; syy += a.y * a.y * k; sys += a.y * s * k; }
  const den = n * syy - sy * sy, m = den > 1e-6 * syy * n ? (n * sys - sy * ss) / den : 0, c = n ? (ss - m * sy) / n : 0, mid = (Math.min(...w.map(x => x.x0)) + Math.max(...w.map(x => x.x1))) / 2;
  for (const x of w) x.yy = x.y - (c + m * x.y) * (x.x - mid);
  w.sort((a, b) => a.yy - b.yy); const rows = [];
  for (const x of w) { const r = rows.at(-1); if (r && Math.abs(x.yy - r.y) < Math.max(H, Math.min(r.h, x.h)) * 0.55) { r.w.push(x); r.y = r.w.reduce((a, q) => a + q.yy, 0) / r.w.length; } else rows.push({ y: x.yy, h: x.h, w: [x] }); }
  for (const r of rows) { r.w.sort((a, b) => a.x0 - b.x0); r.text = r.w.map(x => x.t).join(' '); r.y /= height; r.H = H / height; }
  return rows;
}

const LABEL = {
  sub: /\b[s5g][uo][bh6]\W*t[o0]t/i, total: /t[o0]t[a-z4]?[l1i|h]?|amount\s*pay|net\s*(amt|amount|pay)|grand/i,
  tax: /[csi][g68e][s5][t7]|[c6s5][g6][s5]\W?[t7]|\bgst\b|\bvat\b|\btax\b|service|cess|packing|deliver|discount|round/i,
  head: /partic|descr|\bitem|\bq?ty\b|\brate\b|\bam[ou]*nt\b|a[mw]ount/i,
};
const words = s => s.split(/\s+/).map(x => x.replace(/^[^A-Za-z0-9(]+|[^A-Za-z0-9).]+$/g, '')).filter(x => /^[A-Za-z(][A-Za-z&'’().,/-]*$/.test(x) && x.length > 1);
const title = s => s.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_, a, b) => a + b.toUpperCase());

function readRow(r) {
  const k = LABEL.sub.test(r.text) ? 'sub' : LABEL.total.test(r.text) && !/subt/i.test(r.text) ? 'total' : LABEL.tax.test(r.text) ? 'tax' : null;
  const nums = []; let i = r.w.length - 1, skipped = 0;
  // numbers at the right end of the row; one unreadable speck may sit between them
  for (; i >= 0 && nums.length < 4; i--) { const t = r.w[i].t, n = readNumber(t); if (n) nums.unshift({ ...n, raw: t }); else if (!/[A-Za-z]{2}/.test(t) && t.length < 3 && skipped++ < 2) continue; else break; }
  // The name ends at the first wide gap. What follows is usually a stamp or a crease.
  let end = i + 1; for (let j = 1; j <= i; j++) if (r.w[j].x0 - r.w[j - 1].x1 > r.h * 1.7 && words(r.w.slice(0, j).map(x => x.t).join(' ')).length) { end = j; break; }
  const kept = r.w.slice(0, end).filter(x => x.c > 25 && (x.c > 55 || x.t.replace(/[^A-Za-z]/g, '').length > 2) && words(x.t).length), name = words(kept.map(x => x.t).join(' '));
  return { ...r, kind: k, nums, name, score: kept.reduce((a, x) => a + x.t.length * (0.6 + x.c / 100), 0) };
}

// Could the printed number be v with one character misread or lost? Anything further off is a coincidence, not a correction.
const oneOff = (n, v) => {
  if (!n || n.v == null) return true;
  const a = n.s.replace(/\.0*$/, ''), b = String(v / 100);
  if (a.length === b.length) return [...a].filter((c, i) => c !== b[i]).length <= 1;
  const [x, y] = a.length < b.length ? [a, b] : [b, a]; return y.length - x.length === 1 && (y.startsWith(x) || y.endsWith(x));
};

// All sensible ways to read quantity, rate and amount from one row.
function amounts(nums) {
  const out = new Map(), put = (v, s, qty, rate) => { if (v > 0 && v < 1e8 && (out.get(v)?.s ?? 0) < s) out.set(v, { v, s, qty, rate }); };
  if (!nums.length) return out;
  const last = nums.at(-1), rest = nums.slice(0, -1), pairs = [];
  if (last.v != null) { put(last.v, last.sure ? 1 : 0.6, 1, last.v); if (/^\D/.test(last.raw) && /\d{2}/.test(last.raw)) { const n = readNumber(last.raw.slice(1)); if (n?.v != null) put(n.v, 0.5, 1, n.v); } }
  const split = (n, more) => { if (n?.v == null) return; for (const c of [1, 2]) { const q = n.s.slice(0, c), r = n.s.slice(c); if (/^[1-9]\d?$/.test(q) && /^\d/.test(r) && +r > 0) pairs.push([+q, val(r), more]); } };
  const all = [...rest, last];
  for (let i = 0; i + 1 < all.length; i++) { const q = all[i], r = all[i + 1]; if (q.v == null || r.v == null || i + 1 >= all.length - 1) continue; const whole = n => n.v % 100 === 0 && n.v > 0 && n.v <= 9900; if (whole(q) && !(q.s.includes('.') && whole(r) && !r.s.includes('.'))) pairs.push([q.v / 100, r.v, 0.7]); else if (whole(r)) pairs.push([r.v / 100, q.v, 0.7]); }
  for (const n of rest) split(n, 0.4);
  for (const n of rest) if (n.v != null) {
    pairs.push([1, n.v, 0.3]);
    const q = last.v != null && n.v >= 1000 ? Math.round(last.v / n.v) : 0; if (q > 1 && q < 11 && Math.abs(q * n.v - last.v) <= 2) put(last.v, 2, q, n.v);   // quantity unreadable
  }
  if (last.v != null && last.sure && rest[0]?.v >= 200 && rest[0].v <= 900 && rest[0].v % 100 === 0) put(last.v, 1.2, rest[0].v / 100, Math.round(last.v / rest[0].v * 100));
  for (const [q, r, s] of pairs) {
    const v = Math.round(q * r); if (oneOff(last, v)) put(v, s, q, r);
    if (fits(last, v)) put(v, 3, q, r);
    else if (last.v != null && last.sure && Math.abs(last.v - v) <= Math.max(2, q * 6)) put(last.v, 2.6, q, Math.round(last.v / q));   // rate printed rounded
    else if (last.v != null && last.sure && q > 1 && Math.abs(last.v - v) <= last.v * 0.03) put(last.v, 1.6, q, Math.round(last.v / q));   // one digit of the rate misread
  }
  return out;
}

export function parseBill(readings, today = new Date()) {
  const all = readings.map(r => toRows(r.words, r.height).map(readRow)).filter(r => r.length);
  if (!all.length) return { items: [], total: 0, notes: ['No text could be read.'], checked: false };
  // Put the same printed row from each reading together.
  const rows = [];
  for (const r of all.flat().sort((a, b) => a.y - b.y)) { const at = rows.find(g => Math.abs(g.y - r.y) < r.H * 0.62 && !g.all.some(o => all.some(x => x.includes(o) && x.includes(r)))); if (at) { at.all.push(r); at.y = at.all.reduce((a, q) => a + q.y, 0) / at.all.length; } else rows.push({ y: r.y, all: [r] }); }
  rows.sort((a, b) => a.y - b.y);
  const vote = g => { const c = {}; for (const r of g.all) if (r.kind) c[r.kind] = (c[r.kind] ?? 0) + 1; return c.sub ? 'sub' : Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null; };
  for (const g of rows) { g.kind = vote(g); g.text = g.all.map(r => r.text).join(' '); g.best = [...g.all].sort((a, b) => b.score - a.score)[0]; }

  const dates = {}, y0 = today.getFullYear();
  for (const m of all.flat().map(r => r.text).join('\n').matchAll(/(\d{1,2})\s?[/.-]\s?(\d{1,2})\s?[/.-]\s?(20\d{2}|\d{2})\b/g)) {
    const d = +m[1], mo = +m[2], y = +m[3] < 100 ? 2000 + +m[3] : +m[3], t = new Date(y, mo - 1, d);
    if (y >= y0 - 2 && t.getMonth() === mo - 1 && t.getDate() === d && t <= new Date(+today + 864e5)) { const k = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`; dates[k] = (dates[k] ?? 0) + 1; }
  }
  const date = Object.entries(dates).sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0]?.[0] ?? '';

  let from = rows.findIndex(g => g.all.some(r => (r.text.match(new RegExp(LABEL.head, 'gi')) ?? []).length > 1 && r.nums.length < 2));
  const meta = /\b(date|bill|table|time|gst(in)?|phone|ph|mob|invoice|kot|fssai|order|token|w\.?\s?no|t\.?\s?no)\b/i;
  if (from < 0) { from = -1; rows.forEach((g, i) => { if (i < rows.length * 0.5 && meta.test(g.text) && !['sub', 'total'].includes(g.kind)) from = i; }); }
  let to = rows.findIndex((g, i) => i > from && ['sub', 'total', 'tax'].includes(g.kind)); if (to < 0) to = rows.length;

  let merchant = ''; for (const g of rows.slice(0, from < 0 ? 3 : from)) { const w = g.best.name.join(' '); if (w.replace(/[^A-Za-z]/g, '').length >= 4 && !/dupl|cate\b|invoice|receipt|original|welcome|cash|copy/i.test(g.text) && !meta.test(g.text)) { merchant = title(w); break; } }

  const items = [];
  for (const g of rows.slice(from + 1, to)) {
    const c = new Map(); for (const r of g.all) for (const [v, o] of amounts(r.nums)) { const p = c.get(v); c.set(v, p ? { ...(o.s > p.s ? o : p), s: Math.max(p.s, o.s) + 0.5 } : o); }
    const name = g.best.name.join(' '), letters = name.replace(/[^A-Za-z]/g, '').length;
    if (c.size && (letters > 1 || [...c.values()].some(o => o.s >= 3))) items.push({ name: title(name) || 'Item', c: [...c.values()].sort((a, b) => b.s - a.s).slice(0, 6), y: g.y });
    else if (letters > 2 && items.length && g.all.length >= all.length / 2 && g.best.w[0].c > 40 && g.y - items.at(-1).y < 0.05) items.at(-1).name = (items.at(-1).name + ' ' + title(g.best.name.filter(w => w.length > 2).join(' '))).slice(0, 60);
  }

  const last = g => g.all.map(r => r.nums.at(-1)).filter(Boolean), subs = [], totals = [], taxes = [], gst = [];   // gst: every reading of each GST line
  // A sub total whose label could not be read looks like one more item that equals everything above it.
  for (let i = 2; i < items.length; i++) { const sum = items.slice(0, i).reduce((a, x) => a + x.c[0].v, 0), hit = items[i].c.find(c => Math.abs(c.v - sum) <= 1); if (hit && items[i].name.replace(/[^A-Za-z]/g, '').length < 6) { subs.push({ v: hit.v, sure: true }); totals.push(...items.slice(i + 1).flatMap(x => x.c.slice(0, 1).map(c => ({ v: c.v, sure: true })))); items.length = i; } }
  rows.slice(to).forEach(g => { if (g.kind === 'sub') subs.push(...last(g)); else if (g.kind === 'total') totals.push(...last(g)); else if (g.kind === 'tax' && !/\bno\b|n0/i.test(g.text)) { const t = {}; for (const n of last(g)) if (n.v != null) t[n.v] = (t[n.v] ?? 0) + (n.sure ? 1 : 0.5); const b = Object.entries(t).sort((a, c) => c[1] - a[1])[0]; if (b && !/discount|less|round|serv|pack|deliv|tip/i.test(g.text)) gst.push(last(g)); if (b) taxes.push({ v: /discount|less/i.test(g.text) ? -b[0] : +b[0], gst: gst.at(-1) && !/discount|less|round|serv|pack|deliv|tip/i.test(g.text) }); } });
  let tax = taxes.reduce((a, b) => a + b.v, 0);

  // Try the readings of every row together and keep the set that agrees with the printed sums.
  let sums = new Map([[0, { s: 0, pick: [] }]]);
  for (const it of items) { const n = new Map(); for (const [v, o] of sums) for (const c of it.c) { const k = v + c.v, s = o.s + c.s; if ((n.get(k)?.s ?? -1) < s) n.set(k, { s, pick: [...o.pick, c] }); } sums = n.size > 4000 ? new Map([...n].sort((a, b) => b[1].s - a[1].s).slice(0, 4000)) : n; }
  let best = null;
  if (items.length) for (const [v, o] of sums) {
    const sub = subs.some(n => fits(n, v)), exact = subs.some(n => n.v === v), tot = totals.some(n => n.v != null && Math.abs(v + tax - n.v) <= 100) || totals.some(n => fits(n, v)), s = o.s + (exact ? 6 : sub ? 4 : 0) + (tot ? 4 : 0);
    if (!best || s > best.s) best = { s, v, pick: o.pick, sub, tot };
  }
  // GST is a fixed share of the sub total and its two halves are equal, so a misread digit can be recognised.
  let taxOk = true;
  if (best) {
    const other = taxes.reduce((a, b) => a + (b.gst ? 0 : b.v), 0);
    if (gst.length) {
      const rate = [2.5, 6, 9, 14, 5, 12, 18].map(p => ({ v: Math.round(best.v * p / 100), p })).map(o => ({ ...o, hits: gst.filter(l => l.some(n => n.v != null && Math.abs(n.v - o.v) <= 2)).length })).sort((a, b) => b.hits - a.hits)[0];
      if (rate.hits) { tax = other + rate.v * (rate.p < 5 || gst.length > 1 ? Math.max(2, Math.min(gst.length, 2)) : 1); } else taxOk = false;
    }
  }
  const base = best?.v ?? subs.find(n => n.v != null)?.v ?? 0, goal = base + tax, notes = [];
  // The amount paid is the last printed total that is not far above the items. Otherwise work it out.
  const count = v => totals.filter(n => n.v === v).length, near = totals.filter(n => n.v != null && base && n.v >= base * 0.7 && n.v <= base * 1.35);
  let guessed = false, total = [...near].reverse().find(n => Math.abs(goal - n.v) <= 100 && (n.v !== base || !tax))?.v ?? [...near].reverse().sort((a, b) => count(b.v) - count(a.v)).find(n => n.v > base)?.v;
  if (total == null && base) { total = tax ? Math.round(goal / 100) * 100 : base; guessed = !near.some(n => n.v === base); }
  if (total == null) total = Math.max(0, ...totals.filter(n => n.sure).map(n => n.v));
  // Agreeing sums only count when nearly every amount was read directly, not adjusted.
  const checked = !!best && (best.sub || best.tot) && best.pick.every(c => c.s >= 0.5) && best.pick.filter(c => c.s < 1).length <= Math.floor(best.pick.length / 4);
  if (!items.length) notes.push('No items could be read. Add them by hand, or split another way.');
  else if (!checked) notes.push('The items don’t add up to a printed total. Check each amount.');
  if (guessed && total) notes.push(taxOk ? 'The printed total could not be read, so this one is worked out from the items and tax.' : 'The total and tax could not be read clearly. Type the total from the bill.');
  return { merchant: items.length || total ? merchant : '', date, total, checked, guessed, notes, items: items.map((it, i) => { const c = best.pick[i]; return { name: it.name.slice(0, 60), qty: c.qty, amount: c.v }; }) };
}
