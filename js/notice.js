// What people agree to before SplitContri uses their data. Change NOTICE when the meaning changes: everyone is then asked again.
export const NOTICE = '2026-12-30';
export const USES = [
  ['Name, email, photo link and account ID from Google', 'to sign you in and show who added what'],
  ['UPI ID and WhatsApp number, only if you add them', 'so that people in your groups can pay you and message you'],
  ['Groups, names, expenses, payments, notes and bill photos you add', 'to keep the shared record and work out who owes whom'],
  ['People you pick from your contacts', 'to add them to your group'],
  ['History of changes', 'so that everyone can see who changed what'],
  ['Internet address and type of device', 'used by Google to keep sign-in secure'],
];
const KEY = 'sc-ok';
// Kept on this device too, so that the app opens without internet and does not ask twice.
export const mine = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
export const keep = uid => { try { localStorage.setItem(KEY, JSON.stringify({ v: NOTICE, uid })); } catch { /* private mode */ } };
export const forget = () => { try { localStorage.removeItem(KEY); } catch { /* private mode */ } };

// Everything about one person, in plain words, from what the app already shows them.
// o: { user, profile, groups, entries(gid), activity(gid), nm(g, mid), money(g, amount), label(g, e), date(ms) }
export function myData(o) {
  const { user, profile: p, groups } = o, day = v => v ? o.date(v) : null, tidy = x => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)));
  return {
    'About this file': 'Your data in SplitContri. Amounts are in the currency of each group.',
    Made: o.date(Date.now()),
    Account: tidy({ Name: user.name, Email: user.email, 'Account ID': user.uid }),
    Profile: tidy({ Name: p?.name, 'UPI ID': p?.upi, 'WhatsApp number': p?.phone && '+' + p.phone }),
    Agreement: p?.agreed ? { 'Privacy notice of': p.agreed.v, 'Agreed on': day(p.agreed.at), '18 or older': 'Yes' } : 'None recorded',
    Groups: groups.map(g => {
      const mid = Object.keys(g.members).find(m => g.members[m].uid === user.uid), me = g.members[mid] ?? {}, has = x => x && typeof x === 'object' && Object.hasOwn(x, mid), who = x => x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([m, v]) => [o.nm(g, m), o.money(g, v)])) : null;
      const about = e => e.createdBy === user.uid || has(e.payers) || has(e.shares) || [e.from, e.to, e.paidBy].includes(mid);
      return tidy({
        Group: g.name, Currency: g.cur || 'INR', 'Your name here': me.name, 'Your UPI ID here': me.upi, 'Your WhatsApp number here': me.phone && '+' + me.phone, Admin: g.adminUids.includes(user.uid) ? 'Yes' : 'No',
        'Entries you added or are part of': o.entries(g.id).filter(about).map(e => tidy({ Date: e.date, Entry: o.label(g, e), Amount: o.money(g, e.amount), 'Added by you': e.createdBy === user.uid ? 'Yes' : 'No', 'Paid by': who(e.payers) ?? (e.paidBy && e.paidBy !== 'fund' ? o.nm(g, e.paidBy) : e.from ? o.nm(g, e.from) : null), Shares: who(e.shares), To: e.to ? o.nm(g, e.to) : null, Note: e.note, 'Bill photos': (e.bills ?? []).map(b => b.name), 'In the recycle bin': e.deleted ? 'Yes' : null })),
        'Changes you made': o.activity(g.id).filter(x => x.by === user.uid).map(x => `${o.date(x.at)}: ${x.text}`),
      });
    }),
  };
}
