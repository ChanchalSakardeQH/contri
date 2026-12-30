import { CONFIG, VERSION } from '../config.js';
import { Store, newId, clean, mailKey } from './core.js';
import { DemoAdapter } from './demo-adapter.js';
import * as M from './money.js';
import { h, ic, raw, $, $$, iso, dayText, monthText, timeText, lastDay, toast, sheet, topSheet, closeSheets, busy, confirmSheet, LOGO } from './ui.js';
const tf = b => b ? 'true' : 'false';
import { native, share, sharePicture, copy, openUpi, openWhatsApp, saveFile, print } from './native.js';
import * as H from './history.js';
import { readBill } from './scan.js';
import { poster } from './poster.js';
import * as R from './report.js';
import { pictureData, decorated } from './picture.js';
import { stringArt, jigsaw, grain } from './art.js';
import { HELP } from './help.js';
import * as N from './notice.js';
import { mentions, withNames } from './mention.js';
import qrcode from '../vendor/qrcode.js';

const CATS = { food: 'Food', groceries: 'Groceries', travel: 'Travel', stay: 'Stay', rent: 'Rent', power: 'Electricity', water: 'Water', gas: 'Gas', internet: 'Internet', shopping: 'Shopping', medical: 'Medical', fun: 'Fun', gift: 'Gift', decor: 'Decoration', other: 'Other' };
const GUESS = [['groceries', /milk|vegetable|grocer|kirana|fruit|ration|bigbasket|blinkit|zepto|dmart/i], ['food', /dinner|lunch|breakfast|chai|tea|coffee|food|thali|chapati|roti|dosa|wada|vada|idli|sambar|uttap|uthap|paneer|naan|lassi|veg |swiggy|zomato|restaurant|pizza|biryani|snack|cater/i], ['travel', /cab|uber|ola|auto|petrol|diesel|fuel|toll|train|bus|flight|ticket|parking|scooter|taxi/i], ['stay', /hotel|hostel|room|guest|resort|airbnb|oyo/i], ['rent', /rent|deposit|maintenance/i], ['power', /electric|mseb|light bill|power/i], ['water', /water|tanker/i], ['gas', /gas|cylinder|lpg/i], ['internet', /wifi|wi-fi|internet|broadband|jio|airtel|recharge/i], ['medical', /doctor|medicine|hospital|pharma/i], ['decor', /flower|decor|light|mandap|pandal/i], ['gift', /gift|cake/i], ['fun', /movie|netflix|game|party|sound|dj/i]];
const KINDS = {
  shared: { name: 'Shared expenses', icon: 'receipt', text: 'Trips, dinners, friends. See who owes whom.' },
  home: { name: 'Home or flatmates', icon: 'repeat', text: 'Rent and bills that repeat every month.' },
  fund: { name: 'Contribution collection', icon: 'coins', text: 'Festival, event or gift. See who has paid.' },
};
// UPI works only with rupees, so other groups never offer it.
const rupee = g => (g.cur || 'INR') === 'INR';
const viaOf = g => Object.entries(VIA).filter(([k]) => k !== 'upi' || rupee(g));
const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone; const INDIA = M.inIndia(ZONE) || /-IN\b/.test(navigator.language); H.phonesFromIndia(INDIA);
const newCurrency = () => [...S.groups].sort((a, b) => b.createdAt - a.createdAt)[0]?.cur || (S.groups.length ? 'INR' : INDIA ? 'INR' : M.guessCurrency(ZONE, navigator.language));
const VIA = { upi: 'UPI', cash: 'Cash', bank: 'Bank transfer', other: 'Other' };

const flag = v => { try { return v === undefined ? localStorage.getItem('sc-sample') === '1' : v ? localStorage.setItem('sc-sample', '1') : localStorage.removeItem('sc-sample'); } catch { return false; } };
const configured = !!CONFIG.firebase.apiKey, live = configured && !flag();   // sample data can be tried without an account
const page = f => native.on ? (CONFIG.webUrl ? CONFIG.webUrl.replace(/[#?].*$/, '').replace(/\/?$/, '/') + f : '') : f;
const policy = () => page('privacy.html') ? h`<a href="${page('terms.html')}">Terms of use</a>, <a href="${page('privacy.html')}">Privacy policy</a>` : '';
const S = { ticks: [false, false], user: undefined, profile: undefined, groups: null, entries: {}, rec: {}, act: {}, mails: {}, asked: [], actN: 60, open: new Set(), who: '', tab: 'main', month: '', outbox: 0, invite: null };
let store, adapter;
const subs = {};   // running listeners, by name
const listen = (k, start) => { if (!subs[k]) subs[k] = start(); };
const unlisten = keep => { for (const k of Object.keys(subs)) if (!keep(k)) { subs[k]?.(); delete subs[k]; } };

// ---------- lookups ----------
const G = id => S.groups?.find(g => g.id === id);
const E = id => S.entries[id] ?? [];
let paper = false;   // true while the PDF is made: it is for others too, so it says the name and not "You"
const nm = (g, m) => { const x = g.members[m]; return !x ? 'Someone' : !paper && x.uid && x.uid === store.uid ? 'You' : x.name; };
const real = (g, m) => g.members[m]?.name ?? 'Someone';
const mids = (g, all) => Object.keys(g.members).filter(m => all || !g.members[m].left).sort((a, b) => (nm(g, b) === 'You') - (nm(g, a) === 'You') || real(g, a).localeCompare(real(g, b)));
const col = (g, m) => `var(--c${Math.max(0, Object.keys(g.members).sort().indexOf(m)) % 8})`;
const label2 = { cats: CATS, via: VIA };
const details = (g, e) => H.details(e, m => real(g, m), label2), diffOf = (g, a, b) => H.changes(a, { ...a, ...b }, m => real(g, m), label2);
const face = (g, m) => h`<span class="face" style="--k:${raw(col(g, m))}">${[...real(g, m)][0]?.toUpperCase()}</span>`;
const atNames = (g, ...inputs) => inputs.forEach(i => i && mentions(i, mids(g).map(m => ({ id: m, name: real(g, m) })), m => face(g, m)));
const noteText = (g, t) => withNames(t, mids(g, true).map(m => real(g, m)));
const strip = (g, parts, tall) => h`<div class="strip ${tall ? 'tall' : ''}" aria-hidden="true">${Object.entries(parts).filter(([, v]) => v > 0).sort(([a], [b]) => a < b ? -1 : 1).map(([m, v]) => h`<i style="flex:${v} 0 0;background:${raw(col(g, m))}"></i>`)}</div>`;
const coin = g => { const c = `var(--c${(g.color | 0) % 8})`; return h`<svg class="coin" viewBox="0 0 48 48" aria-hidden="true"><path d="M22 4a20 20 0 0 0 0 40z" fill="${raw(c)}"/><path d="M26 4a20 20 0 0 1 0 40z" fill="${raw(c)}" opacity=".45"/></svg>`; };
const guess = t => GUESS.find(([, r]) => r.test(t))?.[0] ?? 'other';
const inviteLink = g => { const base = CONFIG.webUrl || (native.on ? '' : location.origin + location.pathname); return base ? `${base.replace(/#.*$/, '')}#/join/${g.inviteCode}` : ''; };
// Android phones that have the app can open an invite in it.
const inApp = code => !native.on && /Android/.test(navigator.userAgent) && /^[A-Za-z0-9]{20}$/.test(code ?? '') ? h`<a class="btn wide" style="margin-top:12px" href="splitcontri://join/${code}">Open in the SplitContri app</a>` : '';
const go = to => { location.hash = to; };
const canEdit = (g, e) => !g.closed && (store.isAdmin(g) || (g.kind !== 'fund' && e.createdBy === store.uid));
const canAdd = g => !g.closed && (g.kind !== 'fund' || store.isAdmin(g));
const dueNow = g => {
  const ym = iso().slice(0, 7);
  return (S.rec[g.id] ?? []).filter(r => r.active && r.since <= ym && !E(g.id).some(e => e.id === `${r.id}-${ym}`)).sort((a, b) => a.day - b.day);
};

// ---------- agreeing to the use of personal data ----------
const opening = () => h`<div class="hello">${LOGO}<h1>SplitContri</h1><p class="soft">Opening your groups…</p></div>`;
const saidYes = uid => { const k = N.mine(); return k.v === N.NOTICE && (!k.uid || k.uid === uid); };
const agreed = () => store.a.mode !== 'live' || S.profile?.agreed?.v === N.NOTICE || S.yes === S.user.uid || saidYes(S.user.uid);
const uses = () => h`<ul class="uses">${N.USES.map(([a, b]) => h`<li><span class="b">${a}</span><br>${b}</li>`)}</ul>`;
const facts = () => h`<p>People in your groups see what you enter. Google Firebase stores it for us, and sign-in is handled in the United States. Nothing is sold, and no advertising company gets it.</p>
  <p>You can change your mind at any time in <span class="b">Account &gt; Privacy and my data</span>: download your data, correct it, or delete your account. ${CONFIG.contactEmail ? `Questions and complaints: ${CONFIG.contactEmail}. ` : ''}${INDIA ? 'If we don’t solve a complaint, you can go to the Data Protection Board of India.' : 'You can also complain to the data protection authority where you live.'}</p>`;
const notice = () => h`<div class="notice"><p class="b">SplitContri needs this information, only for these purposes:</p>${uses()}${facts()}
  ${['I am 18 or older', 'I agree to SplitContri using my information as described here'].map((t, i) => h`<label class="tickrow"><input type="checkbox" data-tick="${i}" ${S.ticks[i] ? raw('checked') : ''}><span>${t}</span></label>`)}
  <p class="err" data-tickerr role="alert"></p><p class="soft small">By continuing you also accept the terms of use. ${policy()}</p></div>`;
const ticked = root => { const ok = S.ticks.every(Boolean); const e = $('[data-tickerr]', root); e.textContent = ok ? '' : 'Tick both boxes to go on.'; if (!ok) e.scrollIntoView({ block: 'center' }); return ok; };
async function sayYes() { S.yes = S.user.uid; S.ticks = [false, false]; N.keep(S.user.uid); render(); await store.agree(N.NOTICE).catch(() => {}); }

// ---------- routing ----------
const route = () => { const p = location.hash.replace(/^#\/?/, '').split('/'); return { page: p[0] || 'home', id: p[1], sub: p[2] }; };
let last = '';
function render() {
  const r = route(), app = $('#app');
  if (S.user === undefined || (S.user && !S.groups)) { app.innerHTML = opening(); return; }
  if (!S.user) { app.className = ''; app.innerHTML = hello(r); return; }
  if (!agreed()) { app.className = ''; app.innerHTML = S.profile === undefined ? opening() : h`<div class="hello">${LOGO}<h1>Before you go on</h1>${S.profile?.agreed ? h`<p>The privacy notice has changed. Please read it again.</p>` : ''}${notice()}<button class="btn main wide" data-do="agree">Agree and continue</button><button class="btn wide" style="margin-top:12px" data-do="signout">Not now, sign out</button><button class="btn bad wide" style="margin-top:12px" data-do="deleteaccount">Delete my account</button></div>`; return; }
  const g = r.page === 'g' ? G(r.id) : null; M.useCurrency(g?.cur);
  if (r.page === 'g' && g) { listen(`act:${g.id}:${S.actN}`, () => adapter.watchActivity(g.id, S.actN, a => { S.act[g.id] = a; soon(); })); }
  unlisten(k => !k.startsWith('act:') || k === `act:${r.id}:${S.actN}`);
  const main = r.page === 'g' ? (g ? (r.sub === 'settings' ? settings(g) : r.sub === 'history' ? historyPage(g) : r.sub === 'report' ? webReport(g) : group(g)) : missing()) : r.page === 'join' ? joinPage(r.id) : r.page === 'me' ? me(r.id) : r.page === 'offline' ? offlinePage() : null;
  const y = last === location.hash ? scrollY : 0;
  const wide = g && r.sub === 'report'; app.className = wide ? 'web' : main ? 'split' : '';
  app.innerHTML = wide ? h`<main>${main}</main>` : main ? h`<aside class="side">${home(true)}</aside><main>${main}</main>` : h`<main>${home()}</main>`;
  if (last !== location.hash) { last = location.hash; scrollTo(0, y); }
}
let queued; const soon = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; render(); }); };

// ---------- without internet ----------
const waiting = () => S.groups.reduce((n, g) => n + E(g.id).filter(e => e.waiting).length, 0) || (S.groups.some(g => g.waiting) ? 1 : 0);
let slow; // only after a few seconds, so nothing flickers on a normal connection
function tally() {
  if (!S.groups) return;
  if (waiting()) { if (!slow && !S.slow) slow = setTimeout(() => { slow = 0; if (S.groups && waiting()) { S.slow = true; soon(); } }, 4000); }
  else { clearTimeout(slow); slow = 0; if (S.slow) { S.slow = false; toast('Everything is sent. The group is up to date.'); } }
}
const net = () => { const n = waiting(), t = `${n} ${n === 1 ? 'change' : 'changes'}`; return store.a.mode !== 'live' || !(S.off || S.slow) ? '' : h`<button class="note net" data-go="#/offline">${ic('cloud')}<span class="grow">${S.off ? h`<span class="b">No internet.</span> ${n ? `${t} saved on this phone. They are sent when internet returns.` : 'You can keep adding entries.'}` : `Sending ${t}…`}</span>${ic('next', 'soft')}</button>`; };
const OCR = ['eng.traineddata.gz', 'tesseract-core-simd-lstm.wasm.js', 'tesseract.esm.min.js', 'worker.min.js'].map(f => 'vendor/ocr/' + f);
let install; addEventListener('beforeinstallprompt', e => { e.preventDefault(); install = e; if (route().page === 'offline') soon(); });
async function checkReady() {
  const has = async f => 'caches' in globalThis && !!await caches.match(new URL(f, location.href.replace(/[?#].*$/, ''))).catch(() => 0);
  S.ready = { app: native.on || (!!navigator.serviceWorker?.controller && await has('js/app.js')), scan: native.on || (await Promise.all(OCR.map(has))).every(Boolean), keep: native.on || !!await navigator.storage?.persisted?.().catch(() => false) }; soon();
}
function offlinePage() {
  if (!S.ready) { S.ready = {}; checkReady(); }
  const r = S.ready, n = S.groups.length, row = (ok, t, sub) => h`<div class="wrap"><span class="tile ${ok ? 'ok' : ''}">${ic(ok ? 'check' : 'cloud')}</span><span class="grow"><span class="b">${t}</span><br><span class="soft small">${sub}</span></span></div>`;
  return h`<div class="pane">${top('Trips without internet')}${net()}
  <div class="sec"><h2>This phone</h2></div><div class="list">
    ${row(r.app, r.app ? 'The app opens without internet' : 'The app is not saved yet', r.app ? 'Its pages are saved on this phone.' : 'Reload once with internet.')}
    ${row(n && !S.off, `${n} ${n === 1 ? 'group' : 'groups'} on this phone`, S.off ? 'As of the last time there was internet.' : 'Up to date now.')}
    ${row(r.scan, 'Bill scanner', r.scan ? 'Works without internet.' : 'Needs a download of about 7 MB. You can also type the bill in.')}
    ${native.on ? '' : row(r.keep, 'Protected storage', r.keep ? 'The browser keeps the data.' : 'The browser may clear it when the phone is very full.')}</div>
  ${r.app && r.scan && (r.keep || S.tried) ? '' : h`<button class="btn main wide" style="margin-top:14px" data-do="getready">Get this phone ready</button>`}
  ${install ? h`<button class="btn wide" style="margin-top:10px" data-do="install">Add to Home screen</button>` : ''}
  <div class="sec"><h2>Before you leave</h2></div><div class="card"><ul class="tips"><li>Create the group and add everyone’s names. People can join later.</li><li>Ask those who will add entries to join, open the group once and tap “Get this phone ready”.</li><li>Stay signed in. Signing in and joining need internet.</li></ul></div>
  <div class="sec"><h2>On the way</h2></div><div class="card"><ul class="tips"><li>Add expenses, splits and bill photos as usual. Everything is saved on the phone first.</li><li>Phones can’t see each other’s entries until both get internet, so let one person enter shared bills to avoid doubles.</li><li>Back in range, open SplitContri for a minute until the “No internet” line is gone.</li><li>Don’t sign out or clear the browser’s data before that.</li></ul></div></div>`;
}

const top = (title, o = {}) => h`<header class="top"><button class="ib" data-go="${o.back ?? '#/'}" aria-label="Back">${ic('back')}</button><h1>${title}</h1>${o.right}</header>`;
// Most "my group is missing" cases are simply another Google account.
const whoami = () => store.a.mode === 'live' ? h`<div class="card" style="margin-top:14px"><p>You are signed in as <span class="b">${S.user.email}</span>.</p><p class="soft small" style="margin:4px 0 10px">Can’t see your group? It may belong to your other Google account.</p><button class="btn sm" data-do="switch">Switch account</button></div>` : '';
const missing = () => h`<div class="pane">${top('Group not found')}<div class="card empty">${(x => x ? h`<p>${x.by} added you to <span class="b">${x.name}</span> as ${x.as}.</p><button class="btn main" data-do="accept" data-id="${x.id}">Join</button>` : h`<p>You are not in this group. If you were sent this link, ask the group admin for an invite.</p><button class="btn main" data-go="#/">See my groups</button>`)(S.asked.find(q => q.id === route().id))}</div>${whoami()}</div>`;

function hello(r) {
  return h`<div class="hello">${LOGO}<h1>SplitContri</h1>
    <p style="font-size:20px;margin:8px 0 26px">${r.page === 'join' ? 'You have been invited to a group. Sign in to see it and join.' : `Split expenses, collect contributions and settle ${INDIA ? 'by UPI' : 'up'}, with everyone seeing the same figures.`}</p>
    <button class="btn main wide" data-do="signin">Continue with Google</button>${r.page === 'join' ? inApp(r.id) : ''}
    <button class="btn wide" style="margin-top:12px" data-do="sample">Try with sample data</button>
    <p class="soft small" style="margin-top:16px">Your name is shown to people in your groups. Your Gmail ID is shown only to the admins of groups you join. ${policy()}</p></div>`;
}

// ---------- home ----------
function home(side) {
  const here = route().id, open = S.groups.filter(g => !g.closed).sort((a, b) => b.updatedAt - a.updatedAt), closed = S.groups.filter(g => g.closed);
  const by = {};   // one total per currency: different currencies are never added together
  for (const g of open) if (g.kind !== 'fund') { const b = M.balances(mids(g, true), E(g.id))[store.myMid(g)] ?? 0, t = by[g.cur || 'INR'] ??= { get: 0, owe: 0 }; if (b > 0) t.get += b; else t.owe -= b; }
  const many = Object.entries(by).filter(([, t]) => t.get !== t.owe), [cur, { get, owe }] = many[0] ?? Object.entries(by)[0] ?? ['INR', { get: 0, owe: 0 }], sum = get - owe;
  return h`<div class="pane"><header class="top">${LOGO}<h1>SplitContri</h1><button class="ib" data-go="#/me" aria-label="Account">${ic('user')}</button></header>
    ${store.a.mode === 'demo' ? h`<p class="note">Demo with sample data, kept only on this device. <button class="b" data-do="resetdemo" style="text-decoration:underline">Start again</button>${configured ? h` or <button class="b" data-do="endsample" style="text-decoration:underline">Sign in</button>` : ''}</p>` : ''}
    ${S.asked.filter(x => !G(x.id)).map(x => h`<div class="card stack" style="margin:12px 0"><p>${x.by} added you to <span class="b">${x.name}</span> as ${x.as}.</p><div class="row"><button class="btn main grow" data-do="accept" data-id="${x.id}">Join</button><button class="btn" data-do="decline" data-id="${x.id}">Not me</button></div></div>`)}
    ${side ? '' : net()}${S.groups.length ? M.inCurrency(cur, () => h`<section class="total">${many.length > 1 ? h`<p class="soft">In all</p>${many.map(([c, t]) => M.inCurrency(c, () => h`<p class="big each ${t.get > t.owe ? 'get' : 'owe'}"><small>${t.get > t.owe ? 'You get' : 'You owe'}</small> ${M.fmt(Math.abs(t.get - t.owe))}</p>`))}` : h`<p class="soft">${sum > 0 ? 'In all, you get back' : sum < 0 ? 'In all, you owe' : 'In all'}</p>
      <p class="big ${sum > 0 ? 'get' : sum < 0 ? 'owe' : ''}">${sum ? M.fmt(Math.abs(sum)) : 'All settled'}</p>
      ${get && owe ? h`<p class="soft">${M.fmt(get)} to get, ${M.fmt(owe)} to pay</p>` : ''}`}</section>`) : ''}${S.groups.length ? h`
    <div class="sec"><h2>Groups</h2><button class="btn sm" data-do="joincode">Join with code</button></div>
    <div class="list">${open.map(g => groupRow(g, side && here === g.id))}</div>` : h`<div class="card empty" style="margin-top:20px"><h2>Start your first group</h2><p class="soft">Make one for a trip, your flat or a festival collection. Add names now and invite people later.</p><button class="btn main" data-do="newgroup">Create a group</button><br><button class="btn sm" data-do="joincode">Join with an invite code</button></div>${whoami()}`}
    ${closed.length ? h`<div class="sec"><h2>Closed</h2></div><div class="list">${closed.map(g => groupRow(g))}</div>` : ''}
    ${ad()}<p class="foot">Version ${VERSION}</p>
    ${S.groups.length ? h`<button class="btn sun fab" data-do="newgroup">${ic('plus')} New group</button>` : ''}</div>`;
}
const groupRow = (g, on) => M.inCurrency(g.cur, () => groupLine(g, on));
function groupLine(g, on) {
  let line, extra = '';
  if (g.kind === 'fund') { const f = M.fund(mids(g), g.dues, E(g.id)); line = h`<span class="soft">${M.fmt(f.collected)} of ${M.fmt(f.target)} collected</span>`; extra = meter(f); }
  else { const b = M.balances(mids(g, true), E(g.id))[store.myMid(g)] ?? 0; line = b > 0 ? h`<span class="get">You get ${M.fmt(b)}</span>` : b < 0 ? h`<span class="owe">You owe ${M.fmt(-b)}</span>` : h`<span class="soft">Settled</span>`; }
  const n = g.kind === 'home' && !g.closed ? dueNow(g).length : 0;
  return h`<button class="item" data-go="#/g/${g.id}" ${on ? raw('aria-current="page" style="background:var(--tint)"') : ''}>${coin(g)}<span class="grow"><span class="b">${g.name}</span><br>${line}${extra}</span>${n ? h`<span class="pill no">${n} due</span>` : ''}${ic('next', 'soft')}</button>`;
}
const meter = f => h`<div class="meter" role="img" aria-label="${f.target ? Math.round(f.collected / f.target * 100) : 0}% collected"><i style="width:${f.target ? Math.min(100, f.collected / f.target * 100) : 0}%"></i></div>`;

// ---------- one group ----------
function group(g) {
  const head = top(g.name, { right: h`<button class="ib" data-do="invite" data-g="${g.id}" aria-label="Invite people">${ic('share')}</button><button class="ib" data-go="#/g/${g.id}/history" aria-label="Change history">${ic('history')}</button><button class="ib" data-go="#/g/${g.id}/settings" aria-label="Group settings">${ic('settings')}</button>` });
  const tab = (k, t) => h`<button role="tab" aria-selected="${tf(S.tab === k)}" data-tab="${k}">${t}</button>`;
  const body = g.kind === 'fund' ? fundBody(g, tab) : splitBody(g, tab);
  return h`<div class="pane">${head}${g.closed ? h`<p class="note">This group is closed. An admin can reopen it in settings.</p>` : ''}${S.outbox ? h`<p class="note">${S.outbox} photo${S.outbox > 1 ? 's' : ''} waiting to upload.</p>` : ''}${net()}${body}</div>`;
}

function splitBody(g, tab) {
  const es = M.live(E(g.id)), bal = M.balances(mids(g, true), es), mine = bal[store.myMid(g)] ?? 0, due = dueNow(g);
  return h`<section class="total"><p class="soft">${mine > 0 ? 'You get back' : mine < 0 ? 'You owe' : 'Your balance'}</p><div class="row wrap"><p class="big grow ${mine > 0 ? 'get' : mine < 0 ? 'owe' : ''}">${mine ? M.fmt(Math.abs(mine)) : 'All settled'}</p>${mine && S.tab !== 'bal' ? h`<button class="btn sm" data-tab="bal">Settle up</button>` : ''}</div></section>
  ${due.length && !g.closed ? h`<div class="sec"><h2>Bills for ${monthText(iso()).split(' ')[0]}</h2></div><div class="list">${due.map(r => h`<div><span class="tile">${ic(r.cat)}</span><span class="grow"><span class="b">${r.title}</span><br><span class="soft">${r.varies ? 'Amount changes' : M.fmt(r.amount)}, due on the ${ord(Math.min(r.day, lastDay(iso().slice(0, 7))))}</span></span><button class="btn sm sun" data-do="addrec" data-g="${g.id}" data-id="${r.id}">Add</button></div>`)}</div>` : ''}
  <div class="tabs" role="tablist">${tab('main', 'Expenses')}${tab('bal', 'Balances')}${tab('rep', 'Report')}</div>
  ${S.tab === 'bal' ? balancesTab(g, bal) : S.tab === 'rep' ? report(g) : entryList(g, es)}
  ${canAdd(g) && S.tab !== 'rep' ? h`<button class="btn sun fab" data-do="addexpense" data-g="${g.id}">${ic('plus')} Add expense</button>` : ''}`;
}
const ord = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');

function entryList(g, es) {
  if (!es.length) return h`<div class="empty"><h2>${g.kind === 'fund' ? 'Nothing recorded yet' : 'No expenses yet'}</h2><p class="soft">${canAdd(g) ? (g.kind === 'fund' ? 'Record the first contribution or spending.' : 'Add the first one and it will be split straight away.') : 'Entries by the collectors will show here.'}</p></div>`;
  const by = {}; for (const e of [...es].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)) (by[e.date.slice(0, 7)] ??= []).push(e);
  return Object.entries(by).map(([m, l]) => h`<div class="sec"><h2>${monthText(m)}</h2><span class="soft">${M.fmt(l.reduce((a, e) => a + ((e.kind === 'expense' && !e.personal) || e.kind === 'spend' ? e.amount : 0), 0))} ${g.kind === 'fund' ? 'spent' : 'common'}</span></div><div class="list">${l.map(e => entryRow(g, e))}</div>`);
}
const isMe = (g, m) => !paper && g.members[m]?.uid === store.uid;
const has = (g, m) => isMe(g, m) ? 'You' : real(g, m);
const to = (g, m) => isMe(g, m) ? 'you' : real(g, m);
function describe(g, e) {
  if (e.kind === 'expense') { const p = Object.keys(e.payers); if (e.personal) return { icon: e.cat, title: e.title, sub: `${to(g, p[0])} paid for ${to(g, Object.keys(e.shares)[0])}` }; return { icon: e.cat, title: e.title, sub: `${p.length === 1 ? to(g, p[0]) : p.length + ' people'} paid` }; }
  if (e.kind === 'settlement') return { icon: 'coins', title: `${has(g, e.from)} paid ${to(g, e.to)}`, sub: VIA[e.via] ?? 'Payment' };
  if (e.kind === 'contribution') return { icon: 'coins', title: `From ${to(g, e.from)}`, sub: VIA[e.via] ?? '' };
  if (e.kind === 'spend') return { icon: e.cat, title: e.title, sub: e.paidBy === 'fund' ? 'Paid from the collection' : `${to(g, e.paidBy)} paid from pocket` };
  return { icon: 'wallet', title: `Paid back to ${to(g, e.to)}`, sub: VIA[e.via] ?? '' };
}
function entryRow(g, e) {
  const d = describe(g, e), my = store.myMid(g);
  let side = '';
  if (e.kind === 'expense') { const n = (e.payers[my] ?? 0) - (e.shares[my] ?? 0); side = n > 0 ? h`<span class="small get">you get ${M.fmt(n)}</span>` : n < 0 ? h`<span class="small owe">you owe ${M.fmt(-n)}</span>` : h`<span class="small soft">${my in e.payers || my in e.shares ? 'even' : 'not in it'}</span>`; }
  const plus = e.kind === 'contribution';
  return h`<button class="item" data-do="entry" data-g="${g.id}" data-id="${e.id}"><span class="tile">${ic(d.icon)}</span><span class="grow"><span class="b">${d.title}</span><br><span class="soft small">${dayText(e.date)}, ${d.sub}${e.bills?.length ? ', photo' : ''}${e.waiting && (S.off || S.slow) ? ', not sent yet' : ''}</span>${e.personal ? h`<br><span class="pill">Personal</span>` : e.kind === 'expense' ? strip(g, e.shares) : ''}</span><span class="right nowrap" style="min-width:104px"><span class="b ${plus ? 'get' : ''}">${M.fmt(e.amount, { sign: plus })}</span>${side ? h`<br>${side}` : ''}</span></button>`;
}

function balancesTab(g, bal) {
  const plan = M.settlePlan(bal), my = store.myMid(g);
  return h`<div class="sec"><h2>Payments to settle</h2></div>${plan.length ? h`<div class="list">${plan.map(p => h`<div class="wrap">${face(g, p.from)}<span class="grow"><span class="b">${has(g, p.from)} ${isMe(g, p.from) ? 'pay' : 'pays'} ${to(g, p.to)}</span><br><span class="${p.from === my ? 'owe' : p.to === my ? 'get' : 'soft'}">${M.fmt(p.amount)}</span></span>${g.closed ? '' : h`${p.to === my ? h`<button class="btn sm" data-do="remind" data-g="${g.id}" data-m="${p.from}" data-a="${p.amount}">Remind</button>` : ''}<button class="btn sm ${p.from === my ? 'main' : ''}" data-do="settle" data-g="${g.id}" data-f="${p.from}" data-t="${p.to}" data-a="${p.amount}">${p.from === my ? 'Pay' : 'Record'}</button>`}</div>`)}</div>` : h`<div class="card"><p>Everyone is settled.</p></div>`}
  ${g.closed || !rupee(g) ? '' : h`<button class="btn wide" style="margin-top:12px" data-do="myqr" data-g="${g.id}" data-m="${my}" data-a="${Math.max(0, bal[my] ?? 0)}">${ic('qr')} My payment QR</button>`}
  <div class="sec"><h2>Everyone</h2></div><div class="list">${mids(g, true).filter(m => !g.members[m].left || bal[m]).map(m => h`<div>${face(g, m)}<span class="grow b">${nm(g, m)}${g.members[m].left ? h` <span class="pill">left</span>` : ''}</span><span class="right ${bal[m] > 0 ? 'get' : bal[m] < 0 ? 'owe' : 'soft'}">${bal[m] > 0 ? 'gets ' : bal[m] < 0 ? 'owes ' : ''}<span class="b">${bal[m] ? M.fmt(Math.abs(bal[m])) : 'settled'}</span></span></div>`)}</div>`;
}

function fundBody(g, tab) {
  const f = M.fund(mids(g), g.dues, E(g.id)), admin = store.isAdmin(g), my = f.people.find(p => p.m === store.myMid(g));
  const pocket = Object.entries(f.pocket).filter(([, v]) => v > 0), payTo = g.members[g.dues.payTo];
  return h`<section class="total"><p class="soft">Money in hand</p><p class="big ${f.inHand < 0 ? 'owe' : ''}">${M.fmt(f.inHand)}</p>${meter(f)}<p class="soft">${M.fmt(f.collected)} collected of ${M.fmt(f.target)}, ${M.fmt(f.spent)} spent${g.dues.by ? h`. Pay by ${dayText(g.dues.by)}` : ''}</p></section>
  ${my?.pending && !admin && !g.closed ? h`<div class="card row wrap" style="margin-top:12px"><span class="grow"><span class="b">Your contribution</span><br><span class="owe">${M.fmt(my.pending)} pending</span></span><button class="btn sm main" data-do="paydue" data-g="${g.id}">Pay ${payTo ? real(g, g.dues.payTo) : ''}</button></div>` : ''}
  ${pocket.length ? h`<div class="sec"><h2>To pay back</h2></div><div class="list">${pocket.map(([m, v]) => h`<div>${face(g, m)}<span class="grow"><span class="b">${nm(g, m)}</span><br><span class="soft">paid ${M.fmt(v)} from pocket</span></span>${admin && !g.closed ? h`<button class="btn sm" data-do="repay" data-g="${g.id}" data-m="${m}" data-a="${v}">Pay back</button>` : ''}</div>`)}</div>` : ''}
  <div class="tabs" role="tablist">${tab('main', 'People')}${tab('led', 'Entries')}${tab('rep', 'Report')}</div>
  ${S.tab === 'rep' ? report(g) : S.tab === 'led' ? h`${canAdd(g) ? h`<div class="row" style="margin-top:14px"><button class="btn grow" data-do="addspend" data-g="${g.id}">${ic('receipt')} Add spending</button></div>` : ''}${entryList(g, M.live(E(g.id)))}`
    : h`<div class="sec"><h2>${f.people.filter(p => p.status === 'paid').length} of ${f.people.length} have paid</h2>${f.pending && !g.closed ? h`<button class="btn sm" data-do="remindall" data-g="${g.id}">Remind</button>` : ''}</div>
    ${payTo && !g.closed && rupee(g) ? h`<button class="btn wide" style="margin-bottom:12px" data-do="myqr" data-g="${g.id}" data-m="${g.dues.payTo}" data-a="${g.dues.each}">${ic('qr')} ${isMe(g, g.dues.payTo) ? 'My payment QR' : 'Payment QR'}</button>` : ''}
    <div class="list">${[...f.people].sort((a, b) => b.pending - a.pending).map(p => { const inner = h`${face(g, p.m)}<span class="grow"><span class="b">${nm(g, p.m)}</span><br><span class="soft">${p.paid ? M.fmt(p.paid) + ' of ' : ''}${M.fmt(p.due)}</span></span><span class="pill ${p.status === 'paid' ? 'ok' : 'no'}">${p.status === 'paid' ? 'Paid' : p.status === 'part' ? M.fmt(p.pending) + ' left' : 'Pending'}</span>`; return admin && !g.closed ? h`<button class="item" data-do="person" data-g="${g.id}" data-m="${p.m}">${inner}</button>` : h`<div>${inner}</div>`; })}</div>`}
  ${canAdd(g) && S.tab !== 'rep' ? h`<button class="btn sun fab" data-do="contrib" data-g="${g.id}">${ic('plus')} Record contribution</button>` : ''}`;
}

// ---------- report ----------
function reportData(g) {
  const all = M.live(E(g.id)), months = [...new Set(all.map(e => e.date.slice(0, 7)))].sort().reverse();
  const m = months.includes(S.month) ? S.month : '', es = m ? all.filter(e => e.date.startsWith(m)) : all;
  const cats = M.totalsBy(es, e => e.cat), total = cats.reduce((a, c) => a + c[1], 0), people = g.kind === 'fund' ? {} : M.perPerson(es), own = es.filter(e => e.personal);
  return { all, es, months, m, cats, total, people, own };
}
function report(g) {
  const r = reportData(g);
  return h`<div class="row" style="margin-top:14px"><select class="in grow" data-month aria-label="Period"><option value="">All time</option>${r.months.map(m => h`<option value="${m}" ${m === r.m ? raw('selected') : ''}>${monthText(m)}</option>`)}</select></div>
  <div class="sec"><h2>${g.kind === 'fund' ? 'Spent on' : 'Common expenses'}</h2><span class="b">${M.fmt(r.total)}</span></div><div class="card">${r.cats.length ? h`<table>${r.cats.map(([c, v]) => h`<tr><td>${CATS[c] ?? 'Other'}</td><td class="num soft">${Math.round(v / r.total * 100)}%</td><td class="b num">${M.fmt(v)}</td></tr>`)}</table>` : h`<p class="soft">No spending in this period.</p>`}</div>
  ${r.own.length ? h`<div class="sec"><h2>Personal items</h2><span class="b">${M.fmt(r.own.reduce((a, e) => a + e.amount, 0))}</span></div><div class="card"><table>${r.own.map(e => h`<tr><td>${e.title}<br><span class="soft small">${has(g, Object.keys(e.payers)[0])} paid for ${to(g, Object.keys(e.shares)[0])}</span></td><td class="num b">${M.fmt(e.amount)}</td></tr>`)}</table><p class="soft small">Counted in balances, not in common expenses.</p></div>` : ''}
  ${Object.values(r.people).some(p => p.paid || p.share) ? h`<div class="sec"><h2>Common, by person</h2></div><div class="card"><table><tr class="soft"><th>Name</th><th class="num">Paid</th><th class="num">Share</th></tr>${mids(g, true).filter(m => r.people[m]?.paid || r.people[m]?.share).map(m => h`<tr><td>${nm(g, m)}</td><td class="num">${M.fmt(r.people[m].paid)}</td><td class="num">${M.fmt(r.people[m].share)}</td></tr>`)}</table></div>` : ''}
  <button class="btn main wide" style="margin-top:18px" data-do="sharesum" data-g="${g.id}">${ic('whatsapp')} Send report on WhatsApp</button><div class="row two" style="margin-top:10px"><button class="btn" data-go="#/g/${g.id}/report">${ic('link')} Web report</button><button class="btn" data-do="reppic" data-g="${g.id}">${ic('camera')} Picture</button></div><div class="row wrap" style="margin-top:10px"><button class="btn" data-do="csv" data-g="${g.id}">${ic('download')} CSV</button><button class="btn" data-do="print" data-g="${g.id}">${ic('print')} PDF</button></div>`;
}
const repIds = g => mids(g, true).filter(m => !g.members[m].left || g.kind !== 'fund');
// The full-page report at #/g/<id>/report: the same look as the picture, always up to date, with every entry to open.
function webReport(g) {
  const r = reportData(g), fund = g.kind === 'fund', d = pictureData({ g, entries: E(g.id), month: r.m, nm: m => nm(g, m), ids: repIds(g), cats: CATS }), bal = fund ? {} : M.balances(mids(g, true), E(g.id)), per = r.people;
  const days = {}; for (const e of [...r.es].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)) (days[e.date] ??= []).push(e);
  const spent = l => l.reduce((a, e) => a + ((e.kind === 'expense' && !e.personal) || e.kind === 'spend' ? e.amount : 0), 0), home = groupLink(g).replace(/#.*$/, ''), promo = CONFIG.promo;
  const line = e => { const x = describe(g, e), more = H.details(e, m => nm(g, m), label2).filter(t => !/^(Date|Mode): /.test(t));
    if (paper) return h`<div class="ent"><div class="sum"><span class="tile">${ic(x.icon)}</span><span class="grow"><span class="b">${x.title}</span>${e.personal ? h` <span class="pill">Personal</span>` : ''}<br><span class="soft small">${x.sub.replace(/^./u, c => c.toUpperCase())}</span></span><span class="b nowrap">${M.fmt(e.amount)}</span></div>${e.kind === 'expense' && !e.personal ? h`<div class="in2">${strip(g, e.shares)}${more.filter(t => !/^Paid by: [^,]*$/.test(t)).map(t => h`<p>${noteText(g, t)}</p>`)}</div>` : e.note ? h`<div class="in2"><p>${noteText(g, e.note)}</p></div>` : ''}</div>`;
    return h`<details class="ent" data-e="${e.id}" ${S.open.has(e.id) ? raw('open') : ''}><summary><span class="tile">${ic(x.icon)}</span><span class="grow"><span class="b">${x.title}</span>${e.personal ? h` <span class="pill">Personal</span>` : ''}<br><span class="soft small">${x.sub.replace(/^./u, c => c.toUpperCase())}</span></span><span class="b nowrap">${M.fmt(e.amount)}</span><span class="chev">${ic('next')}</span></summary>
      <div class="in2">${e.kind === 'expense' && !e.personal ? strip(g, e.shares, true) : ''}${more.length ? h`<ul>${more.map(t => h`<li>${noteText(g, t)}</li>`)}</ul>` : ''}<button class="btn sm" data-do="entry" data-g="${g.id}" data-id="${e.id}">${e.bills?.length ? 'Bill photo and history' : 'Open entry'}</button></div></details>`; };
  return h`<header class="rh">${stringArt(d.seed)}<div class="rw">${paper ? '' : h`<div class="row rb"><button class="ib" data-go="#/g/${g.id}" aria-label="Back to the group">${ic('back')}</button><span class="grow"></span><button class="ib" data-do="replink" data-g="${g.id}" aria-label="Share the link">${ic('share')}</button><button class="ib" data-do="reppic" data-g="${g.id}" aria-label="Make a picture">${ic('camera')}</button><button class="ib" data-do="print" data-g="${g.id}" aria-label="Print or save as PDF">${ic('print')}</button></div>`}
    <h1>${d.title}</h1><p>${d.when}</p><p class="rbig">${d.big}</p><p class="b">${d.label}</p>
    ${r.months.length > 1 && !paper ? h`<select class="in" data-month aria-label="Period"><option value="">All time</option>${r.months.map(m => h`<option value="${m}" ${m === r.m ? raw('selected') : ''}>${monthText(m)}</option>`)}</select>` : ''}</div></header>
  <div class="rw rg"><div class="stack2">
    ${d.pieces.length ? h`<section class="card"><h2>${d.piecesTitle}</h2>${jigsaw(d.pieces, d.total)}<div class="leg">${d.pieces.map(p => h`<div><i style="background:${raw(p.color)}"></i><span class="grow">${p.name}</span><span class="b">${M.fmt(p.v)}</span></div>`)}</div></section>` : ''}
    ${d.settle?.length ? h`<section class="card"><h2>To settle now</h2>${M.settlePlan(bal).map(p => h`<div class="pay">${face(g, p.from)}<span class="b">${nm(g, p.from)}</span><span class="arr" role="img" aria-label="pays">${ic('back')}</span>${face(g, p.to)}<span class="b grow">${nm(g, p.to)}</span><span class="pamt">${M.fmt(p.amount)}</span></div>`)}</section>` : d.line ? h`<section class="card pay solo ${d.line.good ? '' : 'neg'}"><span class="pamt">${d.line.text}</span></section>` : ''}
    ${d.people.rows.length ? h`<section class="card"><table class="ppl"><tr><th><h2>${d.people.title}</h2></th>${d.people.cols.map(c => h`<th class="num soft">${c}</th>`)}</tr>${fund ? M.fund(repIds(g), g.dues, r.all).people.map(p => h`<tr><td><span class="who">${face(g, p.m)}<span class="b">${nm(g, p.m)}</span></span></td><td class="num">${M.fmt(p.paid)}</td><td class="num b ${p.pending ? '' : 'get'}">${p.pending ? M.fmt(p.pending) : 'Done'}</td></tr>`)
      : repIds(g).filter(m => per[m]?.paid || per[m]?.share || bal[m]).map(m => h`<tr><td><span class="who">${face(g, m)}<span><span class="b">${nm(g, m)}</span><br><span class="small ${bal[m] > 0 ? 'get' : bal[m] < 0 ? 'owe' : 'soft'}">${bal[m] ? `${nm(g, m) === 'You' ? (bal[m] > 0 ? 'get' : 'owe') : bal[m] > 0 ? 'gets' : 'owes'} ${M.fmt(Math.abs(bal[m]))}` : 'settled'}</span></span></span></td><td class="num">${M.fmt(per[m]?.paid ?? 0)}</td><td class="num">${M.fmt(per[m]?.share ?? 0)}</td></tr>`)}</table></section>` : ''}
  </div><div class="stack2">${Object.entries(days).map(([day, l]) => h`<section class="card day ${l.length > 3 ? 'long' : ''}"><div class="row"><h2 class="grow">${dayText(day)}</h2>${spent(l) ? h`<span class="b">${M.fmt(spent(l))}</span>` : ''}</div>${l.map(line)}</section>`)}${r.es.length ? '' : h`<section class="card"><p class="soft">No entries yet.</p></section>`}</div></div>
  <footer class="rw rf">${promo?.url ? h`<a class="board" href="${promo.url}" target="_blank" rel="noopener">${grain()}<span class="grow"><span class="bn">${promo.name}</span><br>${promo.line}</span><span class="bu">${promo.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span>${paper ? h`<span class="bq">${raw(qr(promo.url))}</span>` : ''}</a>` : ''}
    <p>${LOGO}<span class="grow"><span class="b">SplitContri</span><br>Split trips, home bills and collections</span>${!home ? '' : paper ? h`<a href="${home}">${home.replace(/^https?:\/\//, '').replace(/\/$/, '')}</a>` : h`<button class="btn" data-go="#/">My groups</button>`}</p></footer>`;
}
const reportText = (g, kind) => R[kind]({ g, entries: E(g.id), month: reportData(g).m, nm: m => real(g, m), ids: repIds(g), via: VIA, link: groupLink(g) });
function csvRows(g, es) {
  const ms = mids(g, true), rows = [['Date', 'Type', 'Details', 'Category', `Amount (${M.currency().code})`, 'Paid by', 'Paid to', 'Mode', 'Note', ...(g.kind === 'fund' ? [] : [...ms.map(m => real(g, m) + ' share'), 'Who had what'])]];
  const type = { expense: 'Expense', settlement: 'Settlement', contribution: 'Contribution', spend: 'Spending', repay: 'Paid back' };
  for (const e of [...es].sort((a, b) => a.date.localeCompare(b.date))) rows.push([e.date, e.personal ? 'Personal item' : type[e.kind], e.title ?? '', CATS[e.cat] ?? '', M.plain(e.amount),
    e.kind === 'expense' ? Object.entries(e.payers).map(([m, v]) => Object.keys(e.payers).length > 1 ? `${real(g, m)} ${M.plain(v)}` : real(g, m)).join('; ') : e.kind === 'spend' ? (e.paidBy === 'fund' ? 'Collection' : real(g, e.paidBy)) : e.from ? real(g, e.from) : 'Collection',
    e.to ? real(g, e.to) : '', VIA[e.via] ?? '', e.note ?? '', ...(g.kind === 'fund' ? [] : [...ms.map(m => e.shares?.[m] ? M.plain(e.shares[m]) : ''), e.split?.items ? details(g, e).filter(x => /: /.test(x) && !/^(Paid by|Shares|Date|Note|Mode): /.test(x)).join('; ') : ''])]);
  return rows;
}
// The PDF is the web report itself, laid out for A4 by the print rules in app.css, with every entry open.
function printReport(g) {
  paper = true; try { $('#print').innerHTML = webReport(g); } finally { paper = false; }
  print(g.name + ' report');
}

// ---------- settings, profile, join ----------
function settings(g) {
  const admin = store.isAdmin(g), my = store.myMid(g), bin = E(g.id).filter(e => e.deleted);
  return h`<div class="pane">${top(g.name, { back: '#/g/' + g.id, right: admin ? h`<button class="ib" data-do="rename" data-g="${g.id}" aria-label="Rename group">${ic('edit')}</button>` : '' })}
  <div class="sec"><h2>People</h2>${admin && !g.closed ? h`<button class="btn sm" data-do="addpeople" data-g="${g.id}">Add names</button>` : ''}</div>
  <div class="list">${mids(g).map(m => { const x = g.members[m], inner = h`${face(g, m)}<span class="grow"><span class="b">${nm(g, m)}</span><br><span class="soft small">${[mailsOf(g)[m]?.email, x.uid ? rupee(g) && x.upi : 'Not joined yet', x.phone ? '+' + x.phone : ''].filter(Boolean).join(', ') || 'Joined'}</span></span>${g.adminUids.includes(x.uid) ? h`<span class="pill">Admin</span>` : ''}`; return (admin || isMe(g, m)) && !g.closed ? h`<button class="item" data-do="member" data-g="${g.id}" data-m="${m}">${inner}${ic('next', 'soft')}</button>` : h`<div>${inner}</div>`; })}</div>
  ${g.closed ? '' : h`<button class="btn main wide" style="margin-top:12px" data-do="invite" data-g="${g.id}">${ic('share')} Send invite link</button>`}
  ${g.kind === 'fund' && admin && !g.closed ? h`<div class="sec"><h2>Collection</h2></div><div class="list"><button class="item" data-do="dues" data-g="${g.id}"><span class="tile">${ic('coins')}</span><span class="grow"><span class="b">${M.fmt(g.dues.each)} each</span><br><span class="soft small">Paid to ${to(g, g.dues.payTo)}${g.dues.by ? ', by ' + dayText(g.dues.by) : ''}</span></span>${ic('next', 'soft')}</button></div>` : ''}
  ${g.kind === 'home' ? h`<div class="sec"><h2>Monthly bills</h2>${g.closed ? '' : h`<button class="btn sm" data-do="rec" data-g="${g.id}">Add bill</button>`}</div>${(S.rec[g.id] ?? []).length ? h`<div class="list">${S.rec[g.id].map(r => { const inner = h`<span class="tile">${ic(r.cat)}</span><span class="grow"><span class="b">${r.title}</span><br><span class="soft small">${r.active ? `${r.varies ? 'Amount changes' : M.fmt(r.amount)}, on the ${ord(r.day)}` : 'Stopped'}</span></span>`; return !g.closed && (admin || r.createdBy === store.uid) ? h`<button class="item" data-do="rec" data-g="${g.id}" data-id="${r.id}">${inner}${ic('next', 'soft')}</button>` : h`<div>${inner}</div>`; })}</div>` : h`<div class="card soft">Add rent, electricity or anything that repeats. It shows up every month until someone adds it.</div>`}` : ''}
  <div class="sec"><h2>Records</h2></div><div class="list">
    <button class="item" data-do="bin" data-g="${g.id}"><span class="tile">${ic('trash')}</span><span class="grow b">Recycle bin</span><span class="soft">${bin.length || 'Empty'}</span>${ic('next', 'soft')}</button>
    <button class="item" data-go="#/g/${g.id}/history"><span class="tile">${ic('history')}</span><span class="grow"><span class="b">Change history</span><br><span class="soft small">Who added, changed or deleted what</span></span>${ic('next', 'soft')}</button>
    ${(w => admin && !g.closed && !E(g.id).length && !S.rec[g.id]?.length ? h`<button class="item" data-do="setcur" data-g="${g.id}">${w}${ic('next', 'soft')}</button>` : h`<div>${w}</div>`)(h`<span class="tile">${ic('coins')}</span><span class="grow"><span class="b">Currency</span><br><span class="soft small">${M.currencyName(M.currency().code)} (${M.sym()})</span></span>`)}${g.drive?.at ? h`
    <div><span class="tile">${ic('cloud')}</span><span class="grow"><span class="b">Copy in the maker’s Google Drive</span><br><span class="soft small">Last saved ${timeText(g.drive.at)}</span></span></div>` : ''}</div>
  <div class="stack" style="margin-top:24px">${admin ? h`<button class="btn wide" data-do="close" data-g="${g.id}">${g.closed ? 'Reopen group' : 'Close group'}</button>` : h`<button class="btn bad wide" data-do="leave" data-g="${g.id}">Leave group</button>`}</div></div>`;
}
const mailsOf = g => Object.fromEntries((S.mails[g.id] ?? []).map(x => [x.id, x]));
const sentAt = g => { try { return +localStorage.getItem('sc-wa-' + g.id) || 0; } catch { return 0; } };
const markSent = g => { try { localStorage.setItem('sc-wa-' + g.id, Date.now()); } catch { /* private mode */ } soon(); };
const groupLink = g => { const l = inviteLink(g); return l ? l.replace(/#.*$/, '#/g/' + g.id) : ''; };
const nameOf = (g, uid) => Object.values(g.members).find(m => m.uid === uid)?.name ?? 'A past member';
function updatesText(g) {
  const since = sentAt(g), a = (S.act[g.id] ?? []).filter(x => x.at > since).slice(0, 15).reverse(), many = a.length > 3;
  return H.message(g.name, groupLink(g), a.map(x => ({ who: nameOf(g, x.by), text: x.text, diff: many ? (x.diff ?? []).slice(0, 2) : x.diff })));
}
const historyLine = (g, x, open) => h`<div><p><span class="b">${who(g, x.by)}</span> ${x.text}</p><p class="soft small">${timeText(x.at)}</p>${x.diff?.length ? (open ? h`<ul class="diff">${x.diff.map(d => h`<li>${d}</li>`)}</ul>` : h`<details><summary>${x.kind === 'edit' ? 'What changed' : 'Details'}</summary><ul class="diff" style="margin-bottom:8px">${x.diff.map(d => h`<li>${d}</li>`)}</ul></details>`) : ''}</div>`;
function historyPage(g) {
  const all = S.act[g.id], a = (all ?? []).filter(x => !S.who || x.by === S.who), fresh = (all ?? []).filter(x => x.at > sentAt(g)).length, people = [...new Set((all ?? []).map(x => x.by))];
  return h`<div class="pane">${top('Change history', { back: '#/g/' + g.id })}
  <p class="soft" style="margin-bottom:12px">Every change is kept here and can’t be edited or removed by anyone in the group. People who join later see all of it.</p>
  ${fresh ? h`<button class="btn sun wide" data-do="waupdates" data-g="${g.id}">${ic('whatsapp')} Send ${Math.min(fresh, 15)} new update${fresh > 1 ? 's' : ''} on WhatsApp</button>` : ''}
  ${people.length > 1 ? h`<select class="in" style="margin-top:12px" data-who aria-label="Person"><option value="">Everyone</option>${people.map(u => h`<option value="${u}" ${u === S.who ? raw('selected') : ''}>${who(g, u)}</option>`)}</select>` : ''}
  ${a.length ? h`<div class="list" style="margin-top:12px">${a.map(x => { const e = x.eid && E(g.id).find(q => q.id === x.eid); return h`<div style="display:block">${historyLine(g, x)}${e ? h`<button class="btn sm" data-do="entry" data-g="${g.id}" data-id="${e.id}">Open entry</button>` : ''}</div>`; })}</div>` : h`<p class="soft" style="margin-top:14px">${all ? 'Nothing yet.' : 'Loading…'}</p>`}
  ${all && all.length >= S.actN ? h`<button class="btn wide" style="margin-top:14px" data-do="older">Show older changes</button>` : ''}</div>`;
}
// The account screen: a short list, each line opening its own page.
const cell = (icon, t, sub, attr) => h`<button class="item" ${raw(attr)}><span class="tile">${ic(icon)}</span><span class="grow"><span class="b">${t}</span>${sub ? h`<br><span class="soft small">${sub}</span>` : ''}</span>${ic('next', 'soft')}</button>`;
const away = (icon, t, sub, href) => href ? h`<a class="item" href="${href}" ${href.startsWith('http') && !native.on ? raw('target="_blank" rel="noopener"') : ''}><span class="tile">${ic(icon)}</span><span class="grow"><span class="b">${t}</span>${sub ? h`<br><span class="soft small">${sub}</span>` : ''}</span>${ic('next', 'soft')}</a>` : '';
const LOOKS = { auto: 'Same as phone', light: 'Light', dark: 'Dark' };
const mailto = subject => CONFIG.contactEmail ? `mailto:${CONFIG.contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`\n\n\nSplitContri ${VERSION}, ${native.on ? 'Android app' : 'website'}`)}` : '';
function me(part) {
  const p = S.profile ?? {}, sub = { profile: profilePage, look: lookPage, help: helpPage, data: dataPage, about: aboutPage, coffee: coffee() && coffeePage }[part]; if (sub) return sub(p);
  const name = p.name || S.user.name, onLive = store.a.mode === 'live', get = CONFIG.playUrl;
  return h`<div class="pane">${top('Account')}
  <div class="card row acc"><span class="face" style="border:3px solid var(--brand)">${[...name][0]?.toUpperCase()}</span><span class="grow"><span class="b">${name}</span><br><span class="soft small">${onLive ? S.user.email : 'Sample data on this device'}</span></span></div>
  <div class="list gap">${cell('wallet', 'Profile and UPI', p.upi ? p.upi : 'Name, UPI ID and WhatsApp number', 'data-go="#/me/profile"')}${cell('moon', 'Look', LOOKS[localTheme()], 'data-go="#/me/look"')}${cell('admin', 'Privacy and my data', 'Download, correct or delete it', 'data-go="#/me/data"')}${onLive ? cell('cloud', 'Trips without internet', 'Get this phone ready', 'data-go="#/offline"') : ''}</div>
  <div class="list gap">${cell('help', 'Help', 'Answers to common questions', 'data-go="#/me/help"')}${away('mail', 'Write to us', CONFIG.contactEmail, mailto('SplitContri help'))}</div>
  <div class="list gap">${cell('message', 'Tell a friend', 'Send a link to SplitContri', 'data-do="tellfriend"')}${coffee() ? cell('gift', 'Buy me a coffee', 'A small thank-you to the maker', 'data-go="#/me/coffee"') : ''}${get ? away('star', native.on ? 'Rate SplitContri' : 'Get the Android app', 'Google Play', get) : ''}</div>
  <div class="list gap">${cell('info', 'About', `Version ${VERSION}`, 'data-go="#/me/about"')}${away('file', 'Terms of use', '', page('terms.html'))}${away('file', 'Privacy policy', '', page('privacy.html'))}</div>
  ${onLive ? h`<button class="btn wide" style="margin-top:20px" data-do="signout">${ic('logout')} Sign out</button><button class="btn bad wide" style="margin-top:10px" data-do="deleteaccount">Delete my account</button>` : ''}</div>`;
}
const profilePage = p => h`<div class="pane">${top('Profile and UPI', { back: '#/me' })}<form class="stack" data-form="profile"><label class="f"><span>Name shown in new groups</span><input class="in" name="name" maxlength="60" required value="${p.name || S.user.name}"></label>
  <label class="f"><span>UPI ID</span><input class="in" name="upi" maxlength="100" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="name@bank" value="${p.upi ?? ''}"></label><label class="f"><span>WhatsApp number (optional)</span><input class="in" name="phone" type="tel" maxlength="20" autocomplete="tel" placeholder="98220 12345" value="${p.phone ? '+' + p.phone : ''}"></label><p class="soft small">People in your groups can see both. They use them to pay you and to send you updates.</p><p class="err" id="pe"></p><button class="btn main wide">Save</button></form></div>`;
const dataPage = p => h`<div class="pane">${top('Privacy and my data', { back: '#/me' })}
  <div class="list gap"><button class="item" data-do="mydata"><span class="tile">${ic('download')}</span><span class="grow"><span class="b">Download my data</span><br><span class="soft small">One file with your profile, entries and changes</span></span>${ic('next', 'soft')}</button>${cell('edit', 'Correct my details', 'Name, UPI ID and WhatsApp number', 'data-go="#/me/profile"')}${away('mail', 'Ask or complain', 'We answer within 30 days', mailto('SplitContri privacy request'))}${away('file', 'Privacy policy', '', page('privacy.html'))}</div>
  <div class="card" style="margin-top:14px"><p class="b">What SplitContri uses</p>${p.agreed ? h`<p class="soft small">You agreed on ${timeText(p.agreed.at)}</p>` : ''}${uses()}${facts()}</div>
  ${store.a.mode === 'live' ? h`<div class="sec"><h2>Take back my agreement</h2></div><p class="soft" style="margin-bottom:12px">SplitContri can’t work without this information, so taking back your agreement means deleting the account. Download your data first if you want to keep it.</p><button class="btn bad wide" data-do="deleteaccount">Delete my account</button>` : ''}</div>`;
const lookPage = () => h`<div class="pane">${top('Look', { back: '#/me' })}<div class="list">${Object.entries(LOOKS).map(([k, n]) => h`<button class="item" aria-pressed="${tf(localTheme() === k)}" data-theme-set="${k}"><span class="grow b">${n}</span>${localTheme() === k ? ic('check') : ''}</button>`)}</div></div>`;
const helpPage = () => h`<div class="pane">${top('Help', { back: '#/me' })}<div class="card faq">${HELP.map(([q, a]) => h`<details class="ent"><summary><span class="grow b">${q}</span><span class="chev">${ic('next')}</span></summary><p>${a}</p></details>`)}</div>${mailto('') ? h`<p class="soft" style="margin:18px 4px 10px">Didn’t find it? Say what you did and what you saw.</p><a class="btn main wide" href="${mailto('SplitContri help')}">${ic('mail')} Write to us</a>` : ''}</div>`;
// A gift by UPI, straight to the maker. It unlocks nothing: Google Play allows tips outside its own billing only then.
const coffee = () => { const c = CONFIG.coffee; return c && M.validUpi(c.upi ?? '') && (!native.on || c.inApp) ? c : null; };
const coffeeLink = () => { const c = coffee(), a = S.cup ?? (c.amounts?.[0] ?? 0) * 100; return M.upiLink({ pa: c.upi, pn: c.name || 'SplitContri', amount: a, note: 'Coffee for SplitContri' }); };
function coffeePage() {
  const c = coffee(), now = S.cup ?? (c.amounts?.[0] ?? 0) * 100;
  setTimeout(async () => { const i = $('#cq'); if (!i) return; const p = await poster({ title: 'Buy me a coffee', lead: 'Thank you for using SplitContri', qr: coffeeLink(), big: now ? M.fmt(now) : '', foot: [c.upi, 'Scan with any UPI app'] }); if ($('#cq')) $('#cq').src = p; });
  return h`<div class="pane">${top('Buy me a coffee', { back: '#/me' })}<p>SplitContri is free. If it saved you some time or an argument, you can thank its maker with a coffee.</p>
  <div class="chips" style="margin:16px 0">${(c.amounts ?? []).map(a => h`<button class="chip" data-do="cup" data-a="${a * 100}" aria-pressed="${tf(now === a * 100)}">${M.fmt(a * 100)}</button>`)}<button class="chip" data-do="cup" data-a="0" aria-pressed="${tf(!now)}">Any amount</button></div>
  <img class="poster" id="cq" alt="UPI payment QR, ${c.upi}"><button class="btn main wide" style="margin-top:14px" data-do="paycup">Pay with a UPI app</button>
  <p class="soft small" style="margin-top:12px">It is a gift. It goes straight to the maker’s bank account, unlocks nothing, and is not a charity donation, so there is no tax receipt.</p>
  ${c.link && !native.on ? h`<p class="soft" style="margin:18px 0 8px">Outside India?</p><a class="btn wide" href="${c.link}" target="_blank" rel="noopener">Pay by card</a>` : ''}</div>`;
}
const aboutPage = () => h`<div class="pane">${top('About', { back: '#/me' })}<div class="card empty">${LOGO}<h2>SplitContri</h2><p class="soft">Version ${VERSION}</p><p style="margin-top:12px">Made by woodyouloveit for trips, homes and festivals where everyone chips in.</p>${CONFIG.ads || CONFIG.premium?.on ? '' : h`<p class="soft" style="margin-top:8px">Free, with every feature included.</p>`}</div>
  ${CONFIG.promo?.url ? h`<div class="list gap">${away('gift', CONFIG.promo.name, CONFIG.promo.line, CONFIG.promo.url)}</div>` : ''}<p class="foot">Icons: Lucide. Fonts: Mukta, Baloo 2. Bill reading: Tesseract.js, ML Kit.</p></div>`;

// ---------- ready for later: ads and Premium, both off in config.js ----------
const premium = () => (S.plan?.until ?? 0) > Date.now();
const allowed = act => !CONFIG.premium?.on || !CONFIG.premium.actions.includes(act) || store.a.mode === 'demo' || premium();
const premiumSheet = () => sheet({ title: 'SplitContri Premium', body: h`<p>This is part of Premium:</p><ul class="tips">${CONFIG.premium.list.map(t => h`<li>${t}</li>`)}</ul><p class="soft small">Expenses, splits, balances and settling up stay free.</p>` });
const ad = () => CONFIG.ads === 'own' && CONFIG.promo?.url && !premium() ? h`<a class="card row ad" href="${CONFIG.promo.url}" target="_blank" rel="noopener"><span class="grow"><span class="soft small">Ad</span><br><span class="b">${CONFIG.promo.name}</span><br><span class="small">${CONFIG.promo.line}</span></span>${ic('next', 'soft')}</a>` : '';

// ---------- adding people from the phone's contacts and from other groups ----------
function known(g) {
  // A shared number alone is not the same person: families often use one.
  const out = [], first = x => x.name.toLowerCase().split(' ')[0], same = (a, b) => (a.uid && a.uid === b.uid) || (a.email && a.email === b.email) || (a.phone && a.phone === b.phone && first(a) === first(b)) || (a.name.toLowerCase() === b.name.toLowerCase() && !(a.phone && b.phone && a.phone !== b.phone) && !(a.uid && b.uid));
  const all = q => Object.entries(q.members).filter(([, x]) => !x.left && x.uid !== store.uid).map(([m, x]) => ({ name: x.name, uid: x.uid, phone: x.phone, email: mailsOf(q)[m]?.email }));
  const here = g ? all(g) : [];
  for (const q of S.groups) if (q.id !== g?.id) for (const p of all(q)) { if (here.some(x => same(x, p))) continue; const o = out.find(x => same(x, p)); if (o) { o.phone ||= p.phone; o.email ||= p.email; o.uid ||= p.uid; } else out.push(p); }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
const fromBar = g => { const c = native.canPick, k = known(g).length; return c || k ? h`<div class="row two">${c ? h`<button type="button" class="btn sm" data-contacts>${ic('contact')} From contacts</button>` : ''}${k ? h`<button type="button" class="btn sm" data-mine>${ic('users')} From my groups</button>` : ''}</div>` : ''; };
// Both write lines into the names box, so everything can still be checked and changed before saving.
function fromReady(d, box, g) {
  const add = l => { const old = names(box.value), fresh = l.filter(p => p.name && !old.some(o => o.name.toLowerCase() === p.name.toLowerCase())); box.value = [box.value.trim(), ...fresh.map(p => [p.name, p.phone && '+' + p.phone, p.email].filter(Boolean).join(', '))].filter(Boolean).join('\n'); if (l.length && !fresh.length) toast('Already on the list.'); };
  const c = $('[data-contacts]', d), k = $('[data-mine]', d);
  if (c) c.onclick = () => busy(c, async () => { const l = await native.pickContacts(); add(l.map(x => ({ name: clean(x.name.replace(/[,;<>\n]+/g, ' '), 60).replace(/[\s:-]*\d+$/, '') || 'Friend', phone: x.phones.map(t => H.phone(t)).find(Boolean) || '', email: x.emails.find(e => /@gmail\.com$/i.test(e)) }))); if (l.some(x => !x.phones.some(t => H.phone(t)))) toast('Added without a WhatsApp number, because that contact has no usable mobile number.'); });
  if (k) k.onclick = () => { const l = known(g); sheet({ title: 'From my groups', body: h`<div class="list">${l.map((p, i) => h`<label class="part"><input type="checkbox" value="${i}"><span class="grow"><span class="b">${p.name}</span>${p.phone ? h`<br><span class="soft small">+${p.phone}</span>` : ''}</span></label>`)}</div>`, foot: h`<button class="btn main" data-ok>Add</button>`, mount(e, s) { $('[data-ok]', e).onclick = () => { add($$('input:checked', e).map(x => l[x.value])); s.close(); }; } }); };
}
function joinPage(code) {
  if (S.invite?.code !== code) {
    S.invite = { code, state: 'wait' };
    store.peekInvite(code).then(inv => { S.invite = { code, state: inv ? 'ok' : 'bad', inv }; }, e => { S.invite = { code, state: 'bad', why: e.message }; }).then(render);
  }
  const { state, inv, why } = S.invite;
  if (state === 'wait') return h`<div class="pane">${top('Join a group')}<p class="soft">Checking the invite…</p></div>`;
  if (state === 'bad') return h`<div class="pane">${top('Join a group')}<div class="card empty"><h2>This invite doesn’t work</h2><p class="soft">${why ?? 'It may have been replaced. Ask the group admin to send a new link.'}</p><button class="btn main" data-go="#/">See my groups</button></div></div>`;
  if (G(inv.gid)) return h`<div class="pane">${top(inv.name)}<div class="card empty"><h2>You are in this group</h2><button class="btn main" data-go="#/g/${inv.gid}">Open ${inv.name}</button></div></div>`;
  // Places kept for a Gmail ID are offered only to that account.
  const kept = S.asked.find(x => x.id === inv.gid), open = Object.entries(inv.open ?? {}).filter(([m]) => !inv.held?.[m] || kept?.mid === m).sort((a, b) => (b[0] === kept?.mid) - (a[0] === kept?.mid) || a[1].localeCompare(b[1])), away = Object.keys(inv.held ?? {}).filter(m => inv.open?.[m] && m !== kept?.mid).length;
  return h`<div class="pane">${top('Join ' + inv.name)}<p class="soft" style="margin-bottom:14px">${open.length ? 'Choose your name, so entries already made for you stay with you.' : 'You will be added with your profile name.'}${away ? ` ${away} name${away > 1 ? 's are' : ' is'} kept for another Google account and not shown.` : ''}</p>
    ${open.length ? h`<div class="list">${open.map(([m, n]) => h`<button class="item" data-do="join" data-m="${m}"><span class="grow b">I am ${n}</span>${ic('next', 'soft')}</button>`)}</div>` : ''}
    <button class="btn ${open.length ? '' : 'main'} wide" style="margin-top:14px" data-do="join">${open.length ? 'My name is not here' : 'Join as ' + (S.profile?.name || S.user.name)}</button>${inApp(code)}</div>`;
}

// ---------- forms ----------
const names = text => text.split(/[\n;]+/).map(line => {
  // A mobile number anywhere on the line is the WhatsApp number.
  let l = line, tel = '', email = ''; const e = l.match(/[^\s,;<>()]+@[^\s,;<>()]+\.[a-z]{2,}/i); if (e && mailKey(e[0])) { email = e[0].toLowerCase(); l = l.replace(e[0], ' ').replace(/[\s,<>()-]+$/, ''); }
  const t = l.match(/\+\d[\d\s-]{7,16}\d(?!\d)/) ?? l.match(/(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/); if (t && H.phone(t[0])) { tel = H.phone(t[0]); l = l.replace(t[0], ' ').replace(/[\s,:-]+$/, ''); }
  const m = l.match(/^(.*?)[\s,:-]+(?:[₹$€£]|rs\.?)?\s*([\d,]+(?:\.\d{1,3})?)\s*$/i), due = m && M.parseAmount(m[2]);
  return m && clean(m[1]) && due != null ? { name: clean(m[1], 60), due, ...(tel ? { phone: tel } : {}), ...(email ? { email } : {}) } : { name: clean(l, 60).replace(/[\s,:-]+$/, ''), ...(tel ? { phone: tel } : {}), ...(email ? { email } : {}) };
}).filter(x => x.name);

const curBox = on => h`<select class="in" id="cur">${M.CURRENCIES.map(c => h`<option value="${c}" ${c === on ? raw('selected') : ''}>${M.currencyName(c)} (${M.currency(c).symbol.trim()})</option>`)}</select>`;

const D = {
  setcur(el) {
    const g = G(el.dataset.g), was = g.cur || 'INR';
    sheet({ title: 'Currency', foot: h`<button class="btn main" data-ok>Save</button>`, body: h`<label class="f"><span>Currency of this group</span>${curBox(was)}</label><p class="soft small">It can be changed until the first entry is added.</p>`, mount(d, s) {
      $('[data-ok]', d).onclick = e => { const cur = $('#cur', d).value; if (cur === was) return s.close();
        const k = 10 ** (M.currency(cur).digits - M.currency(was).digits), x = v => Math.round(v * k), dues = g.dues && { ...g.dues, each: x(g.dues.each), ...(g.dues.per ? { per: Object.fromEntries(Object.entries(g.dues.per).map(([m, v]) => [m, x(v)])) } : {}) };
        busy(e.currentTarget, async () => { await store.setGroup(g, { cur, ...(dues ? { dues } : {}) }, `changed the currency from ${was} to ${cur}`); s.close(); }); };
    } });
  },
  newgroup() {
    const first = newCurrency(); let kind = 'shared';
    sheet({
      title: 'New group', foot: h`<button class="btn main" data-ok>Create group</button>`,
      body: h`<label class="f"><span>Group name</span><input class="in" id="n" maxlength="80" placeholder="Goa trip"></label>
      <div class="kinds" role="group" aria-label="Type of group">${Object.entries(KINDS).map(([k, v]) => h`<button type="button" class="kind" data-k="${k}" aria-pressed="${tf(k === kind)}"><span class="tile">${ic(v.icon)}</span><span class="grow"><span class="b">${v.name}</span><br><span class="soft small">${v.text}</span></span></button>`)}</div>
      <label class="f"><span>Currency</span>${curBox(first)}</label>
      <div id="fund" hidden class="two"><label class="f"><span>Amount per person</span><input class="in" id="each" inputmode="decimal" placeholder="500"></label><label class="f"><span>Pay by (optional)</span><input class="in" id="by" type="date"></label></div>
      <label class="f"><span>People, one name per line</span><textarea class="in" id="p" rows="4" placeholder="Asha&#10;Imran"></textarea></label>${fromBar()}<p class="soft small" id="hint">You are added already. Others can join later with a link. After a name you can add a WhatsApp number and Gmail ID: Asha, 98220 12345, asha@gmail.com</p><p class="err" id="e"></p>`,
      mount(d, s) {
        fromReady(d, $('#p', d));
        $$('.kind', d).forEach(b => b.onclick = () => { kind = b.dataset.k; $$('.kind', d).forEach(x => x.setAttribute('aria-pressed', x === b)); $('#fund', d).hidden = kind !== 'fund'; $('#hint', d).textContent = kind === 'fund' ? 'If someone gives a different amount, write it after the name: Reddy, 300' : 'You are added already. Others can join later with a link. After a name you can add a WhatsApp number and Gmail ID: Asha, 98220 12345, asha@gmail.com'; });
        $('[data-ok]', d).onclick = ev => {
          const n = clean($('#n', d).value), cur = $('#cur', d).value, each = kind === 'fund' ? M.inCurrency(cur, () => M.parseAmount($('#each', d).value)) : 0, er = $('#e', d);
          if (!n) { er.textContent = 'Give the group a name.'; return $('#n', d).focus(); }
          if (each == null) { er.textContent = 'Enter the amount per person, or 0 if it differs for everyone.'; return $('#each', d).focus(); }
          busy(ev.currentTarget, async () => {
            const ppl = M.inCurrency(cur, () => names($('#p', d).value)).map(x => kind === 'fund' ? x : { name: x.name, phone: x.phone, email: x.email });
            const id = await store.createGroup({ name: n, kind, cur, color: S.groups.length % 8, names: ppl, dues: { each, by: $('#by', d).value }, me: myself() });
            s.close(); S.tab = 'main'; go('#/g/' + id);
          });
        };
      },
    });
  },
  joincode() {
    sheet({
      title: 'Join with code', body: h`<label class="f"><span>Invite link or code</span><input class="in" id="c" autocapitalize="off" autocomplete="off" spellcheck="false"></label><p class="err" id="e"></p>`, foot: h`<button class="btn main" data-ok>Continue</button>`,
      mount(d, s) { $('[data-ok]', d).onclick = () => { const m = $('#c', d).value.trim().match(/([A-Za-z0-9]{20})\/?$/); if (!m) { $('#e', d).textContent = 'That is not a full invite code. Paste the whole link or all 20 characters.'; return; } s.close(); go('#/join/' + m[1]); }; },
    });
  },
  join(el) { joinSheet(S.invite.code, S.invite.inv, el.dataset.m); },
  switch(el) { busy(el, async () => { native.signedOut(); await adapter.signOut(); }); },
  accept(el) { const x = S.asked.find(q => q.id === el.dataset.id); joinSheet('', { gid: x.id, name: x.name, as: x.as }, x.mid); },
  decline(el) { const x = S.asked.find(q => q.id === el.dataset.id); confirmSheet({ title: 'Not you?', text: `This removes the invitation to ${x.name} from your list.`, yes: 'Remove' }, () => store.dismiss(x.id)); },
  signin(el) {
    if (N.mine().v === N.NOTICE) return busy(el, () => adapter.signIn());
    S.ticks = [false, false];
    sheet({ title: 'Before you sign in', body: notice(), foot: h`<button class="btn main" data-ok>Agree and continue with Google</button>`, mount(d, s) {
      $('[data-ok]', d).onclick = e => { if (!ticked(d)) return; N.keep(''); busy(e.currentTarget, async () => { await adapter.signIn(); s.close(); }); };
    } });
  },
  agree() { if (ticked($('#app'))) sayYes(); },
  async mydata(el) {
    busy(el, async () => {
      const acts = {}; await Promise.all(S.groups.map(async g => { acts[g.id] = await adapter.history(g.id, 1000); }));
      const o = N.myData({ user: S.user, profile: S.profile, groups: S.groups, entries: E, activity: id => acts[id] ?? [], nm: real, money: (g, a) => M.inCurrency(g.cur, () => M.fmt(a)), label: (g, e) => e.title ?? describeReal(g, e), date: t => new Date(t).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) });
      saveFile(`SplitContri-my-data-${iso()}.json`, 'application/json', JSON.stringify(o, null, 2)); if (!native.on) toast('Saved in your downloads.');
    });
  },
  signout() { confirmSheet({ title: 'Sign out?', text: S.outbox ? 'Photos waiting to upload stay on this device until you sign in again.' : 'Your groups stay safe online.', yes: 'Sign out' }, async () => { native.signedOut(); await adapter.signOut(); go('#/'); }); },
  sample() { flag(true); location.hash = ''; location.reload(); },
  endsample() { flag(false); location.hash = ''; location.reload(); },
  deleteaccount() {
    const shared = S.groups.filter(g => g.memberUids.length > 1), alone = S.groups.length - shared.length;
    const due = shared.some(g => g.kind !== 'fund' && M.balances(mids(g, true), E(g.id))[store.myMid(g)]);
    confirmSheet({
      title: 'Delete my account?', yes: 'Delete account', bad: true,
      text: `This can’t be undone. Your sign-in, email, UPI ID, WhatsApp number and profile are deleted.${alone ? ` ${alone} group${alone > 1 ? 's' : ''} where nobody else has joined will be deleted, with ${alone > 1 ? 'their' : 'its'} photos.` : ''}${shared.length ? ` In ${shared.length} shared group${shared.length > 1 ? 's' : ''}, past entries and your name stay so that others’ accounts remain correct.` : ''}${due ? ' You still have unsettled balances.' : ''} Google will ask you to sign in once more.`,
    }, async () => { if (await adapter.deleteAccount()) { N.forget(); location.hash = ''; location.reload(); } });
  },
  resetdemo() { adapter.reset(); toast('Sample data restored.'); },

  addexpense(el) { expenseSheet(G(el.dataset.g)); },
  addspend(el) { spendSheet(G(el.dataset.g)); },
  addrec(el) { const g = G(el.dataset.g), r = S.rec[g.id].find(x => x.id === el.dataset.id), ym = iso().slice(0, 7); expenseSheet(g, null, { id: `${r.id}-${ym}`, title: r.title, cat: r.cat, amount: r.varies ? 0 : r.amount, payers: { [r.payer]: 1 }, split: r.split, date: iso(), note: r.note }); },
  rec(el) { recurringSheet(G(el.dataset.g), el.dataset.id); },

  entry(el) {
    const g = G(el.dataset.g), e = E(g.id).find(x => x.id === el.dataset.id), d = describe(g, e), edit = canEdit(g, e) && !e.deleted; let stop;
    const list = o => mids(g, true).filter(m => o[m]).map(m => h`<tr><td>${nm(g, m)}</td><td class="b">${M.fmt(o[m])}</td></tr>`);
    sheet({
      title: d.title,
      body: h`<div><p class="big" style="font-size:36px">${M.fmt(e.amount)}</p><p class="soft">${dayText(e.date)}, ${d.sub}${e.cat ? ', ' + (CATS[e.cat] ?? 'Other') : ''}</p></div>
        ${e.personal ? h`<p class="note">Personal item, not part of common expenses. ${has(g, Object.keys(e.shares)[0])} ${isMe(g, Object.keys(e.shares)[0]) ? 'owe' : 'owes'} ${to(g, Object.keys(e.payers)[0])} ${M.fmt(e.amount)} for it.</p>` : e.kind === 'expense' ? h`${strip(g, e.shares, true)}${Object.keys(e.payers).length > 1 ? h`<div class="card"><h3>Paid by</h3><table>${list(e.payers)}</table></div>` : ''}<div class="card"><h3>Split between</h3><table>${list(e.shares)}</table></div>${e.split?.items?.length ? h`<div class="card"><h3>Who had what</h3><table>${e.split.items.map(it => h`<tr><td>${it.name}${it.qty > 1 ? ' ×' + it.qty : ''}<br><span class="soft small">${mids(g, true).filter(m => it.who?.[m]).map(m => nm(g, m) + (it.who[m] > 1 ? ' ×' + it.who[m] : '')).join(', ')}</span></td><td>${M.fmt(it.amount)}</td></tr>`)}${(x => x ? h`<tr><td class="soft">${x > 0 ? 'Tax, charges and rounding' : 'Discount and rounding'}, shared in proportion</td><td>${M.fmt(x)}</td></tr>` : '')(e.amount - e.split.items.reduce((a, i) => a + i.amount, 0))}</table></div>` : ''}` : ''}
        ${e.note ? h`<p class="note">${noteText(g, e.note)}</p>` : ''}
        ${e.deleted ? h`<p class="note">Deleted ${timeText(e.deleted.at)}. Reason: ${e.deleted.reason}</p>` : ''}
        ${e.bills?.length || edit ? h`<div><span class="lab">Bill photos</span><div class="thumbs">${(e.bills ?? []).map((b, i) => h`<button data-bill="${i}" aria-label="Open ${b.name}">${ic('receipt')}</button>`)}${edit && adapter.canUpload ? h`<button data-cam aria-label="Add a photo">${ic('camera')}</button>` : ''}</div>${edit && !adapter.canUpload ? h`<p class="soft small">Photos can be added once the Google Drive script is connected.</p>` : ''}</div>` : ''}
        <button class="btn wide" data-wa>${ic('whatsapp')} Send on WhatsApp</button>
        <div><h3>History</h3><div class="trail" id="trail"><p class="soft small">Added by ${who(g, e.createdBy)}, ${timeText(e.createdAt)}</p></div></div>`,
      foot: edit ? h`<button class="btn bad" data-del>Delete</button><button class="btn main" data-ed>Edit</button>` : e.deleted && canEdit(g, e) ? h`<button class="btn main" data-res>Restore</button>` : '',
      onClose: () => stop?.(),
      mount(dl, s) {
        stop = adapter.watchTrail(g.id, e.id, l => { if (l.length) $('#trail', dl).innerHTML = h`${l.map(x => historyLine(g, x, true))}`; });
        $('[data-wa]', dl).onclick = () => waSheet(g, H.message(g.name, groupLink(g), [{ who: nameOf(g, e.deleted ? e.deleted.by : e.createdBy), text: `${e.deleted ? 'deleted' : 'added'} ${label(g, e)}${e.deleted ? ': ' + e.deleted.reason : ''}`, diff: details(g, e) }]));
        $$('[data-bill]', dl).forEach(b => b.onclick = () => showBill(g, e.bills[+b.dataset.bill]));
        const on = (q, f) => { const x = $(q, dl); if (x) x.onclick = f; };
        on('[data-cam]', () => pickFiles(async fs => { s.close(); for (const f of fs) await queue(g.id, e.id, f); }));
        on('[data-ed]', () => { s.close(); ({ expense: expenseSheet, spend: spendSheet }[e.kind] ?? paySheet)(g, e); });
        on('[data-del]', () => confirmSheet({ title: 'Delete this entry?', text: 'It moves to the recycle bin and balances change for everyone. It can be restored.', yes: 'Delete', bad: true, reason: 'Reason' }, async why => { const text = `deleted ${label(g, e)}: ${why}`; await store.deleteEntry(g, e, why, text, details(g, e)); s.close(); tell(g, 'Moved to the recycle bin.', text, []); }));
        on('[data-res]', ev => busy(ev.currentTarget, async () => { await store.restoreEntry(g, e, `restored ${label(g, e)}`); closeSheets(); tell(g, 'Restored.', `restored ${label(g, e)}`, []); }));
      },
    });
  },
  settle(el) { paySheet(G(el.dataset.g), null, { kind: 'settlement', from: el.dataset.f, to: el.dataset.t, amount: +el.dataset.a }); },
  repay(el) { paySheet(G(el.dataset.g), null, { kind: 'repay', to: el.dataset.m, amount: +el.dataset.a }); },
  contrib(el) { const g = G(el.dataset.g), f = M.fund(mids(g), g.dues, E(g.id)), p = f.people.find(x => x.pending) ?? f.people[0]; paySheet(g, null, { kind: 'contribution', from: el.dataset.m ?? p.m, amount: el.dataset.m ? f.people.find(x => x.m === el.dataset.m).pending : p.pending }); },
  person(el) {
    const g = G(el.dataset.g), m = el.dataset.m, p = M.fund(mids(g), g.dues, E(g.id)).people.find(x => x.m === m);
    sheet({
      title: nm(g, m), body: h`<p>${M.fmt(p.paid)} paid of ${M.fmt(p.due)}${p.pending ? h`. <span class="owe b">${M.fmt(p.pending)} pending</span>` : ''}</p><label class="f"><span>Amount due (${M.sym()})</span><div class="row"><input class="in" id="due" inputmode="decimal" value="${+M.plain(p.due)}"><button class="btn sm" data-due>Save</button></div></label>`,
      foot: h`${p.pending ? h`<button class="btn" data-rem>Remind</button>` : ''}<button class="btn main" data-rec>Record payment</button>`,
      mount(d, s) {
        $('[data-due]', d).onclick = ev => { const v = M.parseAmount($('#due', d).value); if (v == null) return toast('Enter an amount like 500.'); busy(ev.currentTarget, async () => { await store.setGroup(g, { [`dues.per.${m}`]: v }, `set the amount for ${real(g, m)} to ${M.fmt(v)}`); s.close(); }); };
        if (p.pending) $('[data-rem]', d).onclick = () => waSheet(g, dueText(g, m, p.pending), { only: m });
        $('[data-rec]', d).onclick = () => { s.close(); D.contrib({ dataset: { g: g.id, m } }); };
      },
    });
  },
  paydue(el) { const g = G(el.dataset.g), p = M.fund(mids(g), g.dues, E(g.id)).people.find(x => x.m === store.myMid(g)); upiSheet({ g, to: g.dues.payTo, amount: p.pending, note: g.name, done: h`Tell ${real(g, g.dues.payTo)}`, onDone: () => sendText(`I have paid ${M.fmt(p.pending)} for ${g.name}. Please mark it as received.`), after: 'Only a collector can mark your contribution as received.' }); },
  remind(el) { const g = G(el.dataset.g), my = g.members[store.myMid(g)], a = +el.dataset.a; waSheet(g, `Hi ${real(g, el.dataset.m)}, ${M.fmt(a)} is pending for ${g.name}.${my.upi && rupee(g) ? ` You can pay by UPI to ${my.upi}.` : ''}`, { only: el.dataset.m }); },
  remindall(el) { const g = G(el.dataset.g), f = M.fund(mids(g), g.dues, E(g.id)), u = g.members[g.dues.payTo]; sendText([`*${g.name}*`, `Contributions still pending${g.dues.by ? ` (pay by ${dayText(g.dues.by)})` : ''}:`, ...f.people.filter(p => p.pending).map(p => `${real(g, p.m)}: ${M.fmt(p.pending)}`), ...(u?.upi && rupee(g) ? ['', `UPI: ${u.upi} (${u.name})`] : [])].join('\n')); },
  getready(el) {
    busy(el, async () => {
      await navigator.storage?.persist?.().catch(() => {});
      if (!native.on && !S.ready.scan) { if (!navigator.onLine) throw new Error('Connect to the internet first.'); for (const f of OCR) { const x = await fetch(f).catch(() => 0); if (!x?.ok) throw new Error('The download stopped. Try again with a better signal.'); await x.arrayBuffer(); } await new Promise(k => setTimeout(k, 400)); }
      S.tried = true; await checkReady(); toast(S.ready.app && S.ready.scan ? 'Ready. This phone works without internet.' : 'Reload the page once and try again.');
    });
  },
  async install() { const e = install; install = null; await e.prompt(); soon(); },
  tellfriend() { const l = CONFIG.playUrl || page('') || (/^https/.test(location.href) ? location.href.replace(/[?#].*$/, '') : ''); sendText(`I use SplitContri to split trip and home expenses${INDIA ? ' and settle by UPI' : ''}. It also works without internet.${l ? '\n' + l : ''}`); },
  cup(el) { S.cup = +el.dataset.a; soon(); },
  paycup() { openUpi(coffeeLink()); },
  replink(el) { const g = G(el.dataset.g), l = groupLink(g); if (!l) return toast('The web address is not set up yet.'); waSheet(g, `*${g.name}* report\n${l}/report\n\nOpens for group members, after signing in with Google.`, { title: 'Share the web report' }); },
  reppic(el) {
    const g = G(el.dataset.g), st = { full: false, hide: false }; let pic = '', n = 0;
    sheet({
      title: 'Report as a picture', foot: h`<button class="btn main" data-send>${ic('whatsapp')} Send picture</button>`,
      body: h`<div class="chips"><button type="button" class="chip" data-f="0" aria-pressed="true">Summary</button><button type="button" class="chip" data-f="1" aria-pressed="false">Every expense</button></div>
      <label class="part"><input type="checkbox" id="hd"><span class="grow">Hide names<br><span class="soft small">For sharing outside the group. Also hides the group name and expense titles.</span></span></label>
      <img id="p" class="reppic" alt="Preview of the report picture">`,
      mount(d) {
        const draw = async () => {
          const mine = ++n, x = pictureData({ g, entries: E(g.id), month: reportData(g).m, nm: m => real(g, m), ids: repIds(g), cats: CATS, ...st });
          const p = await decorated(x, CONFIG.promo, groupLink(g).replace(/#.*$/, '')); if (mine === n) { pic = p; $('#p', d).src = p; }
        };
        const again = () => { pic = ''; draw().catch(e => { console.error(e); toast('The picture could not be made.'); }); };
        const chips = () => $$('[data-f]', d).forEach(b => { b.setAttribute('aria-pressed', tf((b.dataset.f === '1') === st.full)); b.disabled = st.hide && b.dataset.f === '1'; });
        $$('[data-f]', d).forEach(b => b.onclick = () => { st.full = b.dataset.f === '1'; chips(); again(); });
        $('#hd', d).onchange = e => { st.hide = e.target.checked; if (st.hide) st.full = false; chips(); again(); };
        $('[data-send]', d).onclick = e => busy(e.currentTarget, async () => { if (!pic) await draw(); await sendPicture(pic, st.hide ? 'SplitContri report' : `${g.name} report`); });
        again();
      },
    });
  },
  sharesum(el) { const g = G(el.dataset.g); waSheet(g, reportText(g, 'detailed'), { title: 'Send report', modes: { Detailed: () => reportText(g, 'detailed'), Short: () => reportText(g, 'short') } }); },
  csv(el) { const g = G(el.dataset.g), r = reportData(g); saveFile(`${g.name.replace(/[^\p{L}\p{M}\d]+/gu, '-')}-${r.m || iso()}.csv`, 'text/csv', M.csv(csvRows(g, r.es))); },
  print(el) { printReport(G(el.dataset.g)); },

  invite(el) {
    const g = G(el.dataset.g), link = inviteLink(g), text = inviteText(g);
    sheet({
      title: 'Invite people', body: h`<p>Anyone with this link can join ${g.name} after signing in with Google. Send it only to people in the group.</p>${link ? h`<div class="qr">${raw(qr(link))}</div><button class="btn wide" data-pic>${ic('qr')} Share QR as picture</button>` : ''}<p class="soft small right" style="text-align:center">Code: <span class="b">${g.inviteCode}</span></p>${store.isAdmin(g) && !g.closed ? h`<button class="btn sm wide" data-new>Stop this link and make a new one</button>` : ''}`,
      foot: h`<button class="btn" data-copy>${ic('copy')} Copy</button><button class="btn main" data-send>${ic('share')} Share</button>`,
      mount(d, s) {
        $('[data-copy]', d).onclick = async () => { await copy(link || g.inviteCode); toast('Copied.'); }; $('[data-send]', d).onclick = () => sendText(text);
        const pic = $('[data-pic]', d); if (pic) pic.onclick = () => busy(pic, async () => sendPicture(await poster({ title: g.name, lead: 'Scan to join our group', qr: link, big: '', foot: ['Sign in with Google and choose your name'] }), `Join ${g.name}`));
        const n = $('[data-new]', d); if (n) n.onclick = () => busy(n, async () => { await store.newInvite(g, mailsOf(g)); s.close(); toast('Old link stopped. Share the new one.'); });
      },
    });
  },
  // The receiver's own QR: with an amount, or left open for the payer to fill in.
  myqr(el) {
    const g = G(el.dataset.g), m = el.dataset.m, x = g.members[m], mine = isMe(g, m);
    if (!M.validUpi(x.upi ?? '')) return mine ? ask({ title: 'Your UPI ID', label: 'UPI ID', value: x.upi ?? '', hint: 'Needed for your payment QR. People in this group will see it.', yes: 'Save' }, async v => { const u = v.trim(); if (!M.validUpi(u)) throw new Error('A UPI ID looks like name@bank.'); await store.setMine(g, { upi: u }); setTimeout(() => D.myqr(el), 60); }) : toast(`${x.name} has not added a UPI ID yet.`);
    sheet({
      title: mine ? 'My payment QR' : `Pay ${x.name}`, foot: h`<button class="btn main" data-send>${ic('share')} Share QR as picture</button>`,
      body: h`<label class="f"><span>Amount (${M.sym()})</span><input class="in" id="a" inputmode="decimal" autocomplete="off" placeholder="Leave empty to let the payer type it" value="${el.dataset.a > 0 ? +M.plain(+el.dataset.a) : ''}"></label><p class="err" id="e"></p><img class="poster" id="p" alt="Payment QR for ${x.name}"><p class="soft small">Any UPI app can scan this. Record the payment here once the money reaches your bank.</p>`,
      mount(d) {
        let pic, t; const draw = async () => {
          const v = $('#a', d).value.trim(), amount = v ? M.parseAmount(v) : 0; $('#e', d).textContent = amount == null ? 'Enter an amount like 500, or leave it empty.' : ''; if (amount == null) return;
          pic = await poster({ title: g.name, lead: `Pay ${x.name}`, qr: M.upiLink({ pa: x.upi, pn: x.name, amount, note: g.name }), big: amount ? M.fmt(amount) : '', foot: [x.upi, 'Scan with any UPI app'] }); $('#p', d).src = pic;
        };
        $('#a', d).oninput = () => { clearTimeout(t); t = setTimeout(draw, 250); }; draw();
        $('[data-send]', d).onclick = e => busy(e.currentTarget, async () => { clearTimeout(t); await draw(); if (!$('#e', d).textContent) await sendPicture(pic, `Pay ${x.name} ${g.name}`); });
      },
    });
  },
  addpeople(el) { const g = G(el.dataset.g); ask({ title: 'Add names', label: 'One name per line', area: true, hint: g.kind === 'fund' ? `Each owes ${M.fmt(g.dues.each)}. For a different amount write: Reddy, 300. You can add a WhatsApp number and Gmail ID too: Reddy, 98220 12345, reddy@gmail.com` : 'You can add a WhatsApp number and Gmail ID: Asha, 98220 12345, asha@gmail.com. With a Gmail ID, the group shows up when they sign in. New people can see all past entries once they join.', yes: 'Add', more: fromBar(g), ready: d => fromReady(d, $('#v', d), g) }, async v => { const l = names(v).map(x => g.kind === 'fund' ? x : { name: x.name, phone: x.phone, email: x.email }); if (!l.length) throw new Error('Write at least one name.'); await store.addMembers(g, l); if (l.some(x => x.phone)) toast('Added. Send them the invite link?', { label: 'Send', run: () => { const x = G(g.id); waSheet(x, inviteText(x), { title: 'Send the invite', open: true }); } }); }); },
  rename(el) { const g = G(el.dataset.g); ask({ title: 'Rename group', label: 'Group name', value: g.name, yes: 'Save' }, v => { const n = clean(v); if (!n) throw new Error('Give the group a name.'); return store.setGroup(g, { name: n }, `renamed the group to ${n}`); }); },
  member(el) {
    const g = G(el.dataset.g), m = el.dataset.m, x = g.members[m], admin = store.isAdmin(g), owner = x.uid === g.createdBy, mine = x.uid === store.uid, mail = mailsOf(g)[m];
    sheet({
      title: nm(g, m), body: h`<label class="f"><span>Name in this group</span><div class="row"><input class="in" id="n" maxlength="60" value="${x.name}"><button class="btn sm" data-ren>Save</button></div></label>
      <label class="f"><span>WhatsApp number</span><div class="row"><input class="in" id="ph" type="tel" maxlength="20" placeholder="98220 12345" value="${x.phone ? '+' + x.phone : ''}"><button class="btn sm" data-ph>Save</button></div></label>
      ${!x.uid ? h`<label class="f"><span>Gmail ID</span><div class="row"><input class="in" id="gm" type="email" maxlength="120" autocapitalize="off" spellcheck="false" placeholder="name@gmail.com" value="${mail?.email ?? ''}"><button class="btn sm" data-gm>Save</button></div></label><p class="soft small">${x.name} will see this group after signing in with this Gmail ID, and nobody else can take the place. Only admins see it.</p>` : mail ? h`<p>Gmail ID: <span class="b">${mail.email}</span><br><span class="soft small">Confirmed by Google sign-in. Only admins see it.</span></p>` : mine ? h`<button class="btn wide" data-share>Show my Gmail ID to the admins</button><p class="soft small">If you joined recently, they can already see it.</p>` : h`<p class="soft small">${x.name} joined before Gmail IDs were added. It appears here if they choose to show it.</p>`}
      ${mine && rupee(g) ? h`<label class="f"><span>UPI ID in this group</span><div class="row"><input class="in" id="u" maxlength="100" autocapitalize="off" spellcheck="false" value="${x.upi ?? ''}"><button class="btn sm" data-upi>Save</button></div></label>` : ''}
      ${admin && x.uid && !owner ? h`<button class="btn wide" data-adm>${g.adminUids.includes(x.uid) ? 'Remove as admin' : 'Make admin'}</button>` : ''}${!mine && !owner ? h`<button class="btn bad wide" data-rm>Remove from group</button>` : ''}`,
      mount(d, s) {
        const on = (q, f) => { const b = $(q, d); if (b) b.onclick = () => busy(b, async () => { await f(); s.close(); }); };
        on('[data-ren]', () => { const n = clean($('#n', d).value, 60); if (!n) throw new Error('Write a name.'); return store.renameMember(g, m, n); });
        on('[data-upi]', () => { const u = $('#u', d).value.trim(); if (u && !M.validUpi(u)) throw new Error('A UPI ID looks like name@bank.'); return store.setMine(g, { upi: u }); });
        on('[data-ph]', () => { const n = H.phone($('#ph', d).value); if (n === null) throw new Error('Check the number. Outside India, start with + and the country code.'); return mine ? store.setMine(g, { phone: n }) : store.setPhone(g, m, n); });
        on('[data-gm]', () => { const v = $('#gm', d).value.trim(); if (v && !mailKey(v)) throw new Error('That is not a full Gmail ID.'); return store.setMail(g, m, v, mailsOf(g)); });
        on('[data-share]', async () => { await store.shareMyMail(g); toast('The admins can now see your Gmail ID.'); });
        on('[data-adm]', () => store.setAdmin(g, m, !g.adminUids.includes(x.uid)));
        const rm = $('[data-rm]', d); if (rm) rm.onclick = () => {
          const used = E(g.id).some(e => [e.from, e.to, e.paidBy].includes(m) || e.payers?.[m] || e.shares?.[m]), bal = g.kind === 'fund' ? 0 : M.balances(mids(g, true), E(g.id))[m];
          if (g.kind === 'fund' && g.dues.payTo === m) return toast('Contributions are paid to this person. Choose someone else in Collection first.');
          confirmSheet({ title: `Remove ${x.name}?`, text: (bal ? `${x.name} still ${bal > 0 ? 'gets' : 'owes'} ${M.fmt(Math.abs(bal))}. That balance stays in the group. ` : '') + 'Past entries are kept. The invite link will change.', yes: 'Remove', bad: true }, async () => { await store.removeMember(g, m, used, mailsOf(g)); s.close(); });
        };
      },
    });
  },
  dues(el) {
    const g = G(el.dataset.g);
    sheet({
      title: 'Collection', foot: h`<button class="btn main" data-ok>Save</button>`,
      body: h`<label class="f"><span>Amount per person (${M.sym()})</span><input class="in" id="a" inputmode="decimal" value="${+M.plain(g.dues.each)}"></label><label class="f"><span>Pay by</span><input class="in" id="b" type="date" value="${g.dues.by}"></label><label class="f"><span>Paid to</span><select class="in" id="t">${mids(g).map(m => h`<option value="${m}" ${m === g.dues.payTo ? raw('selected') : ''}>${nm(g, m)}</option>`)}</select></label><p class="soft small">People with their own amount keep it.</p>`,
      mount(d, s) { $('[data-ok]', d).onclick = ev => { const v = M.parseAmount($('#a', d).value); if (v == null) return toast('Enter an amount like 500.'); busy(ev.currentTarget, async () => { await store.setGroup(g, { 'dues.each': v, 'dues.by': $('#b', d).value, 'dues.payTo': $('#t', d).value }, `set the contribution to ${M.fmt(v)} each`); s.close(); }); }; },
    });
  },
  bin(el) { const g = G(el.dataset.g), b = E(g.id).filter(e => e.deleted).sort((a, c) => c.deleted.at - a.deleted.at); const s = sheet({ title: 'Recycle bin', body: b.length ? h`<div class="list">${b.map(e => entryRow(g, e))}</div>` : h`<p class="soft">Deleted entries stay here, with the reason, and can be restored.</p>` }); s.el.addEventListener('click', e => { const x = e.target.closest('[data-do=entry]'); if (x) D.entry(x); }); },
  older() { S.actN += 150; render(); },
  waupdates(el) { const g = G(el.dataset.g); waSheet(g, updatesText(g), { sent: () => markSent(g) }); },
  close(el) { const g = G(el.dataset.g); if (g.closed) return busy(el, () => store.setGroup(g, { closed: false }, 'reopened the group')); confirmSheet({ title: 'Close this group?', text: 'Everyone can still read it, but nothing new can be added. An admin can reopen it at any time.', yes: 'Close group' }, () => store.setGroup(g, { closed: true }, 'closed the group')); },
  leave(el) { const g = G(el.dataset.g), b = g.kind === 'fund' ? 0 : M.balances(mids(g, true), E(g.id))[store.myMid(g)]; confirmSheet({ title: 'Leave this group?', text: (b ? `You still ${b > 0 ? 'get' : 'owe'} ${M.fmt(Math.abs(b))} here. ` : '') + 'You will no longer see it. You need a new invite to return.', yes: 'Leave', bad: true }, async () => { await store.leave(g); go('#/'); }); },
};
const myself = () => ({ name: S.profile?.name || S.user.name || 'Me', upi: S.profile?.upi ?? '', phone: S.profile?.phone ?? '' });
const who = (g, uid) => uid === store.uid ? 'You' : Object.values(g.members).find(m => m.uid === uid)?.name ?? 'A past member';
const label = (g, e) => `${e.title ?? describeReal(g, e)}, ${M.fmt(e.amount)}`;
const describeReal = (g, e) => ({ settlement: `${real(g, e.from)} to ${real(g, e.to)}`, contribution: `contribution from ${real(g, e.from)}`, repay: `payback to ${real(g, e.to)}` }[e.kind]);
const dueText = (g, m, a) => { const u = g.members[g.dues.payTo]; return `Hi ${real(g, m)}, your contribution of ${M.fmt(a)} for ${g.name} is pending${g.dues.by ? `. Please pay by ${dayText(g.dues.by)}` : ''}.${u?.upi && rupee(g) ? ` UPI: ${u.upi} (${u.name})` : ''}`; };
async function sendPicture(url, name) { if (await sharePicture(name.replace(/[^\p{L}\p{M}\d]+/gu, '-').replace(/^-|-$/g, '') + '.png', url) === 'saved') toast('Picture saved to your downloads.'); }
async function sendText(t) { try { if (await share(t) === 'copied') toast('Copied. Paste it in WhatsApp or anywhere.'); } catch { toast('Could not share from this browser.'); } }
// After a save: a short message with a WhatsApp button.
const tell = (g, msg, text, diff) => toast(msg, { label: 'WhatsApp', run: () => waSheet(g, H.message(g.name, groupLink(g), [{ who: nameOf(g, store.uid), text, diff }])) });
const inviteText = g => `Join “${g.name}” on SplitContri.\n${inviteLink(g) ? inviteLink(g) + '\n' : ''}Code for the app: ${g.inviteCode}`;
// open = only people who have not joined yet, for sending invites
function waSheet(g, text, { only, sent, title = 'Send on WhatsApp', modes, open } = {}) {
  const invite = !only && !open && !g.closed ? inviteLink(g) : '', add = `\n\nNot in the group yet? Join here: ${invite}`;
  const others = mids(g).filter(m => !isMe(g, m) && (!only || m === only) && (!open || !g.members[m].uid)), known = others.filter(m => g.members[m].phone), missing = others.length - known.length;
  sheet({
    title, body: h`${modes ? h`<div class="chips">${Object.keys(modes).map((k, i) => h`<button type="button" class="chip" data-mk="${k}" aria-pressed="${tf(!i)}">${k}</button>`)}</div>` : ''}<label class="f"><span>Message</span><textarea class="in" id="w" rows="8">${text}</textarea></label>${invite ? h`<label class="part"><input type="checkbox" id="iv"><span class="grow">Add the invite link<br><span class="soft small">Anyone who gets it can join. The group link alone opens only for members.</span></span></label>` : ''}
    ${only && known.length ? '' : h`<button class="btn main wide" data-to="">${ic('whatsapp')} Choose a chat or group</button>`}
    ${known.length ? h`<div class="list">${known.map(m => h`<div>${face(g, m)}<span class="grow b">${real(g, m)}</span><button class="btn sm ${only ? 'main' : ''}" data-to="${g.members[m].phone}">Send</button></div>`)}</div>` : ''}
    <p class="soft small">WhatsApp opens with the message ready, and you tap send there. For everyone at once, choose your WhatsApp group.${missing ? ` ${missing} ${missing > 1 ? 'people have' : 'person has'} no number yet. Add it under group settings > People.` : ''}</p>`,
    mount(d) {
      const w = $('#w', d), iv = $('#iv', d);
      $$('[data-mk]', d).forEach(b => b.onclick = () => { $$('[data-mk]', d).forEach(x => x.setAttribute('aria-pressed', tf(x === b))); w.value = modes[b.dataset.mk]() + (iv?.checked ? add : ''); });
      if (iv) iv.onchange = () => { w.value = iv.checked ? w.value + add : w.value.replace(add, ''); };
      $$('[data-to]', d).forEach(b => b.onclick = async () => { const link = H.waLink(w.value, b.dataset.to);
        // A very long message doesn't fit in a WhatsApp link, so it goes through the phone's share menu, or is copied.
        if (link.length > 7000) { await sendText(w.value); } else openWhatsApp(link); if (b.dataset.to) { b.textContent = 'Opened'; b.classList.remove('main'); } sent?.(); }); },
  });
}
// The last step of joining: a person's own details for this group.
function joinSheet(code, inv, mid) {
  const p = S.profile ?? {}, me = myself(), name = mid ? inv.open?.[mid] ?? inv.as : '';
  sheet({
    title: `Join ${inv.name}`, foot: h`<button class="btn main" data-ok>Join group</button>`,
    body: h`${mid ? h`<p>You are joining as <span class="b">${name}</span>.</p>` : h`<label class="f"><span>Your name</span><input class="in" id="n" maxlength="60" value="${me.name}"></label>`}
    <div class="f"><span class="lab">Gmail ID</span><p>${S.user.email}</p><p class="soft small">Shown to the group’s admins, so they know who joined.</p></div>
    <label class="f"><span>WhatsApp number (optional)</span><input class="in" id="ph" type="tel" maxlength="20" autocomplete="tel" placeholder="98220 12345" value="${p.phone ? '+' + p.phone : ''}"></label>
    <label class="f" ${(inv.cur || 'INR') === 'INR' ? '' : raw('hidden')}><span>UPI ID (optional)</span><input class="in" id="u" maxlength="100" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="name@bank" value="${p.upi ?? ''}"></label>
    <p class="soft small">Everyone in the group can see your WhatsApp number and UPI ID. They use them to send updates and to pay you.</p><p class="err" id="e"></p>`,
    mount(d, s) {
      $('[data-ok]', d).onclick = ev => {
        const phone = H.phone($('#ph', d).value), upi = $('#u', d).value.trim(), n = mid ? me.name : clean($('#n', d).value, 60), er = $('#e', d);
        if (!n) { er.textContent = 'Write your name.'; return; } if (phone === null) { er.textContent = 'Check the WhatsApp number. Outside India, start with + and the country code.'; return; } if (upi && !M.validUpi(upi)) { er.textContent = 'A UPI ID looks like name@bank.'; return; }
        busy(ev.currentTarget, async () => {
          const gid = await store.join(code, inv, mid, { name: n, upi, phone }); s.close();
          if (phone !== (p.phone ?? '') || upi !== (p.upi ?? '')) store.saveProfile({ name: p.name || me.name, upi, phone }).catch(() => {});
          S.invite = null; S.tab = 'main'; go('#/g/' + gid); toast('You have joined. You can see everything entered so far.');
        });
      };
    },
  });
}
function ask({ title, label: l, value = '', area, hint, yes, more = '', ready }, fn) {
  sheet({ title, foot: h`<button class="btn main" data-ok>${yes}</button>`, body: h`<label class="f"><span>${l}</span>${area ? h`<textarea class="in" id="v" rows="5">${value}</textarea>` : h`<input class="in" id="v" maxlength="80" value="${value}">`}</label>${more}${hint ? h`<p class="soft small">${hint}</p>` : ''}`, mount(d, s) { ready?.(d); $('[data-ok]', d).onclick = e => busy(e.currentTarget, async () => { await fn($('#v', d).value); s.close(); }); } });
}
function qr(text) { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }

// Expense form: amount, who paid, how to split, with a live strip showing each share.
function expenseSheet(g, old, preset) {
  const src = old ?? preset ?? {}, all = mids(g, true).filter(m => !g.members[m].left || src.shares?.[m] || src.payers?.[m]), my = store.myMid(g);
  const payerIds = Object.keys(src.payers ?? {}).filter(m => all.includes(m));
  const st = { mode: src.split?.mode ?? 'equal', parts: Object.fromEntries(Object.entries(src.split?.parts ?? {}).filter(([m]) => all.includes(m))), many: payerIds.length > 1, cat: src.cat ?? 'other', touched: !!src.cat, files: [], items: structuredClone(src.split?.items ?? []), scan: null, auto: false, own: !!src.personal, forWho: src.personal ? Object.keys(src.shares)[0] : null };
  if (!Object.keys(st.parts).length) st.parts = Object.fromEntries(all.map(m => [m, 1]));
  const modes = { equal: 'Equally', exact: 'By amount', percent: 'By %', shares: 'By shares', items: 'By item' };
  const blank = () => ({ name: '', qty: 1, amount: 0, who: {} });
  sheet({
    title: old ? 'Edit expense' : 'Add expense', foot: h`<button class="btn main" data-ok>${old ? 'Save changes' : 'Add expense'}</button>`,
    body: h`<div class="kinds2" role="group" aria-label="Type of expense"><button type="button" data-own="0" aria-pressed="${tf(!st.own)}"><span class="b">Common</span><br><span class="small">Shared by the group</span></button><button type="button" data-own="1" aria-pressed="${tf(st.own)}"><span class="b">Personal</span><br><span class="small">Paid for one person</span></button></div>${old ? '' : h`<button type="button" class="btn wide" data-scan>${ic('scan')} Scan a bill</button><div id="scan" class="stack"></div>`}<label class="amt"><span>${M.sym()}</span><input id="a" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Amount in ${M.currency().code}" value="${src.amount ? +M.plain(src.amount) : ''}"></label>
    <label class="f"><span>What for?</span><input class="in" id="t" maxlength="80" placeholder="Dinner" value="${src.title ?? ''}"></label>
    <div class="two"><label class="f"><span>Category</span><select class="in" id="c">${Object.entries(CATS).map(([k, v]) => h`<option value="${k}" ${k === st.cat ? raw('selected') : ''}>${v}</option>`)}</select></label><label class="f"><span>Date</span><input class="in" id="d" type="date" value="${src.date ?? iso()}"></label></div>
    <label class="f"><span>Paid by</span><select class="in" id="p">${all.map(m => h`<option value="${m}" ${!st.many && m === (payerIds[0] ?? my) ? raw('selected') : ''}>${nm(g, m)}</option>`)}<option value="*" ${st.many ? raw('selected') : ''}>Several people</option></select></label>
    <div id="pay" class="card" ${st.many ? '' : raw('hidden')}>${all.map(m => h`<label class="part"><span class="grow">${nm(g, m)}</span><input class="in" data-pay="${m}" inputmode="decimal" placeholder="0" value="${st.many && src.payers[m] ? +M.plain(src.payers[m]) : ''}"></label>`)}<p class="err" id="pe"></p></div>
    <div id="own" class="stack" ${st.own ? '' : raw('hidden')}><label class="f"><span>For</span><select class="in" id="fw">${all.map(m => h`<option value="${m}" ${m === st.forWho ? raw('selected') : ''}>${nm(g, m)}</option>`)}</select></label><p class="note" id="os"></p></div>
    <div data-common ${st.own ? raw('hidden') : ''}><span class="lab">Split</span><div class="chips">${Object.entries(modes).map(([k, v]) => h`<button type="button" class="chip" data-mode="${k}" aria-pressed="${tf(k === st.mode)}">${v}</button>`)}</div></div>
    <div class="card" data-common ${st.own ? raw('hidden') : ''}><div id="strip"></div><div id="parts"></div><p class="err" id="se" role="status"></p></div>
    <label class="f"><span>Note (optional)</span><input class="in" id="n" maxlength="300" value="${src.note ?? ''}"></label>
    ${!old && adapter.canUpload ? h`<div><button type="button" class="btn sm" data-photo>${ic('camera')} Add bill photo</button> <span class="soft" id="fc"></span></div>` : ''}`,
    mount(d, s) {
      const amount = () => M.parseAmount($('#a', d).value) ?? 0;
      const calc = () => { if (st.mode !== 'items') return M.computeShares(amount(), st.mode, st.parts); const q = M.splitItems(amount(), st.items); return { ...q, parts: q.had }; };
      const live = () => {
        const p0 = $('#p', d).value, w = $('#fw', d).value, bad = st.own && (p0 === '*' || p0 === w);
        $('#os', d).textContent = !st.own ? '' : bad ? 'Choose two different people: who paid, and who it was for.' : `${has(g, w)} ${isMe(g, w) ? 'owe' : 'owes'} ${to(g, p0)} ${amount() ? M.fmt(amount()) : 'this amount'}. It is kept out of common expenses.`;
        if (st.mode === 'items' && !st.own) { const sum = st.items.reduce((a, i) => a + i.amount, 0), box = $('#a', d); if (!box.value || st.auto) { box.value = sum ? +M.plain(sum) : ''; st.auto = true; } }   // no total typed: use the items
        const q = calc(), { shares, error } = q, amt = amount();
        if (st.mode === 'items') $('#sum', d).innerHTML = q.sum ? h`<p>Items ${M.fmt(q.sum)}${q.extra ? h` ${q.extra > 0 ? '+ tax, charges and rounding' : '− discount and rounding'} ${M.fmt(Math.abs(q.extra))} (${(Math.abs(q.extra) / q.sum * 100).toFixed(1)}%)` : ''} = <span class="b">${M.fmt(amt)}</span></p>${M.oddExtra(q.sum, q.extra) ? h`<p class="warn" style="margin-top:8px">That difference is unusually large. Check the total and the item amounts.</p>` : ''}${Object.keys(shares).length ? h`<table style="margin-top:8px">${all.filter(m => shares[m]).map(m => h`<tr><td>${nm(g, m)}</td><td class="num soft">had ${M.fmt(q.had[m])}</td><td class="num b">${M.fmt(shares[m])}</td></tr>`)}</table>` : ''}` : '';
        $('#strip', d).innerHTML = strip(g, amt && Object.keys(shares).length ? shares : {}, true);
        $$('[data-out]', d).forEach(o => { o.textContent = amt && shares[o.dataset.out] ? M.fmt(shares[o.dataset.out]) : ''; });
        $('#se', d).textContent = amt && error ? error : '';
        if (st.many) { const sum = pay().sum; $('#pe', d).textContent = amt && sum !== amt ? (sum < amt ? `${M.fmt(amt - sum)} still to assign.` : `${M.fmt(sum - amt)} too much.`) : ''; }
      };
      const pay = () => { if (!st.many) return { p: { [$('#p', d).value]: amount() }, sum: amount() }; const p = {}; let sum = 0, bad = false; $$('[data-pay]', d).forEach(i => { if (!i.value.trim()) return; const v = M.parseAmount(i.value); if (v == null) bad = true; else if (v) { p[i.dataset.pay] = v; sum += v; } }); return { p, sum: bad ? -1 : sum }; };
      const drawItems = () => {
        $('#parts', d).innerHTML = h`${st.items.map((it, i) => h`<div class="it" data-i="${i}"><div class="row"><input class="in grow" data-n maxlength="60" placeholder="Item" aria-label="Item name" value="${it.name}"><button type="button" class="ib" data-rm aria-label="Remove item">${ic('trash')}</button></div><div class="row" style="margin-top:8px"><label class="row grow"><span class="soft">Qty</span><input class="in q" data-q inputmode="numeric" maxlength="2" value="${it.qty}"></label><label class="row"><span class="soft">Amount ${M.sym()}</span><input class="in a" data-a inputmode="decimal" value="${it.amount ? +M.plain(it.amount) : ''}"></label></div><div class="chips">${chips(it)}</div></div>`)}
          <button type="button" class="btn sm" data-more style="margin:4px 0 12px">${ic('plus')} Add item</button><div id="sum"></div>`;
        $$('.it', d).forEach(b => {
          const it = st.items[+b.dataset.i]; $('[data-n]', b).oninput = e => { it.name = e.target.value; live(); };
          $('[data-a]', b).oninput = e => { it.amount = M.parseAmount(e.target.value) ?? 0; live(); };
          $('[data-q]', b).oninput = e => { it.qty = Math.min(99, Math.max(1, parseInt(e.target.value) || 1)); for (const m in it.who) it.who[m] = Math.min(it.who[m], it.qty); $('.chips', b).innerHTML = h`${chips(it)}`; live(); };
          $('[data-rm]', b).onclick = () => { st.items.splice(+b.dataset.i, 1); drawItems(); };
          $('.chips', b).onclick = e => {
            const c = e.target.closest('[data-w]'); if (!c) return; const m = c.dataset.w;
            // With a quantity above 1, each tap adds one more for that person, then goes back to none.
            if (m === '*') it.who = all.every(x => it.who[x]) ? {} : Object.fromEntries(all.map(x => [x, 1])); else { const n = (it.who[m] ?? 0) + 1; if (n > it.qty) delete it.who[m]; else it.who[m] = n; }
            $('.chips', b).innerHTML = h`${chips(it)}`; live();
          };
        });
        $('[data-more]', d).onclick = () => { st.items.push(blank()); drawItems(); $$('[data-n]', d).at(-1).focus(); };
        live();
      };
      const chips = it => h`<button type="button" class="chip" data-w="*" aria-pressed="${tf(all.every(m => it.who[m]))}">Everyone</button>${all.map(m => h`<button type="button" class="chip" data-w="${m}" aria-pressed="${tf(it.who[m])}">${nm(g, m)}${it.who[m] && it.qty > 1 ? ' ×' + it.who[m] : ''}</button>`)}`;
      const draw = () => {
        if (st.mode === 'items') return drawItems();
        $('#parts', d).innerHTML = h`${all.map(m => st.mode === 'equal'
          ? h`<label class="part"><input type="checkbox" data-in="${m}" ${st.parts[m] ? raw('checked') : ''}><span class="grow">${nm(g, m)}</span><span class="b" data-out="${m}"></span></label>`
          : h`<label class="part"><span class="grow">${nm(g, m)}<br><span class="soft small" data-out="${m}" ${st.mode === 'exact' ? raw('hidden') : ''}></span></span><input class="in" data-num="${m}" inputmode="decimal" aria-label="${nm(g, m)}, ${modes[st.mode]}" placeholder="0" value="${st.parts[m] ? (st.mode === 'exact' ? +M.plain(st.parts[m]) : st.parts[m]) : ''}"></label>`)}`;
        $$('[data-in]', d).forEach(i => i.onchange = () => { st.parts[i.dataset.in] = i.checked ? 1 : 0; live(); });
        $$('[data-num]', d).forEach(i => i.oninput = () => { const v = i.value.trim().replace(',', st.mode === 'exact' ? '' : '.'); st.parts[i.dataset.num] = st.mode === 'exact' ? M.parseAmount(i.value) ?? 0 : /^\d+(\.\d{1,3})?$/.test(v) ? Math.min(+v, 1e6) : 0; live(); });
        live();
      };
      $$('[data-mode]', d).forEach(b => b.onclick = () => {
        const { shares } = calc(), was = st.mode, on = Object.keys(shares).length ? Object.keys(shares) : all, amt = amount();
        st.mode = b.dataset.mode; $$('[data-mode]', d).forEach(x => x.setAttribute('aria-pressed', x === b));
        if (st.mode === 'items') { if (!st.items.length) st.items.push(blank()); return draw(); }
        if (was === 'items' && st.mode === 'exact' && !amt) st.auto = false;
        // Start the new way of splitting from what is on the screen now.
        st.parts = st.mode === 'exact' ? (amt ? shares : {}) : st.mode === 'percent' ? Object.fromEntries(Object.entries(M.byWeight(10000, Object.fromEntries(on.map(m => [m, amt ? shares[m] : 1])))).map(([m, v]) => [m, v / 100])) : Object.fromEntries(on.map(m => [m, 1]));
        draw();
      });
      const setOwn = on => {
        st.own = on; $$('[data-own]', d).forEach(b => b.setAttribute('aria-pressed', tf((b.dataset.own === '1') === on))); $('#own', d).hidden = !on; $$('[data-common]', d).forEach(x => { x.hidden = on; });
        const p = $('#p', d); $('option[value="*"]', p).disabled = on; if (on && p.value === '*') { p.value = my; st.many = false; $('#pay', d).hidden = true; }
        if (on && $('#fw', d).value === p.value) $('#fw', d).value = all.find(m => m !== p.value) ?? p.value; live();
      };
      $$('[data-own]', d).forEach(b => b.onclick = () => setOwn(b.dataset.own === '1')); $('#fw', d).onchange = live; if (st.own) $('option[value="*"]', $('#p', d)).disabled = true;
      atNames(g, $('#n', d), $('#t', d));
      $('#a', d).oninput = () => { st.auto = false; live(); };
      const sc = $('[data-scan]', d); if (sc) sc.onclick = () => pickFiles(async ([f]) => {
        if (f.mime !== 'image/jpeg') return toast('Scanning needs a photo. Take one, or choose an image.');
        const box = $('#scan', d); sc.disabled = true; box.innerHTML = h`<p class="note" role="status">Reading the bill…</p>`;
        try {
          const b = await readBill(f.raw, (n, of) => { $('.note', box).textContent = n === 1 ? 'Reading the bill…' : `Not sure yet, reading it again (${n} of ${of})…`; });
          const k = M.unit() / 100; if (k !== 1) { b.total = b.total && Math.round(b.total * k); b.items.forEach(i => { i.amount = Math.round(i.amount * k); }); }   // the reader works in hundredths
          if (!d.open) return; st.scan = b; st.ok = false; if (adapter.canUpload) { st.files = st.files.filter(x => !x.scan); st.files.push(Object.assign(f, { scan: true })); $('#fc', d).textContent = `${st.files.length} added`; }
          if (b.total) { $('#a', d).value = +M.plain(b.total); st.auto = false; } if (b.merchant) $('#t', d).value = b.merchant; if (b.date) $('#d', d).value = b.date;
          if (!st.touched) { const c = guess(b.items.map(i => i.name).join(' , ')); $('#c', d).value = c !== 'other' ? c : guess(b.merchant); }
          if (b.items.length) { st.items = b.items.map(i => ({ ...i, who: {} })); st.mode = 'items'; $$('[data-mode]', d).forEach(x => x.setAttribute('aria-pressed', tf(x.dataset.mode === 'items'))); }
          box.innerHTML = h`<div class="scan"><button type="button" data-see aria-label="See the bill photo"><img src="data:image/jpeg;base64,${f.data}" alt=""></button><div class="grow stack" style="--g:8px">${b.checked ? h`<p class="fine">The items add up to a total printed on the bill.</p>` : ''}${b.notes.map(n => h`<p class="warn">${n}</p>`)}<p class="small">Tap the photo to compare. Correct anything that is wrong, then choose who had what.</p></div></div>
            <label class="part"><input type="checkbox" id="ok"><span class="grow b">I have checked this against the bill</span></label>`;
          $('[data-see]', box).onclick = () => sheet({ title: 'Bill photo', body: h`<div style="overflow:auto"><img src="data:image/jpeg;base64,${f.data}" alt="Bill" style="width:100%;border-radius:12px;display:block"></div>` });
          $('#ok', box).onchange = e => { st.ok = e.target.checked; }; draw();
        } catch (e) { console.error(e); box.innerHTML = h`<p class="warn">${e.message} You can still enter it by hand.</p>`; } finally { sc.disabled = false; }
      }, false);
      $('#p', d).onchange = e => { st.many = e.target.value === '*'; $('#pay', d).hidden = !st.many; live(); };
      $$('[data-pay]', d).forEach(i => i.oninput = live);
      $('#c', d).onchange = () => { st.touched = true; };
      $('#t', d).oninput = e => { if (!st.touched) $('#c', d).value = guess(e.target.value); };
      const ph = $('[data-photo]', d); if (ph) ph.onclick = () => pickFiles(fs => { st.files.push(...fs); $('#fc', d).textContent = `${st.files.length} added`; });
      draw(); if (!src.amount) $('#a', d).focus();
      $('[data-ok]', d).onclick = ev => {
        const amt = amount(), who1 = $('#fw', d).value, { shares, error } = st.own ? { shares: { [who1]: amount() }, error: $('#p', d).value === who1 ? 'Choose two different people: who paid, and who it was for.' : null } : calc(), p = pay(), title = clean($('#t', d).value), date = $('#d', d).value;
        if (!amt) { $('#a', d).focus(); return toast('Enter an amount like 250 or 99.50.'); }
        if (!title) { $('#t', d).focus(); return toast('Write what it was for.'); }
        if (!date) return toast('Choose a date.');
        if (p.sum !== amt) { $('#pay', d).scrollIntoView({ block: 'center' }); return toast('The “Paid by” amounts must add up to the total.'); }
        if (error) { $(st.own ? '#own' : '#se', d).scrollIntoView({ block: 'center' }); return toast(error); }
        if (st.scan && !st.ok) { $('#ok', d).closest('label').scrollIntoView({ block: 'center' }); return toast('Compare it with the bill, then tick “I have checked this”.'); }
        busy(ev.currentTarget, async () => {
          const data = { kind: 'expense', title, cat: $('#c', d).value, amount: amt, date, payers: p.p, shares, ...(st.own ? { personal: true } : old?.personal ? { personal: false } : {}), split: st.own ? { mode: 'equal', parts: { [who1]: 1 } } : st.mode === 'items' ? { mode: 'items', parts: M.splitItems(amt, st.items).had, items: st.items.slice(0, 60).map((i, n) => ({ name: clean(i.name, 60) || `Item ${n + 1}`, qty: i.qty, amount: i.amount, who: Object.fromEntries(Object.entries(i.who).filter(([, v]) => v > 0)) })) } : { mode: st.mode, parts: Object.fromEntries(Object.entries(st.parts).filter(([, v]) => v > 0)) }, note: clean($('#n', d).value, 300), ...(preset?.id ? { id: preset.id } : {}) };
          const text = `${old ? 'changed' : 'added'} ${st.own ? 'personal item ' : ''}${title}, ${M.fmt(amt)}`, diff = old ? diffOf(g, old, data) : [...details(g, data), ...(st.scan ? ['Read from a bill photo and checked by the person adding it'] : [])];
          if (old && !diff.length) return s.close();
          const id = await store.saveEntry(g, old, data, text, diff);
          s.close(); tell(g, old ? 'Saved.' : `Added ${title}.`, text, diff);
          for (const f of st.files) await queue(g.id, id, f);
        });
      };
    },
  });
}

function spendSheet(g, old) {
  const src = old ?? {}, files = [];
  sheet({
    title: old ? 'Edit spending' : 'Add spending', foot: h`<button class="btn main" data-ok>Save</button>`,
    body: h`<label class="amt"><span>${M.sym()}</span><input id="a" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Amount in ${M.currency().code}" value="${src.amount ? +M.plain(src.amount) : ''}"></label>
    <label class="f"><span>What for?</span><input class="in" id="t" maxlength="80" placeholder="Decoration" value="${src.title ?? ''}"></label>
    <div class="two"><label class="f"><span>Category</span><select class="in" id="c">${Object.entries(CATS).map(([k, v]) => h`<option value="${k}" ${k === (src.cat ?? 'other') ? raw('selected') : ''}>${v}</option>`)}</select></label><label class="f"><span>Date</span><input class="in" id="d" type="date" value="${src.date ?? iso()}"></label></div>
    <label class="f"><span>Paid from</span><select class="in" id="p"><option value="fund">The collection</option>${mids(g).map(m => h`<option value="${m}" ${m === src.paidBy ? raw('selected') : ''}>${isMe(g, m) ? 'My' : real(g, m) + '’s'} own pocket</option>`)}</select></label>
    <label class="f"><span>Note (optional)</span><input class="in" id="n" maxlength="300" value="${src.note ?? ''}"></label>${!old && adapter.canUpload ? h`<div><button type="button" class="btn sm" data-photo>${ic('camera')} Add bill photo</button> <span class="soft" id="fc"></span></div>` : ''}`,
    mount(d, s) {
      let touched = !!old; $('#c', d).onchange = () => { touched = true; }; $('#t', d).oninput = e => { if (!touched) $('#c', d).value = guess(e.target.value); };
      const ph = $('[data-photo]', d); if (ph) ph.onclick = () => pickFiles(fs => { files.push(...fs); $('#fc', d).textContent = `${files.length} added`; });
      if (!old) $('#a', d).focus(); atNames(g, $('#n', d), $('#t', d));
      $('[data-ok]', d).onclick = ev => {
        const amt = M.parseAmount($('#a', d).value), title = clean($('#t', d).value), date = $('#d', d).value;
        if (!amt) return toast('Enter an amount like 250 or 99.50.'); if (!title) return toast('Write what it was for.'); if (!date) return toast('Choose a date.');
        busy(ev.currentTarget, async () => { const data = { kind: 'spend', title, cat: $('#c', d).value, amount: amt, date, paidBy: $('#p', d).value, note: clean($('#n', d).value, 300) }, text = `${old ? 'changed' : 'added'} spending: ${title}, ${M.fmt(amt)}`, diff = old ? diffOf(g, old, data) : details(g, data);
          if (old && !diff.length) return s.close(); const id = await store.saveEntry(g, old, data, text, diff); s.close(); tell(g, 'Saved.', text, diff); for (const f of files) await queue(g.id, id, f); });
      };
    },
  });
}

// Settlements, contributions and paybacks share one form.
function paySheet(g, old, preset) {
  const x = old ?? preset, k = x.kind, sel = (id, l, cur) => h`<label class="f"><span>${l}</span><select class="in" id="${id}">${mids(g, true).filter(m => !g.members[m].left || m === cur).map(m => h`<option value="${m}" ${m === cur ? raw('selected') : ''}>${nm(g, m)}</option>`)}</select></label>`;
  const title = { settlement: 'Record a payment', contribution: 'Record contribution', repay: 'Pay back' }[k];
  const payTo = rupee(g) && k !== 'contribution' && !old && (k === 'repay' || isMe(g, x.from)) && !isMe(g, x.to);
  sheet({
    title: old ? 'Edit payment' : title, foot: h`${payTo ? h`<button class="btn" data-upi>Pay by UPI</button>` : ''}<button class="btn main" data-ok>${old ? 'Save changes' : payTo ? 'Already paid' : 'Save'}</button>`,
    body: h`<label class="amt"><span>${M.sym()}</span><input id="a" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Amount in ${M.currency().code}" value="${x.amount ? +M.plain(x.amount) : ''}"></label>
    <div class="${k === 'settlement' ? 'two' : ''}">${k !== 'repay' ? sel('f', 'From', x.from) : ''}${k !== 'contribution' ? sel('t', 'To', x.to) : ''}</div>
    <div class="two"><label class="f"><span>Mode</span><select class="in" id="v">${viaOf(g).map(([q, v]) => h`<option value="${q}" ${q === x.via ? raw('selected') : ''}>${v}</option>`)}</select></label><label class="f"><span>Date</span><input class="in" id="d" type="date" value="${x.date ?? iso()}"></label></div>
    <label class="f"><span>Note (optional)</span><input class="in" id="n" maxlength="300" value="${x.note ?? ''}"></label>`,
    mount(d, s) {
      const read = () => {
        const amount = M.parseAmount($('#a', d).value), from = $('#f', d)?.value, to2 = $('#t', d)?.value, date = $('#d', d).value;
        if (!amount) throw new Error('Enter an amount like 250 or 99.50.'); if (from && from === to2) throw new Error('Choose two different people.'); if (!date) throw new Error('Choose a date.');
        return { kind: k, amount, ...(from ? { from } : {}), ...(to2 ? { to: to2 } : {}), via: $('#v', d).value, date, note: clean($('#n', d).value, 300) };
      };
      atNames(g, $('#n', d));
      const save = async data => { const text = `${old ? 'changed' : 'recorded'} ${describeReal(g, data)}, ${M.fmt(data.amount)}`, diff = old ? diffOf(g, old, data) : details(g, data); if (old && !diff.length) return s.close(); await store.saveEntry(g, old, data, text, diff); s.close(); tell(g, 'Saved.', text, diff); };
      if (k === 'contribution' && !old) $('#f', d).onchange = e => { const p = M.fund(mids(g), g.dues, E(g.id)).people.find(q => q.m === e.target.value); $('#a', d).value = p?.pending ? +M.plain(p.pending) : ''; };
      $('[data-ok]', d).onclick = e => busy(e.currentTarget, () => save(read()));
      const u = $('[data-upi]', d); if (u) u.onclick = () => busy(u, async () => { const data = read(); upiSheet({ g, to: data.to, amount: data.amount, note: g.name, done: 'I have paid, save it', onDone: () => save({ ...data, via: 'upi' }), after: 'SplitContri cannot see your bank. Save it only after your UPI app shows success.' }); });
    },
  });
}

function upiSheet({ g, to: m, amount, note, done, onDone, after }) {
  const x = g.members[m];
  sheet({
    title: `Pay ${x.name}`, body: h`<p class="big" style="font-size:36px">${M.fmt(amount)}</p><label class="f"><span>UPI ID of ${x.name}</span><input class="in" id="u" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="name@bank" value="${x.upi ?? ''}"></label><p class="err" id="e"></p>
    <button class="btn main wide" data-open>Open UPI app</button><div id="q"></div><p class="soft small">Check the name in your UPI app before you pay. ${after}</p>`,
    foot: h`<button class="btn sun" data-done>${done}</button>`,
    mount(d, s) {
      const link = () => { const pa = $('#u', d).value.trim(); return M.validUpi(pa) ? M.upiLink({ pa, pn: x.name, amount, note }) : null; };
      const draw = () => { const l = link(); $('#q', d).innerHTML = l ? h`<p class="soft small" style="text-align:center;margin:4px 0 8px">or scan from another phone</p><div class="qr">${raw(qr(l))}</div>` : ''; $('#e', d).textContent = !l && $('#u', d).value.trim() ? 'A UPI ID looks like name@bank.' : ''; };
      $('#u', d).oninput = draw; draw();
      $('[data-open]', d).onclick = () => { const l = link(); if (!l) { $('#e', d).textContent = `Enter ${x.name}’s UPI ID, like name@bank.`; return; } if (openUpi(l) === false) toast('No UPI app found on this phone. Scan the code instead.'); };
      $('[data-done]', d).onclick = e => busy(e.currentTarget, async () => { await onDone(); s.close(); });
    },
  });
}

function recurringSheet(g, id) {
  const r = (S.rec[g.id] ?? []).find(x => x.id === id) ?? {}, all = mids(g), on = r.split?.parts;
  sheet({
    title: id ? 'Monthly bill' : 'Add monthly bill', foot: h`${id ? h`<button class="btn" data-stop>${r.active ? 'Stop' : 'Start again'}</button>` : ''}<button class="btn main" data-ok>Save</button>`,
    body: h`<label class="f"><span>Bill</span><input class="in" id="t" maxlength="80" placeholder="Electricity" value="${r.title ?? ''}"></label>
    <label class="part"><input type="checkbox" id="v" ${r.varies ? raw('checked') : ''}><span class="grow">Amount changes every month</span></label>
    <div class="two"><label class="f" id="al" ${r.varies ? raw('hidden') : ''}><span>Amount (${M.sym()})</span><input class="in" id="a" inputmode="decimal" value="${r.amount ? +M.plain(r.amount) : ''}"></label><label class="f"><span>Day of month</span><input class="in" id="d" type="number" min="1" max="31" value="${r.day ?? 1}"></label></div>
    <label class="f"><span>Usually paid by</span><select class="in" id="p">${all.map(m => h`<option value="${m}" ${m === (r.payer ?? store.myMid(g)) ? raw('selected') : ''}>${nm(g, m)}</option>`)}</select></label>
    <div><span class="lab">Split equally between</span>${all.map(m => h`<label class="part"><input type="checkbox" data-in="${m}" ${!on || on[m] ? raw('checked') : ''}><span>${nm(g, m)}</span></label>`)}</div>`,
    mount(d, s) {
      $('#v', d).onchange = e => { $('#al', d).hidden = e.target.checked; };
      const st = $('[data-stop]', d); if (st) st.onclick = () => busy(st, async () => { await store.saveRecurring(g, r, { active: !r.active }, `${r.active ? 'stopped' : 'restarted'} the monthly bill ${r.title}`); s.close(); });
      $('[data-ok]', d).onclick = ev => {
        const title = clean($('#t', d).value), varies = $('#v', d).checked, amount = varies ? 0 : M.parseAmount($('#a', d).value), day = Math.round(+$('#d', d).value), parts = Object.fromEntries($$('[data-in]', d).filter(i => i.checked).map(i => [i.dataset.in, 1]));
        if (!title) return toast('Write the name of the bill.'); if (!varies && !amount) return toast('Enter the monthly amount.'); if (!(day >= 1 && day <= 31)) return toast('Choose a day from 1 to 31.'); if (!Object.keys(parts).length) return toast('Choose at least one person.');
        busy(ev.currentTarget, async () => { await store.saveRecurring(g, id ? r : null, { title, cat: guess(title), varies, amount, day, payer: $('#p', d).value, split: { mode: 'equal', parts }, note: '', since: r.since ?? iso().slice(0, 7) }, `${id ? 'changed' : 'added'} the monthly bill ${title}`); s.close(); });
      };
    },
  });
}

// ---------- photos ----------
function pickFiles(cb, many = true) {
  const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*,application/pdf'; i.multiple = many;
  i.onchange = async () => { const out = []; for (const f of i.files) { try { out.push(await prepare(f)); } catch (e) { toast(e.message); } } if (out.length) await cb(out); };
  i.click();
}
const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = () => no(new Error('Could not read the file.')); r.readAsDataURL(blob); });
async function prepare(f) {
  if (f.type === 'application/pdf') { if (f.size > 500e3) throw new Error('This PDF is over 500 KB. Add a photo or screenshot of it instead.'); return { name: clean(f.name), mime: f.type, data: await b64(f) }; }
  let bmp; try { bmp = await createImageBitmap(f); } catch { throw new Error(`${f.name} is not a photo this phone can open.`); }
  // Small enough for the free database, sharp enough to read a bill.
  let blob; for (const [px, q] of [[1400, .68], [1200, .58], [1000, .5], [800, .4]]) {
    const k = Math.min(1, px / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); if (blob.size <= 170e3) break;
  }
  return { name: clean(f.name.replace(/\.\w+$/, '') || 'bill') + '.jpg', mime: 'image/jpeg', data: await b64(blob), raw: f };
}
const queue = (gid, eid, { name, mime, data }) => busy(null, () => adapter.queueBill({ id: newId(), gid, eid, name, mime, data }));
function showBill(g, b) {
  sheet({ title: b.name, body: h`<div id="im"><p class="soft">Opening…</p></div>`, async mount(d) {
    try { const u = await adapter.getBill(g.id, b); if (b.mime === 'application/pdf') { $('#im', d).innerHTML = h`<button class="btn main wide" id="dl">Download PDF</button>`; $('#dl', d).onclick = () => { if (native.on) globalThis.SplitContriApp.saveBase64(b.name, b.mime, u.split(',')[1]); else { const a = document.createElement('a'); a.href = u; a.download = b.name; a.click(); } }; } else { const i = new Image(); i.src = u; i.alt = b.name; i.style.cssText = 'width:100%;border-radius:12px;display:block'; $('#im', d).replaceChildren(i); } }
    catch (e) { $('#im', d).innerHTML = h`<p class="err">${e.message}</p>`; }
  } });
}

// ---------- look ----------
const localTheme = () => { try { return localStorage.getItem('sc-theme') || 'auto'; } catch { return 'auto'; } };
const mq = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() { const t = localTheme(), dark = t === 'dark' || (t === 'auto' && mq.matches); document.documentElement.dataset.theme = dark ? 'dark' : 'light'; $('meta[name=theme-color]').content = dark ? '#0e191c' : '#eef3f3'; native.theme(dark); }
mq.addEventListener('change', applyTheme);

// ---------- events ----------
document.addEventListener('click', e => {
  const el = e.target.closest('[data-do],[data-go],[data-tab],[data-theme-set]'); if (!el || el.closest('dialog')) return;
  if (el.dataset.go) return go(el.dataset.go);
  if (el.dataset.tab) { S.tab = el.dataset.tab; return render(); }
  if (el.dataset.themeSet) { try { localStorage.setItem('sc-theme', el.dataset.themeSet); } catch { /* private mode */ } applyTheme(); return render(); }
  if (!allowed(el.dataset.do)) return premiumSheet();
  D[el.dataset.do]?.(el);
});
document.addEventListener('toggle', e => { const id = e.target.dataset?.e; if (id) S.open[e.target.open ? 'add' : 'delete'](id); }, true);
document.addEventListener('change', e => { if (e.target.matches('[data-month]')) { S.month = e.target.value; render(); } if (e.target.matches('[data-who]')) { S.who = e.target.value; render(); } if (e.target.matches('[data-tick]')) S.ticks[+e.target.dataset.tick] = e.target.checked; });
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target; if (f.dataset.form !== 'profile') return;
  const name = clean(f.elements.name.value, 60), upi = f.elements.upi.value.trim(), phone = H.phone(f.elements.phone.value);
  if (upi && !M.validUpi(upi)) { $('#pe').textContent = 'A UPI ID looks like name@bank.'; return; }
  if (phone === null) { $('#pe').textContent = 'Check the WhatsApp number. Outside India, start with + and the country code.'; return; }
  busy($('button', f), async () => {
    await store.saveProfile({ name, upi, phone });
    for (const g of S.groups) if (!g.closed) await store.setMine(g, { upi, phone });
    toast('Saved.');
  });
});
let from = '';
addEventListener('hashchange', () => { closeSheets(); const r = route(), k = r.page + r.id; if (k !== from) { S.tab = 'main'; S.month = ''; S.who = ''; S.actN = 60; } from = k; render(); });
// Android back button: close a sheet, then go up one level, then let the app close.
globalThis.__back = () => { if (topSheet()) { topSheet().close(); return true; } const r = route(); if (r.page === 'home') return false; go(r.sub ? `#/g/${r.id}` : r.page === 'me' && r.id ? '#/me' : '#/'); return true; };

// ---------- start ----------
// Someone who joined through their Gmail ID can't take their name off the invite list, so an admin's app does it.
async function tidy(gid) {
  const g = G(gid); if (!g || g.closed) return; const done = (S.mails[gid] ?? []).filter(x => g.members[x.id]?.uid); if (!done.length) return;
  try { const inv = await store.peekInvite(g.inviteCode), old = done.filter(x => inv?.open?.[x.id]); if (old.length) await store.tidyInvite(g, old.map(x => x.id)); } catch { /* next time */ }
}
async function start() {
  applyTheme();
  try {
    adapter = live ? new (await import('./firebase-adapter.js')).FirebaseAdapter(CONFIG) : new DemoAdapter();
  } catch (e) { console.error(e); $('#app').innerHTML = h`<div class="hello"><h1>SplitContri could not start</h1><p>${e.message}</p><p class="soft">Check web/config.js.</p></div>`; return; }
  store = new Store(adapter);
  adapter.onError = e => toast(e.message);
  adapter.onOutbox = n => { if (n !== S.outbox) { S.outbox = n; soon(); } };
  // The server is out of reach: said at once in flight mode, after five seconds on a weak signal.
  let far; const off = v => { clearTimeout(far); far = 0; if (S.off !== v) { S.off = v; if (S.user && S.groups) soon(); } };
  adapter.onNet = ok => { if (ok) off(false); else if (!navigator.onLine) off(true); else if (!far && !S.off) far = setTimeout(() => off(true), 5000); };
  addEventListener('offline', () => off(true));
  adapter.onUploaded = (gid, eid, b) => { const g = G(gid), e = E(gid).find(x => x.id === eid); return store.addBillRef(gid, eid, b, `added a bill photo${g && e ? ' to ' + label(g, e) : ''}`); };
  adapter.watchAuth(u => {
    unlisten(() => false); Object.assign(S, { user: u, groups: null, profile: undefined, entries: {}, rec: {}, act: {}, mails: {}, asked: [], invite: null });
    if (u) {
      setTimeout(() => { if (S.user === u && S.profile === undefined) { S.profile = null; soon(); } }, 3000);   // weak signal: don't wait for the profile
      if (CONFIG.premium?.on) listen('plan', () => adapter.watchDoc('plans/' + u.uid, p => { S.plan = p && { until: +p.until || p.until?.toMillis?.() || 0 }; soon(); }));
      listen('profile', () => adapter.watchDoc('users/' + u.uid, p => {
        S.profile = p; if (p?.agreed?.v === N.NOTICE) { if (!saidYes(u.uid) || !N.mine().uid) N.keep(u.uid); } else if (adapter.mode === 'live' && saidYes(u.uid) && S.sent !== u.uid) { S.sent = u.uid; N.keep(u.uid); store.agree(N.NOTICE).catch(() => {}); }   // said before signing in, or not stored yet
        soon();
      }));
      const key = mailKey(u.email); if (key) listen('asked', () => adapter.watchInvites(key, x => { S.asked = x; soon(); }));
      listen('groups', () => adapter.watchGroups(l => {
        S.groups = l.filter(g => g.members && Object.values(g.members).some(m => m.uid === u.uid)); tally();
        const ids = new Set(S.groups.map(g => g.id)); unlisten(k => !/^(ent|rec|mls):/.test(k) || ids.has(k.slice(4)));
        for (const g of S.groups) {
          listen('ent:' + g.id, () => adapter.watchEntries(g.id, x => { S.entries[g.id] = x; tally(); soon(); }));
          if (store.isAdmin(g)) listen('mls:' + g.id, () => adapter.watchMails(g.id, x => { S.mails[g.id] = x; tidy(g.id); soon(); })); else if (subs['mls:' + g.id]) { subs['mls:' + g.id](); delete subs['mls:' + g.id]; delete S.mails[g.id]; }
          if (g.kind === 'home') listen('rec:' + g.id, () => adapter.watchRecurring(g.id, x => { S.rec[g.id] = x; soon(); }));
        }
        soon();
      }));
    }
    soon();
  });
}
globalThis.__sc = { S, get store() { return store; } };
start();
if (!native.on && live && 'serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller; let fresh = false;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  // A new version was fetched in the background: use it at the next page change, never in the middle of typing.
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (S.ready) checkReady(); if (had && !fresh) { fresh = true; toast('A new version is ready.', { label: 'Update', run: () => location.reload() }); } });
  const swap = () => { if (fresh && !$('dialog') && navigator.onLine) location.reload(); };
  addEventListener('hashchange', swap); document.addEventListener('visibilitychange', () => { if (document.hidden) swap(); });
}
