// The WhatsApp reports, as plain text with WhatsApp's *bold*.
import * as M from './money.js';
import { dayText, monthText } from './ui-text.js';

const rupee = g => (g.cur || 'INR') === 'INR';   // UPI works only in rupees
// o: { g, entries, month ('' = all), nm, ids, cats, via, link }
export function detailed({ g, entries, month, nm, ids, via, link }) {
  const all = M.live(entries), es = (month ? all.filter(e => e.date.startsWith(month)) : all).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt), L = [`*${g.name}*`];
  const days = es.map(e => e.date), rs = M.fmt, list = o => Object.entries(o).filter(([, v]) => v > 0).map(([m, v]) => `${nm(m)} ${rs(v)}`).join(', ');
  L.push(month ? monthText(month) : days.length ? (days[0] === days.at(-1) ? dayText(days[0]) : `${dayText(days[0])} to ${dayText(days.at(-1))}`) : 'No entries yet');
  const head = t => L.push('', `*${t}*`), byDay = (l, line) => { let d = ''; for (const e of l) { if (e.date !== d) { d = e.date; L.push(`_${dayText(d)}_`); } line(e); } };
  if (g.kind === 'fund') {
    const f = M.fund(ids, g.dues, all), spent = es.filter(e => e.kind === 'spend'), got = es.filter(e => e.kind === 'contribution'), late = f.people.filter(p => p.pending);
    head('Summary'); L.push(`Collected ${rs(f.collected)} of ${rs(f.target)}`, `Spent ${rs(f.spent)}`, `In hand ${rs(f.inHand)}`);
    if (got.length) { head('Contributions received'); byDay(got, e => L.push(`• ${nm(e.from)} ${rs(e.amount)}${via[e.via] ? ` (${via[e.via]})` : ''}`)); }
    if (spent.length) { head('Spending'); byDay(spent, e => { L.push(`• ${e.title} ${rs(e.amount)}, ${e.paidBy === 'fund' ? 'from the collection' : `${nm(e.paidBy)} paid from pocket`}`); if (e.note) L.push(`   Note: ${e.note}`); }); }
    const back = Object.entries(f.pocket).filter(([, v]) => v > 0); if (back.length) { head('To pay back'); back.forEach(([m, v]) => L.push(`${nm(m)} ${rs(v)}`)); }
    if (late.length) { head(`Still to pay: ${rs(f.pending)}`); late.forEach(p => L.push(`${nm(p.m)} ${rs(p.pending)}`)); const u = rupee(g) && g.members[g.dues.payTo]?.upi; if (u) L.push(`UPI: ${u}`); }
  } else {
    const common = es.filter(e => e.kind === 'expense' && !e.personal), own = es.filter(e => e.personal), pays = es.filter(e => e.kind === 'settlement'), sum = l => l.reduce((a, e) => a + e.amount, 0), per = M.perPerson(es);
    if (common.length) {
      head(`Common expenses: ${rs(sum(common))}`);
      byDay(common, e => {
        const p = Object.keys(e.payers), v = Object.values(e.shares).filter(x => x > 0), even = v.length > 1 && Math.max(...v) - Math.min(...v) <= 1;
        L.push(`• ${e.title} ${rs(e.amount)}, paid by ${p.length > 1 ? list(e.payers) : nm(p[0])}`);
        if (e.split?.items?.length) for (const i of e.split.items) L.push(`   ${i.name}${i.qty > 1 ? ' ×' + i.qty : ''} ${rs(i.amount)}: ${Object.keys(i.who).filter(m => i.who[m]).map(nm).join(', ')}`);
        L.push(even ? `   ${rs(Math.max(...v))} each: ${Object.keys(e.shares).filter(m => e.shares[m]).map(nm).join(', ')}` : `   Shares: ${list(e.shares)}`);
        if (e.note) L.push(`   Note: ${e.note}`);
      });
    }
    if (own.length) { head(`Personal items: ${rs(sum(own))}`); L.push('Paid for one person, not shared'); byDay(own, e => { L.push(`• ${e.title} ${rs(e.amount)}, ${nm(Object.keys(e.payers)[0])} paid for ${nm(Object.keys(e.shares)[0])}`); if (e.note) L.push(`   Note: ${e.note}`); }); }
    if (pays.length) { head('Payments between members'); byDay(pays, e => L.push(`• ${nm(e.from)} paid ${nm(e.to)} ${rs(e.amount)}${via[e.via] ? ` (${via[e.via]})` : ''}`)); }
    if (common.length) { head('Common expenses by person'); for (const m of ids) if (per[m] && (per[m].paid || per[m].share)) L.push(`${nm(m)}: paid ${rs(per[m].paid)}, share ${rs(per[m].share)}`); }
    L.push(...settle(g, all, nm, ids, true));
  }
  if (link) L.push('', `Open this group: ${link}`);
  return L.join('\n');
}

function settle(g, all, nm, ids, everyone) {
  const bal = M.balances(ids, all), plan = M.settlePlan(bal), L = [];
  if (everyone) { L.push('', '*Balance today*'); for (const m of ids) if (bal[m]) L.push(`${nm(m)} ${bal[m] > 0 ? 'gets' : 'owes'} ${M.fmt(Math.abs(bal[m]))}`); if (!plan.length) L.push('Everyone is settled.'); }
  if (plan.length) { L.push('', '*To settle*'); for (const p of plan) L.push(`${nm(p.from)} pays ${nm(p.to)} ${M.fmt(p.amount)}${rupee(g) && g.members[p.to]?.upi ? ` (UPI: ${g.members[p.to].upi})` : ''}`); } else if (!everyone) L.push('', 'Everyone is settled.');
  return L;
}

export function short({ g, entries, nm, ids, link }) {
  const all = M.live(entries), L = [`*${g.name}*`];
  if (g.kind === 'fund') {
    const f = M.fund(ids, g.dues, all), p = f.people.filter(x => x.pending);
    L.push(`Collected ${M.fmt(f.collected)} of ${M.fmt(f.target)}`, `Spent ${M.fmt(f.spent)}, in hand ${M.fmt(f.inHand)}`); if (p.length) L.push('', '*Still to pay*', ...p.map(x => `${nm(x.m)} ${M.fmt(x.pending)}`));
  } else L.push(`Common expenses ${M.fmt(M.totalsBy(all, () => 'x')[0]?.[1] ?? 0)}`, ...settle(g, all, nm, ids, false));
  if (link) L.push('', `Open this group: ${link}`);
  return L.join('\n');
}
