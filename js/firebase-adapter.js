// Live sync through Firebase. Bill photos are in the same database, one record each, and are read only when someone opens one.
import * as F from '../vendor/firebase.js';
import { native } from './native.js';

const AUTH_TEXT = {
  'auth/popup-blocked': 'The browser blocked the Google sign-in window. Allow pop-ups for this site and try again.',
  'auth/unauthorized-domain': 'This web address is not on the allowed list. Add it in Firebase > Authentication > Settings > Authorised domains.',
  'auth/network-request-failed': 'No internet connection. Connect and try again.',
};

// One shared helper for the Google window, so that it can be loaded early on the sign-in screen and not at every start.
class Popup extends F.browserPopupRedirectResolver { constructor() { super(); return Popup.one ??= this; } }
const known = () => { try { return localStorage.getItem('sc-in') === '1'; } catch { return false; } };
const mark = v => { try { v ? localStorage.setItem('sc-in', '1') : localStorage.removeItem('sc-in'); } catch { /* private mode */ } };
const waits = (o, d) => d.metadata.hasPendingWrites ? Object.defineProperty(o, 'waiting', { value: true }) : o;   // hidden from saves and comparisons

export class FirebaseAdapter {
  mode = 'live'; user = null; onError = () => {}; onOutbox = () => {}; onNet = () => {};
  constructor(cfg) {
    this.cfg = cfg;
    const app = F.initializeApp(cfg.firebase);
    this.auth = F.initializeAuth(app, {
      persistence: [F.indexedDBLocalPersistence, F.browserLocalPersistence],
      ...(native.on || known() ? {} : { popupRedirectResolver: Popup }),
    });
    // Firebase asks Google about the account before it says who is signed in. On a weak 2G signal that keeps the app
    // closed for a minute or more, so the person saved on this phone is used at once. Every write is still checked by the server.
    const a = this.auth; if (typeof a.directlySetCurrentUser === 'function') a.reloadAndSetCurrentUserOrClear = u => a.directlySetCurrentUser(u);
    this.db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
    addEventListener('online', () => this.flush());
  }
  watchAuth(cb) {
    F.onAuthStateChanged(this.auth, u => {
      this.user = u && { uid: u.uid, name: u.displayName || '', email: u.email || '' };
      mark(!!u); if (!u) this.warm(); cb(this.user); if (u) this.flush();
    });
  }
  warm() { if (!native.on && navigator.onLine) try { new Popup()._initialize(this.auth).catch(() => {}); } catch { /* loads when needed */ } }
  async signIn() {
    try {
      if (native.on) {
        const token = await native.googleIdToken(this.cfg.googleWebClientId);
        await F.signInWithCredential(this.auth, F.GoogleAuthProvider.credential(token));
      } else {
        const p = new F.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
        await F.signInWithPopup(this.auth, p, Popup);
      }
    } catch (e) {
      if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code) || e.message === 'cancelled') return;
      throw new Error(AUTH_TEXT[e.code] || 'Google sign-in did not work: ' + (e.code || e.message));
    }
  }
  signOut() { return F.signOut(this.auth); }

  // Asks for Google sign-in again, has the helper script remove the data, then removes the sign-in itself.
  async deleteAccount() {
    if (!this.cfg.driveScriptUrl) throw new Error('Account deletion is not connected yet. Please write to the address on the privacy page.');
    if (!navigator.onLine) throw new Error('This needs an internet connection.');
    const u = this.auth.currentUser;
    try {
      if (native.on) await F.reauthenticateWithCredential(u, F.GoogleAuthProvider.credential(await native.googleIdToken(this.cfg.googleWebClientId)));
      else { const p = new F.GoogleAuthProvider(); p.setCustomParameters({ login_hint: u.email || '' }); await F.reauthenticateWithPopup(u, p, Popup); }
    } catch (e) {
      if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code) || e.message === 'cancelled') return false;
      throw new Error(e.code === 'auth/user-mismatch' ? `Choose the same Google account: ${u.email}` : AUTH_TEXT[e.code] || 'Google sign-in did not work: ' + (e.code || e.message));
    }
    await u.getIdToken(true);
    await this.script({ action: 'deleteAccount' });
    for (const b of await this.pending()) await this.box('readwrite', s => s.delete(b.id));
    await F.deleteUser(u); native.signedOut();
    try { await F.terminate(this.db); await F.clearIndexedDbPersistence(this.db); } catch { /* another tab is open */ }
    return true;
  }

  ref(path) { return F.doc(this.db, path); }
  val(v) {
    if (v?.$ === 'now') return F.serverTimestamp();
    if (v?.$ === 'del') return F.deleteField();
    if (v?.$ === 'add') return F.arrayUnion(...v.v);
    if (v?.$ === 'remove') return F.arrayRemove(...v.v);
    if (Array.isArray(v)) return v.map(x => this.val(x));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, this.val(x)]));
    return v;
  }
  // Offline, Firebase keeps the write and sends it later, so the screen should not wait for the server.
  async commit(ops, { mustReach = false, quiet = false } = {}) {
    if (mustReach && !navigator.onLine) throw new Error('This needs an internet connection.');
    const b = F.writeBatch(this.db);
    for (const op of ops) {
      const r = this.ref(op.path);
      if (op.delete) b.delete(r); else if (op.set) b.set(r, this.val(op.set)); else if (op.merge) b.set(r, this.val(op.merge), { merge: true }); else b.update(r, this.val(op.update));
    }
    let shown = false;
    const done = b.commit().catch(e => { const err = new Error(this.explain(e)); if (quiet) return; if (shown) this.onError(err); else throw err; });
    if (mustReach) return done;
    await Promise.race([done, new Promise(r => setTimeout(() => { shown = true; r(); }, navigator.onLine ? 1500 : 100))]);
  }
  explain(e) {
    if (e.code === 'permission-denied') return 'Not allowed. The change was not saved. You may no longer be in this group, or only an admin can do this.';
    if (e.code === 'unavailable') return 'No internet connection.';
    return e.message || String(e);
  }
  plain(v) {
    if (v && typeof v.toMillis === 'function') return v.toMillis();
    if (Array.isArray(v)) return v.map(x => this.plain(x));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, this.plain(x)]));
    return v;
  }
  async get(path) {
    try { const s = await F.getDoc(this.ref(path)); return s.exists() ? this.plain(s.data()) : null; }
    catch (e) { throw new Error(this.explain(e)); }
  }
  watchDoc(path, cb) { return F.onSnapshot(this.ref(path), s => cb(s.exists() ? this.plain(s.data({ serverTimestamps: 'estimate' })) : null), () => cb(null)); }
  // seen = also hear about sent and unsent changes, and whether the server is reached.
  list(q, cb, fail, seen) {
    return F.onSnapshot(q, { includeMetadataChanges: !!seen }, s => { cb(s.docs.map(d => waits({ id: d.id, ...this.plain(d.data({ serverTimestamps: 'estimate' })) }, d))); seen?.(s); },
      e => { if (this.user) (fail ?? this.onError)(new Error(this.explain(e))); });
  }
  watchGroups(cb) { return this.list(F.query(F.collection(this.db, 'groups'), F.where('memberUids', 'array-contains', this.user.uid)), cb, null, s => this.onNet(!s.metadata.fromCache)); }
  watchMails(gid, cb) { return this.list(F.collection(this.db, `groups/${gid}/mails`), cb, () => {}); }
  watchInvites(key, cb) { return this.list(F.collection(this.db, `mail/${key}/to`), cb, () => {}); }
  // A group you have just left closes its lists with "denied", so that is not shown as an error.
  watchEntries(gid, cb) { return this.list(F.collection(this.db, `groups/${gid}/entries`), cb, () => {}, () => {}); }
  watchRecurring(gid, cb) { return this.list(F.collection(this.db, `groups/${gid}/recurring`), cb, () => {}); }
  watchActivity(gid, n, cb) { return this.list(F.query(F.collection(this.db, `groups/${gid}/activity`), F.orderBy('at', 'desc'), F.limit(n)), cb, () => {}); }
  // The same once, for a download: waits for the server, or takes what is on this device after 8 seconds.
  history(gid, n) {
    return new Promise(ok => {
      let last = [], stop, end = () => { clearTimeout(t); stop?.(); ok(last); }; const t = setTimeout(() => end(), 8000);
      stop = this.list(F.query(F.collection(this.db, `groups/${gid}/activity`), F.orderBy('at', 'desc'), F.limit(n)), l => { last = l; }, () => end(), s => { if (!s.metadata.fromCache) setTimeout(end); });
    });
  }
  // Everything that ever happened to one entry, oldest first.
  watchTrail(gid, eid, cb) { return this.list(F.query(F.collection(this.db, `groups/${gid}/activity`), F.where('eid', '==', eid)), l => cb(l.sort((a, b) => a.at - b.at)), () => {}); }

  // ---- bill photos: kept on the phone until the database has them ----
  canUpload = true;
  box(mode, fn) {
    return new Promise((ok, no) => {
      const o = indexedDB.open('splitcontri-outbox', 1);
      o.onupgradeneeded = () => o.result.createObjectStore('bills', { keyPath: 'id' });
      o.onerror = () => no(o.error);
      o.onsuccess = () => { const t = o.result.transaction('bills', mode), r = fn(t.objectStore('bills')); t.oncomplete = () => { o.result.close(); ok(r?.result); }; t.onerror = () => no(t.error); };
    });
  }
  async queueBill(b) { await this.box('readwrite', s => s.put({ ...b, uid: this.user.uid })); this.flush(); }
  async pending() { try { return (await this.box('readonly', s => s.getAll())).filter(b => b.uid === this.user?.uid); } catch { return []; } }
  async script(body) {
    const idToken = await this.auth.currentUser.getIdToken();
    // text/plain keeps this a "simple" request; Apps Script cannot answer a CORS pre-flight.
    const r = await fetch(this.cfg.driveScriptUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...body, idToken }) });
    const j = await r.json(); if (!j.ok) throw Object.assign(new Error(j.error || 'The request was refused.'), { refused: true });
    return j;
  }
  // Sent apart from the live sync, so a photo on a weak signal never holds up the entries. Sending twice is harmless.
  async sendFile(b, again) {
    const token = await this.auth.currentUser.getIdToken(), text = v => ({ stringValue: v }), data = await smaller(b);
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${this.cfg.firebase.projectId}/databases/(default)/documents/groups/${b.gid}/files?documentId=${b.id}&mask.fieldPaths=mime`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ fields: { data: text(data), mime: text(b.mime), name: text(b.name.slice(0, 100)), eid: text(b.eid), by: text(this.user.uid) } }) });
    if (r.ok || r.status === 409) return;
    // The entry, or even the group, may still be on its way. Then this waits for it and tries once more.
    if (r.status === 403 && !again) { await Promise.race([F.waitForPendingWrites(this.db), new Promise((_, no) => setTimeout(() => no(new Error('The entry has not been sent yet.')), 60000))]); return this.sendFile(b, true); }
    throw new Error(r.status === 403 ? 'You may not add photos to this group.' : r.status === 429 ? 'The free space for today is used up. It is tried again later.' : `The database answered ${r.status}.`);
  }
  async flush() {
    if (this.busy || !this.user) return this.onOutbox((await this.pending()).length);
    this.busy = true;
    try {
      for (const b of await this.pending()) {
        this.onOutbox((await this.pending()).length);
        if (!navigator.onLine) break;
        try {
          await this.sendFile(b);
          await this.onUploaded(b.gid, b.eid, { id: b.id, name: b.name, mime: b.mime, db: true });
          await this.box('readwrite', s => s.delete(b.id));
        } catch (e) { this.onError(new Error('Photo not uploaded yet: ' + e.message + ' It is kept on this device.')); break; }
      }
    } finally { this.busy = false; this.onOutbox((await this.pending()).length); }
  }
  async getBill(gid, bill) {
    if (bill.db) { const f = await this.get(`groups/${gid}/files/${bill.id}`); if (!f) throw new Error('This photo is no longer stored.'); return `data:${f.mime};base64,${f.data}`; }
    if (!this.cfg.driveScriptUrl) throw new Error('This older photo is no longer available.');
    const j = await this.script({ action: 'get', gid, id: bill.id }); return `data:${j.mime};base64,${j.data}`;   // added before version 1.7.0
  }
}
// Photos waiting since an older version can be too big for one record.
async function smaller({ data, mime }) {
  if (data.length <= 700000) return data; if (mime !== 'image/jpeg') throw new Error('The PDF is over 500 KB. Delete it and add a photo.');
  const i = await createImageBitmap(await (await fetch(`data:${mime};base64,${data}`)).blob()), k = Math.min(1, 1300 / Math.max(i.width, i.height)), c = document.createElement('canvas');
  c.width = i.width * k; c.height = i.height * k; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.6).split(',')[1];
}
