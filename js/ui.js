// Small helpers: safe HTML, sheets, toasts, dates, names, colours.
import { icon } from './icons.js';

class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const flat = v => v == null || v === false || v === true ? '' : Array.isArray(v) ? v.map(flat).join('') : v instanceof Raw ? v.s : esc(v);
// Everything typed by people goes through here and is escaped.
export const h = (st, ...v) => new Raw(st.reduce((a, s, i) => a + s + (i < v.length ? flat(v[i]) : ''), ''));
export const ic = (n, c) => new Raw(icon(n, c));
export const raw = s => new Raw(s);
export const $ = (q, r = document) => r.querySelector(q);
export const $$ = (q, r = document) => [...r.querySelectorAll(q)];

export * from './ui-text.js';

let tt;
// action: { label, run } adds a button, and keeps the message on screen longer.
export function toast(text, action) {
  $('.toast')?.remove(); clearTimeout(tt);
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.popover = 'manual'; t.textContent = text;
  if (action) { const b = document.createElement('button'); b.textContent = action.label; b.onclick = () => { t.remove(); action.run(); }; t.append(b); }
  document.body.append(t); t.showPopover(); tt = setTimeout(() => t.remove(), action ? 9000 : Math.max(2600, text.length * 65));
}

const open = [];
export function sheet({ title, body, foot, mount, onClose }) {
  const d = document.createElement('dialog');
  d.setAttribute('aria-label', title);
  d.innerHTML = h`<div class="sh"><h2 class="grow">${title}</h2><button class="ib" data-x aria-label="Close">${ic('x')}</button></div><div class="sb stack">${body}</div>${foot ? h`<div class="sf">${foot}</div>` : ''}`;
  const gone = () => { const i = open.indexOf(s); if (i >= 0) open.splice(i, 1); };
  const s = { el: d, close() { gone(); if (d.open) d.close(); } };
  d.addEventListener('close', () => { gone(); d.remove(); onClose?.(); });
  $('[data-x]', d).onclick = () => s.close();
  d.addEventListener('pointerdown', e => { s.down = e.target === d; });
  d.addEventListener('click', e => { if (e.target === d && s.down) s.close(); });
  document.body.append(d); d.showModal(); open.push(s); mount?.(d, s);
  return s;
}
export const topSheet = () => open.at(-1);
export const closeSheets = () => { for (const s of [...open]) s.close(); };

// Runs a save, blocks double taps, and shows any problem as a message.
export async function busy(btn, fn) {
  if (btn?.disabled) return; if (btn) btn.disabled = true;
  try { return await fn(); } catch (e) { if (e?.constructor !== Error) console.error(e); toast(e.message || String(e)); } finally { if (btn) btn.disabled = false; }
}
export function confirmSheet({ title, text, yes, bad, reason }, fn) {
  sheet({
    title, body: h`<p>${text}</p>${reason ? h`<label class="f"><span>${reason}</span><input class="in" id="why" maxlength="200"></label><p class="err" id="e"></p>` : ''}`,
    foot: h`<button class="btn" data-no>Cancel</button><button class="btn ${bad ? 'bad' : 'main'}" data-yes>${yes}</button>`,
    mount(d, s) {
      $('[data-no]', d).onclick = () => s.close();
      $('[data-yes]', d).onclick = e => {
        const why = reason ? $('#why', d).value.trim() : '';
        if (reason && !why) { $('#e', d).textContent = 'Write a short reason, so everyone knows why.'; return $('#why', d).focus(); }
        busy(e.currentTarget, async () => { await fn(why); s.close(); });
      };
    },
  });
}
export const LOGO = raw('<svg class="logo mark" viewBox="0 0 108 108" aria-hidden="true"><path d="M50 14a40 40 0 1 0 0 80z" fill="var(--brand)"/><path d="M58 14a40 40 0 0 1 0 80z" fill="var(--sun)"/><path d="M27 36h23M58 36h23M27 50h23M58 50h23M34 36c15 0 15 28 0 28h-6l18 16" fill="none" stroke="var(--card)" stroke-width="6.5" stroke-linecap="butt" stroke-linejoin="round"/></svg>');
