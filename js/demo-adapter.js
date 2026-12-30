// Demo mode: sample groups kept on this device only. Same actions as the live app, no account needed.
import { applyOps } from './core.js';
const KEY = 'splitcontri-demo-1';
const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function sample(uid = 'you') {
  const db = {}, t = Date.now(), H = 36e5;
  const group = (id, o) => {
    const code = id.padEnd(20, 'x');
    db[`groups/${id}`] = { memberUids: [uid], adminUids: [uid], createdBy: uid, inviteCode: code, closed: false, createdAt: t - 40 * 24 * H, ...o };
    db[`invites/${code}`] = { gid: id, name: o.name, kind: o.kind, open: Object.fromEntries(Object.entries(o.members).filter(([, m]) => !m.uid).map(([k, m]) => [k, m.name])) };
  };
  let n = 0;
  const entry = (gid, o) => { const id = 'e' + (++n); db[`groups/${gid}/entries/${id}`] = { bills: [], createdBy: uid, createdAt: t - n * H, updatedAt: t - n * H, updatedBy: uid, note: '', ...o }; };
  const exp = (gid, title, cat, rs, date, payers, shares, mode = 'equal') => entry(gid, { kind: 'expense', title, cat, amount: rs * 100, date, payers: p100(payers), shares: p100(shares), split: { mode, parts: mode === 'equal' ? Object.fromEntries(Object.keys(shares).map(k => [k, 1])) : p100(shares) } });
  const p100 = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 100)]));

  group('demoGoa', { name: 'Goa trip', kind: 'shared', color: 1, updatedAt: t - 2 * H, members: { m1: { name: 'You', uid, upi: '' }, m2: { name: 'Asha', upi: 'asha@okaxis' }, m3: { name: 'Imran', upi: 'imran@ybl' }, m4: { name: 'Neha' } } });
  exp('demoGoa', 'Beach shack dinner', 'food', 3240, day(2), { m2: 3240 }, { m1: 810, m2: 810, m3: 810, m4: 810 });
  exp('demoGoa', 'Guest house, 2 nights', 'stay', 9600, day(3), { m1: 9600 }, { m1: 2400, m2: 2400, m3: 2400, m4: 2400 });
  exp('demoGoa', 'Scooter rent and petrol', 'travel', 2100, day(3), { m3: 2100 }, { m1: 1050, m3: 1050 });
  entry('demoGoa', { kind: 'settlement', from: 'm4', to: 'm1', amount: 150000, date: day(1), via: 'upi' });

  group('demoFlat', { name: 'Flat 704', kind: 'home', color: 0, updatedAt: t - 9 * H, members: { m1: { name: 'You', uid, upi: '' }, m2: { name: 'Rohit', upi: 'rohit@okhdfcbank' }, m3: { name: 'Sameer' } } });
  exp('demoFlat', 'Vegetables and milk', 'groceries', 865, day(1), { m2: 865 }, { m1: 288.34, m2: 288.33, m3: 288.33 });
  exp('demoFlat', 'Gas cylinder', 'gas', 930, day(6), { m1: 930 }, { m1: 310, m2: 310, m3: 310 });
  const rec = (id, o) => { db[`groups/demoFlat/recurring/${id}`] = { active: true, createdBy: uid, createdAt: t, updatedAt: t, split: { mode: 'equal', parts: { m1: 1, m2: 1, m3: 1 } }, note: '', ...o }; };
  rec('r1', { title: 'Rent', cat: 'rent', amount: 2700000, varies: false, day: 1, payer: 'm1', since: day(0).slice(0, 7) });
  rec('r2', { title: 'Electricity bill', cat: 'power', amount: 0, varies: true, day: 1, payer: 'm2', since: day(0).slice(0, 7) });

  const mem = { m1: { name: 'You', uid, upi: 'you@okicici' }, m2: { name: 'Kulkarni family' }, m3: { name: 'Shaikh family' }, m4: { name: 'D’Souza family' }, m5: { name: 'Reddy family' }, m6: { name: 'Patil family' } };
  group('demoPuja', { name: 'New Year get-together', kind: 'fund', color: 3, updatedAt: t - 20 * H, members: mem, dues: { each: 50000, per: { m5: 30000 }, payTo: 'm1', by: '' } });
  for (const [m, rs, d] of [['m1', 500, 5], ['m2', 500, 4], ['m3', 500, 4], ['m5', 100, 2]]) entry('demoPuja', { kind: 'contribution', from: m, amount: rs * 100, date: day(d), via: m === 'm2' ? 'cash' : 'upi' });
  entry('demoPuja', { kind: 'spend', title: 'Sound system advance', cat: 'fun', amount: 60000, paidBy: 'fund', date: day(2) });
  entry('demoPuja', { kind: 'spend', title: 'Lights and flowers', cat: 'decor', amount: 34000, paidBy: 'm3', date: day(1) });
  for (const [g, s] of [['demoGoa', 'added Beach shack dinner, ₹3,240'], ['demoFlat', 'added Vegetables and milk, ₹865'], ['demoPuja', 'recorded ₹500 from Kulkarni family']]) db[`groups/${g}/activity/a1`] = { by: uid, at: t - 2 * H, text: s };
  return db;
}

export class DemoAdapter {
  mode = 'demo'; user = { uid: 'you', name: 'You', email: 'you@example.com' }; onError = () => {}; onOutbox = () => {}; bills = new Map(); subs = new Set(); canUpload = true;
  constructor() {
    try { this.db = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage blocked: keep in memory */ }
    this.db ??= sample();
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.db)); } catch { /* full or blocked */ } for (const f of [...this.subs]) f(); }
  reset() { this.db = sample(); this.save(); }
  watchAuth(cb) { cb(this.user); }
  async signIn() {} async signOut() {}
  async commit(ops) { this.db = applyOps(this.db, ops); this.save(); }
  async get(p) { return structuredClone(this.db[p] ?? null); }
  sub(fn) { this.subs.add(fn); fn(); return () => this.subs.delete(fn); }
  watchDoc(p, cb) { return this.sub(() => cb(structuredClone(this.db[p] ?? null))); }
  under(prefix) { const n = prefix.split('/').length; return Object.entries(this.db).filter(([p]) => p.startsWith(prefix) && p.split('/').length === n).map(([p, d]) => ({ id: p.split('/').pop(), ...structuredClone(d) })); }
  watchGroups(cb) { return this.sub(() => cb(this.under('groups/').filter(g => g.memberUids.includes(this.user.uid)))); }
  watchMails(g, cb) { return this.sub(() => cb(this.under(`groups/${g}/mails/`))); }
  watchInvites(k, cb) { return this.sub(() => cb(this.under(`mail/${k}/to/`))); }
  watchEntries(g, cb) { return this.sub(() => cb(this.under(`groups/${g}/entries/`))); }
  watchRecurring(g, cb) { return this.sub(() => cb(this.under(`groups/${g}/recurring/`))); }
  async history(g, n) { return this.under(`groups/${g}/activity/`).sort((a, b) => b.at - a.at).slice(0, n); }
  watchActivity(g, n, cb) { return this.sub(() => cb(this.under(`groups/${g}/activity/`).sort((a, b) => b.at - a.at).slice(0, n))); }
  watchTrail(g, eid, cb) { return this.sub(() => cb(this.under(`groups/${g}/activity/`).filter(a => a.eid === eid).sort((a, b) => a.at - b.at))); }
  async queueBill(b) { this.bills.set(b.id, `data:${b.mime};base64,${b.data}`); await this.onUploaded(b.gid, b.eid, { id: b.id, name: b.name, mime: b.mime }); }
  async getBill(g, b) { const u = this.bills.get(b.id); if (!u) throw new Error('Demo photos are cleared when the app closes.'); return u; }
}
