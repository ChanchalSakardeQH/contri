// Says in words what a save changed, for the history and for WhatsApp messages.
import * as M from './money.js';
import { dayText } from './ui-text.js';

const people = (o, nm) => Object.entries(o ?? {}).filter(([, v]) => v > 0).map(([m, v]) => `${nm(m)} ${M.fmt(v)}`).join(', ');
const had = (it, nm) => Object.entries(it.who ?? {}).filter(([, n]) => n > 0).map(([m, n]) => nm(m) + (n > 1 ? ` ×${n}` : '')).join(', ');
const item = (it, nm) => `${it.name}${it.qty > 1 ? ' ×' + it.qty : ''} ${M.fmt(it.amount)}: ${had(it, nm) || 'nobody'}`;

// nm: member id -> name. words: { cats, via }.
export function details(e, nm, words) {
  const L = [];
  if (e.personal) L.push(`Personal item: ${nm(Object.keys(e.payers)[0])} paid for ${nm(Object.keys(e.shares)[0])}. Not a common expense`);
  else if (e.kind === 'expense') {
    L.push('Paid by: ' + (Object.keys(e.payers).length > 1 ? people(e.payers, nm) : nm(Object.keys(e.payers)[0])), 'Shares: ' + people(e.shares, nm));
    for (const it of e.split?.items ?? []) L.push(item(it, nm));
  } else if (e.kind === 'spend') L.push('Paid by: ' + (e.paidBy === 'fund' ? 'the collection' : nm(e.paidBy)));
  L.push('Date: ' + dayText(e.date)); if (e.via) L.push('Mode: ' + (words.via[e.via] ?? e.via)); if (e.note) L.push('Note: ' + e.note);
  return L;
}
export function changes(a, b, nm, words) {
  const L = [], put = (label, x, y) => { if (x !== y) L.push(`${label}: ${x || 'none'} → ${y || 'none'}`); };
  put('Amount', M.fmt(a.amount), M.fmt(b.amount)); put('Title', a.title ?? '', b.title ?? ''); put('Date', dayText(a.date), dayText(b.date));
  put('Category', words.cats[a.cat] ?? '', words.cats[b.cat] ?? ''); put('Mode', words.via[a.via] ?? '', words.via[b.via] ?? ''); put('Note', a.note ?? '', b.note ?? '');
  if (a.kind === 'expense') {
    put('Type', a.personal ? 'personal item' : 'common expense', b.personal ? 'personal item' : 'common expense');
    put('Paid by', people(a.payers, nm), people(b.payers, nm));
    for (const m of new Set([...Object.keys(a.shares), ...Object.keys(b.shares)])) put(`Share of ${nm(m)}`, M.fmt(a.shares[m] ?? 0), M.fmt(b.shares[m] ?? 0));
    const x = (a.split?.items ?? []).map(i => item(i, nm)), y = (b.split?.items ?? []).map(i => item(i, nm));
    for (const i of x) if (!y.includes(i)) L.push('Item before: ' + i); for (const i of y) if (!x.includes(i)) L.push('Item now: ' + i);
  } else { put('Paid by', a.paidBy === 'fund' ? 'the collection' : a.paidBy ? nm(a.paidBy) : '', b.paidBy === 'fund' ? 'the collection' : b.paidBy ? nm(b.paidBy) : ''); put('From', a.from ? nm(a.from) : '', b.from ? nm(b.from) : ''); put('To', a.to ? nm(a.to) : '', b.to ? nm(b.to) : ''); }
  return L;
}

// ---- WhatsApp ----
let home91 = true; export const phonesFromIndia = v => { home91 = v; };
export function phone(text) {   // -> digits with country code, '' for empty, null if wrong. In India ten digits are enough.
  const s = String(text ?? '').trim(); if (!s) return '';
  const d = s.replace(/[\s().-]/g, ''); if (!/^\+?\d+$/.test(d)) return null;
  const n = d.replace(/^\+/, '').replace(/^0+/, '');
  if (/^[6-9]\d{9}$/.test(n) && !d.startsWith('+')) return home91 ? '91' + n : null;
  return /^91/.test(n) ? (/^91[6-9]\d{9}$/.test(n) ? n : null) : /^[1-9]\d{7,14}$/.test(n) && (d.startsWith('+') || n.length > 10) ? n : null;
}
export const waLink = (text, to = '') => `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
export function message(group, link, lines) {   // lines: [{ who, text, diff }]
  const out = [`*${group}*`];
  for (const l of lines) { out.push('', `${l.who} ${l.text}`); const d = l.diff ?? []; for (const x of d.slice(0, 12)) out.push('• ' + x); if (d.length > 12) out.push(`• and ${d.length - 12} more`); }
  if (link) out.push('', link);
  return out.join('\n').slice(0, 3500);
}
