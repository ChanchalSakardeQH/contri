// Puts the support address from config.js on the privacy and account pages. Without one, the website link stays.
import { CONFIG } from '../config.js';
const to = (CONFIG.contactEmail || '').trim();
if (/^[^\s@<>"]+@[^\s@<>"]+$/.test(to)) for (const e of document.querySelectorAll('[data-contact]')) {
  const a = document.createElement('a'); a.href = 'mailto:' + to + (e.dataset.contact ? '?subject=' + encodeURIComponent(e.dataset.contact) : ''); a.textContent = to; e.replaceChildren(a);
}
