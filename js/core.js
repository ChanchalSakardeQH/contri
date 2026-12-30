// All SplitContri actions. Each one becomes a list of writes ("ops") handed to an adapter:
// demo-adapter.js (this device only) or firebase-adapter.js (live sync). tests/rules.test.mjs replays the same
// ops against firestore.rules, so a change here that the rules would refuse fails the tests.

export const NOW = { $: 'now' };
export const DEL = { $: 'del' };
export const add = (...v) => ({ $: 'add', v });
export const remove = (...v) => ({ $: 'remove', v });

const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
export function newId(n = 20) {
  let s = '';
  while (s.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n))) if (b < 224 && s.length < n) s += ABC[b % 56];
  return s;
}
export const clean = (s, n = 80) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

// Two spellings of one Gmail (dots, capitals, +tag) give the same key. Must match myKey() in firestore.rules.
export function mailKey(text) {
  const s = String(text ?? '').trim().toLowerCase(); if (!/^[^\s@/]+@[^\s@/]+\.[a-z]{2,}$/.test(s) || s.length > 120) return null;
  const [a, b] = s.split('@'); return b === 'gmail.com' ? a.replace(/\+.*$/, '').replace(/\./g, '') + '@gmail.com' : s;
}

export class Store {
  constructor(adapter) { this.a = adapter; }
  get uid() { return this.a.user?.uid; }
  myMid(g) { return Object.keys(g.members).find(m => g.members[m].uid === this.uid); }
  isAdmin(g) { return g.adminUids.includes(this.uid); }

  // Every change is saved together with a log line. The changed record points to it (lastLog), and firestore.rules
  // refuses the change if the line is missing, is about something else, or names another person.
  logAs(id, gid, text, eid, more = {}) {
    const diff = (more.diff ?? []).map(d => clean(d, 200)).slice(0, 30);
    return { path: `groups/${gid}/activity/${id}`, set: { by: this.uid, at: NOW, text: clean(text, 300), ...(eid ? { eid } : {}), ...(more.kind ? { kind: more.kind } : {}), ...(diff.length ? { diff } : {}) } };
  }
  touch(gid, patch = {}) { return { path: `groups/${gid}`, update: { ...patch, updatedAt: NOW } }; }
  // A change to the group itself, with its log line.
  change(gid, patch, text, more) { const id = newId(); return [this.touch(gid, { ...patch, lastLog: id }), this.logAs(id, gid, text, null, { kind: 'group', ...more })]; }

  saveProfile({ name, upi, phone = '' }) { return this.a.commit([{ path: `users/${this.uid}`, merge: { name: clean(name, 60), upi: clean(upi, 100), phone, updatedAt: NOW } }]); }
  // Said yes to the privacy notice v, and is 18 or older. The time is the server's.
  agree(v) { return this.a.commit([{ path: `users/${this.uid}`, merge: { agreed: { v, adult: true, at: NOW }, updatedAt: NOW } }], { quiet: true }); }

  // Ops that keep a place for one Google account, and tell that account about it.
  mailOps(gid, gname, mid, name, email, by) {
    const key = mailKey(email);
    return [{ path: `groups/${gid}/mails/${mid}`, set: { email: clean(email, 120).toLowerCase(), key } }, { path: `mail/${key}/to/${gid}`, set: { name: gname, as: name, by, mid } }];
  }
  // A few at a time: the database limits how much one save may look up.
  async sendMails(gid, gname, list, by) { for (let i = 0; i < list.length; i += 4) await this.a.commit(list.slice(i, i + 4).flatMap(x => this.mailOps(gid, gname, x.mid, x.name, x.email, by))); }

  async createGroup({ name, kind, cur = 'INR', color = 0, names = [], dues = null, me }) {
    const gid = newId(), code = newId(), first = newId(), mine = 'm' + newId(8), members = {}, open = {}, per = {}, held = {}, mails = [];
    members[mine] = { name: clean(me.name, 60), uid: this.uid, upi: clean(me.upi, 100), ...(me.phone ? { phone: me.phone } : {}) };
    for (const n of names) {
      const mid = 'm' + newId(8);
      members[mid] = { name: clean(n.name, 60), ...(n.phone ? { phone: n.phone } : {}) }; open[mid] = members[mid].name;
      if (n.due != null) per[mid] = n.due;
      if (n.email) { held[mid] = true; mails.push({ mid, name: members[mid].name, email: n.email }); }
    }
    const g = {
      name: clean(name), kind, cur, color, members, memberUids: [this.uid], adminUids: [this.uid], createdBy: this.uid,
      inviteCode: code, closed: false, lastLog: first, createdAt: NOW, updatedAt: NOW,
    };
    if (kind === 'fund') g.dues = { each: dues?.each ?? 0, per, payTo: mine, by: dues?.by ?? '' };
    await this.a.commit([
      { path: `groups/${gid}`, set: g },
      { path: `invites/${code}`, set: { gid, name: g.name, kind, cur, open, held } },
      this.logAs(first, gid, 'created the group', null, { kind: 'group', diff: names.length ? ['People: ' + names.map(n => n.name).join(', ')] : [] }),
    ]);
    await this.sendMails(gid, g.name, mails, members[mine].name);
    return gid;
  }

  setGroup(g, patch, text) {
    const ops = this.change(g.id, patch, text);
    if (patch.name || patch.cur) ops.push({ path: `invites/${g.inviteCode}`, update: patch.name ? { name: patch.name } : { cur: patch.cur } });
    return this.a.commit(ops);
  }

  async addMembers(g, people) {
    const p = {}, open = {}, mails = [];
    for (const x of people) {
      const mid = 'm' + newId(8);
      p[`members.${mid}`] = { name: clean(x.name, 60), ...(x.phone ? { phone: x.phone } : {}) }; open[`open.${mid}`] = clean(x.name, 60);
      if (g.kind === 'fund' && x.due != null) p[`dues.per.${mid}`] = x.due;
      if (x.email) { open[`held.${mid}`] = true; mails.push({ mid, name: clean(x.name, 60), email: x.email }); }
    }
    await this.a.commit([...this.change(g.id, p, `added ${people.map(x => x.name).join(', ')}`), { path: `invites/${g.inviteCode}`, update: open }]);
    await this.sendMails(g.id, g.name, mails, g.members[this.myMid(g)].name);
  }
  // mails: { memberId: { email, key } } as the admin sees them now. The address itself is not written in the history.
  setMail(g, mid, email, mails) {
    const old = mails[mid], m = g.members[mid], ops = this.change(g.id, {}, `${email ? 'set' : 'removed'} the Gmail ID of ${m.name}`);
    if (old && old.key !== mailKey(email)) ops.push({ path: `mail/${old.key}/to/${g.id}`, delete: true });
    ops.push(...(email ? this.mailOps(g.id, g.name, mid, m.name, email, g.members[this.myMid(g)].name) : [{ path: `groups/${g.id}/mails/${mid}`, delete: true }]));
    ops.push({ path: `invites/${g.inviteCode}`, update: { [`held.${mid}`]: email ? true : DEL } });
    return this.a.commit(ops);
  }
  tidyInvite(g, joined) { return this.a.commit([{ path: `invites/${g.inviteCode}`, update: Object.fromEntries(joined.flatMap(m => [[`open.${m}`, DEL], [`held.${m}`, DEL]])) }]); }
  shareMyMail(g) { const e = this.a.user.email; return this.a.commit([{ path: `groups/${g.id}/mails/${this.myMid(g)}`, set: { email: e.toLowerCase(), key: mailKey(e) } }]); }
  dismiss(gid) { return this.a.commit([{ path: `mail/${mailKey(this.a.user.email)}/to/${gid}`, delete: true }]);
  }
  renameMember(g, mid, name) {
    const n = clean(name, 60), own = g.members[mid].uid === this.uid, ops = this.change(g.id, { [`members.${mid}.name`]: n, ...(own ? { lastMid: mid } : {}) }, `renamed ${g.members[mid].name} to ${n}`);
    if (!g.members[mid].uid && !g.members[mid].left) ops.push({ path: `invites/${g.inviteCode}`, update: { [`open.${mid}`]: n } });
    return this.a.commit(ops);
  }
  // Changing where money is sent is always in the history, so nobody can do it quietly.
  setMine(g, { upi, phone }) {
    const mid = this.myMid(g), m = g.members[mid], p = {}, diff = [];
    if (upi !== undefined && upi !== (m.upi ?? '')) { p[`members.${mid}.upi`] = clean(upi, 100); diff.push(`UPI ID: ${m.upi || 'none'} → ${upi || 'none'}`); }
    if (phone !== undefined && phone !== (m.phone ?? '')) { p[`members.${mid}.phone`] = phone || DEL; diff.push('WhatsApp number ' + (phone ? 'changed' : 'removed')); }
    return diff.length ? this.a.commit(this.change(g.id, { ...p, lastMid: mid }, 'changed their own details', { diff })) : null;
  }
  setPhone(g, mid, phone) { return this.a.commit(this.change(g.id, { [`members.${mid}.phone`]: phone || DEL }, `${phone ? 'set' : 'removed'} the WhatsApp number of ${g.members[mid].name}`)); }
  setAdmin(g, mid, on) {
    const u = g.members[mid].uid;
    return this.a.commit(this.change(g.id, { adminUids: on ? add(u) : remove(u) }, `${on ? 'made' : 'removed'} ${g.members[mid].name} ${on ? 'an admin' : 'as admin'}`));
  }
  // Removing someone also changes the invite code, so an old link can't bring them back in.
  removeMember(g, mid, hasEntries, mails = {}) {
    const m = g.members[mid], code = newId(), p = { inviteCode: code };
    if (hasEntries) Object.assign(p, { [`members.${mid}.left`]: true, [`members.${mid}.uid`]: DEL }); else p[`members.${mid}`] = DEL;
    if (m.uid) Object.assign(p, { memberUids: remove(m.uid), adminUids: remove(m.uid) });
    return this.a.commit([...this.change(g.id, p, `removed ${m.name} from the group`), ...this.swapInvite(g, code, mid, mails),
      ...(mails[mid] ? [{ path: `groups/${g.id}/mails/${mid}`, delete: true }, { path: `mail/${mails[mid].key}/to/${g.id}`, delete: true }] : [])]);
  }
  swapInvite(g, code, except, mails = {}) {
    const open = Object.fromEntries(Object.entries(g.members).filter(([k, m]) => !m.uid && !m.left && k !== except).map(([k, m]) => [k, m.name]));
    return [{ path: `invites/${g.inviteCode}`, delete: true }, { path: `invites/${code}`, set: { gid: g.id, name: g.name, kind: g.kind, cur: g.cur ?? 'INR', open, held: Object.fromEntries(Object.keys(open).filter(k => mails[k]).map(k => [k, true])) } }];
  }
  newInvite(g, mails = {}) { const code = newId(); return this.a.commit([...this.change(g.id, { inviteCode: code }, 'replaced the invite link'), ...this.swapInvite(g, code, null, mails)]); }

  async peekInvite(code) { return /^[A-Za-z0-9]{20}$/.test(code) ? this.a.get(`invites/${code}`) : null; }
  // With a code from a link, or without one when an admin has named this Google account for the place.
  async join(code, inv, mid, me) {
    const id = mid || 'm' + newId(8), name = mid ? (inv.open?.[mid] ?? inv.as) : clean(me.name, 60), mine = mailKey(this.a.user.email);
    // Written field by field, so a WhatsApp number that an admin already added for this place is kept.
    const m = `members.${id}`, ops = this.change(inv.gid, { [`${m}.name`]: name, [`${m}.uid`]: this.uid, [`${m}.upi`]: clean(me.upi, 100), ...(me.phone ? { [`${m}.phone`]: me.phone } : {}), memberUids: add(this.uid), lastMid: id, ...(code ? { joinCode: `${code}:${this.uid}` } : {}) }, `joined as ${name}`);
    if (mine) ops.push({ path: `groups/${inv.gid}/mails/${id}`, set: { email: this.a.user.email.toLowerCase(), key: mine } }, { path: `mail/${mine}/to/${inv.gid}`, delete: true });
    if (mid && code) ops.push({ path: `invites/${code}`, update: { [`open.${mid}`]: DEL } });
    await this.a.commit(ops, { mustReach: true });
    return inv.gid;
  }
  async leave(g) {
    const mid = this.myMid(g);
    await this.a.commit([this.logAs(newId(), g.id, 'left the group', null, { kind: 'group' })], { mustReach: true });
    await this.a.commit([this.touch(g.id, { memberUids: remove(this.uid), lastMid: mid, [`members.${mid}`]: { name: g.members[mid].name, left: true } })], { mustReach: true });
  }

  // One entry write plus its log line, in a single all-or-nothing save.
  entry(gid, eid, op, text, more) {
    const id = newId(), path = `groups/${gid}/entries/${eid}`, stamp = { lastLog: id, updatedAt: NOW, updatedBy: this.uid };
    return this.a.commit([op.set ? { path, set: { ...op.set, ...stamp } } : { path, update: { ...op.update, ...stamp } }, this.touch(gid), this.logAs(id, gid, text, eid, more)]);
  }
  async saveEntry(g, old, data, text, diff = []) {
    const id = old?.id ?? data.id ?? newId(), { id: _, ...d } = data;
    await this.entry(g.id, id, old ? { update: d } : { set: { ...d, bills: [], createdBy: this.uid, createdAt: NOW } }, text, { kind: old ? 'edit' : 'add', diff });
    return id;
  }
  deleteEntry(g, e, reason, text, diff = []) { return this.entry(g.id, e.id, { update: { deleted: { by: this.uid, at: NOW, reason: clean(reason, 200) } } }, text, { kind: 'delete', diff }); }
  restoreEntry(g, e, text) { return this.entry(g.id, e.id, { update: { deleted: DEL } }, text, { kind: 'restore' }); }
  addBillRef(gid, eid, bill, text = 'added a bill photo') { return this.entry(gid, eid, { update: { bills: add(bill) } }, text, { kind: 'photo' }); }
  saveRecurring(g, old, data, text) {
    const id = old?.id ?? newId(), log = newId(), path = `groups/${g.id}/recurring/${id}`;
    return this.a.commit([old ? { path, update: { ...data, lastLog: log, updatedAt: NOW } } : { path, set: { ...data, active: true, lastLog: log, createdBy: this.uid, createdAt: NOW, updatedAt: NOW } }, this.touch(g.id), this.logAs(log, g.id, text, id, { kind: 'bill' })]);
  }
}

// Applies ops to a plain { path: data } object. Used by the demo and by the tests.
export function applyOps(db, ops, now = Date.now()) {
  const val = (v, old) => {
    if (v && typeof v === 'object' && v.$) {
      if (v.$ === 'now') return now;
      if (v.$ === 'add') return [...(old ?? []), ...v.v.filter(x => !(old ?? []).some(o => JSON.stringify(o) === JSON.stringify(x)))];
      if (v.$ === 'remove') return (old ?? []).filter(x => !v.v.includes(x));
    }
    if (Array.isArray(v)) return v.map(x => val(x));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)]));
    return v;
  };
  const out = { ...db };
  for (const op of ops) {
    if (op.delete) { delete out[op.path]; continue; }
    if (op.set) { out[op.path] = val(op.set); continue; }
    if (op.merge) { out[op.path] = { ...out[op.path], ...val(op.merge) }; continue; }
    if (!out[op.path]) throw new Error('No document to update: ' + op.path);
    const d = structuredClone(out[op.path]);
    for (const [k, v] of Object.entries(op.update)) {
      const parts = k.split('.'), last = parts.pop(); let o = d;
      for (const p of parts) o = o[p] ??= {};
      if (v?.$ === 'del') delete o[last]; else o[last] = val(v, o[last]);
    }
    out[op.path] = d;
  }
  return out;
}
