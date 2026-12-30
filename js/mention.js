// Typing @ in a text box shows the members. Choosing one writes @Name.
import { h, $$ } from './ui.js';

export function mentions(input, names, face) {   // names: [{ id, name }]
  const box = document.createElement('div'); box.className = 'mention'; box.setAttribute('role', 'listbox'); box.setAttribute('aria-label', 'Members'); box.hidden = true;
  (input.closest('label') ?? input).after(box); let at = -1, on = 0, hits = [];
  const close = () => { box.hidden = true; at = -1; };
  const show = () => {
    const left = input.value.slice(0, input.selectionStart), m = left.match(/(^|[\s(,&])@([^\s@]*)$/); if (!m) return close();
    at = left.length - m[2].length - 1; const q = m[2].toLowerCase();
    hits = names.filter(n => n.name.toLowerCase().split(/\s+/).some(w => w.startsWith(q)) || n.name.toLowerCase().startsWith(q)); if (!hits.length) return close();
    on = Math.min(on, hits.length - 1); const fresh = box.hidden; box.hidden = false;
    box.innerHTML = h`${hits.map((n, i) => h`<button type="button" role="option" aria-selected="${i === on ? 'true' : 'false'}" data-i="${i}">${face(n.id)}<span>${n.name}</span></button>`)}`;
    if (fresh) box.scrollIntoView({ block: 'nearest' }); $$('button', box)[on].scrollIntoView({ block: 'nearest' });
  };
  const pick = n => {
    const end = input.selectionStart, head = `${input.value.slice(0, at)}@${n.name} `, rest = input.value.slice(end).replace(/^\s+/, '');
    if (input.maxLength > 0 && head.length + rest.length > input.maxLength) return close();
    input.value = head + rest; input.focus(); input.setSelectionRange(head.length, head.length); close(); input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  input.addEventListener('input', () => { on = 0; show(); }); input.addEventListener('click', show); input.addEventListener('blur', () => setTimeout(close, 150));
  input.addEventListener('keydown', e => {
    if (box.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); on = (on + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length; show(); } else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(hits[on]); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
  });
  box.addEventListener('pointerdown', e => e.preventDefault()); box.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) pick(hits[+b.dataset.i]); });
}
// Shows a note with the @names standing out.
export function withNames(text, names) {
  const list = [...names].filter(Boolean).sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); if (!list.length) return text;
  return text.split(new RegExp(`(@(?:${list.join('|')}))(?![\\p{L}\\p{M}\\d])`, 'u')).map((p, i) => i % 2 ? h`<span class="b at">${p}</span>` : p);
}
