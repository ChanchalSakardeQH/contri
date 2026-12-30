// Opens the website from this phone, so a weak or missing signal never holds it up.
// Every version has its own complete set of files; publishing adds the commit to the name, so each push is fetched once in the background.
const CACHE = 'splitcontri-1798603172-d7be49f';
const OCR = 'splitcontri-ocr-1';   // the bill scanner, about 7 MB, saved when first used
const FILES = ['./', 'config.js', 'manifest.webmanifest', 'css/app.css', 'js/app.js', 'js/art.js', 'js/core.js', 'js/demo-adapter.js', 'js/contact.js', 'js/firebase-adapter.js', 'js/help.js', 'js/history.js', 'js/icons.js', 'js/mention.js', 'js/money.js', 'js/report.js', 'js/native.js', 'js/notice.js', 'js/picture.js', 'js/poster.js', 'js/scan.js', 'js/scan-image.js', 'js/scan-parse.js', 'js/ui-text.js', 'js/ui.js', 'vendor/firebase.js', 'vendor/qrcode.js', 'icons/icon.svg', 'icons/icon-192.png', 'fonts/baloo-2-latin-700-normal.woff2', 'fonts/baloo-2-rupee-700.woff2', 'fonts/mukta-latin-400-normal.woff2', 'fonts/mukta-latin-600-normal.woff2', 'fonts/mukta-latin-700-normal.woff2', 'fonts/mukta-devanagari-400-normal.woff2', 'fonts/mukta-devanagari-700-normal.woff2'];
const ROOT = new URL('./', location.href).href, OWN = new Set(FILES.map(f => new URL(f, ROOT).href));
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('splitcontri-') && x !== CACHE && x !== OCR).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  u.search = u.hash = ''; const at = u.href === ROOT + 'index.html' ? ROOT : u.href;
  if (OWN.has(at)) e.respondWith(caches.open(CACHE).then(c => c.match(at)).then(r => r || fetch(e.request)));
  else if (at.startsWith(ROOT + 'vendor/ocr/')) e.respondWith(caches.open(OCR).then(async c => { const r = await c.match(at); if (r) return r; const n = await fetch(e.request); if (n.ok) await c.put(at, n.clone()); return n; }));
  else e.respondWith(fetch(e.request).catch(async x => (e.request.mode === 'navigate' && await caches.match(ROOT)) || Promise.reject(x)));
});
