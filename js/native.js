// Bridge to the Android app. In a normal browser `on` is false and web features are used.
const A = globalThis.SplitContriApp;
const waiting = new Map(); let seq = 0;
globalThis.__native = { reply(id, ok, value) { const w = waiting.get(id); if (!w) return; waiting.delete(id); ok ? w.ok(value) : w.no(new Error(value)); } };

export const native = {
  on: !!A,
  googleIdToken(clientId) { return new Promise((ok, no) => { const id = String(++seq); waiting.set(id, { ok, no }); A.googleSignIn(id, clientId); }); },
  // People chosen by hand, one at a time in the app, several in browsers that have a contact picker (Chrome on Android).
  canPick: !!(A?.pickContact || (!A && navigator.contacts?.select)),
  async pickContacts() {
    if (!A) return (await navigator.contacts.select(['name', 'tel', 'email'], { multiple: true })).map(c => ({ name: c.name?.[0] ?? '', phones: c.tel ?? [], emails: c.email ?? [] }));
    try { const c = JSON.parse(await new Promise((ok, no) => { const id = String(++seq); waiting.set(id, { ok, no }); A.pickContact(id); })); return [{ name: c.name, phones: [c.phone], emails: [] }]; }
    catch (e) { if (e.message === 'cancelled') return []; throw e; }
  },
  readText(jpeg) { return new Promise((ok, no) => { const id = String(++seq); waiting.set(id, { ok, no }); A.readText(id, jpeg); }); },
  signedOut() { if (A) A.clearSignIn(); },
  theme(dark) { if (A) A.setBars(dark); },
};
export async function share(text) {
  if (A) return A.share(text), 'shared';
  if (navigator.share) { try { await navigator.share({ text }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return ''; } }
  await navigator.clipboard.writeText(text); return 'copied';
}
// Opens WhatsApp with the message ready. The person still taps send there.
export function openWhatsApp(link) { if (A) location.href = link; else window.open(link, '_blank', 'noopener'); }
export async function copy(text) { if (A) return A.copy(text); await navigator.clipboard.writeText(text); }
export function openUpi(link) { if (A) return A.openUpi(link); location.href = link; return true; }
export function saveFile(name, mime, text) {
  if (A) return A.saveFile(name, mime, text);
  const u = URL.createObjectURL(new Blob([text], { type: mime })), a = document.createElement('a');
  a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
}
// Sends a picture to WhatsApp and other apps, or downloads it where the browser can't share files.
export async function sharePicture(name, dataUrl) {
  if (A) return A.saveBase64(name, 'image/png', dataUrl.split(',')[1]), 'shared';
  const blob = await (await fetch(dataUrl)).blob(), file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return ''; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return 'saved';
}
export function print(title) { if (A) A.print(title); else { const t = document.title; document.title = title; window.print(); document.title = t; } }
